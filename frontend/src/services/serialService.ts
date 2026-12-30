export interface UsbPortMeta {
  vendorId?: number;
  productId?: number;
  chipHint: string;
}

const ARDUINO_VENDOR_HINTS: Record<number, string> = {
  0x2341: 'Arduino chính hãng (ATmega16U2 / ATmega32U4)',
  0x2a03: 'Arduino chính hãng (doghunter)',
  0x1a86: 'WCH CH340 / CH341 (USB-to-Serial)',
  0x0403: 'FTDI FT232R (Arduino Nano / Pro Mini)',
  0x10c4: 'Silicon Labs CP210x (USB-TTL)',
};

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator && !!navigator.serial;
}

export function describePort(port: SerialPort): UsbPortMeta {
  const info = port.getInfo ? port.getInfo() : {};
  const vid = info.usbVendorId;
  const pid = info.usbProductId;
  const chipHint =
    vid !== undefined && ARDUINO_VENDOR_HINTS[vid]
      ? ARDUINO_VENDOR_HINTS[vid]
      : vid !== undefined
      ? `USB Serial (VID: 0x${vid.toString(16).toUpperCase()})`
      : 'Cổng Serial Arduino / COM';
  return { vendorId: vid, productId: pid, chipHint };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class ArduinoSerialManager {
  private port: SerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private reading = false;
  private readLoopPromise: Promise<void> | null = null;
  private isOpen = false;
  private currentBaud = 9600;
  private lineBuffer = '';

  private onLineCallback: ((line: string) => void) | null = null;
  private onDisconnectCallback: (() => void) | null = null;

  public getPort(): SerialPort | null {
    return this.port;
  }

  public getIsOpen(): boolean {
    return this.isOpen;
  }

  public getBaudRate(): number {
    return this.currentBaud;
  }

  public setCallbacks(opts: {
    onLine?: (line: string) => void;
    onDisconnect?: () => void;
  }): void {
    this.onLineCallback = opts.onLine ?? null;
    this.onDisconnectCallback = opts.onDisconnect ?? null;
  }

  public async requestAndConnect(baudRate = 9600): Promise<UsbPortMeta> {
    if (!isWebSerialSupported() || !navigator.serial) {
      throw new Error(
        'Trình duyệt hiện tại không hỗ trợ Web Serial API. Vui lòng mở bằng Google Chrome hoặc Microsoft Edge trên máy tính.'
      );
    }

    const selectedPort = await navigator.serial.requestPort();

    if (this.port && this.port !== selectedPort) {
      await this.disconnect();
    }

    this.port = selectedPort;
    await this.openMonitor(baudRate);
    return describePort(selectedPort);
  }

  /**
   * Attempts to attach to the most recently authorized SerialPort (helpful right after avrgirl-arduino finishes flashing).
   */
  public async reconnectLastKnownPort(baudRate = 9600): Promise<UsbPortMeta | null> {
    if (!isWebSerialSupported() || !navigator.serial) return null;
    const ports = await navigator.serial.getPorts();
    if (ports.length === 0) return null;
    this.port = this.port ?? ports[ports.length - 1];
    await this.openMonitor(baudRate);
    return describePort(this.port);
  }

  public async openMonitor(baudRate = 9600): Promise<void> {
    if (!this.port) {
      throw new Error('Chưa chọn cổng COM / USB.');
    }

    if (this.isOpen && this.currentBaud !== baudRate) {
      await this.releasePortKeepRef();
    }

    if (!this.isOpen) {
      try {
        await this.port.open({ baudRate });
        this.isOpen = true;
        this.currentBaud = baudRate;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('already open')) {
          this.isOpen = true;
        } else if (msg.toLowerCase().includes('failed to open') || msg.toLowerCase().includes('access')) {
          throw new Error(
            'Không thể mở cổng COM. Có thể cổng đang bị chiếm bởi Arduino IDE hoặc tab khác — hãy đóng chúng rồi thử lại.'
          );
        } else {
          throw err;
        }
      }
    }

    if (!this.reading) {
      this.startReadLoop();
    }
  }

  public async changeBaudRate(newBaud: number): Promise<void> {
    this.currentBaud = newBaud;
    if (this.port && this.isOpen) {
      await this.releasePortKeepRef();
      await sleep(120);
      await this.openMonitor(newBaud);
    }
  }

  /**
   * Releases reader and closes the Web Serial port cleanly before avrgirl-arduino opens it.
   */
  public async releasePortKeepRef(): Promise<void> {
    this.reading = false;
    if (this.reader) {
      try {
        await this.reader.cancel();
      } catch {
        // ignore
      }
      try {
        this.reader.releaseLock();
      } catch {
        // ignore
      }
      this.reader = null;
    }

    if (this.readLoopPromise) {
      await this.readLoopPromise.catch(() => {});
      this.readLoopPromise = null;
    }

    if (this.port && this.isOpen) {
      try {
        await this.port.close();
      } catch {
        // ignore
      }
      this.isOpen = false;
    }
  }

  public async disconnect(): Promise<void> {
    await this.releasePortKeepRef();
    this.port = null;
    this.lineBuffer = '';
  }

  /**
   * Pulses DTR/RTS to hardware-reset Uno/Nano/Mega so setup() runs again from the beginning.
   */
  public async resetBoard(): Promise<void> {
    if (!this.port || !this.isOpen) {
      throw new Error('Cổng Serial chưa kết nối.');
    }
    try {
      await this.port.setSignals({ dataTerminalReady: false, requestToSend: false });
      await sleep(180);
      await this.port.setSignals({ dataTerminalReady: true, requestToSend: true });
    } catch {
      throw new Error('Bo không hỗ trợ reset bằng DTR — hãy nhấn nút Reset vật lý trên bo Arduino.');
    }
  }

  public async sendCommand(cmd: string): Promise<void> {
    if (!this.port || !this.port.writable || !this.isOpen) {
      throw new Error('Cổng Serial chưa mở. Hãy kết nối cổng COM trước.');
    }
    const writer = this.port.writable.getWriter();
    try {
      const payload = new TextEncoder().encode(cmd + '\r\n');
      await writer.write(payload);
    } finally {
      writer.releaseLock();
    }
  }

  private startReadLoop(): void {
    if (!this.port || !this.port.readable || this.reading) return;
    this.reading = true;
    const decoder = new TextDecoder();

    this.readLoopPromise = (async () => {
      try {
        while (this.reading && this.port?.readable) {
          this.reader = this.port.readable.getReader();
          try {
            while (this.reading) {
              const { value, done } = await this.reader.read();
              if (done) break;
              if (value) {
                const chunk = decoder.decode(value, { stream: true });
                this.processStreamText(chunk);
              }
            }
          } catch (readErr) {
            if (this.reading) {
              const msg = readErr instanceof Error ? readErr.message : String(readErr);
              if (msg.toLowerCase().includes('device has been lost') || msg.toLowerCase().includes('disconnected')) {
                this.reading = false;
                this.isOpen = false;
                this.onDisconnectCallback?.();
                break;
              }
            }
          } finally {
            try {
              this.reader?.releaseLock();
            } catch {
              // ignore
            }
            this.reader = null;
          }
        }
      } finally {
        this.reading = false;
      }
    })();
  }

  private processStreamText(chunk: string): void {
    this.lineBuffer += chunk.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const parts = this.lineBuffer.split('\n');
    this.lineBuffer = parts.pop() ?? '';
    for (const line of parts) {
      if (line.trim().length > 0) {
        this.onLineCallback?.(line);
      }
    }
  }
}

export const arduinoSerial = new ArduinoSerialManager();
