# Panduan Setup — Google Spreadsheet + Apps Script

Waktu: sekitar 15 menit. Tidak perlu server; frontend cukup di-hosting statis
(GitHub Pages, Netlify, Cloudflare Pages, dsb).

## 1. Buat spreadsheet
1. Buka <https://sheets.google.com> → **Kosong** → beri nama, mis. `Database Portal Digital KKM`.
2. Tab bawaan boleh dibiarkan; skrip akan membuat tab yang dibutuhkan.

## 2. Tempel kode backend
1. Di spreadsheet: **Ekstensi → Apps Script** (skrip otomatis *terikat* ke spreadsheet ini).
2. Hapus isi `Code.gs`, tempel seluruh isi file `apps-script/Code.gs`, klik **Simpan**.

## 3. Buat tab, header, dan data awal
1. Pilih fungsi **`setupAwal`** di dropdown atas editor → **Jalankan**.
2. Beri izin saat diminta (akses Spreadsheet). Muncul peringatan "belum diverifikasi"?
   Klik **Lanjutan → Buka (tidak aman)** — ini skrip milik Anda sendiri.
3. Hasilnya: 10 tab berikut (header kolom persis seperti di bawah), 5 desa, 10 kelompok
   (2 per desa — **edit tab `kelompok` bila pembagian sebenarnya berbeda**), 3 anggota
   dan `struktur`. Tidak ada folder Drive: foto dikirim sebagai **tautan**.

## 4. Buat akun (tanpa sandi di front-end)
**Cara cepat — semua akun sekaligus:**
1. Pilih fungsi **`buatSemuaAkunAwal`** → **Jalankan**.
2. Buka **Execution log** (Log eksekusi) di bagian bawah editor. Di situ tampil daftar
   `username | sandi | peran`. **Salin sekarang** ke pengelola sandi — sandi tidak dapat dilihat lagi
   (di sheet hanya tersimpan hash).
3. Akun yang dibuat:

   | Username | Peran | Akses |
   |---|---|---|
   | `superadmin` | Pengembang Web | penuh: `/admin/` + semua panel |
   | `admin` | Pengembang Web | sama dengan superadmin (dua akun agar bisa dipisah per orang) |
   | `kordes_hargomulyo`, `kordes_kedewan`, `kordes_beji`, `kordes_wonocolo`, `kordes_kawengan` | Kordes | hanya data warga desanya |

4. Lupa sandi / ingin ganti: jalankan `buatSemuaAkunAwal` lagi — **semua** sandi diganti baru.
   (Untuk satu akun saja, pakai cara manual: isi `ADMIN_AWAL` atau `KORDES_AWAL`, jalankan
   `buatAdminPertama` / `buatKordes`, lalu kosongkan lagi.)

> Hanya ada dua peran: **Pengembang Web** (akses penuh) dan **Kordes** (satu desa). `admin` dan
> `superadmin` sengaja berperan sama; pemisahan hak di antara keduanya belum ada.

## 5. Deploy sebagai Web App
1. **Deploy → New deployment → Select type: Web app**.
2. *Execute as*: **Me**. *Who has access*: **Anyone**.
3. **Deploy**, lalu salin **Web app URL** (berakhiran `/exec`).
4. Setiap kali mengubah `Code.gs`: **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**
   (URL tidak berubah).

## 6. Hubungkan front-end
Buka `assets/js/config.js`, ganti:
```js
API_URL: "https://script.google.com/macros/s/XXXXXXXX/exec",
```
Uji: buka URL itu di browser + `?action=ping` → harus tampil JSON `{"ok":true,...}`.

## 7. Hosting
Unggah folder proyek ke hosting statis (GitHub Pages, Netlify, Cloudflare Pages, dsb).
Bagikan `index.html` ke pengguna. **Tidak ada tombol/menu menuju panel admin di halaman publik** —
buka langsung lewat alamat berikut (simpan sebagai bookmark, jangan disebar):

| Halaman | Alamat | Siapa |
|---|---|---|
| Super Admin (CRUD + ekspor 3 sumber) | `/admin/` | Pengembang Web |
| Panel Monitoring Proker | `/proker/admin.html` | Pengembang Web |
| Panel Data Warga | `/datawarga/admin.html` | Pengembang Web, Kordes (desanya) |
| Panel Survey Potensi | `/survey/admin.html` | Pengembang Web |

Menyembunyikan tautan **bukan pengaman**; pengamannya adalah login + pemeriksaan hak akses di server.
Halaman admin juga diberi `noindex` agar tidak muncul di mesin pencari.

