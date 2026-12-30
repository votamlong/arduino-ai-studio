/**
 * Arduino AI Studio — Backend Compiler Service (Node.js + Express + arduino-cli)
 * Chuyên biệt cho core arduino:avr
 * Tác giả & Bản quyền: thầy Võ Tâm Long — ĐT: 0366504862
 */

import express from 'express';
import cors from 'cors';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

const execFileAsync = promisify(execFile);

const app = express();
const PORT = Number(process.env.PORT || 3001);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';
const ARDUINO_CLI = process.env.ARDUINO_CLI_PATH || 'arduino-cli';

app.use(
  cors({
    origin: ALLOWED_ORIGIN === '*' ? true : ALLOWED_ORIGIN.split(',').map((s) => s.trim()),
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  })
);
app.use(express.json({ limit: '512kb' }));

// Built-in AVR libraries bundled directly in arduino:avr core (no lib install needed)
const BUILTIN_LIBS = new Set([
  'wire',
  'spi',
  'eeprom',
  'softwareserial',
  'hid',
]);

// Curated whitelist of popular Arduino libraries allowed for auto-install
const POPULAR_LIBRARIES = new Map([
  ['dht sensor library', ['DHT sensor library', 'Adafruit Unified Sensor']],
  ['dht', ['DHT sensor library', 'Adafruit Unified Sensor']],
  ['adafruit unified sensor', ['Adafruit Unified Sensor']],
  ['liquidcrystal i2c', ['LiquidCrystal I2C']],
  ['liquidcrystal_i2c', ['LiquidCrystal I2C']],
  ['liquidcrystal', ['LiquidCrystal']],
  ['servo', ['Servo']],
  ['adafruit neopixel', ['Adafruit NeoPixel']],
  ['neopixel', ['Adafruit NeoPixel']],
  ['newping', ['NewPing']],
  ['onewire', ['OneWire']],
  ['dallastemperature', ['DallasTemperature', 'OneWire']],
  ['rtclib', ['RTClib']],
  ['irremote', ['IRremote']],
  ['keypad', ['Keypad']],
]);

// Cache installed libraries in-process to skip redundant arduino-cli calls
const installedLibsCache = new Set();

async function refreshInstalledLibsCache() {
  try {
    const { stdout } = await execFileAsync(ARDUINO_CLI, ['lib', 'list', '--format', 'json'], {
      timeout: 15000,
    });
    const parsed = JSON.parse(stdout || '{}');
    const list = parsed.installed_libraries || parsed || [];
    if (Array.isArray(list)) {
      for (const item of list) {
        const name = item?.library?.name || item?.name;
        if (typeof name === 'string') {
          installedLibsCache.add(name.toLowerCase());
        }
      }
    }
  } catch {
    // Non-fatal if arduino-cli is not installed locally during dev
  }
}

function detectLibrariesFromCode(code) {
  const detected = new Set();
  if (/#include\s*[<"]DHT\.h[>"]/i.test(code)) {
    detected.add('DHT sensor library');
  }
  if (/#include\s*[<"]LiquidCrystal_I2C\.h[>"]/i.test(code)) {
    detected.add('LiquidCrystal I2C');
  }
  if (/#include\s*[<"]Servo\.h[>"]/i.test(code)) {
    detected.add('Servo');
  }
  if (/#include\s*[<"]Adafruit_NeoPixel\.h[>"]/i.test(code)) {
    detected.add('Adafruit NeoPixel');
  }
  if (/#include\s*[<"]NewPing\.h[>"]/i.test(code)) {
    detected.add('NewPing');
  }
  if (/#include\s*[<"]OneWire\.h[>"]/i.test(code)) {
    detected.add('OneWire');
  }
  if (/#include\s*[<"]DallasTemperature\.h[>"]/i.test(code)) {
    detected.add('DallasTemperature');
  }
  return Array.from(detected);
}

