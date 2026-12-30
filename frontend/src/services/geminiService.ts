import { GoogleGenAI } from '@google/genai';
import type { AiArduinoResult, AppSettings, ArduinoBoardConfig, QuickComponent } from '../types';

export const DEFAULT_GEMINI_MODEL = 'gemini-helium';

export const GEMINI_MODELS = [
  { id: 'gemini-helium', label: 'Gemini Helium (Khuyên dùng — Nhanh & chuẩn C++ Arduino)' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Thông minh hơn cho mạch phức tạp)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Siêu nhanh, tiết kiệm)' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Suy luận chuyên sâu nhất)' },
];

const ARDUINO_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    code: {
      type: 'string',
      description:
        'Mã nguồn Arduino C++ (.ino) hoàn chỉnh. Luôn có Serial.begin(9600) hoặc Serial.begin(115200), kiểm tra khởi tạo phần cứng trong setup(), in [CHECK:OK] khi chạy ổn, hoặc in [CHECK:ERR] kèm lý do nếu lỗi.',
    },
    libraries: {
      type: 'array',
      description:
        'Danh sách tên thư viện Arduino chuẩn cần cài từ Library Manager (ví dụ: "DHT sensor library", "LiquidCrystal I2C", "Servo", "Adafruit NeoPixel"). Không cần ghi thư viện có sẵn như Wire hay SPI nếu không bắt buộc.',
      items: { type: 'string' },
    },
    wiring: {
      type: 'array',
      description: 'Bảng nối dây giữa các linh kiện và chân của bo Arduino.',
      items: {
        type: 'object',
        properties: {
          device: { type: 'string', description: 'Tên linh kiện và chân tín hiệu (vd: DHT11 - DATA)' },
          pin_arduino: { type: 'string', description: 'Chân trên bo Arduino (vd: D2, A0, A4 (SDA), 5V, GND)' },
          note: { type: 'string', description: 'Ghi chú điện áp 5V, trở kéo hoặc lưu ý đấu nối' },
        },
        required: ['device', 'pin_arduino', 'note'],
      },
    },
    expected_log: {
      type: 'string',
      description: 'Chuỗi log kỳ vọng để hệ thống tự kiểm tra (mặc định "[CHECK:OK]")',
    },
    explain: {
      type: 'string',
      description: 'Giải thích ngắn gọn, dễ hiểu bằng tiếng Việt về nguyên lý hoạt động của mạch và code.',
    },
  },
  required: ['code', 'libraries', 'wiring', 'expected_log', 'explain'],
};

function buildSystemInstruction(board: ArduinoBoardConfig): string {
  const isNativeUsb = board.flasher === 'leonardo' || board.flasher === 'micro';
  return `Bạn là kỹ sư nhúng chuyên sâu về dòng vi điều khiển Arduino AVR (C++ / .ino).

NHIỆM VỤ:
Viết mã nguồn Arduino C++ (.ino) hoàn chỉnh, biên dịch được ngay bằng arduino-cli core arduino:avr cho bo:
- Tên bo: ${board.name}
- FQBN: ${board.fqbn}
- MCU: ${board.mcu} • Bộ nhớ: ${board.flashMemory}
- Điện áp logic: ${board.logicVoltage}
- LED tích hợp: D${board.led} (LED_BUILTIN)
- Chân I2C: ${board.i2c}
- Chân PWM: ${board.pwmPins}
- Số chân Digital: ${board.digitalPins} | Analog: ${board.analogPins}

QUY TẮC PHẦN CỨNG BẮT BUỘC:
1. TUYỆT ĐỐI KHÔNG sử dụng chân D0 (RX) và D1 (TX) cho cảm biến/linh kiện vì hai chân này dùng cho nạp code USB và Serial Monitor.
2. Nếu dùng LCD 16x2 I2C: sử dụng #include <Wire.h> và #include <LiquidCrystal_I2C.h>, chỉ đúng chân I2C của bo (${board.i2c}) trong bảng wiring, và trong setup() dùng Wire.beginTransmission(addr) quét 0x27 và 0x3F để kiểm tra có LCD thật hay không.
3. Nếu dùng DHT11: dùng #include <DHT.h> ("DHT sensor library"), đọc thử trong setup() sau delay(1000), nếu isnan(t) || isnan(h) thì in [CHECK:ERR] kèm lý do.
4. Nếu dùng Servo: dùng #include <Servo.h> ("Servo") trên chân PWM (${board.pwmPins}).
5. Nếu dùng siêu âm HC-SR04: dùng pulseIn(ECHO_PIN, HIGH, 30000) để không treo chương trình.

QUY TẮC MÃ NGUỒN ARDUINO BẮT BUỘC:
1. Luôn khởi tạo Serial.begin(9600); trong setup().${
    isNativeUsb
      ? '\n   (Vì là bo Native USB ATmega32U4, thêm: unsigned long _t0 = millis(); while (!Serial && millis() - _t0 < 2500) {} ngay sau Serial.begin(9600);)'
      : ''
  }
2. Luôn kiểm tra phần cứng trong setup() (hoặc lần đọc đầu tiên) và BẮT BUỘC in chính xác thẻ:
   - Serial.println(F("[CHECK:OK] ...")); khi khởi tạo/đọc cảm biến thành công (kèm giá trị đo nếu có).
   - Serial.println(F("[CHECK:ERR] ...")); kèm lý do cụ thể nếu cảm biến/LCD không phản hồi hoặc lỗi.
3. Tối ưu SRAM cho AVR (dùng F("...") cho các chuỗi in Serial để tiết kiệm RAM 2KB trên Uno/Nano).
4. Trong trường "libraries", chỉ liệt kê tên thư viện chuẩn cần cài (ví dụ "DHT sensor library", "LiquidCrystal I2C", "Servo", "Adafruit NeoPixel"). Nếu chỉ dùng chân Digital/Analog/Wire/SPI chuẩn thì trả về mảng rỗng [].
5. Trả về ĐÚNG JSON theo schema quy định, KHÔNG bọc markdown ngoài JSON.`;
}

