import React, { useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  Cable,
  AlertTriangle,
  Copy,
  Check,
  Download,
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Terminal,
  Sparkles,
  Package,
} from 'lucide-react';
import type { AiArduinoResult, ArduinoBoardConfig } from '../types';
import { hasUartPinConflict } from '../utils/diagnostics';

interface Step2ReviewProps {
  board: ArduinoBoardConfig;
  result: AiArduinoResult;
  code: string;
  onChangeCode: (nextCode: string) => void;
  wasAutoFixed: boolean;
  fixOriginLabel: string;
  onBack: () => void;
  onNext: () => void;
}

export const Step2Review: React.FC<Step2ReviewProps> = ({
  board,
  result,
  code,
  onChangeCode,
  wasAutoFixed,
  fixOriginLabel,
  onBack,
  onNext,
}) => {
  const [copied, setCopied] = useState(false);

  const uartConflicts = result.wiring.filter((w) => hasUartPinConflict(w));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadIno = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sketch.ino';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {wasAutoFixed && (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-400/50 bg-emerald-500/15 p-5 text-emerald-100">
          <Sparkles className="mt-0.5 h-6 w-6 shrink-0 text-emerald-300" />
          <div>
            <div className="text-lg font-bold text-emerald-200">{fixOriginLabel}</div>
            <p className="mt-1 text-base text-emerald-100/90">
              Hãy kiểm tra lại mã nguồn và sơ đồ nối dây bên dưới, sau đó chuyển sang Bước 3 để biên dịch &amp; nạp lại.
            </p>
          </div>
        </div>
      )}

      {/* Wiring Table */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400">
              <Cable className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Sơ đồ nối dây cho {board.name}</h2>
              <p className="text-base text-slate-400">
                Logic {board.logicVoltage} • I2C: <strong className="text-sky-300">{board.i2c}</strong> • LED tích hợp: D{board.led}
              </p>
            </div>
          </div>

          {result.libraries.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-400">
                <Package className="h-4 w-4 text-sky-400" />
                Thư viện tự cài:
              </span>
              {result.libraries.map((lib) => (
                <span
                  key={lib}
                  className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-bold text-sky-200"
                >
                  {lib}
                </span>
              ))}
            </div>
          )}
        </div>

        {uartConflicts.length > 0 && (
          <div className="mb-4 flex items-start gap-3 rounded-xl border-2 border-amber-500/70 bg-amber-500/15 p-4 text-amber-100">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" />
            <div>
              <div className="text-base font-extrabold text-amber-300">
                CẢNH BÁO XUNG ĐỘT CHÂN D0 (RX) / D1 (TX)!
              </div>
              <p className="mt-1 text-base">
                Phát hiện linh kiện nối vào D0/D1 ({uartConflicts.map((c) => c.device).join(', ')}). Hãy rút dây khỏi
                D0/D1 khi nạp code hoặc đổi sang chân Digital khác (D2–D12) để tránh lỗi nạp USB và nhiễu Serial Monitor!
              </p>
            </div>
          </div>
        )}

        {result.wiring.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-left text-base">
              <thead className="bg-slate-950/90 text-sm tracking-wide text-slate-400 uppercase">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">Linh kiện / Chân</th>
                  <th className="px-4 py-3.5 font-semibold">Chân trên Arduino</th>
                  <th className="px-4 py-3.5 font-semibold">Ghi chú đấu nối</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 bg-slate-900/50">
                {result.wiring.map((row, idx) => {
                  const isUart = hasUartPinConflict(row);
                  return (
                    <tr key={idx} className={isUart ? 'bg-amber-500/10' : 'hover:bg-slate-800/40'}>
                      <td className="px-4 py-3.5 font-semibold text-white">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{row.device}</span>
                          {isUart && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/25 px-2 py-0.5 text-xs font-bold text-amber-300">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Tránh D0/D1
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-block rounded-lg border border-teal-500/40 bg-teal-500/15 px-3 py-1 font-mono text-base font-bold text-teal-200">
                          {row.pin_arduino}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-300">{row.note || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-base text-slate-400">
            Không có dây nối ngoài (dùng LED tích hợp sẵn D{board.led} trên {board.shortName}).
          </div>
        )}
      </section>

      {/* AI Explanation */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <BookOpen className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-white">Giải thích nguyên lý từ AI</h2>
          </div>
          <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-mono text-sm text-emerald-300">
            <Terminal className="h-4 w-4" />
            Log kỳ vọng: <strong>{result.expected_log}</strong>
          </div>
        </div>
        <p className="whitespace-pre-line text-base leading-relaxed text-slate-200">{result.explain}</p>
      </section>

      {/* Monaco Editor (.ino C++) */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/80 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="h-3 w-3 rounded-full bg-teal-400" />
            <span className="font-mono text-base font-bold text-white">sketch.ino</span>
            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-300">
              Arduino C++ (AVR) • Sửa trực tiếp
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-teal-400/60 hover:bg-slate-700"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Đã sao chép!' : 'Copy code'}
            </button>
            <button
              type="button"
              onClick={handleDownloadIno}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-700"
            >
              <Download className="h-4 w-4" />
              Tải sketch.ino
            </button>
          </div>
        </div>

        <div className="h-[440px] w-full bg-[#1e1e1e]">
          <Editor
            height="100%"
            defaultLanguage="cpp"
            theme="vs-dark"
            value={code}
            onChange={(val) => onChangeCode(val ?? '')}
            options={{
              fontSize: 15,
              lineHeight: 24,
              minimap: { enabled: false },
              wordWrap: 'on',
              scrollBeyondLastLine: false,
              automaticLayout: true,
              padding: { top: 14, bottom: 14 },
              tabSize: 2,
            }}
          />
        </div>
      </section>

      {/* Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-6 py-3.5 text-base font-semibold text-slate-200 transition hover:bg-slate-800"
        >
          <ArrowLeft className="h-5 w-5" />
          Quay lại Bước 1
        </button>
        <button
          type="button"
          onClick={onNext}
          className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-teal-400 to-sky-400 px-8 py-3.5 text-lg font-extrabold text-slate-950 shadow-lg shadow-teal-500/20 transition hover:brightness-110"
        >
          Tiếp tục Bước 3: Biên dịch &amp; Nạp USB
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
};
