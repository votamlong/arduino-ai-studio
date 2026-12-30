# Arduino AI Studio — Nền tảng Lập trình AI, Biên dịch & Nạp USB cho Arduino (AVR)

> **Tác giả & Bản quyền website:** **thầy Võ Tâm Long** — ĐT / Zalo: **0366504862**

Ứng dụng web Full-stack chuyên biệt cho các dòng bo **Arduino AVR** (`Uno R3`, `Nano New Bootloader`, `Nano Old Bootloader`, `Mega 2560`, `Leonardo`, `Micro`, `Pro Mini`):

- **`/frontend`**: React + Tailwind CSS + Vite (`base: './'`) + Monaco Editor + Web Serial API + `avrgirl-arduino`.
- **`/backend`**: Node.js/Express đóng gói Docker chạy `arduino-cli` cài **duy nhất core `arduino:avr`** (image gọn nhẹ, ít tốn RAM).
- **`/worker`**: Mẫu Cloudflare Worker proxy giúp giấu Gemini API Key trên Cloudflare Workers Free.

---

## 1. Chạy Backend biên dịch bằng Docker (Local hoặc VPS)

```bash
cd backend
docker compose up -d --build
```

Hoặc chạy trực tiếp bằng lệnh `docker`:

```bash
cd backend
docker build -t arduino-avr-compiler .
docker run -d -p 3001:3001 --name arduino-avr-compiler --restart unless-stopped arduino-avr-compiler
```

Kiểm tra backend đã sẵn sàng:
- Mở `http://localhost:3001/api/health` (trả về `{ "ok": true, "supportedCore": "arduino:avr", ... }`).
- Trên giao diện Frontend → mở **Cài đặt** → nhập **Backend Compile URL** (`http://localhost:3001` nếu chạy local, hoặc `https://compiler.yourdomain.com` nếu chạy VPS có reverse proxy HTTPS).

> **Lưu ý:** Ngay cả khi **chưa bật Backend**, người dùng vẫn có thể dùng **Chế độ 2** ở Bước 3 để chọn file `.hex` có sẵn từ máy tính và nạp trực tiếp qua USB!

---

## 2. Chạy Frontend trên máy tính (Local)

```bash
cd frontend
npm install
npm run dev
```

Mở bằng **Google Chrome** hoặc **Microsoft Edge** (hỗ trợ Web Serial API để nạp code và xem Serial Monitor).

---

## 3. Đẩy lên GitHub & Deploy Frontend lên Cloudflare Pages

1. Đẩy toàn bộ repo (`frontend/`, `backend/`, `worker/`) lên GitHub.
2. Vào [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Import an existing Git repository**.
3. Chọn repository GitHub và cấu hình:
   - **Root directory**: `frontend`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Nhấn **Save and Deploy**.

*(Hoặc deploy lên GitHub Pages vì `frontend/vite.config.ts` đã đặt sẵn `base: './'`.)*

---

## 4. (Tùy chọn) Deploy Cloudflare Worker Proxy giấu Gemini API Key

```bash
cd worker
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy
```

Dán URL Worker vào mục **Cài đặt → Cloudflare Worker Proxy** trên website.
