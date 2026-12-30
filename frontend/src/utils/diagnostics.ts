import type { SerialLogEntry, WiringItem } from '../types';

/**
 * Extracts Serial.begin(baud) from Arduino C++ code so Serial Monitor defaults to the exact baud rate.
 */
export function detectBaudRateFromCode(code: string): 9600 | 115200 {
  const match = code.match(/Serial\.begin\s*\(\s*(\d+)\s*\)/i);
  if (match) {
    const val = Number(match[1]);
    if (val === 115200) return 115200;
  }
  return 9600;
}

/**
 * Detects if a wiring row accidentally uses D0 (RX) or D1 (TX) which conflict with USB Serial / flashing.
 */
export function hasUartPinConflict(item: WiringItem): boolean {
  const pin = item.pin_arduino.toUpperCase();
  return /\b(D0|D1|RX0?|TX0?)\b/.test(pin);
}

export function classifySerialLine(line: string, expectedLog: string): SerialLogEntry['kind'] {
  const trimmed = line.trim();
  if (
    trimmed.includes('[CHECK:ERR]') ||
    /\b(ERROR|FAIL|FAILED|NOT FOUND)\b/i.test(trimmed)
  ) {
    return 'error';
  }
  if (
    trimmed.includes('[CHECK:OK]') ||
    (expectedLog.trim() && trimmed.includes(expectedLog.trim()))
  ) {
    return 'ok';
  }
  return 'info';
}

export interface LogEvaluation {
  status: 'scanning' | 'success' | 'failed';
  okLines: string[];
  errorLines: string[];
  sensorLines: string[];
  failureReason: string;
}

export function evaluateSerialLogs(
  logs: SerialLogEntry[],
  expectedLog: string,
  scanFinished: boolean
): LogEvaluation {
  const deviceLogs = logs.filter((l) => l.kind !== 'system' && l.kind !== 'tx');
  const normalizedExpected = expectedLog.trim() || '[CHECK:OK]';

  const okLines: string[] = [];
  const errorLines: string[] = [];
  const sensorLines: string[] = [];

  for (const entry of deviceLogs) {
    const text = entry.text.trim();
    if (!text) continue;

    if (text.includes('[CHECK:ERR]')) {
      errorLines.push(text);
    }
    if (text.includes('[CHECK:OK]') || text.includes(normalizedExpected)) {
      okLines.push(text);
    }

    if (
      !text.includes('[CHECK:ERR]') &&
      (text.includes('=') ||
        text.includes(':') ||
        text.includes('°C') ||
        text.includes('cm') ||
        text.includes('%') ||
        text.includes('[CHECK:OK]'))
    ) {
      sensorLines.push(text);
    }
  }

  if (errorLines.length > 0 && okLines.length === 0) {
    return {
      status: 'failed',
      okLines,
      errorLines,
      sensorLines: sensorLines.slice(-6),
      failureReason: errorLines[errorLines.length - 1],
    };
  }

  if (okLines.length > 0) {
    return {
      status: 'success',
      okLines,
      errorLines,
      sensorLines: sensorLines.slice(-6),
      failureReason: '',
    };
  }

  if (scanFinished) {
    const reason =
      deviceLogs.length === 0
        ? 'Hết 15 giây nhưng không nhận được phản hồi Serial nào từ Arduino (hãy kiểm tra lại tốc độ Baud 9600/115200, cáp USB hoặc bấm nút Reset trên bo).'
        : `Hết 15 giây nhưng không tìm thấy thẻ xác nhận "${normalizedExpected}" hoặc "[CHECK:OK]" trong log Serial.`;
    return {
      status: 'failed',
      okLines,
      errorLines: errorLines.length > 0 ? errorLines : [reason],
      sensorLines: sensorLines.slice(-6),
      failureReason: reason,
    };
  }

  return {
    status: 'scanning',
    okLines,
    errorLines,
    sensorLines: sensorLines.slice(-6),
    failureReason: '',
  };
}
