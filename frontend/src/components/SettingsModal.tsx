import React, { useState } from 'react';
import {
  X,
  KeyRound,
  Cloud,
  Server,
  Eye,
  EyeOff,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import type { AppSettings } from '../types';
import { GEMINI_MODELS } from '../services/geminiService';
import { checkBackendHealth, type BackendHealthResult } from '../services/compilerService';

interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  onSave: (next: AppSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [testingBackend, setTestingBackend] = useState(false);
  const [healthResult, setHealthResult] = useState<BackendHealthResult | null>(null);

  if (!isOpen) return null;

  const handleTestBackend = async () => {
    setTestingBackend(true);
    setHealthResult(null);
    const res = await checkBackendHealth(draft.backendUrl);
    setHealthResult(res);
    setTestingBackend(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...draft,
      apiKey: draft.apiKey.trim(),
      workerUrl: draft.workerUrl.trim(),
      backendUrl: draft.backendUrl.trim().replace(/\/+$/, ''),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="arduino-settings-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 id="arduino-settings-title" className="text-xl font-bold text-white">
                Cài đặt Gemini AI &amp; Backend Biên dịch
              </h2>
              <p className="text-sm text-slate-400">
                Toàn bộ thông số chỉ lưu cục bộ trong trình duyệt (localStorage), không hardcode key.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6">
          {/* Section 1: Gemini AI */}
          <div className="space-y-4">
            <h3 className="text-base font-extrabold tracking-wide text-teal-300 uppercase">
              1. Kết nối Gemini AI
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, aiMode: 'apikey' }))}
                className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-base font-semibold transition ${
                  draft.aiMode === 'apikey'
                    ? 'border-teal-400 bg-teal-500/15 text-teal-200'
                    : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:border-slate-600'
                }`}
              >
                <KeyRound className="h-5 w-5" />
                Gemini API Key
              </button>
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, aiMode: 'worker' }))}
                className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-base font-semibold transition ${
                  draft.aiMode === 'worker'
                    ? 'border-teal-400 bg-teal-500/15 text-teal-200'
                    : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:border-slate-600'
                }`}
              >
                <Cloud className="h-5 w-5" />
                Cloudflare Worker Proxy
              </button>
            </div>

            {draft.aiMode === 'apikey' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-base font-semibold text-slate-200" htmlFor="arduino-gemini-key">
                    Gemini API Key
                  </label>
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-medium text-teal-400 hover:text-teal-300"
                  >
                    Lấy key miễn phí tại AI Studio
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
                <div className="relative">
                  <input
                    id="arduino-gemini-key"
                    type={showKey ? 'text' : 'password'}
                    value={draft.apiKey}
                    onChange={(e) => setDraft((d) => ({ ...d, apiKey: e.target.value }))}
                    placeholder="AIzaSy..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 pr-12 text-base text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-white"
                    aria-label={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
                  >
                    {showKey ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
                <p className="flex items-center gap-1.5 text-sm text-slate-400">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Key chỉ lưu ở localStorage trình duyệt và gọi trực tiếp Google Gemini API.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-base font-semibold text-slate-200" htmlFor="arduino-worker-url">
                  URL Cloudflare Worker Proxy
                </label>
                <input
                  id="arduino-worker-url"
                  type="url"
                  value={draft.workerUrl}
                  onChange={(e) => setDraft((d) => ({ ...d, workerUrl: e.target.value }))}
                  placeholder="https://arduino-gemini-proxy.your-subdomain.workers.dev"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
                />
                <p className="text-sm text-slate-400">
                  Dùng mẫu <code className="rounded bg-slate-800 px-1.5 py-0.5 text-teal-300">worker/worker.js</code> để giấu Gemini API Key trên Cloudflare Workers Free.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-base font-semibold text-slate-200" htmlFor="arduino-model-select">
                Model Gemini
              </label>
              <select
                id="arduino-model-select"
                value={draft.model}
                onChange={(e) => setDraft((d) => ({ ...d, model: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base text-white focus:border-teal-400 focus:outline-none"
              >
                {GEMINI_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Section 2: Backend Compile URL */}
          <div className="space-y-3 border-t border-slate-800 pt-5">
            <h3 className="flex items-center gap-2 text-base font-extrabold tracking-wide text-sky-300 uppercase">
              <Server className="h-4 w-4" />
              2. Backend Biên dịch Arduino (Docker arduino-cli)
            </h3>

            <div className="space-y-2">
              <label className="text-base font-semibold text-slate-200" htmlFor="backend-compile-url">
                Backend Compile URL
              </label>
              <div className="flex flex-wrap gap-2.5">
                <input
                  id="backend-compile-url"
                  type="url"
                  value={draft.backendUrl}
                  onChange={(e) => setDraft((d) => ({ ...d, backendUrl: e.target.value }))}
                  placeholder="http://localhost:3001 hoặc https://compiler.domain.com"
                  className="min-w-[240px] flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={testingBackend || !draft.backendUrl.trim()}
                  onClick={() => void handleTestBackend()}
                  className="inline-flex items-center gap-2 rounded-xl border border-sky-500/50 bg-sky-500/15 px-4 py-3 text-sm font-bold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-50"
                >
                  {testingBackend ? <Loader2 className="h-4 w-4 animate-spin" /> : <Server className="h-4 w-4" />}
                  Kiểm tra /api/health
                </button>
              </div>
              <p className="text-sm text-slate-400">
                Chạy thư mục <code className="rounded bg-slate-800 px-1.5 py-0.5 text-sky-300">/backend</code> bằng Docker trên máy cá nhân (<code className="text-slate-300">http://localhost:3001</code>) hoặc VPS. Nếu chưa bật backend, bạn vẫn có thể nạp file <code className="text-slate-300">.hex</code> có sẵn ở Bước 3!
              </p>

              {healthResult && (
                <div
                  className={`flex items-center gap-2 rounded-xl border p-3 text-sm font-semibold ${
                    healthResult.online
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                      : 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                  }`}
                >
                  {healthResult.online ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="h-5 w-5 shrink-0 text-rose-400" />
                  )}
                  <span>{healthResult.message}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-5 py-2.5 text-base font-medium text-slate-300 transition hover:bg-slate-800"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-teal-400 px-6 py-2.5 text-base font-extrabold text-slate-950 transition hover:bg-teal-300"
            >
              <CheckCircle2 className="h-5 w-5" />
              Lưu cấu hình
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
