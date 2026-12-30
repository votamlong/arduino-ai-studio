import type { QuickComponent } from '../types';

export const QUICK_COMPONENTS: QuickComponent[] = [
  {
    id: 'led',
    label: 'LED',
    promptHint: 'Đèn LED (hoặc LED tích hợp trên chân D13)',
    category: 'io',
  },
  {
    id: 'button',
    label: 'Nút nhấn',
    promptHint: 'Nút nhấn (dùng INPUT_PULLUP nội, chống dội phím)',
    category: 'io',
  },
  {
    id: 'dht11',
    label: 'DHT11',
    promptHint: 'Cảm biến nhiệt độ & độ ẩm DHT11 (dùng thư viện DHT sensor library, kiểm tra isnan())',
    suggestedLibrary: 'DHT sensor library',
    category: 'sensor',
  },
  {
    id: 'hcsr04',
    label: 'Siêu âm HC-SR04',
    promptHint: 'Cảm biến siêu âm đo khoảng cách HC-SR04 (TRIG & ECHO dùng pulseIn có timeout)',
    category: 'sensor',
  },
  {
    id: 'soil',
    label: 'Cảm biến độ ẩm đất',
    promptHint: 'Cảm biến độ ẩm đất đọc chân Analog (A0, ánh xạ % độ ẩm 0–100%)',
    category: 'sensor',
  },
  {
    id: 'rain',
    label: 'Cảm biến mưa LM393',
    promptHint: 'Cảm biến mưa LM393 (đọc chân DO Digital hoặc AO Analog)',
    category: 'sensor',
  },
  {
    id: 'servo',
    label: 'Servo',
    promptHint: 'Động cơ Servo SG90/MG996R điều khiển qua thư viện Servo.h trên chân PWM',
    suggestedLibrary: 'Servo',
    category: 'actuator',
  },
  {
    id: 'lcd-i2c',
    label: 'LCD 16x2 I2C',
    promptHint: 'Màn hình LCD 16x2 I2C (dùng Wire.h và LiquidCrystal_I2C.h, quét kiểm tra địa chỉ I2C 0x27/0x3F trong setup())',
    suggestedLibrary: 'LiquidCrystal I2C',
    category: 'display',
  },
  {
    id: 'relay',
    label: 'Relay',
    promptHint: 'Module Relay 5V đóng ngắt thiết bị (ghi rõ kích mức LOW hay HIGH)',
    category: 'actuator',
  },
  {
    id: 'buzzer',
    label: 'Còi Buzzer',
    promptHint: 'Còi Buzzer thụ động/chủ động phát âm cảnh báo (tone/noTone hoặc digitalWrite)',
    category: 'actuator',
  },
];

export const PROMPT_EXAMPLES = [
  {
    title: 'Nháy LED D13 & Kiểm tra bo',
    components: ['led'],
    prompt:
      'Viết code nháy đèn LED tích hợp chân D13 mỗi 0.5 giây, mở Serial 9600 baud, in [CHECK:OK] ngay trong setup() và đếm số lần nháy.',
  },
  {
    title: 'DHT11 + Còi Buzzer cảnh báo',
    components: ['dht11', 'buzzer', 'led'],
    prompt:
      'Đọc nhiệt độ và độ ẩm từ DHT11 mỗi 2 giây. Nếu nhiệt độ > 32°C thì bật LED và hú còi Buzzer. Kiểm tra đọc thử DHT11 trong setup(), ổn thì in [CHECK:OK], lỗi cảm biến thì in [CHECK:ERR].',
  },
  {
    title: 'Siêu âm HC-SR04 + LCD 16x2 I2C',
    components: ['hcsr04', 'lcd-i2c'],
    prompt:
      'Đo khoảng cách bằng cảm biến siêu âm HC-SR04 và hiển thị khoảng cách (cm) lên màn hình LCD 16x2 I2C. Trong setup() quét địa chỉ I2C kiểm tra LCD: có thì in [CHECK:OK], không thấy LCD thì in [CHECK:ERR].',
  },
  {
    title: 'Tưới cây tự động (Độ ẩm đất + Relay)',
    components: ['soil', 'relay', 'led'],
    prompt:
      'Đọc cảm biến độ ẩm đất tại chân A0. Khi độ ẩm đất dưới 40% thì bật Relay máy bơm và sáng LED báo. In độ ẩm ra Serial và in [CHECK:OK] khi khởi tạo xong.',
  },
];
