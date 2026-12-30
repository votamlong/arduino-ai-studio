import React from 'react';
import {
  Cpu,
  AlertTriangle,
  Zap,
  Lightbulb,
  Sparkles,
  Loader2,
  Settings,
  Info,
  Wand2,
  Cable,
  Sliders,
} from 'lucide-react';
import type { AppSettings, ArduinoBoardConfig, QuickComponent } from '../types';
import { PROMPT_EXAMPLES, QUICK_COMPONENTS } from '../config/components';

interface Step1IntentProps {
  boards: ArduinoBoardConfig[];
  selectedBoard: ArduinoBoardConfig;
  onSelectBoard: (board: ArduinoBoardConfig) => void;
  selectedComponentIds: string[];
  onToggleComponent: (id: string) => void;
  onApplyExample: (components: string[], prompt: string) => void;
  description: string;
  onChangeDescription: (val: string) => void;
  isGenerating: boolean;
  errorMsg: string | null;
  settings: AppSettings;
  onOpenSettings: () => void;
  onGenerate: () => void;
}

export const Step1Intent: React.FC<Step1IntentProps> = ({
  boards,
  selectedBoard,
  onSelectBoard,
  selectedComponentIds,
  onToggleComponent,
  onApplyExample,
  description,
  onChangeDescription,
  isGenerating,
  errorMsg,
  settings,
  onOpenSettings,
  onGenerate,
}) => {
  const hasApiConfigured =
    settings.aiMode === 'apikey' ? settings.apiKey.trim().length > 0 : settings.workerUrl.trim().length > 0;

  return (
    <div className="space-y-6">
      {/* Board Selection Card */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400">
              <Cpu className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">1. Chọn đúng dòng bo Arduino (AVR)</h2>
              <p className="text-base text-slate-400">
                Chỉ dành cho hệ sinh thái Arduino AVR — tự động thiết lập FQBN, chân I2C và chuẩn nạp Bootloader.
              </p>
            </div>
          </div>
          <span className="rounded-full border border-teal-500/40 bg-teal-500/10 px-4 py-1.5 font-mono text-sm font-bold text-teal-300">
            {selectedBoard.fqbn}
          </span>
        </div>

        <label htmlFor="arduino-board-select" className="sr-only">
          Chọn dòng bo Arduino AVR
        </label>
        <select
          id="arduino-board-select"
          value={selectedBoard.id}
          onChange={(e) => {
            const found = boards.find((b) => b.id === e.target.value);
            if (found) onSelectBoard(found);
          }}
          className="w-full rounded-xl border-2 border-slate-700 bg-slate-950 px-4 py-3.5 text-lg font-semibold text-white transition focus:border-teal-400 focus:outline-none"
        >
          {boards.map((board) => (
            <option key={board.id} value={board.id}>
              {board.name} — {board.fqbn} (Nạp {board.uploadBaud} baud)
            </option>
          ))}
        </select>

        {/* Board Specs Grid: 5V Logic, I2C, LED, Digital/Analog/PWM + D0/D1 Warning */}
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-teal-500/40 bg-teal-500/10 p-4">
            <div className="mb-3 flex items-center gap-2 text-base font-bold text-teal-300">
              <Zap className="h-5 w-5 shrink-0" />
              Thông số phần cứng {selectedBoard.shortName} (Logic {selectedBoard.logicVoltage})
            </div>
            <div className="grid gap-2 text-sm text-slate-200 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-950/70 p-2.5">
                <div className="text-xs text-slate-400">Điện áp logic &amp; MCU</div>
                <div className="font-bold text-teal-200">
                  {selectedBoard.logicVoltage} • {selectedBoard.mcu}
                </div>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-2.5">
                <div className="flex items-center gap-1 text-xs text-slate-400">
                  <Lightbulb className="h-3.5 w-3.5 text-yellow-300" />
                  LED tích hợp
                </div>
                <div className="font-bold text-yellow-200">Chân D{selectedBoard.led} (LED_BUILTIN)</div>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-2.5">
                <div className="flex items-center gap-1 text-xs text-slate-400">
                  <Cable className="h-3.5 w-3.5 text-sky-400" />
                  Chân I2C (LCD/Cảm biến)
                </div>
                <div className="font-bold text-sky-200">{selectedBoard.i2c}</div>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-2.5">
                <div className="text-xs text-slate-400">Bộ nhớ Flash / SRAM</div>
                <div className="font-bold text-white">{selectedBoard.flashMemory}</div>
              </div>
            </div>
            <div className="mt-2.5 rounded-lg bg-slate-950/70 p-2.5 text-sm text-slate-300">
              <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                <Sliders className="h-4 w-4 text-teal-400" />
                Chân I/O:
              </div>
              <div className="mt-1 space-y-0.5 text-xs sm:text-sm">
                <div>• Digital: {selectedBoard.digitalPins}</div>
                <div>• Analog: {selectedBoard.analogPins}</div>
                <div>• PWM (~): {selectedBoard.pwmPins}</div>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-500/50 bg-amber-500/10 p-4">
            <div>
              <div className="mb-2 flex items-center gap-2 text-base font-bold text-amber-300">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                Cảnh báo chân D0 (RX) / D1 (TX) &amp; Lưu ý nạp code
              </div>
              <p className="text-base leading-relaxed text-amber-100/95">{selectedBoard.uartWarning}</p>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-950/75 p-3 text-sm text-slate-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-400" />
              <span>
                <strong className="text-slate-100">USB &amp; Bootloader:</strong> {selectedBoard.usbNote}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Component Chips */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl">
        <h2 className="mb-1 text-xl font-bold text-white">2. Chọn nhanh linh kiện phổ biến (tùy chọn)</h2>
        <p className="mb-4 text-base text-slate-400">
          Chạm vào linh kiện đang dùng để AI tự chọn chân phù hợp và khai báo sẵn thư viện Arduino cần cài.
        </p>

        <div className="flex flex-wrap gap-2.5">
          {QUICK_COMPONENTS.map((comp: QuickComponent) => {
            const active = selectedComponentIds.includes(comp.id);
            return (
              <button
                key={comp.id}
                type="button"
                onClick={() => onToggleComponent(comp.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-base font-semibold transition ${
                  active
                    ? 'border-teal-400 bg-teal-500/20 text-teal-100 shadow-md shadow-teal-500/15'
                    : 'border-slate-700 bg-slate-950/80 text-slate-300 hover:border-slate-500 hover:text-white'
                }`}
              >
                <span>{comp.label}</span>
                {comp.suggestedLibrary && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-xs font-bold ${
                      active ? 'bg-sky-400/25 text-sky-200' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    Lib
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Vietnamese Prompt Input */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl">
        <h2 className="mb-1 text-xl font-bold text-white">3. Mô tả yêu cầu bằng tiếng Việt</h2>
        <p className="mb-3 text-base text-slate-400">
          AI sẽ viết mã nguồn Arduino C++ (<code className="text-teal-300">.ino</code>) hoàn chỉnh có{' '}
          <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">[CHECK:OK]</code> /{' '}
          <code className="rounded bg-slate-800 px-1.5 py-0.5 text-rose-300">[CHECK:ERR]</code> để tự kiểm tra.
        </p>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-sm font-medium text-slate-400">
            <Wand2 className="h-4 w-4 text-teal-400" />
            Mẫu nhanh:
          </span>
          {PROMPT_EXAMPLES.map((ex) => (
            <button
              key={ex.title}
              type="button"
              onClick={() => onApplyExample(ex.components, ex.prompt)}
              className="rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:border-teal-400/60 hover:text-teal-200"
            >
              {ex.title}
            </button>
          ))}
        </div>

        <textarea
          rows={4}
          value={description}
          onChange={(e) => onChangeDescription(e.target.value)}
          placeholder="Ví dụ: Đọc cảm biến độ ẩm đất ở chân A0, nếu độ ẩm dưới 40% thì bật Relay tưới cây và sáng đèn LED báo..."
          className="w-full rounded-xl border-2 border-slate-700 bg-slate-950 p-4 text-lg leading-relaxed text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
        />

        {!hasApiConfigured && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-3.5 text-base text-amber-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
              <span>Bạn chưa nhập Gemini API Key hoặc Cloudflare Worker Proxy URL.</span>
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-amber-300"
            >
              <Settings className="h-4 w-4" />
              Cài đặt ngay
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-500/50 bg-rose-500/15 p-4 text-base text-rose-200">
            <div className="font-bold text-rose-300">Không thể tạo code:</div>
            <p className="mt-1 whitespace-pre-line">{errorMsg}</p>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-slate-400">
            Model AI: <span className="font-semibold text-teal-300">{settings.model}</span> (
            {settings.aiMode === 'apikey' ? 'API Key trực tiếp' : 'Cloudflare Worker Proxy'})
          </p>

          <button
            type="button"
            disabled={isGenerating || !description.trim()}
            onClick={onGenerate}
            className="inline-flex items-center gap-3 rounded-xl bg-gradient-to-r from-teal-400 to-sky-400 px-8 py-4 text-lg font-extrabold text-slate-950 shadow-lg shadow-teal-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-6 w-6 animate-spin" />
                AI đang viết code Arduino (.ino)...
              </>
            ) : (
              <>
                <Sparkles className="h-6 w-6" />
                Tạo code với AI
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
};
