# Catatan Brainstorming & Blueprint Fitur — AmanJajan

> **Tujuan Dokumen:** Mencatat hasil diskusi masalah nyata pengguna, keputusan konsep, UX anti-bingung, serta spesifikasi teknis yang siap dieksekusi saat berpindah ke sesi/model penulisan kode.

---

## 1. Latar Belakang Masalah (Kenapa Fitur Ini Dibutuhkan)

1. **Transaksi Menumpuk & Lupa Detail:** Di awal pemakaian, pengguna rajin mencatat setiap selesai belanja. Namun saat sibuk beberapa hari, catatan menumpuk hingga lupa detail pengeluarannya, menyebabkan **total uang di aplikasi berbeda dengan uang asli**.
2. **Uang Tersebar di Beberapa Aplikasi:** Uang pengguna utamanya berada di **BCA Mobile**, lalu sering dipindah/top-up ke **DANA** dan **ShopeePay** sesuai kebutuhan (serta uang tunai). Jika aplikasi hanya punya 1 angka `Saldo Total` gabungan, sulit melacak dompet mana yang selisih dan berisiko merusak total saldo jika hanya mencocokkan 1 aplikasi saja.
3. **Kebiasaan Pembulatan:** Pengguna sering membulatkan catatan pengeluaran ke atas (misal `Rp 29.590` dicatat `Rp 30.000`), sehingga saldo asli biasanya sedikit lebih besar daripada catatan aplikasi.
4. **Keamanan Harga Mati:** Tidak boleh ada integrasi *screen-scraping* atau permintaan login/PIN/OTP ke BCA, DANA, maupun ShopeePay. Rekonsiliasi otomatis dilakukan secara aman melalui **Screenshot (SS) yang dikirim pengguna ke Bot Telegram** dan dibaca oleh **Gemini Vision**.

---

## 2. Keputusan Solusi Utama

Kita menggabungkan **2 fitur yang saling mengunci dengan rapi** namun tetap menjaga tampilan aplikasi sesederhana sekarang:

1. **Fitur Multi-Dompet ("Dompet Saya") dengan Autocomplete Lengkap + Input Bebas**
2. **Fitur Kirim Screenshot (SS) Satu-per-Satu via Bot Telegram (Gemini Vision + Tombol Konfirmasi)**

---

## 3. Rancangan Detail Fitur (Anti-Bingung & Ramah Pengguna)

### A. Fitur Multi-Dompet ("Dompet Saya")

1. **Tambah Dompet dengan Autocomplete Instan + Custom Nama:**
   - Saat pengguna klik `+ Dompet` dan mulai mengetik (misal baru ketik `"da"` atau `"bc"`), langsung muncul *dropdown* saran populer yang difilter otomatis:
     - **Bank:** `BCA Mobile`, `myBCA`, `BRI (BRImo)`, `Mandiri (Livin')`, `BNI (wondr)`, `BSI (BYOND)`, `SeaBank`, `Bank Jago`, `Blu by BCA Digital`, `Jenius`, `CIMB Niaga (OCTO)`, `PermataME`, `Superbank`, `Allo Bank`, `Neobank (BNC)`, `BTN`, `Danamon`, `OCBC`, `Panin`, `Bank Mega`.
     - **Dompet Digital (E-Wallet):** `DANA`, `ShopeePay`, `GoPay`, `OVO`, `LinkAja`, `AstraPay`, `i.saku`, `PayPal`.
     - **Tunai & Kartu:** `Uang Tunai`, `Dompet Fisik`, `Celengan / Tabungan Rumah`, `Flazz BCA`, `Mandiri e-Money`, `BRIZZI`, `TapCash`.
   - **Tetap Bebas Simpan Nama Sendiri:** Jika nama yang diketik tidak ada di dropdown (misal `"Dompet Kos"`), pengguna tetap bisa langsung menyimpannya tanpa dipaksa memilih dari daftar.

2. **Hubungan Dompet dengan Saldo Total & Sisa Aman Jajan:**
   - **Saldo per Dompet** = Akumulasi seluruh pemasukan, pengeluaran, transfer, dan penyesuaian pada dompet tersebut.
   - **Saldo Total** = Penjumlahan otomatis seluruh dompet aktif (`BCA Mobile + DANA + ShopeePay + ...`).
   - **Sisa Uang Aman untuk Jajan** tetap menggunakan rumus inti: `Saldo Total - Dana Terkunci (Kebutuhan Wajib Belum Lunas)`.
   - **Migrasi Aman Data Lama (Penting!):**
     - Pengguna yang sudah punya saldo/transaksi lama (sebelum fitur dompet ada, di mana `wallet_id == null`) tidak boleh kehilangan atau mengalami saldo dobel.
     - Sediakan penanganan mulus: transaksi lama tanpa `wallet_id` dikelompokkan ke dompet utama pertama yang dibuat pengguna (atau saat membuat dompet pertama, beri centang default *"Masukkan saldo tercatat saat ini ke dompet ini"* sehingga saldo lama berpindah rapi tanpa dobel).

