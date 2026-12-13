# Portal Digital KKM IKIP PGRI Bojonegoro (v2.1)

Web statis (HTML/CSS/JS murni) dengan **Google Spreadsheet** sebagai database dan
**Google Apps Script** sebagai backend REST JSON. Tanpa Supabase, tanpa framework.

```
portal-kkm-kedewan/
├── index.html · struktur.html
├── admin/        index.html (SUPER ADMIN — tidak ditautkan dari halaman publik)
├── proker/       index.html (lapor)      · admin.html
├── datawarga/    index.html (formulir)   · admin.html · laporan.html
├── survey/       index.html (formulir)   · admin.html · laporan.html
├── assets/
│   ├── css/style.css            ← SATU-SATUNYA CSS
│   ├── js/config.js             ← URL Web App (satu konstanta)
│   ├── js/api.js                ← satu wrapper ke Apps Script
│   ├── js/progress.js           ← logika progres kumulatif (fungsi murni)
│   ├── js/ui.js · auth.js       ← kerangka halaman, komponen, login
│   ├── js/pages/*.js            ← logika per halaman
│   └── img/ (logo-kkm.png, foto/)
├── apps-script/Code.gs          ← backend lengkap
├── docs/SETUP.md · CHECKLIST-PENGUJIAN.md
└── tests/                       ← tes otomatis (npm test)
```

Mulai dari **`docs/SETUP.md`**.

---

---

## Revisi putaran 2 (v2.1)

| # | Permintaan | Yang dikerjakan |
|---|---|---|
| 1, 4 | Tampilan kasar, card kurang proporsional | `style.css` ditulis ulang: jarak/ukuran konsisten, card radius 16px dengan tinggi sejajar di grid, ikon pada kartu layanan, kartu statistik dengan label di atas angka, foto tim 112px, tabel & modal dirapikan, stepper ringkas di HP. |
| 2 | Palet lama | Kembali ke palet asli proyek: maroon `#4a0e18–#9c2233`, emas `#c9a227`, kertas `#fbf5f5` (dari `design-system.css` lama). |
| 3 | Emblem padi & kapas jelek, posisi salah | Digambar ulang sebagai **medali bulat** (padi kiri, kapas kanan, bintang tengah, menyatu di bawah). Dipindah ke **banner tersendiri di beranda**; dihapus dari hero dan footer. |
| 5 | Gambar berupa link | Semua unggah foto dihapus (kode & Drive). Form meminta tautan; server hanya menerima `http(s)`. Kolom sheet: `foto_kk_url`, `foto_rumah_url`, `foto_urls`. |
| 6 | Panel admin disembunyikan | Tidak ada tautan ke admin di halaman publik; halaman admin `noindex`. (Bukan pengaman — pengaman tetap login + hak akses server.) |
| 7 | Card ala winatra.netlify.app | Lihat catatan di bawah. |
| 8 | Halaman super admin | `/admin/`: CRUD + ekspor (CSV per tab, Excel per tab, Excel semua sumber = 5 sheet) untuk Monitoring Proker, Data Warga, Survey Potensi. |
| 9 | Ganti nama | **Portal Digital KKM IKIP PGRI Bojonegoro** di judul tab, navbar, hero, footer, konfigurasi, API. |

**Putaran 3:** emblem medali padi-kapas diganti **piala SVG buatan Anda** (`assets/img/piala-emas.svg`, dipotong rapi, metadata C2PA dibuang, font Arial). Dipasang kecil di sisi kanan hero beranda dengan keterangan "Juara 1" di bawahnya dan animasi melayang + miring pelan (mati otomatis bila perangkat memilih *reduce motion*). Banner besar di bawah dihapus.

**Catatan jujur tentang poin 7:** situs winatra adalah aplikasi satu-halaman (CSS & kartunya dirender JavaScript), sehingga
saya tidak dapat membaca desain kartunya dari sini — hanya terbaca warna temanya (cokelat `#5A3A22`). Saya menerapkan gaya
card modern yang bersih dengan palet maroon–emas Anda. Kirim tangkapan layar kartu winatra bila ingin dicocokkan lebih persis
(radius, bayangan, tata letak ikon/gambar).

