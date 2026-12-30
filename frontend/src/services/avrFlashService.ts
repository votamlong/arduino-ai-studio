import type { ArduinoBoardConfig } from '../types';
import { arduinoSerial, isWebSerialSupported } from './serialService';

interface AvrgirlInstance {
  flash(file: ArrayBuffer | Uint8Array, callback: (err: Error | null) => void): void;
}

interface AvrgirlConstructor {
  new (options: { board: string; debug?: boolean }): AvrgirlInstance;
}

declare global {
  interface Window {
    AvrgirlArduino?: AvrgirlConstructor;
  }
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Resolves the exact avrgirl-arduino board profile.
 * Note: In avrgirl-arduino, 'nano' uses 57600 baud (Old Bootloader), while 'uno' uses 115200 baud Optiboot
 * (identical ATmega328P protocol as Arduino Nano New Bootloader!).
 */
function resolveAvrgirlBoardName(board: ArduinoBoardConfig): string {
  if (board.flasher === 'nano' && !board.isOldBootloader && board.uploadBaud === 115200) {
    return 'uno';
  }
  return board.flasher;
}

export async function flashHexWithAvrgirl(params: {
  hexBuffer: ArrayBuffer;
  board: ArduinoBoardConfig;
  onProgress: (percent: number, message: string) => void;
}): Promise<void> {
  const { hexBuffer, board, onProgress } = params;

  if (!isWebSerialSupported()) {
    throw new Error(
      'Trình duyệt hiện tại chưa hỗ trợ Web Serial API. Vui lòng mở trang bằng Google Chrome hoặc Microsoft Edge trên máy tính.'
    );
  }

  const AvrgirlArduino = window.AvrgirlArduino;
  if (!AvrgirlArduino) {
    throw new Error(
      'Không tải được thư viện avrgirl-arduino (vendor/avrgirl-arduino.global.js). Hãy tải lại trang (F5).'
    );
  }

  // Validate basic Intel HEX format (starts with ':')
  const preview = new TextDecoder().decode(new Uint8Array(hexBuffer).slice(0, 16)).trim();
  if (!preview.startsWith(':')) {
    throw new Error('File .hex không đúng định dạng Intel HEX chuẩn (phải bắt đầu bằng dấu ":").');
  }

  onProgress(6, 'Đang giải phóng Serial Monitor trước khi nạp...');
  await arduinoSerial.releasePortKeepRef();

  const avrgirlBoard = resolveAvrgirlBoardName(board);
  onProgress(
    14,
    `Chọn cổng COM của ${board.shortName} trên hộp thoại trình duyệt (tốc độ nạp ${board.uploadBaud} baud)...`
  );

  // Smooth progress feedback while avrgirl-arduino executes STK500/AVR109 flash
  let currentPct = 18;
  const progressTimer = window.setInterval(() => {
    if (currentPct < 88) {
      currentPct += currentPct < 45 ? 7 : 4;
      const stageMsg =
        currentPct < 38
          ? `Đang đồng bộ Bootloader ${board.shortName} (${board.uploadBaud} baud)...`
          : currentPct < 75
          ? `Đang ghi file .hex vào bộ nhớ Flash ${board.mcu}...`
          : 'Đang xác minh dữ liệu Flash và khởi động lại Arduino...';
      onProgress(Math.min(88, currentPct), stageMsg);
    }
  }, 450);

  try {
    await new Promise<void>((resolve, reject) => {
      const avrgirl = new AvrgirlArduino({
        board: avrgirlBoard,
        debug: false,
      });

      avrgirl.flash(hexBuffer, (err: Error | null) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });

    window.clearInterval(progressTimer);
    onProgress(95, 'Nạp thành công! Đang khởi động lại Arduino và mở lại Serial Monitor...');

    // Brief pause for Arduino bootloader to hand over to user sketch
    await new Promise((r) => setTimeout(r, 550));
    onProgress(100, `Đã nạp chương trình xuống ${board.name} thành công!`);
  } catch (err) {
    window.clearInterval(progressTimer);
    const rawMsg = err instanceof Error ? err.message : String(err);
    const lower = rawMsg.toLowerCase();

    if (lower.includes('no port selected') || lower.includes('cancelled')) {
      throw new Error('Bạn đã hủy chọn cổng COM. Hãy nhấn lại nút nạp và chọn đúng cổng Arduino.');
    }

    if (lower.includes('failed to open') || lower.includes('access')) {
      throw new Error(
        'Không thể mở cổng COM! Có thể Arduino IDE hoặc ứng dụng khác đang chiếm cổng COM — hãy đóng chúng rồi thử lại.'
      );
    }

    if (board.flasher === 'nano') {
      throw new Error(
        `Nạp xuống ${board.name} thất bại (${rawMsg}).\n` +
          '• Nguyên nhân RẤT THƯỜNG GẶP với Arduino Nano: sai loại Bootloader! Hãy quay lại Bước 1 đổi giữa "Arduino Nano (New Bootloader)" và "Arduino Nano (Old Bootloader)" rồi thử lại.\n' +
          '• Ngoài ra kiểm tra: không cắm cảm biến vào chân D0/D1, cáp USB truyền dữ liệu tốt và đã cài driver CH340.'
      );
    }

    if (board.flasher === 'leonardo' || board.flasher === 'micro') {
      throw new Error(
        `Nạp xuống ${board.name} thất bại (${rawMsg}).\n` +
          '• Lưu ý: Bo ATmega32U4 (Leonardo/Micro) dùng Native USB Bootloader — trên trình duyệt Web Serial có thể cần nhấn nút Reset trên bo 2 lần nhanh trước khi chọn cổng COM, hoặc dùng Uno/Nano/Mega để nạp 1 chạm ổn định nhất.'
      );
    }

    throw new Error(
      `Nạp xuống ${board.name} thất bại: ${rawMsg}\n` +
        '• Kiểm tra dây USB (tránh cáp chỉ sạc) và driver CH340.\n' +
        '• Đảm bảo KHÔNG nối dây cảm biến vào chân D0 (RX) / D1 (TX) khi đang nạp.\n' +
        '• Kiểm tra chọn đúng cổng COM và đúng dòng bo Arduino.'
    );
  }
}