3. **Pemotongan & Penambahan Saldo Spesifik per Dompet:**
   - Saat **`- Catat Jajan`**, **`+ Uang Masuk`**, atau **Bayar Kebutuhan Wajib**:
     - Tampilkan deretan *chip* pilihan dompet (misal: `[⭐ BCA Mobile · Rp 1,2jt] [DANA · Rp 80rb] [ShopeePay · Rp 50rb]`).
     - Otomatis memilih **Dompet Utama (Default)** agar pengguna yang buru-buru tidak perlu ekstra klik jika memakai dompet utamanya, tapi cukup 1 tap jika ingin memotong dari **DANA** atau **ShopeePay** saja.
   - **Integrasi di Catat Cepat AI (Web) & Chat Bot (Telegram/WA):**
     - Jika pengguna mengetik `"beli kopi 18 ribu pakai dana"` atau `"makan 25rb shopeepay"`, Gemini otomatis mengenali dompet tujuan (`walletHint: "DANA"` / `"ShopeePay"`) dan memotong saldo dompet tersebut.
     - Jika pengguna tidak menyebut nama dompet (`"makan 20 ribu"`), otomatis dipotong dari **Dompet Utama**.

4. **Fitur "Pindah / Top-Up Antar Dompet" (Solusi BCA → DANA / ShopeePay):**
   - Karena pengguna sering top-up dari `BCA Mobile` ke `DANA` atau `ShopeePay`, sediakan aksi **"Pindah Saldo / Top-Up"**:
     - Pilih `Dari Dompet` (misal `BCA Mobile`) → `Ke Dompet` (misal `DANA`) + `Nominal` (misal `Rp 100.000`) + `Biaya Admin` opsional (default `Rp 0`).
     - Hasilnya: Saldo BCA berkurang Rp 100.000, saldo DANA bertambah Rp 100.000, dan **Sisa Uang Aman Jajan tidak terpotong** (karena uangnya belum dijajankan, hanya pindah kantong; hanya biaya admin jika ada yang mengurangi saldo).
   - Di chat Telegram/AI juga bisa ketik: `"top up dana 100 ribu dari bca"`.

5. **Tampilan UI yang Bersih (Tidak Membingungkan):**
   - Kartu atas `SafeToSpendCard` tetap fokus pada angka besar **Sisa Uang Aman untuk Jajan**.
   - Di bawah kartu utama, tampilkan baris kapsul *horizontal scroll* **"Dompet Saya"** yang ringkas:
     - Menampilkan nama + saldo tiap dompet + tombol `+ Dompet` dan `⇄ Top-Up`.
     - Mengetuk salah satu kapsul dompet membuka menu ringkas dompet itu: *Edit Saldo Dompet Ini*, *Pindah Saldo / Top-Up*, *Jadikan Dompet Utama*, atau *Hapus Dompet* (dengan konfirmasi 2 langkah).

---

### B. Fitur Screenshot (SS) via Bot Telegram (Gemini Vision)

1. **Kirim Satu per Satu Tetap Rapi:**
   - Pengguna bisa mengirim foto SS dari **BCA Mobile**, lalu foto SS dari **DANA**, lalu foto SS dari **ShopeePay** satu per satu kapan saja ke Bot Telegram (juga mendukung foto yang dikirim dengan atau tanpa *caption*).
   - Server mengunduh gambar sementara di memori dari Telegram (`getFile`), mengirimkannya ke Gemini (`inlineData` image), lalu **langsung membuang gambar dari memori** (tidak disimpan ke storage/database demi privasi).

2. **Deteksi Otomatis oleh Gemini Vision:**
   - Gemini membaca gambar dan menentukan:
     1. **Jenis Gambar:**
        - `balance_screen`: Tampilan halaman saldo utama aplikasi (BCA Mobile, myBCA, DANA, ShopeePay, GoPay, OVO, SeaBank, Jago, dll).
        - `transaction_proof`: Bukti pembayaran QRIS / transfer berhasil (1 transaksi).
        - `mutation_list`: Daftar riwayat mutasi beberapa transaksi.
     2. **Nama Aplikasi / Dompet yang Terdeteksi** (misal `"BCA Mobile"`, `"DANA"`, `"ShopeePay"`), dicocokkan (*fuzzy match*) dengan daftar dompet milik user.
        - *Jika user belum punya dompet tersebut di aplikasi:* Bot otomatis menawarkan pembuatan dompet baru tersebut beserta saldonya!
     3. **Nominal yang Terbaca.**

