# Checklist Pengujian Manual

Tes otomatis: `npm test` (logika progres, paritas server, backend) dan `npm run test:pages` (halaman).
Daftar di bawah untuk uji manual dengan Spreadsheet sungguhan. Centang setelah dicoba.

## A. Validasi progres (`proker/index.html`) — skenario utama
Siapkan 1 proker 4 minggu di panel admin (rencana otomatis 25/50/75/100).

- [ ] Minggu 1 isi **30%** → tersimpan.
- [ ] Minggu 2: slider/angka **tidak bisa di bawah 30**; ketik **20** lalu kirim → **ditolak** ("tidak boleh di bawah 30%").
- [ ] Minggu 2 isi **30%** tanpa catatan → **ditolak** (wajib catatan kendala). Dengan catatan → tersimpan.
- [ ] Ganti kolom minggu ke **4** saat minggu 3 kosong → proker tampil **terkunci** ("Isi minggu 3 lebih dulu").
- [ ] Minggu 3: dari 30% naik ke **80%** → muncul **konfirmasi** lonjakan (>40 poin); "Ya, simpan" → tersimpan; batal → tidak tersimpan.
- [ ] Naik tepat **+40 poin** → tidak ada peringatan.
- [ ] Buka lagi **minggu 2** (data lama) → hint menyebut batas atas = progres minggu 3; isi di atasnya → ditolak.
- [ ] Isi **100%** → status **Selesai**; minggu berikutnya **terkunci**.
- [ ] Centang **"Lewati proker ini minggu ini"** → proker itu tidak ikut terkirim.
- [ ] (Server) Kirim paksa lewat konsol: `Api.submitProgress({proker_id:1,minggu:2,progres:10})` → server menolak.

## B. Status & dashboard (`proker/admin.html`)
- [ ] Proker tanpa laporan → **Belum Mulai**.
- [ ] Realisasi lebih rendah ≥10 poin dari target → **Terlambat** (badge merah); selisih 9 → **Sesuai Target**.
- [ ] 4 kartu ringkasan (total, rata-rata, terlambat, selesai) sesuai tabel.
- [ ] Detail proker: grafik garis target (putus-putus emas) vs realisasi; tabel mingguan lengkap.
- [ ] "Hapus minggu terakhir" berfungsi; menghapus minggu tengah tidak ditawarkan.
- [ ] Tab **Target**: ubah target turun (mis. 50 → 40) → ditolak; "Reset linear" mengembalikan.
- [ ] Tab **Belum Lapor** dan **Laporan Kelompok** (ubah status) berfungsi.

## C. Login & hak akses
- [ ] Buka `*/admin.html` tanpa login → hanya form masuk.
- [ ] Sandi salah 5× → terkunci 15 menit.
- [ ] Akun **kordes** hanya melihat data desanya di `datawarga/admin.html`; `proker/admin.html` & `survey/admin.html` menolak ("Akses ditolak").
- [ ] Keluar → token hilang; tombol Back tidak menampilkan data.
- [ ] Tidak ada sandi/NIM/kunci di kode (cari `ADMIN_SANDI` → tidak ada).

## D. Data warga
- [ ] Foto berupa **tautan** (tidak ada tombol unggah); tautan bukan http(s) ditolak; tautan Drive terbuka dari panel admin.
- [ ] Pilih desa → daftar kelompok desa itu saja. Desil 1–5 memunculkan "anak ingin kuliah"; selain itu tersembunyi.
- [ ] NIK/KK 15 digit → ditolak; foto belum dipilih → ditolak.
- [ ] Kirim sukses → muncul di admin berstatus Menunggu; foto KK & rumah tampil (Drive, privat).
- [ ] Verifikasi/tolak per data dan massal; hapus data; unduh CSV (NIK tetap 16 digit).
- [ ] Laporan Cetak → Cetak/PDF rapi di A4.

## E. Survey potensi
- [ ] Wizard 8 langkah: tiap langkah wajib menolak kolom kosong; GPS terisi; langkah 6 meminta 1–3 tautan foto.
- [ ] Data masuk ke tab `survey_potensi`; tautan foto terbuka dari panel admin; hapus data; CSV; laporan cetak.

## F. Tampilan
- [ ] HP (lebar 360px): navbar bisa dibuka (tombol Menu), tabel bisa digeser, tombol ≥44px, tak ada geser horizontal halaman.
- [ ] Semua teks Arial; tidak ada permintaan jaringan ke fonts.googleapis.com / supabase.co (tab Network).
- [ ] Penghargaan **Juara 1 Bojonegoro Innovative Award 2026** tampil di hero beranda dan footer semua halaman, terbaca di HP.
- [ ] Tidak ada kata "Korcam" di halaman manapun; `struktur.html` menampilkan Tim Pengembang Web.

## G. Ketahanan
- [ ] Matikan internet → pesan ramah ("Tidak dapat terhubung…"), bukan layar kosong.
- [ ] `API_URL` belum diisi → peringatan kuning jelas di halaman.
- [ ] Dua orang mengirim laporan bersamaan → keduanya tersimpan (LockService).

## H. Super Admin (`/admin/`) dan tampilan baru
- [ ] Tidak ada tautan/tombol "Panel Admin" di beranda, proker, data warga, survey, struktur.
- [ ] `/admin/` hanya bisa dibuka akun Pengembang Web (kordes → "Akses ditolak").
- [ ] Tiap tab (Proker / Data Warga / Survey Potensi): **tambah, ubah, hapus**, pencarian, jumlah data.
- [ ] Proker: tombol **Progres** → edit progres tetap mengikuti aturan kumulatif.
- [ ] Unduh **CSV** per tab dan **Excel** per tab (sheet tambahan di Proker: Progres Mingguan & Laporan Kelompok); **Unduh semua (Excel)** berisi 5 sheet. NIK/KK tetap 16 digit.
- [ ] Palet maroon–emas di semua halaman; card layanan sejajar tinggi & rapi di HP (360px).
- [ ] Piala kecil + keterangan **Juara 1 / Bojonegoro Innovative Award 2026** hanya di hero beranda; melayang pelan; tidak ada animasi bila *reduce motion* aktif; rapi di HP.
- [ ] Nama **Portal Digital KKM IKIP PGRI Bojonegoro** tampil di judul tab, navbar, hero, footer.