**Hak akses super admin (server):** Pengembang Web kini boleh membuat/mengubah/menghapus data warga dan survey potensi
secara penuh (validasi server tetap berlaku). Kordes tetap hanya mengubah status verifikasi desanya.
**Ekspor Excel** memakai SheetJS dari cdnjs (dimuat saat tombol ditekan); bila diblokir jaringan, gunakan CSV.

## Langkah 0 — Hasil audit proyek lama (putaran 1)

| Modul | Halaman | Fitur | Database lama |
|---|---|---|---|
| Hub | `index.html`, `struktur.html` | menu 3 modul; struktur Korcam (3 orang, data tertanam di HTML) | — |
| `proker/` | lapor (stepper 4 langkah), admin | lapor progres per proker per minggu (slider), dashboard, kelola proker | Supabase: `proker_kelompok`, `proker_master`, `proker_laporan` |
| `datawarga/` | formulir, admin, laporan cetak | pendataan rumah tangga + 2 foto; verifikasi (massal), detail, hapus, ekspor Excel, laporan PDF | Supabase: `desa`, `kelompok`, `survey_rumah_tangga`, `admin_profil` + Auth + Storage `bukti-survey` |
| `survey/` | formulir 8 langkah, admin, laporan cetak | survei potensi + GPS + 1–3 foto, filter, CSV, lightbox, laporan | **project Supabase kedua**: `survey_data` + Storage `survey-photos` |

Temuan penting:
- **Logika progres lama**: tiap laporan = baris baru berisi persen yang berdiri sendiri; minggu diketik bebas; tanpa validasi, tanpa target, bisa duplikat/turun/loncat. Ada di `proker/js/app.js` (slider) dan `shared.js` (`apiPostLaporan`).
- **Struktur Korcam**: `struktur.html` (data tertanam), `proker/js/config.js` (`TIM_KORCAM`), menu/kop, peran `korcam` di skema datawarga, ±79 kemunculan di 23 file.
- **Masalah keamanan lama**: kunci Supabase dan **NIM + sandi admin plaintext** ada di JS publik (`ADMIN_NIM/ADMIN_SANDI`, di 2 modul) — sudah dihapus total.
- 4 file CSS terpisah + `<style>` di hub + Google Fonts (3 keluarga font); logo yang sama tersalin 4×.

---

## Ringkasan perubahan per poin

1. **CSS tunggal** — semua `.css`, `<style>`, dan inline style statis dihapus. `assets/css/style.css`: tokens `:root` (warna, spacing 4/8px, radius, shadow, font, breakpoint), mobile-first, komponen `.navbar .page-header .section .card .stat-card .table .btn(-primary/-secondary/-danger) .badge .form-group .input .modal .progress-bar .empty-state .footer`. (Palet putaran 1 navy diganti maroon–emas di putaran 2.) (Inline `style` yang tersisa hanya lebar progress bar yang dinamis.)
2. **Kerangka seragam** — `ui.js` memasang navbar, page header (judul+deskripsi), `.section`, footer di semua 10 halaman dari atribut `<body data-*>`. Ada empty state, loading state (spinner + bar atas), dan pesan error ramah di semua halaman.
3. **Monitoring kumulatif** — `assets/js/progress.js` (`getMinAllowed`, `getMaxAllowed`, `validateProgress`, `computeStatus`, dll., berkomentar). Aturan a–f diterapkan di UI **dan** di server. Slider+angka dengan batas otomatis dan hint. Target mingguan (`rencana_mingguan`, linear otomatis, bisa diedit). Status otomatis, progress bar bermarka target, grafik garis SVG, dashboard 4 ringkasan.
4. **Google Sheets** — `apps-script/Code.gs` (doGet/doPost; list/create/update/delete; LockService; validasi progres server; login hash+garam; sesi token; unggah foto ke Drive), `assets/js/api.js` (satu wrapper, POST `text/plain`, URL di `config.js`), semua pemanggilan Supabase dimigrasi. Panduan: `docs/SETUP.md`.
5. **Arial** — satu deklarasi di `:root`; Google Fonts dihapus.
6. **Korcam → Pengembang Web** — menu, halaman, kop, label, peran, komentar, sheet; `struktur.html` kini "Struktur Pengembang Web" dengan deskripsi tugas. Pencarian global `korcam` = **0 hasil**.
7. **Penghargaan** — medali padi & kapas (SVG inline buatan sendiri) dengan teks "Juara 1 Bojonegoro Innovative Award 2026" (kini banner tersendiri di beranda, lihat revisi putaran 2).