function extractTextFromRawResponse(data: unknown): string {
  if (!data || typeof data !== 'object') {
    throw new Error('Phản hồi từ AI không hợp lệ (dữ liệu rỗng).');
  }

  const obj = data as Record<string, unknown>;
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text;
  }

  if (Array.isArray(obj.steps)) {
    const texts: string[] = [];
    for (const step of obj.steps) {
      if (
        step &&
        typeof step === 'object' &&
        (step as Record<string, unknown>).type === 'model_output' &&
        Array.isArray((step as Record<string, unknown>).content)
      ) {
        for (const item of (step as Record<string, unknown>).content as Array<Record<string, unknown>>) {
          if (item?.type === 'text' && typeof item.text === 'string') {
            texts.push(item.text);
          }
        }
      }
    }
    if (texts.length > 0) return texts.join('');
  }

  if (Array.isArray(obj.candidates)) {
    const first = obj.candidates[0] as Record<string, unknown> | undefined;
    const content = first?.content as Record<string, unknown> | undefined;
    const parts = content?.parts as Array<Record<string, unknown>> | undefined;
    const text = parts?.map((p) => (typeof p.text === 'string' ? p.text : '')).join('');
    if (text) return text;
  }

  if (typeof obj.code === 'string' && Array.isArray(obj.wiring)) {
    return JSON.stringify(obj);
  }

  throw new Error('Không trích xuất được văn bản JSON từ phản hồi Gemini.');
}

function parseAiResult(rawText: string): AiArduinoResult {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      parsed = JSON.parse(cleaned.slice(start, end + 1));
    } else {
      throw new Error('AI trả về định dạng không phải JSON hợp lệ. Hãy thử lại.');
    }
  }

  const obj = parsed as Partial<AiArduinoResult>;
  if (!obj || typeof obj.code !== 'string' || !obj.code.trim()) {
    throw new Error('JSON từ AI thiếu trường "code". Vui lòng thử lại.');
  }

  return {
    code: obj.code,
    libraries: Array.isArray(obj.libraries)
      ? obj.libraries.map((l) => String(l).trim()).filter(Boolean)
      : [],
    wiring: Array.isArray(obj.wiring)
      ? obj.wiring.map((w) => ({
          device: String(w?.device ?? 'Linh kiện'),
          pin_arduino: String(w?.pin_arduino ?? 'Chưa rõ'),
          note: String(w?.note ?? ''),
        }))
      : [],
    expected_log:
      typeof obj.expected_log === 'string' && obj.expected_log.trim()
        ? obj.expected_log.trim()
        : '[CHECK:OK]',
    explain:
      typeof obj.explain === 'string' && obj.explain.trim()
        ? obj.explain.trim()
        : 'Mã nguồn Arduino C++ đã được tạo sẵn cho bo mạch bạn chọn.',
  };
}

