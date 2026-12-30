FROM node:20-slim

# Cai dat cong cu toi thieu va tai arduino-cli
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ca-certificates \
    && curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | BINDIR=/usr/local/bin sh \
    && apt-get purge -y --auto-remove curl \
    && rm -rf /var/lib/apt/lists/*

# Khoi tao arduino-cli va CHI cai core arduino:avr (giu image nhe, it ton RAM)
RUN arduino-cli config init \
    && arduino-cli core update-index \
    && arduino-cli core install arduino:avr

# Cai san cac thu vien Arduino pho bien de bien dich nhanh (1-3 giay)
RUN arduino-cli lib update-index \
    && arduino-cli lib install "DHT sensor library" "Adafruit Unified Sensor" "LiquidCrystal I2C" "Servo" "Adafruit NeoPixel"

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev

COPY server.js ./

ENV PORT=3001
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
