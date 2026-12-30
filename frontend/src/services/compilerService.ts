import type { CompileResponse } from '../types';

export interface BackendHealthResult {
  online: boolean;
  arduinoCliVersion?: string;
  message: string;
}

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export async function checkBackendHealth(backendUrl: string): Promise<BackendHealthResult> {
  const base = normalizeBaseUrl(backendUrl);
  if (!base) {
    return {
      online: false,
      message: 'Chưa cấu hình Backend Compile URL.',
    };
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${base}/api/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      arduinoCliVersion?: string;
    };

    if (res.ok && data.ok) {
      return {
        online: true,
        arduinoCliVersion: data.arduinoCliVersion,
        message: `Backend sẵn sàng (${data.arduinoCliVersion ?? 'arduino-cli AVR'})`,
      };
    }

    return {
      online: false,
      message: data.arduinoCliVersion || `Backend phản hồi HTTP ${res.status}`,
    };
  } catch {
    return {
      online: false,
      message: `Không kết nối được tới ${base}. Hãy kiểm tra Docker backend đã bật chưa (hoặc dùng Chế độ 2 nạp file .hex có sẵn).`,
    };
  }
}

export async function compileArduinoSketch(params: {
  backendUrl: string;
  code: string;
  fqbn: string;
  libraries: string[];
}): Promise<CompileResponse> {
  const base = normalizeBaseUrl(params.backendUrl);
  if (!base) {
    throw new Error(
      'Chưa cấu hình Backend Compile URL trong phần Cài đặt (ví dụ: http://localhost:3001).'
    );
  }

  let res: Response;
  try {
    res = await fetch(`${base}/api/compile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: params.code,
        fqbn: params.fqbn,
        libraries: params.libraries,
      }),
    });
  } catch {
    throw new Error(
      `Không thể kết nối tới Backend biên dịch tại ${base}.\n` +
        '• Hãy chắc chắn container Docker backend đang chạy (docker compose up -d).\n' +
        '• Nếu chưa bật backend, bạn vẫn có thể dùng "Chế độ 2 — Nạp file .hex có sẵn" ở bên cạnh!'
    );
  }

  const data = (await res.json().catch(() => null)) as CompileResponse | null;
  if (!data) {
    throw new Error(`Backend trả về dữ liệu không hợp lệ (HTTP ${res.status}).`);
  }
  return data;
}
