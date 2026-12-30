import React, { useEffect, useRef, useState } from 'react';
import {
  Server,
  Hammer,
  HardDriveUpload,
  Usb,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Wrench,
  Loader2,
  RefreshCw,
  Settings,
  Download,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ArrowLeft,
  ArrowRight,
  Cpu,
} from 'lucide-react';
import type { AppSettings, ArduinoBoardConfig, CompileResponse } from '../types';
import {
  checkBackendHealth,
  compileArduinoSketch,
  type BackendHealthResult,
} from '../services/compilerService';
import { base64ToArrayBuffer, flashHexWithAvrgirl } from '../services/avrFlashService';
import { isWebSerialSupported } from '../services/serialService';

interface Step3CompileFlashProps {
  board: ArduinoBoardConfig;
  code: string;
  libraries: string[];
  settings: AppSettings;
  isFixingCompile: boolean;
  fixCompileError: string | null;
  onOpenSettings: () => void;
  onAskAiFixCompile: (errors: string[], rawLog: string) => void;
  onFlashCompleteStartCheck: () => void;
  onBack: () => void;
  onGoStep4: () => void;
}

type Step3Mode = 'compile' | 'hex';

export const Step3CompileFlash: React.FC<Step3CompileFlashProps> = ({
  board,
  code,
  libraries,
  settings,
  isFixingCompile,
  fixCompileError,
  onOpenSettings,
  onAskAiFixCompile,
  onFlashCompleteStartCheck,
  onBack,
  onGoStep4,
}) => {
  const webSerialOk = isWebSerialSupported();
  const [mode, setMode] = useState<Step3Mode>('compile');
  const [showHelp, setShowHelp] = useState(!webSerialOk);

  // Backend health state
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [health, setHealth] = useState<BackendHealthResult | null>(null);

  // Mode 1 compile state
  const [compiling, setCompiling] = useState(false);
  const [compileResult, setCompileResult] = useState<CompileResponse | null>(null);
  const [compileNetworkErr, setCompileNetworkErr] = useState<string | null>(null);
  const [showRawLog, setShowRawLog] = useState(false);

  // Mode 2 local .hex file state
  const [localHexFile, setLocalHexFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Flashing state (avrgirl-arduino)
  const [flashing, setFlashing] = useState(false);
  const [flashProgress, setFlashProgress] = useState(0);
  const [flashMessage, setFlashMessage] = useState('');
  const [flashStatus, setFlashStatus] = useState<'idle' | 'running' | 'success' | 'error'>('idle');
  const [flashError, setFlashError] = useState<string | null>(null);

  const runHealthCheck = async () => {
    setCheckingHealth(true);
    const res = await checkBackendHealth(settings.backendUrl);
    setHealth(res);
    setCheckingHealth(false);
  };

  useEffect(() => {
    void runHealthCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.backendUrl]);

  const handleCompile = async () => {
    setCompiling(true);
    setCompileResult(null);
    setCompileNetworkErr(null);
    setFlashStatus('idle');
    setFlashError(null);

    try {
      const res = await compileArduinoSketch({
        backendUrl: settings.backendUrl,
        code,
        fqbn: board.fqbn,
        libraries,
      });
      setCompileResult(res);
    } catch (err) {
      setCompileNetworkErr(err instanceof Error ? err.message : String(err));
    } finally {
      setCompiling(false);
    }
  };

  const handleDownloadHex = () => {
    if (!compileResult?.hexBase64) return;
    const buf = base64ToArrayBuffer(compileResult.hexBase64);
    const blob = new Blob([buf], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${board.id}-sketch.hex`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasFlashableHex =
    mode === 'compile' ? Boolean(compileResult?.success && compileResult.hexBase64) : Boolean(localHexFile);

  const handleConnectAndFlash = async () => {
    setFlashError(null);
    setFlashStatus('running');
    setFlashing(true);
    setFlashProgress(4);
    setFlashMessage('Đang chuẩn bị dữ liệu .hex...');

    try {
      let hexBuffer: ArrayBuffer;
      if (mode === 'compile') {
        if (!compileResult?.hexBase64) {
          throw new Error('Bạn cần nhấn "Biên dịch code (.ino)" thành công trước khi nạp!');
        }
        hexBuffer = base64ToArrayBuffer(compileResult.hexBase64);
      } else {
        if (!localHexFile) {
          throw new Error('Vui lòng chọn file .hex từ máy tính trước khi nạp!');
        }
        hexBuffer = await localHexFile.arrayBuffer();
      }

      await flashHexWithAvrgirl({
        hexBuffer,
        board,
        onProgress: (pct, msg) => {
          setFlashProgress(pct);
          setFlashMessage(msg);
        },
      });

      setFlashStatus('success');
      setTimeout(() => {
        onFlashCompleteStartCheck();
      }, 700);
    } catch (err) {
      setFlashStatus('error');
      setFlashError(err instanceof Error ? err.message : String(err));
    } finally {
      setFlashing(false);
    }
  };

  return (
    <div className="space-y-6">
      {!webSerialOk && (
        <div className="flex items-start gap-3 rounded-2xl border-2 border-rose-500/70 bg-rose-500/15 p-5 text-rose-100">
          <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-rose-400" />
          <div>
            <h3 className="text-lg font-extrabold text-rose-200">
              Trình duyệt này chưa hỗ trợ Web Serial API!
            </h3>
            <p className="mt-1 text-base leading-relaxed">
              Để nạp file <code className="font-bold">.hex</code> xuống Arduino qua USB, vui lòng mở trang bằng{' '}
              <strong>Google Chrome</strong> hoặc <strong>Microsoft Edge</strong> trên máy tính.
            </p>
          </div>
        </div>
      )}

      {/* Mode Switcher */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400">
              <Cpu className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">1. Biên dịch &amp; Chuẩn bị file .hex</h2>
              <p className="text-base text-slate-400">
                Bo mục tiêu: <strong className="text-teal-300">{board.name}</strong> ({board.fqbn})
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <button
            type="button"
            disabled={compiling || flashing}
            onClick={() => setMode('compile')}
            className={`flex items-start gap-3.5 rounded-xl border-2 p-4 text-left transition ${
              mode === 'compile'
                ? 'border-teal-400 bg-teal-500/15'
                : 'border-slate-800 bg-slate-950/70 hover:border-slate-600'
            }`}
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
              <Hammer className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-base font-extrabold text-white">
                Chế độ 1 — Biên dịch từ code .ino &amp; Nạp
              </div>
              <p className="mt-1 text-sm text-slate-300">
                Gửi code từ Bước 2 tới Backend Docker <code className="text-teal-300">arduino-cli</code> để tạo file{' '}
                <code>.hex</code>, xem % Flash/RAM và nạp trực tiếp.
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={compiling || flashing}
            onClick={() => setMode('hex')}
            className={`flex items-start gap-3.5 rounded-xl border-2 p-4 text-left transition ${
              mode === 'hex'
                ? 'border-teal-400 bg-teal-500/15'
                : 'border-slate-800 bg-slate-950/70 hover:border-slate-600'
            }`}
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
              <HardDriveUpload className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-base font-extrabold text-white">
                Chế độ 2 — Nạp file .hex có sẵn
                <span className="rounded-md bg-sky-500/20 px-2 py-0.5 text-xs font-bold text-sky-200">
                  Không cần Backend
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-300">
                Chọn file <code className="text-sky-300">.hex</code> có sẵn từ máy tính (ví dụ xuất từ Arduino IDE) và
                nạp thẳng qua Web Serial ngay cả khi chưa bật Docker.
              </p>
            </div>
          </button>
        </div>

        {/* MODE 1: Compile via Backend */}
        {mode === 'compile' ? (
          <div className="mt-5 space-y-4 rounded-xl border border-slate-800 bg-slate-950/75 p-5">
            {/* Backend health status bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-3">
              <div className="flex items-center gap-2.5 text-sm">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    checkingHealth
                      ? 'animate-pulse bg-amber-400'
                      : health?.online
                      ? 'bg-emerald-400'
                      : 'bg-rose-500'
                  }`}
                />
                <Server className="h-4 w-4 text-slate-400" />
                <span className="font-semibold text-slate-200">
                  Backend: <code className="text-teal-300">{settings.backendUrl || '(chưa đặt)'}</code>
                </span>
                {health && (
                  <span className={health.online ? 'text-emerald-300' : 'text-rose-300'}>
                    — {health.online ? 'Online' : 'Offline'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={checkingHealth}
                  onClick={() => void runHealthCheck()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checkingHealth ? 'animate-spin' : ''}`} />
                  Kiểm tra lại
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-teal-300 hover:bg-slate-700"
                >
                  <Settings className="h-3.5 w-3.5" />
                  Đổi URL Backend
                </button>
              </div>
            </div>

            {health && !health.online && (
              <p className="text-sm text-amber-200/90">
                {health.message}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-slate-300">
                Thư viện yêu cầu:{' '}
                {libraries.length > 0 ? (
                  <strong className="text-sky-300">{libraries.join(', ')}</strong>
                ) : (
                  <span className="text-slate-400">Chỉ dùng lõi Arduino AVR mặc định</span>
                )}
              </div>
              <button
                type="button"
                disabled={compiling || flashing || !code.trim()}
                onClick={() => void handleCompile()}
                className="inline-flex items-center gap-2.5 rounded-xl bg-teal-400 px-6 py-3.5 text-lg font-extrabold text-slate-950 shadow-lg shadow-teal-500/20 transition hover:bg-teal-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {compiling ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Đang biên dịch bằng arduino-cli...
                  </>
                ) : (
                  <>
                    <Hammer className="h-5 w-5" />
                    Biên dịch code (.ino)
                  </>
                )}
              </button>
            </div>

            {compileNetworkErr && (
              <div className="rounded-xl border border-rose-500/50 bg-rose-500/15 p-4 text-base whitespace-pre-line text-rose-200">
                {compileNetworkErr}
              </div>
            )}

            {/* Compile SUCCESS card with Flash & RAM % */}
            {compileResult?.success && (
              <div className="space-y-3 rounded-xl border border-emerald-500/50 bg-emerald-500/10 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-lg font-extrabold text-emerald-300">
                    <CheckCircle2 className="h-6 w-6" />
                    Biên dịch THÀNH CÔNG! Sẵn sàng nạp file .hex
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadHex}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-1.5 text-sm font-bold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <Download className="h-4 w-4" />
                    Tải file .hex
                  </button>
                </div>

                {compileResult.memoryReport && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {/* Flash bar */}
                    <div className="rounded-xl bg-slate-950/75 p-3.5">
                      <div className="mb-1.5 flex items-center justify-between text-sm font-bold">
                        <span className="text-slate-300">Bộ nhớ chương trình (Flash)</span>
                        <span className="font-mono text-teal-300">
                          {compileResult.memoryReport.flashPercent ?? '—'}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-teal-400"
                          style={{ width: `${Math.min(100, compileResult.memoryReport.flashPercent ?? 0)}%` }}
                        />
                      </div>
                      <div className="mt-1 font-mono text-xs text-slate-400">
                        {compileResult.memoryReport.flashBytes?.toLocaleString() ?? '?'} /{' '}
                        {compileResult.memoryReport.flashMax?.toLocaleString() ?? '?'} bytes
                      </div>
                    </div>

                    {/* RAM bar */}
                    <div className="rounded-xl bg-slate-950/75 p-3.5">
                      <div className="mb-1.5 flex items-center justify-between text-sm font-bold">
                        <span className="text-slate-300">Bộ nhớ động (SRAM)</span>
                        <span
                          className={`font-mono ${
                            (compileResult.memoryReport.ramPercent ?? 0) > 75
                              ? 'text-amber-300'
                              : 'text-sky-300'
                          }`}
                        >
                          {compileResult.memoryReport.ramPercent ?? '—'}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            (compileResult.memoryReport.ramPercent ?? 0) > 75 ? 'bg-amber-400' : 'bg-sky-400'
                          }`}
                          style={{ width: `${Math.min(100, compileResult.memoryReport.ramPercent ?? 0)}%` }}
                        />
                      </div>
                      <div className="mt-1 font-mono text-xs text-slate-400">
                        {compileResult.memoryReport.ramBytes?.toLocaleString() ?? '?'} /{' '}
                        {compileResult.memoryReport.ramMax?.toLocaleString() ?? '?'} bytes
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Compile FAILURE card with "Gửi lỗi biên dịch cho AI sửa" */}
            {compileResult && !compileResult.success && (
              <div className="space-y-3 rounded-xl border-2 border-rose-500/70 bg-rose-950/50 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-lg font-extrabold text-rose-300">
                    <XCircle className="h-6 w-6" />
                    Biên dịch THẤT BẠI
                  </div>
                  <button
                    type="button"
                    disabled={isFixingCompile}
                    onClick={() =>
                      onAskAiFixCompile(compileResult.errors ?? [], compileResult.rawLog ?? '')
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 text-base font-extrabold text-white shadow-lg transition hover:bg-rose-400 disabled:opacity-60"
                  >
                    {isFixingCompile ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" />
                        AI đang sửa lỗi biên dịch...
                      </>
                    ) : (
                      <>
                        <Wrench className="h-5 w-5" />
                        Gửi lỗi biên dịch cho AI sửa
                      </>
                    )}
                  </button>
                </div>

                <div className="rounded-xl border border-rose-500/40 bg-slate-950/85 p-3.5 font-mono text-sm text-rose-200">
                  {(compileResult.errors && compileResult.errors.length > 0
                    ? compileResult.errors
                    : ['Không rõ chi tiết lỗi biên dịch.']
                  ).map((line, i) => (
                    <div key={i} className="break-all">
                      {line}
                    </div>
                  ))}
                </div>

                {compileResult.rawLog && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowRawLog((s) => !s)}
                      className="text-xs font-semibold text-slate-400 hover:text-slate-200"
                    >
                      {showRawLog ? 'Ẩn log đầy đủ' : 'Xem toàn bộ log arduino-cli'}
                    </button>
                    {showRawLog && (
                      <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-black/70 p-3 font-mono text-xs text-slate-300">
                        {compileResult.rawLog}
                      </pre>
                    )}
                  </div>
                )}

                {fixCompileError && (
                  <div className="rounded-lg border border-amber-400/50 bg-amber-500/15 p-3 text-sm text-amber-200">
                    {fixCompileError}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* MODE 2: Local .hex upload */
          <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/75 p-5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".hex,text/plain"
              onChange={(e) => {
                setLocalHexFile(e.target.files?.[0] ?? null);
                setFlashStatus('idle');
                setFlashError(null);
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-slate-900/70 px-4 py-8 text-center transition hover:border-teal-400 hover:bg-slate-900"
            >
              <HardDriveUpload className="mb-2 h-9 w-9 text-teal-400" />
              {localHexFile ? (
                <>
                  <span className="text-lg font-bold text-emerald-300">{localHexFile.name}</span>
                  <span className="mt-1 text-sm text-slate-400">
                    {(localHexFile.size / 1024).toFixed(1)} KB — Nhấn để chọn file .hex khác
                  </span>
                </>
              ) : (
                <>
                  <span className="text-lg font-bold text-white">Nhấn để chọn file .hex từ máy tính</span>
                  <span className="mt-1 text-sm text-slate-400">
                    Hỗ trợ file Intel HEX xuất từ Arduino IDE (Sketch → Export Compiled Binary)
                  </span>
                </>
              )}
            </button>
          </div>
        )}
      </section>

      {/* USB Flashing Section (avrgirl-arduino) */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Usb className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">2. Kết nối cổng COM &amp; Nạp code (avrgirl-arduino)</h2>
              <p className="text-base text-slate-400">
                Nạp qua Web Serial cho <strong className="text-teal-300">{board.name}</strong> ({board.uploadBaud} baud).
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!webSerialOk || flashing || !hasFlashableHex}
            onClick={() => void handleConnectAndFlash()}
            className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-teal-400 to-sky-400 px-7 py-4 text-lg font-extrabold text-slate-950 shadow-lg shadow-teal-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {flashing ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Đang nạp ({flashProgress}%)...
              </>
            ) : (
              <>
                <Usb className="h-5 w-5" />
                Kết nối cổng COM &amp; Nạp code
              </>
            )}
          </button>
        </div>

        {/* Progress Bar */}
        {flashStatus !== 'idle' && (
          <div className="mt-5 space-y-3 rounded-xl border border-slate-800 bg-slate-950 p-5">
            <div className="flex items-center justify-between text-base font-bold">
              <span
                className={
                  flashStatus === 'success'
                    ? 'text-emerald-300'
                    : flashStatus === 'error'
                    ? 'text-rose-300'
                    : 'text-teal-300'
                }
              >
                {flashStatus === 'success'
                  ? 'Nạp file .hex thành công!'
                  : flashStatus === 'error'
                  ? 'Nạp code thất bại'
                  : 'Đang nạp vào Flash Arduino...'}
              </span>
              <span className="font-mono text-lg text-white">{flashProgress}%</span>
            </div>

            <div className="h-4 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  flashStatus === 'success'
                    ? 'bg-emerald-400'
                    : flashStatus === 'error'
                    ? 'bg-rose-500'
                    : 'bg-gradient-to-r from-teal-400 to-sky-400'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, flashProgress))}%` }}
              />
            </div>

            {flashMessage && <p className="text-sm text-slate-300">{flashMessage}</p>}

            {flashStatus === 'success' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-4 text-emerald-100">
                <div className="flex items-center gap-2.5 font-semibold">
                  <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                  Đang chuyển sang Bước 4 để tự động kiểm tra log trong 15 giây...
                </div>
                <button
                  type="button"
                  onClick={onFlashCompleteStartCheck}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-5 py-2 text-sm font-extrabold text-slate-950 hover:bg-emerald-300"
                >
                  Sang Bước 4 ngay
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {flashStatus === 'error' && flashError && (
              <div className="flex items-start gap-3 rounded-xl border border-rose-500/50 bg-rose-500/15 p-4 text-rose-100">
                <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-400" />
                <div className="whitespace-pre-line text-base leading-relaxed">{flashError}</div>
              </div>
            )}
          </div>
        )}

        {/* Troubleshooting Accordion */}
        <div className="mt-4 border-t border-slate-800 pt-4">
          <button
            type="button"
            onClick={() => setShowHelp((h) => !h)}
            className="inline-flex items-center gap-2 text-base font-semibold text-teal-300 hover:text-teal-200"
          >
            <HelpCircle className="h-5 w-5" />
            Lỗi không nhận cổng COM / lỗi nạp Arduino Nano? Xem hướng dẫn
            {showHelp ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showHelp && (
            <div className="mt-3 grid gap-3 rounded-xl border border-slate-800 bg-slate-950/80 p-4 text-sm leading-relaxed text-slate-300 md:grid-cols-3">
              <div>
                <div className="mb-1 font-bold text-white">1. Driver CH340 &amp; Cáp USB</div>
                Bo Uno/Nano/Mega mạch giá rẻ dùng chip nạp <strong>CH340</strong>. Cần cài driver CH340 và dùng cáp
                USB truyền dữ liệu tốt.
                <div className="mt-1.5">
                  <a
                    href="https://www.wch-ic.com/downloads/CH341SER_EXE.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1 text-xs font-semibold text-teal-300 hover:bg-slate-700"
                  >
                    Tải Driver CH340 <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
              <div>
                <div className="mb-1 font-bold text-white">2. Arduino Nano New vs Old Bootloader</div>
                Nếu nạp Arduino Nano bị lỗi sync/timeout: hãy quay lại Bước 1 chuyển giữa{' '}
                <strong>Nano (New Bootloader — 115200)</strong> và <strong>Nano (Old Bootloader — 57600)</strong>.
              </div>
              <div>
                <div className="mb-1 font-bold text-white">3. Rút dây khỏi D0/D1 &amp; Đóng IDE</div>
                Không gắn cảm biến vào <strong>D0 (RX) / D1 (TX)</strong> khi đang nạp, và đóng{' '}
                <strong>Arduino IDE</strong> để không bị chiếm cổng COM.
              </div>
            </div>
          )}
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
          Quay lại Bước 2
        </button>
        <button
          type="button"
          onClick={onGoStep4}
          className="inline-flex items-center gap-2 rounded-xl border border-teal-500/50 bg-teal-500/15 px-6 py-3.5 text-base font-bold text-teal-200 transition hover:bg-teal-500/25"
        >
          Mở Bước 4: Serial Monitor &amp; Tự kiểm tra
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
};
