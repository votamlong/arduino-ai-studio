import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Wrench,
  Trash2,
  RotateCcw,
  Send,
  Timer,
  Terminal,
  Loader2,
  ArrowLeft,
  Usb,
  RefreshCw,
} from 'lucide-react';
import type { ArduinoBoardConfig, SerialLogEntry } from '../types';
import { evaluateSerialLogs } from '../utils/diagnostics';

interface Step4MonitorProps {
  board: ArduinoBoardConfig;
  expectedLog: string;
  baudRate: 9600 | 115200;
  onChangeBaudRate: (baud: 9600 | 115200) => Promise<void>;
  logs: SerialLogEntry[];
  isConnected: boolean;
  scanRemainingSec: number;
  scanFinished: boolean;
  isFixing: boolean;
  fixError: string | null;
  onClearLogs: () => void;
  onRestartScan: () => void;
  onConnectPort: () => Promise<void>;
  onSendCommand: (cmd: string) => Promise<void>;
  onResetBoard: () => Promise<void>;
  onAskAiToFix: (errorSummary: string) => void;
  onBackToStep3: () => void;
}

export const Step4Monitor: React.FC<Step4MonitorProps> = ({
  board,
  expectedLog,
  baudRate,
  onChangeBaudRate,
  logs,
  isConnected,
  scanRemainingSec,
  scanFinished,
  isFixing,
  fixError,
  onClearLogs,
  onRestartScan,
  onConnectPort,
  onSendCommand,
  onResetBoard,
  onAskAiToFix,
  onBackToStep3,
}) => {
  const [commandInput, setCommandInput] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const logContainerRef = useRef<HTMLDivElement>(null);

  const evaluation = useMemo(
    () => evaluateSerialLogs(logs, expectedLog, scanFinished),
    [logs, expectedLog, scanFinished]
  );

  useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const handleSendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commandInput.trim();
    if (!trimmed) return;
    setCommandInput('');
    try {
      await onSendCommand(trimmed);
    } catch {
      // logged
    }
  };

  return (
    <div className="space-y-6">
      {/* AUTO EVALUATION CARD */}
      {evaluation.status === 'scanning' && (
        <section className="rounded-2xl border-2 border-teal-500/60 bg-teal-950/40 p-6 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-teal-500/20 text-teal-300">
                <Timer className="h-8 w-8 animate-pulse" />
              </div>
              <div>
                <h2 className="text-2xl font-extrabold text-white">
                  Đang tự động quét log từ {board.shortName}...
                </h2>
                <p className="mt-1 text-base text-teal-200">
                  Chờ <code className="rounded bg-slate-900 px-2 py-0.5 font-bold">{expectedLog}</code> hoặc{' '}
                  <code className="rounded bg-slate-900 px-2 py-0.5 font-bold">[CHECK:OK]</code> ở tốc độ{' '}
                  <strong>{baudRate} baud</strong> — còn <strong className="text-xl text-white">{scanRemainingSec}s</strong>
                </p>
              </div>
            </div>

            {!isConnected && (
              <button
                type="button"
                onClick={() => void onConnectPort()}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-400 px-5 py-3 text-base font-extrabold text-slate-950 hover:bg-teal-300"
              >
                <Usb className="h-5 w-5" />
                Kết nối cổng Serial
              </button>
            )}
          </div>

          <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-teal-400 transition-all duration-500"
              style={{ width: `${Math.max(0, Math.min(100, ((15 - scanRemainingSec) / 15) * 100))}%` }}
            />
          </div>
        </section>
      )}

      {evaluation.status === 'success' && (
        <section className="rounded-2xl border-2 border-emerald-400 bg-emerald-950/60 p-6 shadow-2xl shadow-emerald-500/15">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-400 text-slate-950">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <div>
                <div className="text-sm font-extrabold tracking-wider text-emerald-300 uppercase">
                  Tự động kiểm tra đạt yêu cầu
                </div>
                <h2 className="text-3xl font-black text-white">THÀNH CÔNG</h2>
                <p className="mt-1 text-base text-emerald-100">
                  Bo <strong>{board.name}</strong> đã chạy ổn định và gửi tín hiệu xác nhận!
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onRestartScan}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-2.5 text-sm font-bold text-emerald-200 hover:bg-emerald-500/25"
            >
              <RefreshCw className="h-4 w-4" />
              Quét lại 15s
            </button>
          </div>

          {evaluation.sensorLines.length > 0 && (
            <div className="mt-4 rounded-xl border border-emerald-500/40 bg-slate-950/80 p-4">
              <div className="mb-2 text-sm font-bold tracking-wide text-emerald-300 uppercase">
                Dữ liệu cảm biến / Trạng thái đọc được
              </div>
              <div className="space-y-1 font-mono text-base text-emerald-100">
                {evaluation.sensorLines.map((line, i) => (
                  <div key={i} className="break-all">
                    {line}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {evaluation.status === 'failed' && (
        <section className="rounded-2xl border-2 border-rose-500 bg-rose-950/60 p-6 shadow-2xl shadow-rose-500/15">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-rose-500 text-white">
                <XCircle className="h-9 w-9" />
              </div>
              <div>
                <div className="text-sm font-extrabold tracking-wider text-rose-300 uppercase">
                  Phát hiện [CHECK:ERR] hoặc quá 15 giây không có phản hồi
                </div>
                <h2 className="text-3xl font-black text-white">THẤT BẠI</h2>
                <p className="mt-1 text-base text-rose-100">
                  Bạn có thể kiểm tra tốc độ Baud (9600/115200) hoặc gửi ngay log lỗi cho AI tự sửa code.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isFixing}
              onClick={() => onAskAiToFix(evaluation.errorLines.join('\n') || evaluation.failureReason)}
              className="inline-flex items-center gap-2.5 rounded-xl bg-rose-500 px-6 py-3.5 text-lg font-extrabold text-white shadow-lg shadow-rose-500/25 transition hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isFixing ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  AI đang sửa lỗi...
                </>
              ) : (
                <>
                  <Wrench className="h-5 w-5" />
                  Gửi lỗi cho AI sửa
                </>
              )}
            </button>
          </div>

          <div className="mt-4 rounded-xl border border-rose-500/50 bg-slate-950/85 p-4">
            <div className="mb-1.5 text-sm font-bold tracking-wide text-rose-300 uppercase">
              Log trích xuất
            </div>
            <pre className="whitespace-pre-wrap break-all font-mono text-sm leading-relaxed text-rose-200">
              {evaluation.errorLines.length > 0 ? evaluation.errorLines.join('\n') : evaluation.failureReason}
            </pre>
          </div>

          {fixError && (
            <div className="mt-3 rounded-xl border border-amber-400/50 bg-amber-500/15 p-3.5 text-sm text-amber-200">
              <strong>Không thể gọi AI sửa lỗi:</strong> {fixError}
            </div>
          )}
        </section>
      )}

      {/* REAL-TIME SERIAL MONITOR */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/90 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <Terminal className="h-5 w-5 text-teal-400" />
            <span className="text-lg font-bold text-white">Serial Monitor thời gian thực</span>

            {/* Baud rate toggle 9600 / 115200 */}
            <div className="inline-flex overflow-hidden rounded-lg border border-slate-700 bg-slate-900 text-xs font-bold">
              {([9600, 115200] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => void onChangeBaudRate(b)}
                  className={`px-3 py-1.5 font-mono transition ${
                    baudRate === b
                      ? 'bg-teal-400 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {b} baud
                </button>
              ))}
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-xs font-bold ${
                isConnected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-slate-500'}`} />
              {isConnected ? 'Đang lắng nghe' : 'Chưa kết nối'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="mr-1 flex cursor-pointer items-center gap-1.5 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="h-4 w-4 accent-teal-400"
              />
              Tự cuộn
            </label>

            <button
              type="button"
              disabled={!isConnected}
              onClick={() => void onResetBoard()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-200 transition hover:border-teal-400/60 hover:text-teal-200 disabled:opacity-40"
              title="Reset bo Arduino qua tín hiệu DTR để chạy lại setup() và quét 15s"
            >
              <RotateCcw className="h-4 w-4" />
              Reset bo
            </button>

            <button
              type="button"
              onClick={onRestartScan}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-200 transition hover:border-teal-400/60 hover:text-teal-200"
            >
              <Timer className="h-4 w-4" />
              Quét lại 15s
            </button>

            <button
              type="button"
              onClick={onClearLogs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-200 transition hover:border-rose-500/60 hover:text-rose-200"
            >
              <Trash2 className="h-4 w-4" />
              Xóa log
            </button>
          </div>
        </div>

        {/* Log area */}
        <div
          ref={logContainerRef}
          className="h-[360px] overflow-y-auto bg-[#070b14] p-4 font-mono text-sm leading-relaxed sm:text-base"
        >
          {logs.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-slate-500">
              <Terminal className="mb-2 h-9 w-9 opacity-50" />
              <p>Chưa có dữ liệu Serial.</p>
              <p className="mt-1 text-sm">
                {isConnected
                  ? 'Nhấn "Reset bo" hoặc nút Reset vật lý trên Arduino để xem lại dữ liệu từ setup().'
                  : 'Nhấn "Kết nối cổng Serial" để xem dữ liệu từ bo Arduino.'}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {logs.map((entry) => {
                const colorClass =
                  entry.kind === 'ok'
                    ? 'text-emerald-300 font-bold bg-emerald-500/10 rounded px-1.5 py-0.5'
                    : entry.kind === 'error'
                    ? 'text-rose-300 bg-rose-500/15 rounded px-1.5 py-0.5'
                    : entry.kind === 'tx'
                    ? 'text-teal-300'
                    : entry.kind === 'system'
                    ? 'text-slate-400 italic'
                    : 'text-slate-200';
                return (
                  <div key={entry.id} className={`flex gap-3 break-all ${colorClass}`}>
                    <span className="shrink-0 select-none text-xs text-slate-500">{entry.timestamp}</span>
                    <span className="whitespace-pre-wrap">{entry.text}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Manual Command Input */}
        <form
          onSubmit={handleSendSubmit}
          className="flex flex-wrap items-center gap-2 border-t border-slate-800 bg-slate-950 p-3.5"
        >
          <input
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            disabled={!isConnected}
            placeholder={
              isConnected
                ? 'Nhập lệnh gửi tới Arduino qua Serial rồi nhấn Enter...'
                : 'Kết nối cổng Serial để gửi lệnh thủ công...'
            }
            className="min-w-[220px] flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 font-mono text-base text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!isConnected || !commandInput.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-400 px-5 py-2.5 text-base font-extrabold text-slate-950 transition hover:bg-teal-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
            Gửi lệnh
          </button>
        </form>
      </section>

      {/* Bottom actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToStep3}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-6 py-3.5 text-base font-semibold text-slate-200 transition hover:bg-slate-800"
        >
          <ArrowLeft className="h-5 w-5" />
          Quay lại Bước 3 (Biên dịch / Nạp lại)
        </button>
        {!isConnected && (
          <button
            type="button"
            onClick={() => void onConnectPort()}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-400 px-6 py-3.5 text-base font-extrabold text-slate-950 hover:bg-teal-300"
          >
            <Usb className="h-5 w-5" />
            Kết nối cổng Serial
          </button>
        )}
      </div>
    </div>
  );
};
