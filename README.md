# Limau Kana — Belajar Hiragana, Katakana & Kamus Sehari-hari Jepang

Website belajar **Hiragana (`ひらがな`)**, **Katakana (`カタカナ`)**, dan **Kamus Situasi Sehari-hari** (minimarket/konbini, salam, makanan & restoran, transportasi, angka & waktu, kata kerja wajib, hingga darurat). Bagian dari keluarga produk **Limau**, dengan design system **Ink & Lime**: mode terang dan gelap, **ramah mobile** (bottom navigation bar + PWA ready).

Design system: token warna disalin dari Limau Design System (salinan di repo `limau-topup`, file `src/app/globals.css`). Lime hanya untuk satu aksi utama dan penanda aktif. Item yang dipilih berubah jadi warna ink. Tanpa shadow; kedalaman datang dari tingkat surface dan garis tipis.

Dibangun dengan **stack paling ringan** (HTML + CSS + Vanilla JS murni, **0 dependency**, **0 build step**) agar bisa langsung di-deploy ke **Cloudflare Pages**.

## Fitur Lengkap

1. **01 · Baris per Baris (Hiragana & Katakana — Total 34 Baris)**
   - Switcher instan **`あ Hiragana` ↔ `ア Katakana`** di bagian atas (dengan progres terpisah untuk masing-masing aksara).
   - Urut dari 10 baris dasar (Gojūon), 5 baris Dakuten/Handakuten (`が〜ぱ` / `ガ〜パ`), hingga Kombinasi (`拗音`, `っ/ッ`, dan bunyi asing Katakana seperti `ファ・フェ・ティ`).
   - Kartu huruf + suara pengucapan Jepang (`ja-JP`, normal & pelan), jembatan keledai (mnemonic), asal Kanji, **tombol loncat ke huruf pasangan Hiragana↔Katakana**, serta **Kanvas Latihan Tulis** (support sentuh HP & mouse).
   - **Kombinasi Kata Progresif** per baris (±15 kata per baris: 254 kata Hiragana, 238 kata Katakana) — hanya memakai huruf dari baris aktif + baris sebelumnya.
   - Toggle **Font: Cetak (`Noto Sans JP`) ↔ Tulis (`Klee One`)**.

2. **02 · Lab Kombinasi Kata & Frasa**
   - Pilih baris mana saja yang sedang dipelajari (preset `A + KA`, `Dikuasai`, `Semua Dasar`, `Semua`), lalu pelajari semua kata & frasa yang terbuka lewat **Daftar Kata**, **Flashcard**, atau **Frasa Pendek** (37 frasa Hiragana, 32 frasa Katakana).

3. **03 · Kamus & Situasi Sehari-hari (313 Entri · 12 Kategori)**
   - **🛒 Minimarket (Konbini)**: barang belanja, pembayaran, kalimat pembeli, hingga **pertanyaan yang biasa ditanyakan kasir** (*"Mau dihangatkan?"*, *"Perlu kantong?"*, *"Punya kartu poin?"*).
   - **👋 Salam & Harian**, **🍜 Makanan & Restoran** (termasuk cek halal `ぶたにく は はいっています か`), **🚆 Transportasi & Arah**, **🔢 Angka, Uang & Waktu**, **⚡ Kata Kerja & Sifat**, **🏨 Hotel & Bantuan Darurat**, **Perkenalan Diri**, **Belanja & Pakaian**, **Kesehatan & Apotek**, **Cuaca & Musim**, dan **Keluarga & Orang**.
   - Dilengkapi pencarian instan, filter tipe (`Kata` / `Kalimat` / `Kasir`), **Favorit (`★`)**, audio normal & pelan, serta tombol **Kuis Kategori Ini**.

4. **04 · Kuis Latihan (5 Mode)**
   - Pilihan Ganda (`Kana → Romaji`), Ketik Romaji (`Kana → Ketik`), Tebak Bentuk (`Romaji → Kana`), **Baca Kombinasi Kata**, dan **Kuis Kamus Sehari-hari**.
   - Mendukung **Hiragana saja**, **Katakana saja**, atau **Campuran Hiragana + Katakana** + fitur **Latih yang Salah Saja**.
   - Mode ketik: jawaban dicek otomatis saat diketik. Jawaban benar langsung lanjut ke soal berikutnya setelah 2 detik. Arti kata dan contoh kata baru muncul setelah ada hasil benar/salah.

5. **05 · Tabel Lengkap Gojūon**
   - Peta penuh Hiragana & Katakana (Dasar 46, Dakuten 25, dan Yōon/Kombinasi) dengan popup detail, audio, dan pasangan aksaranya.

6. **Dukungan Mobile & PWA**
   - Fixed **Bottom Navigation Bar** ergonomis di layar HP (`<= 860px`), bar baris geser horizontal, kanvas tulis anti-scroll (`touch-action: none`), dan `manifest.json` untuk *Add to Home Screen*.
   - **Mode terang & gelap**: awalnya mengikuti setting device, lalu bisa diganti lewat tombol di topbar (pilihan disimpan di `localStorage`).
   - **Mute suara**: tombol speaker di topbar mematikan semua suara, termasuk tombol audio. Pilihan disimpan di `localStorage`.

---

## Cara Deploy ke Cloudflare Pages (1 Menit)

### Opsi 1 — Drag & Drop (Tercepat)
1. Buka [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Upload assets**.
2. Drag & drop seluruh folder ini, lalu klik **Deploy site**.

### Opsi 2 — GitHub Auto-Deploy
- **Framework preset**: `None`
- **Build command**: *(kosongkan)*
- **Build output directory**: `/`

### Opsi 3 — Wrangler CLI
```bash
npx wrangler pages deploy . --project-name=kana-dojo
```
