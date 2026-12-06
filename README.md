# KANA·DOJO — Belajar Hiragana, Katakana & Kamus Sehari-hari Jepang

Website belajar **Hiragana (`ひらがな`)**, **Katakana (`カタカナ`)**, dan **Kamus Situasi Sehari-hari** (minimarket/konbini, salam, makanan & restoran, transportasi, angka & waktu, kata kerja wajib, hingga darurat) dengan desain **Dark Neobrutalism** yang nyaman di mata dan **ramah mobile** (bottom navigation bar + PWA ready).

Dibangun dengan **stack paling ringan** (HTML + CSS + Vanilla JS murni, **0 dependency**, **0 build step**) agar bisa langsung di-deploy ke **Cloudflare Pages**.

## Fitur Lengkap

1. **01 · Baris per Baris (Hiragana & Katakana — Total 34 Baris)**
   - Switcher instan **`あ Hiragana` ↔ `ア Katakana`** di bagian atas (dengan progres terpisah untuk masing-masing aksara).
   - Urut dari 10 baris dasar (Gojūon), 5 baris Dakuten/Handakuten (`が〜ぱ` / `ガ〜パ`), hingga Kombinasi (`拗音`, `っ/ッ`, dan bunyi asing Katakana seperti `ファ・フェ・ティ`).
   - Kartu huruf + suara pengucapan Jepang (`ja-JP`, normal & pelan), jembatan keledai (mnemonic), asal Kanji, **tombol loncat ke huruf pasangan Hiragana↔Katakana**, serta **Kanvas Latihan Tulis** (support sentuh HP & mouse).
   - **Kombinasi Kata Progresif** per baris — hanya memakai huruf dari baris aktif + baris sebelumnya.
   - Toggle **Font: Cetak (`Noto Sans JP`) ↔ Tulis (`Klee One`)**.

2. **02 · Lab Kombinasi Kata & Frasa**
   - Pilih baris mana saja yang sedang dipelajari (preset `A + KA`, `Dikuasai`, `Semua Dasar`, `Semua`), lalu pelajari semua kata & frasa yang terbuka lewat **Daftar Kata**, **Flashcard**, atau **Frasa Pendek**.

3. **03 · Kamus & Situasi Sehari-hari (136 Entri · 7 Kategori)**
   - **🛒 Minimarket (Konbini)**: barang belanja, pembayaran, kalimat pembeli, hingga **pertanyaan yang biasa ditanyakan kasir** (*"Mau dihangatkan?"*, *"Perlu kantong?"*, *"Punya kartu poin?"*).
   - **👋 Salam & Harian**, **🍜 Makanan & Restoran** (termasuk cek halal `ぶたにく は はいっています か`), **🚆 Transportasi & Arah**, **🔢 Angka, Uang & Waktu**, **⚡ Kata Kerja & Sifat**, dan **🏨 Hotel & Bantuan Darurat**.
   - Dilengkapi pencarian instan, filter tipe (`Kata` / `Kalimat` / `Kasir`), **Favorit (`★`)**, audio normal & pelan, serta tombol **Kuis Kategori Ini**.

4. **04 · Kuis Latihan (5 Mode)**
   - Pilihan Ganda (`Kana → Romaji`), Ketik Romaji (`Kana → Ketik`), Tebak Bentuk (`Romaji → Kana`), **Baca Kombinasi Kata**, dan **Kuis Kamus Sehari-hari**.
   - Mendukung **Hiragana saja**, **Katakana saja**, atau **Campuran Hiragana + Katakana** + fitur **Latih yang Salah Saja**.

5. **05 · Tabel Lengkap Gojūon**
   - Peta penuh Hiragana & Katakana (Dasar 46, Dakuten 25, dan Yōon/Kombinasi) dengan popup detail, audio, dan pasangan aksaranya.

6. **Dukungan Mobile & PWA**
   - Fixed **Bottom Navigation Bar** ergonomis di layar HP (`<= 860px`), bar baris geser horizontal, kanvas tulis anti-scroll (`touch-action: none`), dan `manifest.json` untuk *Add to Home Screen*.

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