async function callGemini(
  settings: AppSettings,
  systemInstruction: string,
  userPrompt: string
): Promise<AiArduinoResult> {
  const model = settings.model?.trim() || DEFAULT_GEMINI_MODEL;

  if (settings.aiMode === 'worker') {
    const url = settings.workerUrl.trim();
    if (!url) {
      throw new Error('Bạn chưa nhập URL Cloudflare Worker Proxy trong phần Cài đặt.');
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        system_instruction: systemInstruction,
        input: userPrompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ARDUINO_RESPONSE_SCHEMA,
        },
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(
        `Cloudflare Worker trả về lỗi HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 260)}` : ''}`
      );
    }

    const data = await res.json();
    return parseAiResult(extractTextFromRawResponse(data));
  }

  const apiKey = settings.apiKey.trim();
  if (!apiKey) {
    throw new Error('Vui lòng nhập Gemini API Key (hoặc cấu hình Cloudflare Worker Proxy) trước khi gọi AI.');
  }

  const ai = new GoogleGenAI({ apiKey });
  const interaction = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: userPrompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: ARDUINO_RESPONSE_SCHEMA,
    },
  });

  const outputText = interaction.output_text ?? extractTextFromRawResponse(interaction);
  return parseAiResult(outputText);
}

export async function generateArduinoCode(params: {
  settings: AppSettings;
  board: ArduinoBoardConfig;
  selectedComponents: QuickComponent[];
  userDescription: string;
}): Promise<AiArduinoResult> {
  const { settings, board, selectedComponents, userDescription } = params;

  const compText =
    selectedComponents.length > 0
      ? selectedComponents
          .map(
            (c) =>
              `- ${c.label}: ${c.promptHint}${c.suggestedLibrary ? ` (Thư viện: ${c.suggestedLibrary})` : ''}`
          )
          .join('\n')
      : '- Không chọn chip nhanh (tự chọn linh kiện theo mô tả người dùng)';

  const prompt = `Tạo mã nguồn Arduino C++ (.ino) hoàn chỉnh cho bo ${board.name} (FQBN: ${board.fqbn}).

LINH KIỆN ĐÃ CHỌN:
${compText}

YÊU CẦU CHI TIẾT CỦA NGƯỜI DÙNG:
${userDescription.trim()}

Hãy trả về JSON đúng chuẩn gồm: code, libraries, wiring, expected_log, explain.`;

  return callGemini(settings, buildSystemInstruction(board), prompt);
}

export async function fixCompileErrorWithGemini(params: {
  settings: AppSettings;
  board: ArduinoBoardConfig;
  currentCode: string;
  currentLibraries: string[];
  compileErrors: string[];
  rawLog: string;
}): Promise<AiArduinoResult> {
  const { settings, board, currentCode, currentLibraries, compileErrors, rawLog } = params;

  const prompt = `Mã nguồn Arduino (.ino) biên dịch THẤT BẠI với arduino-cli cho bo ${board.name} (FQBN: ${board.fqbn}).

LỖI BIÊN DỊCH:
${compileErrors.join('\n')}

LOG CHI TIẾT TỪ ARDUINO-CLI:
\`\`\`
${rawLog.slice(-2500)}
\`\`\`

THƯ VIỆN HIỆN TẠI: ${JSON.stringify(currentLibraries)}

MÃ NGUỒN HIỆN TẠI:
\`\`\`cpp
${currentCode}
\`\`\`

YÊU CẦU:
1. Sửa triệt để tất cả lỗi biên dịch C++ / thiếu thư viện / sai API thư viện để biên dịch sạch 100% trên core arduino:avr.
2. Giữ nguyên chức năng, giữ Serial.begin(...) và thẻ [CHECK:OK] / [CHECK:ERR].
3. Giải thích rõ lỗi biên dịch đã được sửa trong trường "explain".`;

  return callGemini(settings, buildSystemInstruction(board), prompt);
}

export async function fixRuntimeErrorWithGemini(params: {
  settings: AppSettings;
  board: ArduinoBoardConfig;
  currentCode: string;
  currentLibraries: string[];
  serialLogs: string;
  errorSummary: string;
}): Promise<AiArduinoResult> {
  const { settings, board, currentCode, currentLibraries, serialLogs, errorSummary } = params;

  const prompt = `Chương trình Arduino chạy trên bo ${board.name} (FQBN: ${board.fqbn}) gặp LỖI khi kiểm tra thực tế qua Serial Monitor.

LỖI PHÁT HIỆN:
${errorSummary}

MÃ NGUỒN HIỆN TẠI (.ino):
\`\`\`cpp
${currentCode}
\`\`\`

THƯ VIỆN HIỆN TẠI: ${JSON.stringify(currentLibraries)}

LOG SERIAL THU ĐƯỢC:
\`\`\`
${serialLogs.slice(-2500) || '(Không nhận được tín hiệu log nào từ Arduino trong 15 giây)'}
\`\`\`

YÊU CẦU:
1. Phân tích nguyên nhân (thiếu Serial.println("[CHECK:OK]"), sai địa chỉ I2C 0x27 vs 0x3F, sai chân cảm biến, delay quá lâu không kịp in trong 15 giây, hoặc vòng lặp bị treo).
2. Trả về bản code Arduino C++ (.ino) ĐÃ SỬA HOÀN CHỈNH đảm bảo in [CHECK:OK] trong vòng 5 giây sau khởi động khi mạch hoạt động ổn, hoặc [CHECK:ERR] kèm nguyên nhân rõ ràng.
3. Giải thích ngắn gọn những gì đã sửa trong trường "explain".`;

  return callGemini(settings, buildSystemInstruction(board), prompt);
}
