import { useCallback, useEffect, useRef, useState } from 'react';
import { Cpu, Settings, ShieldCheck, AlertCircle, Award, Phone, Usb } from 'lucide-react';
import boardsData from './config/boards.json';
import { QUICK_COMPONENTS } from './config/components';
import type {
  AiArduinoResult,
  AppSettings,
  ArduinoBoardConfig,
  SerialLogEntry,
  WizardStep,
} from './types';
import {
  DEFAULT_GEMINI_MODEL,
  fixCompileErrorWithGemini,
  fixRuntimeErrorWithGemini,
  generateArduinoCode,
} from './services/geminiService';
import { arduinoSerial, type UsbPortMeta } from './services/serialService';
import { classifySerialLine, detectBaudRateFromCode } from './utils/diagnostics';
import { SettingsModal } from './components/SettingsModal';
import { WizardStepper } from './components/WizardStepper';
import { Step1Intent } from './components/Step1Intent';
import { Step2Review } from './components/Step2Review';
import { Step3CompileFlash } from './components/Step3CompileFlash';
import { Step4Monitor } from './components/Step4Monitor';

const STORAGE_SETTINGS_KEY = 'arduino_ai_studio_settings_v1';
const BOARDS = boardsData as ArduinoBoardConfig[];

const STARTER_RESULT: AiArduinoResult = {
  code: `// Chương trình mẫu khởi động nhanh cho Arduino AVR
const int LED_PIN = LED_BUILTIN; // Chân D13

void setup() {
  Serial.begin(9600);
  pinMode(LED_PIN, OUTPUT);
  delay(300);
  Serial.println(F("[CHECK:OK] Khoi tao Arduino AVR & LED D13 thanh cong!"));
}

unsigned long count = 0;

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay(500);
  digitalWrite(LED_PIN, LOW);
  delay(500);
  count++;
  Serial.print(F("Heartbeat #"));
  Serial.println(count);
}
`,
  libraries: [],
  wiring: [
    {
      device: 'LED tích hợp trên bo',
      pin_arduino: 'D13 (LED_BUILTIN)',
      note: 'Có sẵn trên mọi bo Arduino Uno/Nano/Mega/Leonardo, không cần nối dây ngoài.',
    },
  ],
  expected_log: '[CHECK:OK]',
  explain:
    'Đây là chương trình mẫu nháy LED tích hợp D13 và in [CHECK:OK] ở tốc độ 9600 baud. Hãy mô tả yêu cầu của bạn ở Bước 1 và nhấn "Tạo code với AI" để AI viết code riêng cho mạch của bạn.',
};

function loadSavedSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        aiMode: parsed.aiMode === 'worker' ? 'worker' : 'apikey',
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
        workerUrl: typeof parsed.workerUrl === 'string' ? parsed.workerUrl : '',
        model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model : DEFAULT_GEMINI_MODEL,
        backendUrl:
          typeof parsed.backendUrl === 'string' && parsed.backendUrl.trim()
            ? parsed.backendUrl
            : 'http://localhost:3001',
      };
    }
  } catch {
    // ignore
  }
  return {
    aiMode: 'apikey',
    apiKey: '',
    workerUrl: '',
    model: DEFAULT_GEMINI_MODEL,
    backendUrl: 'http://localhost:3001',
  };
}

function nowTimeStr(): string {
  return new Date().toTimeString().slice(0, 8);
}

