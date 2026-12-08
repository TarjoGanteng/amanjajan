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