async function ensureLibrariesInstalled(requestedLibraries, code) {
  const combined = new Set([
    ...(Array.isArray(requestedLibraries) ? requestedLibraries : []),
    ...detectLibrariesFromCode(code),
  ]);

  const toInstall = new Set();
  for (const raw of combined) {
    if (typeof raw !== 'string') continue;
    const key = raw.trim().toLowerCase();
    if (!key || BUILTIN_LIBS.has(key)) continue;

    const mapped = POPULAR_LIBRARIES.get(key);
    if (mapped) {
      for (const libName of mapped) {
        if (!installedLibsCache.has(libName.toLowerCase())) {
          toInstall.add(libName);
        }
      }
    }
  }

  const installLogs = [];
  for (const libName of toInstall) {
    try {
      const { stdout, stderr } = await execFileAsync(ARDUINO_CLI, ['lib', 'install', libName], {
        timeout: 45000,
      });
      installedLibsCache.add(libName.toLowerCase());
      if (stdout) installLogs.push(stdout.trim());
      if (stderr) installLogs.push(stderr.trim());
    } catch (err) {
      const msg = err?.stderr || err?.message || String(err);
      installLogs.push(`[WARN] Không thể tự cài thư viện "${libName}": ${msg}`);
    }
  }

  return installLogs;
}

function parseMemoryReport(output) {
  const flashMatch = output.match(
    /Sketch uses\s+(\d+)\s+bytes\s+\((\d+)%\)\s+of program storage space\.\s+Maximum is\s+(\d+)\s+bytes\./i
  );
  const ramMatch = output.match(
    /Global variables use\s+(\d+)\s+bytes\s+\((\d+)%\)\s+of dynamic memory, leaving\s+(-?\d+)\s+bytes for local variables\.\s+Maximum is\s+(\d+)\s+bytes\./i
  );

  const flashBytes = flashMatch ? Number(flashMatch[1]) : null;
  const flashPercent = flashMatch ? Number(flashMatch[2]) : null;
  const flashMax = flashMatch ? Number(flashMatch[3]) : null;

  const ramBytes = ramMatch ? Number(ramMatch[1]) : null;
  const ramPercent = ramMatch ? Number(ramMatch[2]) : null;
  const ramFree = ramMatch ? Number(ramMatch[3]) : null;
  const ramMax = ramMatch ? Number(ramMatch[4]) : null;

  const summaryParts = [];
  if (flashBytes !== null && flashMax !== null && flashPercent !== null) {
    summaryParts.push(`Flash: ${flashBytes.toLocaleString('en-US')}/${flashMax.toLocaleString('en-US')} bytes (${flashPercent}%)`);
  }
  if (ramBytes !== null && ramMax !== null && ramPercent !== null) {
    summaryParts.push(`RAM: ${ramBytes.toLocaleString('en-US')}/${ramMax.toLocaleString('en-US')} bytes (${ramPercent}%)`);
  }

  return {
    flashBytes,
    flashMax,
    flashPercent,
    ramBytes,
    ramMax,
    ramPercent,
    ramFree,
    summary: summaryParts.join(' • ') || 'Biên dịch thành công.',
  };
}

function extractCompilerErrors(rawLog) {
  const lines = rawLog.split(/\r?\n/);
  const errors = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (
      /error:/i.test(trimmed) ||
      /fatal error:/i.test(trimmed) ||
      /undefined reference/i.test(trimmed) ||
      /No such file or directory/i.test(trimmed) ||
      /was not declared in this scope/i.test(trimmed)
    ) {
      // Clean temp directory path prefix for readability
      const cleaned = trimmed.replace(/^.*?sketch\.ino:/i, 'sketch.ino:');
      errors.push(cleaned);
    }
  }
  if (errors.length === 0) {
    const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
    return nonEmpty.slice(-6);
  }
  return errors.slice(0, 15);
}