export function App() {
  const [step, setStep] = useState<WizardStep>(1);
  const [selectedBoard, setSelectedBoard] = useState<ArduinoBoardConfig>(BOARDS[0]);

  // Settings (Gemini API + Worker Proxy + Backend Compile URL)
  const [settings, setSettings] = useState<AppSettings>(() => loadSavedSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Step 1 inputs
  const [selectedComponentIds, setSelectedComponentIds] = useState<string[]>(['led']);
  const [description, setDescription] = useState(
    'Viết code nháy đèn LED tích hợp chân D13 mỗi 0.5 giây, mở Serial 9600 baud, in [CHECK:OK] ngay trong setup() và đếm số lần nháy.'
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // Step 2 generated code & metadata
  const [aiResult, setAiResult] = useState<AiArduinoResult>(STARTER_RESULT);
  const [hasGeneratedOnce, setHasGeneratedOnce] = useState(false);
  const [code, setCode] = useState<string>(STARTER_RESULT.code);
  const [wasAutoFixed, setWasAutoFixed] = useState(false);
  const [fixOriginLabel, setFixOriginLabel] = useState('');

  // Step 3 AI compile fix state
  const [isFixingCompile, setIsFixingCompile] = useState(false);
  const [fixCompileError, setFixCompileError] = useState<string | null>(null);

  // Step 4 Serial Monitor state
  const [baudRate, setBaudRate] = useState<9600 | 115200>(() => detectBaudRateFromCode(STARTER_RESULT.code));
  const [isConnected, setIsConnected] = useState(false);
  const [portMeta, setPortMeta] = useState<UsbPortMeta | null>(null);
  const [logs, setLogs] = useState<SerialLogEntry[]>([]);
  const logIdRef = useRef(1);
  const expectedLogRef = useRef(aiResult.expected_log);
  expectedLogRef.current = aiResult.expected_log;

  // Step 4 15-second auto evaluation timer
  const [scanRemainingSec, setScanRemainingSec] = useState(15);
  const [scanFinished, setScanFinished] = useState(false);
  const [scanActive, setScanActive] = useState(false);

  // Step 4 AI runtime fix state
  const [isFixingRuntime, setIsFixingRuntime] = useState(false);
  const [fixRuntimeError, setFixRuntimeError] = useState<string | null>(null);

  const appendLog = useCallback((text: string, forcedKind?: SerialLogEntry['kind']) => {
    const kind = forcedKind ?? classifySerialLine(text, expectedLogRef.current);
    setLogs((prev) => {
      const next: SerialLogEntry = {
        id: logIdRef.current++,
        timestamp: nowTimeStr(),
        text,
        kind,
      };
      return [...prev.slice(-499), next];
    });
  }, []);

  useEffect(() => {
    arduinoSerial.setCallbacks({
      onLine: (line) => appendLog(line),
      onDisconnect: () => {
        setIsConnected(false);
        setPortMeta(null);
        appendLog('Cáp USB / cổng COM Arduino đã ngắt kết nối.', 'system');
      },
    });
  }, [appendLog]);

  useEffect(() => {
    if (!scanActive) return;
    if (scanRemainingSec <= 0) {
      setScanFinished(true);
      setScanActive(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setScanRemainingSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [scanActive, scanRemainingSec]);

  const startFreshScan = useCallback((clearLogs: boolean) => {
    if (clearLogs) setLogs([]);
    setScanRemainingSec(15);
    setScanFinished(false);
    setScanActive(true);
    setFixRuntimeError(null);
  }, []);

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleToggleComponent = (id: string) => {
    setSelectedComponentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleApplyExample = (components: string[], prompt: string) => {
    setSelectedComponentIds(components);
    setDescription(prompt);
  };

  const applyAiResult = (nextResult: AiArduinoResult, autoFixed: boolean, label = '') => {
    setAiResult(nextResult);
    setCode(nextResult.code);
    setBaudRate(detectBaudRateFromCode(nextResult.code));
    setHasGeneratedOnce(true);
    setWasAutoFixed(autoFixed);
    setFixOriginLabel(label);
    setStep(2);
  };

  const handleGenerateCode = async () => {
    setGenError(null);
    setIsGenerating(true);
    try {
      const selectedComps = QUICK_COMPONENTS.filter((c) => selectedComponentIds.includes(c.id));
      const generated = await generateArduinoCode({
        settings,
        board: selectedBoard,
        selectedComponents: selectedComps,
        userDescription: description,
      });
      applyAiResult(generated, false);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAskAiFixCompile = async (errors: string[], rawLog: string) => {
    setFixCompileError(null);
    setIsFixingCompile(true);
    try {
      const fixed = await fixCompileErrorWithGemini({
        settings,
        board: selectedBoard,
        currentCode: code,
        currentLibraries: aiResult.libraries,
        compileErrors: errors,
        rawLog,
      });
      applyAiResult(fixed, true, 'AI đã tự động sửa lỗi biên dịch arduino-cli!');
    } catch (err) {
      setFixCompileError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsFixingCompile(false);
    }
  };

  const handleFlashCompleteStartCheck = async () => {
    const detectedBaud = detectBaudRateFromCode(code);
    setBaudRate(detectedBaud);
    startFreshScan(true);
    setStep(4);

    try {
      const meta = await arduinoSerial.reconnectLastKnownPort(detectedBaud);
      if (meta) {
        setIsConnected(true);
        setPortMeta(meta);
        appendLog(
          `Đã nạp thành công & tự động mở Serial Monitor (${meta.chipHint}) ở ${detectedBaud} baud. Đang quét 15 giây...`,
          'system'
        );
      } else {
        appendLog(
          `Nạp xong! Nhấn "Kết nối cổng Serial" ở tốc độ ${detectedBaud} baud để đọc kết quả kiểm tra.`,
          'system'
        );
      }
    } catch (err) {
      appendLog(
        `Nạp xong! Nhấn "Kết nối cổng Serial" để xem log (${err instanceof Error ? err.message : String(err)}).`,
        'system'
      );
    }
  };

  const handleConnectSerial = async () => {
    try {
      const meta = await arduinoSerial.requestAndConnect(baudRate);
      setIsConnected(true);
      setPortMeta(meta);
      appendLog(`Đã kết nối Serial (${meta.chipHint}) ở tốc độ ${baudRate} baud.`, 'system');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.toLowerCase().includes('no port selected') && !msg.toLowerCase().includes('cancelled')) {
        appendLog(`Lỗi kết nối Serial: ${msg}`, 'error');
      }
    }
  };

  const handleChangeBaudRate = async (newBaud: 9600 | 115200) => {
    setBaudRate(newBaud);
    if (isConnected) {
      try {
        await arduinoSerial.changeBaudRate(newBaud);
        appendLog(`Đã đổi tốc độ Serial Monitor sang ${newBaud} baud.`, 'system');
      } catch (err) {
        appendLog(`Không thể đổi baud: ${err instanceof Error ? err.message : String(err)}`, 'error');
      }
    }
  };

  const handleSendCommand = async (cmd: string) => {
    appendLog(`> ${cmd}`, 'tx');
    await arduinoSerial.sendCommand(cmd);
  };

  const handleResetBoard = async () => {
    startFreshScan(true);
    appendLog('Đang gửi tín hiệu Reset bo (DTR) để chạy lại setup() và quét 15 giây...', 'system');
    try {
      await arduinoSerial.resetBoard();
    } catch (err) {
      appendLog(err instanceof Error ? err.message : String(err), 'system');
    }
  };

  const handleAskAiFixRuntime = async (errorSummary: string) => {
    setFixRuntimeError(null);
    setIsFixingRuntime(true);
    try {
      const serialText = logs
        .filter((l) => l.kind !== 'system')
        .map((l) => `[${l.timestamp}] ${l.text}`)
        .join('\n');

      const fixed = await fixRuntimeErrorWithGemini({
        settings,
        board: selectedBoard,
        currentCode: code,
        currentLibraries: aiResult.libraries,
        serialLogs: serialText,
        errorSummary,
      });

      applyAiResult(fixed, true, 'AI đã tự động sửa lỗi dựa trên log Serial Monitor!');
    } catch (err) {
      setFixRuntimeError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsFixingRuntime(false);
    }
  };

  const isApiReady =
    settings.aiMode === 'apikey'
      ? settings.apiKey.trim().length > 0
      : settings.workerUrl.trim().length > 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-sky-500 text-slate-950 shadow-lg shadow-teal-500/20">
              <Cpu className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black tracking-tight text-white">Arduino AI Studio</h1>
                <span className="rounded-md border border-teal-500/40 bg-teal-500/15 px-2 py-0.5 text-xs font-extrabold text-teal-300">
                  ARDUINO AVR ONLY
                </span>
              </div>
              <p className="text-xs text-slate-400 sm:text-sm">
                Lập trình AI • Biên dịch arduino-cli • Nạp USB avrgirl-arduino • Tác giả:{' '}
                <span className="font-semibold text-teal-300">thầy Võ Tâm Long</span> (
                <a href="tel:0366504862" className="font-semibold text-emerald-300 hover:underline">
                  0366504862
                </a>
                )
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className={`hidden items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold sm:inline-flex ${
                isConnected
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-800 bg-slate-900 text-slate-400'
              }`}
            >
              <Usb className="h-4 w-4" />
              {isConnected ? portMeta?.chipHint ?? 'Serial đang mở' : 'Chưa mở Serial'}
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition ${
                isApiReady
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-amber-500/70 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
              }`}
            >
              {isApiReady ? (
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
              ) : (
                <AlertCircle className="h-4 w-4 text-amber-400" />
              )}
              <span>{isApiReady ? 'Cài đặt AI & Backend' : 'Nhập Gemini Key & Backend'}</span>
              <Settings className="h-4 w-4 opacity-80" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <WizardStepper
          currentStep={step}
          hasGeneratedCode={hasGeneratedOnce || code.trim().length > 0}
          onSelectStep={(nextStep) => {
            if (nextStep === 4 && !scanActive && !scanFinished) {
              setBaudRate(detectBaudRateFromCode(code));
              startFreshScan(false);
            }
            setStep(nextStep);
          }}
        />

        {step === 1 && (
          <Step1Intent
            boards={BOARDS}
            selectedBoard={selectedBoard}
            onSelectBoard={setSelectedBoard}
            selectedComponentIds={selectedComponentIds}
            onToggleComponent={handleToggleComponent}
            onApplyExample={handleApplyExample}
            description={description}
            onChangeDescription={setDescription}
            isGenerating={isGenerating}
            errorMsg={genError}
            settings={settings}
            onOpenSettings={() => setSettingsOpen(true)}
            onGenerate={() => void handleGenerateCode()}
          />
        )}

        {step === 2 && (
          <Step2Review
            board={selectedBoard}
            result={aiResult}
            code={code}
            onChangeCode={setCode}
            wasAutoFixed={wasAutoFixed}
            fixOriginLabel={fixOriginLabel}
            onBack={() => setStep(1)}
            onNext={() => setStep(3)}
          />
        )}

        {step === 3 && (
          <Step3CompileFlash
            board={selectedBoard}
            code={code}
            libraries={aiResult.libraries}
            settings={settings}
            isFixingCompile={isFixingCompile}
            fixCompileError={fixCompileError}
            onOpenSettings={() => setSettingsOpen(true)}
            onAskAiFixCompile={(errors, rawLog) => void handleAskAiFixCompile(errors, rawLog)}
            onFlashCompleteStartCheck={() => void handleFlashCompleteStartCheck()}
            onBack={() => setStep(2)}
            onGoStep4={() => {
              setBaudRate(detectBaudRateFromCode(code));
              startFreshScan(false);
              setStep(4);
            }}
          />
        )}

        {step === 4 && (
          <Step4Monitor
            board={selectedBoard}
            expectedLog={aiResult.expected_log}
            baudRate={baudRate}
            onChangeBaudRate={handleChangeBaudRate}
            logs={logs}
            isConnected={isConnected}
            scanRemainingSec={scanRemainingSec}
            scanFinished={scanFinished}
            isFixing={isFixingRuntime}
            fixError={fixRuntimeError}
            onClearLogs={() => setLogs([])}
            onRestartScan={() => startFreshScan(false)}
            onConnectPort={handleConnectSerial}
            onSendCommand={handleSendCommand}
            onResetBoard={handleResetBoard}
            onAskAiToFix={(errSummary) => void handleAskAiFixRuntime(errSummary)}
            onBackToStep3={() => setStep(3)}
          />
        )}
      </main>

      {/* Footer with Author & Copyright */}
      <footer className="mt-12 border-t border-slate-800/90 bg-slate-950/90 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-center sm:flex-row sm:px-6 sm:text-left">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-center gap-2 text-base font-bold text-white sm:justify-start">
              <Award className="h-5 w-5 text-teal-400" />
              <span>Bản quyền website thuộc về thầy Võ Tâm Long</span>
            </div>
            <p className="text-sm text-slate-400">
              Arduino AI Studio • Nền tảng AI + Docker arduino-cli + Web Serial avrgirl-arduino dành riêng cho Arduino AVR
            </p>
          </div>
          <a
            href="tel:0366504862"
            className="inline-flex items-center gap-2 rounded-xl border border-teal-500/40 bg-teal-500/10 px-4 py-2.5 text-base font-bold text-teal-200 transition hover:border-teal-400 hover:bg-teal-500/20"
          >
            <Phone className="h-4 w-4 text-emerald-400" />
            ĐT / Zalo: 0366504862
          </a>
        </div>
      </footer>

      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        onSave={handleSaveSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