3. **Alur Konfirmasi Wajib dengan Tombol Inline Telegram (`callback_query`):**
   - Agar 100% aman dari salah baca angka oleh AI, bot **tidak langsung menulis ke database**, melainkan menyimpan *draft* sementara (`pending_bot_actions/{actionId}`, kedaluwarsa 15 menit) dan membalas dengan tombol pilihan di bawah pesan Telegram:

   - **Jika SS adalah Layar Saldo (`balance_screen`):**
     - Hitung `selisih = saldo_SS - saldo_dompet_tercatat`.
     - **Bila `selisih == 0`:**
       - Balas langsung: *"✅ Saldo **DANA** kamu (**Rp 80.000**) sudah sama persis dengan catatan AmanJajan!"*
     - **Bila `selisih < 0` (Uang asli lebih sedikit, misal kurang Rp 45.000 karena lupa catat jajan):**
       - Tampilkan info: `Dompet: DANA | Tercatat: Rp 125.000 -> Di SS: Rp 80.000 (Selisih -Rp 45.000)`
       - Tombol Inline:
         1. `🍔 Catat Rp 45.000 sbg Jajan (DANA)` *(masuk statistik jajan & saldo DANA jadi Rp 80.000)*
         2. `⚖️ Sesuaikan Saldo DANA Saja` *(pakai tipe `adjustment`, tidak masuk statistik jajan)*
         3. `❌ Batal`
     - **Bila `selisih > 0` (Uang asli lebih banyak, misal karena pembulatan `29.590 -> 30.000` atau uang masuk):**
       - Tampilkan info: `Dompet: BCA Mobile | Tercatat: Rp 1.200.000 -> Di SS: Rp 1.204.500 (Selisih +Rp 4.500)`
       - Tombol Inline:
         1. `⚖️ Sesuaikan Saldo Saja (+Rp 4.500)` *(cocok untuk efek pembulatan receh)*
         2. `💰 Catat sbg Uang Masuk (+Rp 4.500)`
         3. `❌ Batal`

   - **Jika SS adalah Bukti Bayar / Mutasi (`transaction_proof` / `mutation_list`):**
     - Otomatis abaikan / beri peringatan jika item adalah **Top-Up E-Wallet** (misal *VA DANA / ShopeePay* di mutasi BCA) agar tidak terhitung jajan dua kali.
     - Tampilkan daftar ringkas item + dompet asalnya, dengan tombol:
       1. `✅ Simpan ke AmanJajan`
       2. `❌ Batal`

   - Begitu tombol diklik pengguna, bot memproses ke Firestore, mengubah pesan konfirmasi menjadi ringkasan terbaru (`Saldo per Dompet`, `Saldo Total`, `Terkunci Wajib`, `Sisa Aman Jajan`), dan layar aplikasi web/PWA langsung ter-update *real-time*!

---

## 4. Checklist Teknis untuk Sesi Implementasi Kode Nanti

Saat berpindah ke model eksekusi kode, urutan pengerjaan yang disarankan agar bersih dan minim bug:

- [ ] **1. Skema & Tipe Data (`src/types/finance.ts` & `src/lib/wallets.ts`):**
  - Tambah interface `Wallet` (`id`, `user_id`, `name`, `category`, `is_default`, `created_at`).
  - Tambah daftar lengkap preset `WALLET_PRESETS` (Bank, E-Wallet, Tunai/Kartu) + helper *fuzzy matching* nama dompet (misal `"bca"` / `"m-bca"` -> `"BCA Mobile"`, `"spay"` / `"shopee"` -> `"ShopeePay"`).
  - Tambah field opsional `wallet_id?: string | null` pada `Transaction`, serta tipe transaksi `"transfer"` (atau pasangan penyesuaian antar dompet) yang tidak mengotori `totalJajan` maupun `totalIncome`.
- [ ] **2. Perhitungan Saldo per Dompet & Migrasi (`src/lib/format.ts`):**
  - Buat fungsi `computeWalletBalances(wallets, transactions)` yang menghitung saldo tiap dompet secara presisi dan menangani transaksi lama (`wallet_id == null`) agar otomatis terhubung ke dompet default tanpa selisih dengan `currentBalance`.
- [ ] **3. Komponen UI Multi-Dompet:**
  - Bar kapsul **Dompet Saya** di `FinanceApp.tsx` (di bawah `SafeToSpendCard`).
  - Modal Tambah/Edit Dompet dengan **Searchable Autocomplete Dropdown + Free Text Input** + opsi saldo awal.
  - Modal **Pindah / Top-Up Antar Dompet**.
  - Pemilih chip dompet di `ActionSheetModal.tsx` (saat catat jajan, uang masuk, edit saldo dompet, dan bayar tagihan).
- [ ] **4. Upgrade Gemini Parser & Vision (`src/lib/gemini-parser.ts`):**
  - Dukung `walletHint` dan intent `"transfer"` pada parser teks (`"makan 20rb pakai dana"`, `"top up dana 100rb dari bca"`).
  - Tambah fungsi `parseFinanceScreenshot(imageBase64, mimeType, caption)` dengan Gemini Vision (`gemini-3.5-flash-lite` / `gemini-3.8-flash`).
- [ ] **5. Upgrade Bot Telegram (`src/lib/telegram.ts` & `src/app/api/telegram/route.ts`):**
  - Tambah dukungan `photo` message (`getFile` -> download buffer di memori -> `parseFinanceScreenshot`).
  - Tambah dukungan `inline_keyboard` pada `sendMessage`, `editMessageText`, dan `answerCallbackQuery`.
  - Aktifkan `allowed_updates: ["message", "callback_query"]` pada webhook Telegram agar klik tombol konfirmasi terbaca.
- [ ] **6. Verifikasi Penuh:**
  - Uji `npm run lint` dan `npm run build` hingga bersih sebelum commit & push ke GitHub/Vercel.