// Health check endpoint
app.get('/api/health', async (_req, res) => {
  let cliVersion = null;
  let cliReady = false;
  try {
    const { stdout } = await execFileAsync(ARDUINO_CLI, ['version'], { timeout: 5000 });
    cliVersion = stdout.trim();
    cliReady = true;
  } catch (err) {
    cliVersion = `arduino-cli chưa sẵn sàng: ${err instanceof Error ? err.message : String(err)}`;
  }

  res.status(cliReady ? 200 : 503).json({
    ok: cliReady,
    service: 'arduino-avr-compiler',
    supportedCore: 'arduino:avr',
    arduinoCliVersion: cliVersion,
    author: 'Thầy Võ Tâm Long — ĐT: 0366504862',
    timestamp: new Date().toISOString(),
  });
});

// Compile Arduino AVR sketch endpoint
app.post('/api/compile', async (req, res) => {
  const { code, fqbn, libraries } = req.body ?? {};

  if (typeof code !== 'string' || !code.trim()) {
    return res.status(400).json({
      success: false,
      errors: ['Mã nguồn Arduino (.ino) không được để trống.'],
      rawLog: 'Missing code field.',
    });
  }

  // Strictly allow only arduino:avr FQBNs
  const safeFqbn = typeof fqbn === 'string' ? fqbn.trim() : '';
  if (!/^arduino:avr:[a-zA-Z0-9_:=,-]+$/.test(safeFqbn)) {
    return res.status(400).json({
      success: false,
      errors: [
        `FQBN không hợp lệ hoặc không thuộc dòng Arduino AVR: "${safeFqbn}". Ví dụ hợp lệ: arduino:avr:uno`,
      ],
      rawLog: `Invalid FQBN: ${safeFqbn}`,
    });
  }

  const jobId = crypto.randomUUID();
  const tmpRoot = path.join(os.tmpdir(), `arduino-job-${jobId}`);
  const sketchDir = path.join(tmpRoot, 'sketch');
  const buildDir = path.join(tmpRoot, 'build');
  const sketchFile = path.join(sketchDir, 'sketch.ino');

  try {
    await fs.mkdir(sketchDir, { recursive: true });
    await fs.mkdir(buildDir, { recursive: true });
    await fs.writeFile(sketchFile, code, 'utf8');

    const libLogs = await ensureLibrariesInstalled(libraries, code);

    const { stdout, stderr } = await execFileAsync(
      ARDUINO_CLI,
      ['compile', '--fqbn', safeFqbn, '--export-binaries', '--output-dir', buildDir, sketchDir],
      {
        timeout: 60000,
        maxBuffer: 4 * 1024 * 1024,
      }
    );

    const combinedLog = [...libLogs, stdout, stderr].filter(Boolean).join('\n').trim();

    // Locate the exported .hex file (prefer sketch.ino.hex, not with_bootloader)
    const files = await fs.readdir(buildDir);
    const hexFilename =
      files.find((f) => f.endsWith('.hex') && !f.includes('with_bootloader')) ||
      files.find((f) => f.endsWith('.hex'));

    if (!hexFilename) {
      return res.status(500).json({
        success: false,
        errors: ['Biên dịch hoàn tất nhưng không tìm thấy file .hex đầu ra.'],
        rawLog: combinedLog,
      });
    }

    const hexBuffer = await fs.readFile(path.join(buildDir, hexFilename));
    const hexBase64 = hexBuffer.toString('base64');
    const memoryReport = parseMemoryReport(combinedLog);

    return res.json({
      success: true,
      hexBase64,
      memoryReport,
      log: combinedLog,
    });
  } catch (err) {
    const stdout = err?.stdout ? String(err.stdout) : '';
    const stderr = err?.stderr ? String(err.stderr) : '';
    const rawLog = [stdout, stderr, err?.message].filter(Boolean).join('\n').trim();
    const errors = extractCompilerErrors(rawLog);

    return res.status(200).json({
      success: false,
      errors,
      rawLog,
    });
  } finally {
    // Always clean up temp sketch & build directories
    await fs.rm(tmpRoot, { recursive: true, force: true }).catch(() => {});
  }
});

app.listen(PORT, () => {
  console.log(`[Arduino AI Studio Compiler] Listening on http://0.0.0.0:${PORT}`);
  void refreshInstalledLibsCache();
});
