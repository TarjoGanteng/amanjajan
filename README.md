# AmanJajan — Pengelola Uang Jajan Aman (Safe-to-Spend PWA)

Aplikasi manajemen keuangan pribadi berbasis **Saldo Berjalan Bebas** (*rolling balance*) yang mengunci uang kebutuhan wajib terlebih dahulu agar Anda selalu tahu persis berapa **sisa uang aman untuk jajan**.

---

## 1. Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Buka `http://localhost:3000` di browser. Anda langsung bisa klik **"Coba Mode Demo"** tanpa perlu konfigurasi Firebase terlebih dahulu.

---

## 2. Mengaktifkan Cloud Multi-User dengan Firebase (Gratis)

Agar Anda dan teman Anda bisa login dengan **Google** atau **Email/Password** dan datanya tersimpan aman di cloud:

1. Buka [console.firebase.google.com](https://console.firebase.google.com) → klik **Create a project** (ikuti langkahnya hingga selesai; Google Analytics opsional boleh dimatikan).
2. **Aktifkan Login (Authentication):**
   - Di menu kiri, pilih **Build → Authentication → Get started**.
   - Pada tab **Sign-in method**, aktifkan:
     - **Google** → klik *Enable*, pilih email support Anda → **Save**.
     - **Email/Password** → klik *Enable* (cukup yang pertama) → **Save**.
3. **Buat Database (Cloud Firestore):**
   - Di menu kiri, pilih **Build → Firestore Database → Create database**.
   - Pilih lokasi terdekat (misal `asia-southeast2` Jakarta atau `asia-southeast1` Singapore).
   - Pilih **Start in production mode** → **Create**.
   - Buka tab **Rules**, ganti seluruh isinya dengan isi file `firestore.rules`, lalu klik **Publish**.
4. **Ambil Config Web App:**
   - Klik ikon gerigi ⚙️ di sebelah *Project Overview* → **Project settings**.
   - Di bagian *Your apps*, klik ikon Web `</>` → beri nama `AmanJajan` → **Register app**.
   - Salin 6 nilai dari `firebaseConfig` ke `.env.local` (untuk lokal) dan ke Vercel Environment Variables:
     - `NEXT_PUBLIC_FIREBASE_API_KEY`
     - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
     - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
     - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
     - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
     - `NEXT_PUBLIC_FIREBASE_APP_ID`

---

## 3. Deploy ke Vercel & Install di HP

1. Push folder proyek ini ke repository **GitHub** Anda.
2. Buka [vercel.com](https://vercel.com), pilih **Add New Project → Import** repo GitHub tersebut.
3. Masukkan ke-6 variabel `NEXT_PUBLIC_FIREBASE_*` di **Environment Variables**, lalu klik **Deploy**.
4. **Penting untuk Login Google di Vercel:**
   - Setelah Vercel selesai deploy dan memberi link (misal `amanjajan-xyz.vercel.app`), masuk ke **Firebase Console → Authentication → Settings → Authorized domains** → klik **Add domain** → masukkan domain Vercel Anda (`amanjajan-xyz.vercel.app`).

### Cara Pasang di HP:
- **Android (Chrome):** Buka link Vercel → tap banner **Install app** atau menu `⋮` → **Tambahkan ke layar utama / Install app**.
- **iPhone (Safari):** Buka link Vercel di **Safari** → tap tombol **Share** → **Add to Home Screen** → **Add**.

---

## 4. Fitur AI Gemini & Bot WhatsApp (Opsi A — Meta Cloud API Resmi)

1. Tambahkan variabel server-side berikut di Vercel **Environment Variables**:
   - `GEMINI_API_KEY`
   - `FIREBASE_ADMIN_CLIENT_EMAIL`
   - `FIREBASE_ADMIN_PRIVATE_KEY`
   - `WHATSAPP_VERIFY_TOKEN` (contoh: `amanjajan_wa_verify_2026`)
   - `WHATSAPP_ACCESS_TOKEN` (dari Meta Developers → WhatsApp → API Setup)
   - `WHATSAPP_PHONE_NUMBER_ID` (dari Meta Developers → WhatsApp → API Setup)
2. Di **Meta Developers** (`developers.facebook.com`):
   - Buat App → pilih tipe **Other / Business** → tambahkan produk **WhatsApp**.
   - Di menu **WhatsApp → Configuration → Webhook → Edit**:
     - **Callback URL:** `https://<DOMAIN-VERCEL-ANDA>/api/whatsapp`
     - **Verify token:** sama persis dengan `WHATSAPP_VERIFY_TOKEN`.
     - Klik **Verify and save**, lalu klik **Manage** pada Webhook fields dan aktifkan **messages** (`Subscribe`).
3. Di aplikasi web **AmanJajan**:
   - Login dengan akun Google/Email Anda → tap tombol **WA** di pojok kanan atas → masukkan nomor WhatsApp Anda.
   - Kirim pesan WA ke nomor bot/test Meta, misal `makan 20 ribu` atau `cek sisa`.

---

## 5. Fitur Bot Telegram (Paling Mudah & 100% Gratis)

1. Buka Telegram, cari **`@BotFather`**, lalu kirim `/newbot` dan ikuti instruksi sampai mendapat **Bot Token**.
2. Tambahkan ke `.env.local` (untuk lokal) dan **Vercel Environment Variables**:
   - `TELEGRAM_BOT_TOKEN` *(token dari @BotFather)*
   - `TELEGRAM_WEBHOOK_SECRET` *(opsional, contoh: `amanjajan_tg_secret_2026`)*
3. Setelah deploy ke Vercel, buka web **AmanJajan** → login → tap tombol **Bot** di pojok kanan atas → pilih **Telegram** → klik **"Buat Link Hubungkan Telegram"** → klik link yang muncul dan tekan **Start** di Telegram (webhook otomatis terdaftar oleh server).