## File

**Dibuat:** seluruh isi folder ini. **Dihapus (dari proyek lama):** `shared/css/design-system.css`, `proker/css/style.css`, `datawarga/css/*.css`, `survey/style.css`, semua `supabase/schema.sql`, semua `config.js` lama (kunci Supabase & sandi), `datawarga/assets/*`, logo duplikat (`logo-kkn.png`, `logo-ikip.png`, `logo-korcam.png`), folder `.git` tidak disalin, folder kosong `survey_admin_new/`, 3 README lama. **Diubah/ditulis ulang:** semua HTML dan JS (13.700 baris lama → arsitektur baru).

## Asumsi (silakan koreksi)

- **Peran `korcam` → `pengembang_web`** (akses semua desa). Peran `kordes` tetap (satu desa). Istilah panjang "Koordinator Kecamatan" juga diganti, karena menunjuk entitas yang sama. Teks pada gambar logo (“Koordinator Kecamatan KKM”) tidak diubah — itu logo program; file diganti nama `logo-kkm.png`.
- **Tugas tim Pengembang Web** adalah rancangan saya (Ketua Tim / Konten & Dokumentasi / Data & Pengujian). Edit di tab `struktur` tanpa menyentuh kode.
- **Nama**: halaman lama tidak konsisten ("Johan Dwi Setyo Utomo" vs "Johan Dwi Murtopo"; "Adinda Putri Handayani" vs "Adinda Handayani"). Saya pakai versi `struktur.html`. Mohon dikonfirmasi.
- **Jumlah minggu proker** bawaan 8 (1–24, per proker). Rencana linear: minggu w → round(100·w/N). "Terlambat" dibandingkan pada minggu terakhir yang dilaporkan.
- **Laporan progres tetap publik** (seperti sebelumnya, tanpa login), termasuk edit minggu lama. Jika ingin hanya admin yang boleh mengedit minggu lama, ubah `POLICY`/`submitProgress_`.
- Progres pendataan & "butuh bantuan" dipisah ke tab `laporan_kelompok` (per kelompok per minggu), karena bukan bagian progres proker.
- **Ekspor**: Excel (ExcelJS) diganti **CSV** (terbuka di Excel) untuk menghapus dependensi pihak ketiga; NIK/KK diberi awalan `'` agar tetap 16 digit. Laporan cetak datawarga **tanpa foto rumah** (kini foto berupa tautan; ditampilkan sebagai tautan di panel admin).
- Foto berupa **tautan** (putaran 2). Foto KK memuat data pribadi: sarankan pengirim membagikannya hanya ke email admin.
- Data lama Supabase **tidak dimigrasikan otomatis** (tidak ada akses ke database Anda). Ekspor CSV dari Supabase lalu tempel ke tab yang sepadan; ID foto lama tidak berlaku.

## Keterbatasan yang jujur
- Sudah diuji: logika progres (13 tes), paritas server↔front-end (4.000 kasus acak), backend dengan tiruan Google (29 tes), 11 halaman + alur Super Admin di jsdom (27 tes). **Belum diuji** di Apps Script/Drive/browser sungguhan — gunakan `docs/CHECKLIST-PENGUJIAN.md`.
- Apps Script berkuota (permintaan harian, 1–3 detik/permintaan). Cukup untuk 10 kelompok; bukan untuk ribuan pengguna serentak.
- Perlindungan tebak sandi bersifat per nama pengguna; pengunjung publik (form) tidak dibatasi per IP (Apps Script tidak menyediakannya) — hanya batas global unggahan foto/jam.
