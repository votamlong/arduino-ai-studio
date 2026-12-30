export interface ArduinoBoardConfig {
  id: string;
  name: string;
  shortName: string;
  mcu: string;
  fqbn: string;
  flasher: 'uno' | 'nano' | 'mega' | 'leonardo' | 'micro' | 'pro-mini';
  isOldBootloader?: boolean;
  uploadBaud: number;
  logicVoltage: string;
  led: string;
  i2c: string;
  digitalPins: string;
  analogPins: string;
  pwmPins: string;
  flashMemory: string;
  uartWarning: string;
  usbNote: string;
}

export interface WiringItem {
  device: string;
  pin_arduino: string;
  note: string;
}

export interface AiArduinoResult {
  code: string;
  libraries: string[];
  wiring: WiringItem[];
  expected_log: string;
  explain: string;
}

export interface MemoryReport {
  flashBytes: number | null;
  flashMax: number | null;
  flashPercent: number | null;
  ramBytes: number | null;
  ramMax: number | null;
  ramPercent: number | null;
  ramFree?: number | null;
  summary: string;
}

export interface CompileResponse {
  success: boolean;
  hexBase64?: string;
  memoryReport?: MemoryReport;
  log?: string;
  errors?: string[];
  rawLog?: string;
}

export interface AppSettings {
  aiMode: 'apikey' | 'worker';
  apiKey: string;
  workerUrl: string;
  model: string;
  backendUrl: string;
}

export interface SerialLogEntry {
  id: number;
  timestamp: string;
  text: string;
  kind: 'info' | 'ok' | 'error' | 'tx' | 'system';
}

export type WizardStep = 1 | 2 | 3 | 4;

export interface QuickComponent {
  id: string;
  label: string;
  promptHint: string;
  suggestedLibrary?: string;
  category: 'io' | 'sensor' | 'actuator' | 'display';
}