## 8. Foto = tautan
Form tidak lagi mengunggah file. Pengirim mengunggah foto ke Google Drive, mengatur akses
*"Siapa saja yang memiliki link"* (atau membagikan ke email admin untuk foto KK), lalu menempel tautannya.
Isi `EMAIL_ADMIN` di `config.js` agar alamat admin tampil di petunjuk formulir. Server hanya menerima
tautan `http(s)://` (tautan `javascript:`/`data:` ditolak).

---

## Struktur sheet (1 tab = 1 tabel)

Semua tabel punya `id`, `created_at`, `updated_at`. Seluruh sel berformat **teks**
(agar NIK/KK tidak kehilangan angka 0 di depan).

| Tab | Kolom (urut persis) |
|---|---|
| `users` | id, username, nama, role, desa_id, password_hash, salt, aktif, created_at, updated_at |
| `desa` | id, nama, urutan, created_at, updated_at |
| `kelompok` | id, nomor, desa_id, nama_ketua, keterangan, created_at, updated_at |
| `struktur` | id, urutan, peran, nama, foto, tugas, created_at, updated_at |
| `proker` | id, kelompok_id, nama_proker, deskripsi, jumlah_minggu, created_at, updated_at |
| `rencana_mingguan` | id, proker_id, minggu, target_persen, created_at, updated_at |
| `monitoring_mingguan` | id, proker_id, minggu, progres_persen, catatan_kendala, dilaporkan_oleh, created_at, updated_at |
| `laporan_kelompok` | id, kelompok_id, minggu, progres_pendataan, butuh_bantuan, kendala_umum, status, created_at, updated_at |
| `survey_rumah_tangga` | id, kelompok_id, desa_id, nama_kepala_keluarga, nomor_kk, nik, pekerjaan, alamat, rt, rw, foto_kk_url, foto_rumah_url, status_desil, anak_ingin_kuliah, rumah_lantai_tanah, belum_ada_listrik, anak_tidak_sekolah, nama_anak_tidak_sekolah, status_verifikasi, catatan_admin, created_at, updated_at |
| `survey_potensi` | id, nama_surveyor, no_whatsapp, kelompok_kkm, desa, dusun, nama_objek, kategori, latitude, longitude, link_lokasi, potensi, kondisi, permasalahan, foto_urls, jarak_kecamatan, kondisi_jalan, akses_kendaraan, fasilitas, jam_operasional, tiket_masuk, pengelola, kontak_pengelola, keunikan, rencana_pengembangan, kendala_utama, created_at, updated_at |

Catatan: `nama_anak_tidak_sekolah` berisi JSON array; `foto_urls` berisi 1–5 tautan foto, satu per baris.
**Jangan mengedit sheet `monitoring_mingguan` / `rencana_mingguan` langsung** — pakai panel admin agar
aturan progres tetap terjaga.

## Kontrak API (ringkas)

Semua `POST` ke URL Web App, `Content-Type: text/plain`, body JSON; balasan `{ok, data}` / `{ok:false, error:{code,message,details}}`.

| action | Akses | Keterangan |
|---|---|---|
| `ping`, `list`, `list_many`, `get` | publik untuk tabel publik; admin untuk tabel lain | `list` menerima `filter`, `order_by`, `order_dir` |
| `create` / `update` / `delete` / `update_many` | sesuai tabel `POLICY` di Code.gs | validasi & pembersihan data di server. Pengembang Web: CRUD penuh data warga & survey potensi; Kordes: hanya status verifikasi desanya |
| `submit_progress` | publik | validasi progres kumulatif + LockService |
| `delete_progress`, `save_plan` | Pengembang Web | hapus minggu terakhir; simpan target mingguan |
| `submit_kelompok` | publik | upsert laporan tingkat kelompok |
| `login`, `logout`, `me`, `change_password` | — | sesi berupa token acak (6 jam) |

## Pemecahan masalah
- **"Alamat server belum diatur"** → `API_URL` di `config.js` belum diisi / salah.
- **"Balasan server tidak dapat dibaca"** → Web App belum di-deploy dengan akses *Anyone*, atau lupa *New version* setelah ubah kode.
- **"Tab '…' belum ada"** → jalankan `setupAwal()` lagi (aman diulang; data tidak ditimpa).
- **"Terlalu banyak percobaan gagal"** → tunggu 15 menit (perlindungan tebak sandi).
- **Tautan foto tidak terbuka untuk admin** → akses file di Drive masih *Terbatas*; minta pengirim mengubah ke *Siapa saja yang memiliki link* atau bagikan ke email admin.
- **Tombol Excel gagal** → pustaka SheetJS dimuat dari cdnjs; bila diblokir jaringan, pakai tombol CSV.
- **Lambat sedikit?** Apps Script wajar membutuhkan 1–3 detik per permintaan; data master di-cache 5 menit di browser.
