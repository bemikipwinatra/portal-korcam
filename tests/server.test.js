// Uji integrasi Code.gs (dengan tiruan Google). Jalankan: node tests/server.test.js
const assert = require("assert");
const { createServer } = require("./mock-gas");
let n = 0; const ok = (name, fn) => { fn(); n++; console.log("  ok  " + name); };

const S = createServer();
S.setup();
S.addUser("dev", "Sandi-Kuat-123", "Dev", "pengembang_web", null);
S.addUser("kordes1", "Sandi-Kuat-456", "Kordes Beji", "kordes", 3);

const login = (u, p) => S.call({ action: "login", username: u, password: p });
const dev = login("dev", "Sandi-Kuat-123").data.token;
const kordes = login("kordes1", "Sandi-Kuat-456").data.token;

ok("seed: 5 desa, 10 kelompok, 3 struktur (publik)", () => {
  const r = S.call({ action: "list_many", tables: ["desa", "kelompok", "struktur"] }).data;
  assert.strictEqual(r.desa.length, 5); assert.strictEqual(r.kelompok.length, 10); assert.strictEqual(r.struktur.length, 3);
  assert.ok(r.struktur.every((x) => !/korcam/i.test(JSON.stringify(x))));
});
ok("login: sandi salah ditolak, terkunci setelah 5 gagal", () => {
  for (let i = 0; i < 5; i++) assert.strictEqual(login("dev", "salah").error.code, "INVALID_LOGIN");
  assert.strictEqual(login("dev", "Sandi-Kuat-123").error.code, "LOCKED");
});
ok("tabel users tidak bisa dibaca lewat API", () => {
  assert.strictEqual(S.call({ action: "list", table: "users", token: dev }).error.code, "FORBIDDEN");
});

// --- proker & validasi progres
const proker = S.call({ action: "create", table: "proker", token: dev, data: { kelompok_id: 1, nama_proker: "Bimbel", jumlah_minggu: 4 } }).data;
const sub = (minggu, progres, catatan, extra) => S.call(Object.assign({ action: "submit_progress", proker_id: proker.id, minggu, progres, catatan: catatan || "" }, extra));

ok("proker baru otomatis punya rencana linear 25/50/75/100", () => {
  const r = S.call({ action: "list", table: "rencana_mingguan" }).data.filter((x) => x.proker_id === proker.id);
  assert.strictEqual(JSON.stringify(r.map((x) => x.target_persen)), "[25,50,75,100]");
});
ok("minggu 1 = 30% tersimpan (publik)", () => assert.ok(sub(1, 30).ok));
ok("30% -> 20% DITOLAK", () => assert.strictEqual(sub(2, 20, "x").error.code, "VALIDATION"));
ok("minggu dilompati DITOLAK", () => assert.ok(/minggu 2/i.test(sub(3, 50).error.message)));
ok("stagnan tanpa catatan DITOLAK; dengan catatan OK", () => {
  assert.ok(/catatan/i.test(sub(2, 30).error.message));
  assert.ok(sub(2, 30, "Hujan seminggu").ok);
});
ok("lonjakan >40 butuh konfirmasi, lalu lolos", () => {
  assert.strictEqual(sub(3, 90).error.code, "NEEDS_CONFIRM");
  assert.ok(sub(3, 90, "", { confirmed_leap: true }).ok);
});
ok("edit minggu 2 tidak boleh melewati minggu 3 (90)", () => {
  assert.strictEqual(sub(2, 95, "x", { confirmed_leap: true }).error.code, "VALIDATION");
  assert.ok(sub(2, 60, "", { confirmed_leap: true }).ok);
});
ok("progres kosong ditolak (bukan dianggap 0)", () => assert.strictEqual(sub(4, "").error.code, "VALIDATION"));
ok("100% mengunci minggu berikutnya", () => {
  assert.ok(sub(4, 100, "", { confirmed_leap: true }).ok);
  assert.ok(/Terkunci|hanya 4 minggu/.test(sub(5, 100, "x").error.message));
});
ok("hapus progres hanya minggu terakhir (admin)", () => {
  assert.strictEqual(S.call({ action: "delete_progress", proker_id: proker.id, minggu: 2, token: dev }).error.code, "VALIDATION");
  assert.strictEqual(S.call({ action: "delete_progress", proker_id: proker.id, minggu: 4 }).error.code, "UNAUTHORIZED");
  assert.ok(S.call({ action: "delete_progress", proker_id: proker.id, minggu: 4, token: dev }).ok);
});
ok("rencana: target turun ditolak; tulis langsung ke monitoring ditolak", () => {
  assert.strictEqual(S.call({ action: "save_plan", proker_id: proker.id, token: dev, plans: [{ minggu: 1, target: 50 }, { minggu: 2, target: 40 }] }).error.code, "VALIDATION");
  assert.ok(["FORBIDDEN", "UNAUTHORIZED"].includes(S.call({ action: "create", table: "monitoring_mingguan", token: dev, data: { proker_id: 1, minggu: 1, progres_persen: 100 } }).error.code));
});
ok("tulis proker tanpa login ditolak", () => assert.strictEqual(S.call({ action: "create", table: "proker", data: { kelompok_id: 1, nama_proker: "x" } }).error.code, "UNAUTHORIZED"));

// --- data warga
const warga = (o) => Object.assign({ kelompok_id: 5, desa_id: 3, nama_kepala_keluarga: "Budi", nomor_kk: "3522010101010001", nik: "3522010101010002", pekerjaan: "Petani", alamat: "Dsn A", rt: "1", rw: "2", status_desil: "3", rumah_lantai_tanah: true, belum_ada_listrik: false, anak_tidak_sekolah: true, nama_anak_tidak_sekolah: ["Ani"], status_verifikasi: "terverifikasi", foto_kk_url: "https://drive.google.com/file/d/AAA/view", foto_rumah_url: "https://drive.google.com/file/d/BBB/view" }, o);
ok("publik boleh kirim data warga; status dipaksa 'menunggu'", () => {
  const r = S.call({ action: "create", table: "survey_rumah_tangga", data: warga() });
  assert.ok(r.ok); assert.deepStrictEqual(Object.keys(r.data), ["id"]);
});
ok("NIK 15 digit & kelompok tak cocok desa ditolak", () => {
  assert.strictEqual(S.call({ action: "create", table: "survey_rumah_tangga", data: warga({ nik: "123" }) }).error.code, "VALIDATION");
  assert.strictEqual(S.call({ action: "create", table: "survey_rumah_tangga", data: warga({ desa_id: 1 }) }).error.code, "VALIDATION");
});
ok("publik TIDAK bisa membaca data warga", () => assert.strictEqual(S.call({ action: "list", table: "survey_rumah_tangga" }).error.code, "UNAUTHORIZED"));
ok("kordes Beji melihat data Beji; desa lain tersembunyi", () => {
  S.call({ action: "create", table: "survey_rumah_tangga", data: warga({ kelompok_id: 1, desa_id: 1, nik: "3522010101010009" }) });
  const mine = S.call({ action: "list", table: "survey_rumah_tangga", token: kordes }).data;
  assert.ok(mine.length === 1 && mine[0].desa_id === 3);
  assert.strictEqual(S.call({ action: "list", table: "survey_rumah_tangga", token: dev }).data.length, 2);
});
ok("kordes tak bisa ubah/hapus data desa lain; bisa verifikasi desanya", () => {
  const other = S.call({ action: "list", table: "survey_rumah_tangga", token: dev }).data.filter((r) => r.desa_id === 1)[0];
  assert.strictEqual(S.call({ action: "update", table: "survey_rumah_tangga", id: other.id, token: kordes, data: { status_verifikasi: "ditolak" } }).error.code, "NOT_FOUND");
  assert.strictEqual(S.call({ action: "delete", table: "survey_rumah_tangga", id: other.id, token: kordes }).error.code, "NOT_FOUND");
  const mine = S.call({ action: "list", table: "survey_rumah_tangga", token: kordes }).data[0];
  assert.ok(S.call({ action: "update", table: "survey_rumah_tangga", id: mine.id, token: kordes, data: { status_verifikasi: "terverifikasi" } }).ok);
});
ok("NIK tetap utuh sebagai teks (nol di depan tidak hilang)", () => {
  S.call({ action: "create", table: "survey_rumah_tangga", data: warga({ nik: "0522010101010003" }) });
  assert.ok(S.call({ action: "list", table: "survey_rumah_tangga", token: dev }).data.some((r) => r.nik === "0522010101010003"));
});
ok("kordes tak boleh membuka survey_potensi / mengelola proker", () => {
  assert.strictEqual(S.call({ action: "list", table: "survey_potensi", token: kordes }).error.code, "FORBIDDEN");
  assert.strictEqual(S.call({ action: "create", table: "proker", token: kordes, data: { kelompok_id: 1, nama_proker: "x" } }).error.code, "FORBIDDEN");
});
ok("survey potensi: publik kirim, admin baca", () => {
  const d = { nama_surveyor: "A", no_whatsapp: "08123456789", kelompok_kkm: "Kelompok 5", desa: "Beji", nama_objek: "Sumur Tua", kategori: "Lainnya", latitude: -7.1, longitude: 111.8, link_lokasi: "https://maps.google.com/x", potensi: "p", kondisi: "k", foto_urls: "https://drive.google.com/file/d/1/view\nhttps://example.com/a.jpg" };
  assert.ok(S.call({ action: "create", table: "survey_potensi", data: d }).ok);
  assert.strictEqual(S.call({ action: "create", table: "survey_potensi", data: Object.assign({}, d, { foto_urls: "javascript:alert(1)" }) }).error.code, "VALIDATION");
  assert.strictEqual(S.call({ action: "create", table: "survey_potensi", data: Object.assign({}, d, { foto_urls: "" }) }).error.code, "VALIDATION");
  assert.strictEqual(S.call({ action: "create", table: "survey_potensi", data: Object.assign({}, d, { latitude: 999 }) }).error.code, "VALIDATION");
  assert.strictEqual(S.call({ action: "list", table: "survey_potensi", token: dev }).data.length, 1);
});
ok("foto berupa tautan: javascript:/data: ditolak, wajib ada", () => {
  assert.strictEqual(S.call({ action: "create", table: "survey_rumah_tangga", data: warga({ foto_kk_url: "javascript:alert(1)" }) }).error.code, "VALIDATION");
  assert.strictEqual(S.call({ action: "create", table: "survey_rumah_tangga", data: warga({ foto_rumah_url: "" }) }).error.code, "VALIDATION");
  assert.ok(["NOT_FOUND", "BAD_REQUEST"].includes(S.call({ action: "upload_photo", kind: "kk" }).error.code));
});
ok("super admin: CRUD penuh data warga (tambah dgn status, ubah semua kolom, hapus)", () => {
  const c = S.call({ action: "create", table: "survey_rumah_tangga", token: dev, data: warga({ nik: "3522010101010077", status_verifikasi: "terverifikasi", catatan_admin: "input manual" }) });
  assert.ok(c.ok && c.data.status_verifikasi === "terverifikasi");
  const u = S.call({ action: "update", table: "survey_rumah_tangga", id: c.data.id, token: dev, data: { nama_kepala_keluarga: "Budi Santoso", pekerjaan: "Guru" } });
  assert.ok(u.ok && u.data.nama_kepala_keluarga === "Budi Santoso" && u.data.pekerjaan === "Guru" && u.data.nik === "3522010101010077");
  assert.strictEqual(S.call({ action: "update", table: "survey_rumah_tangga", id: c.data.id, token: dev, data: { nik: "12" } }).error.code, "VALIDATION");
  assert.ok(S.call({ action: "delete", table: "survey_rumah_tangga", id: c.data.id, token: dev }).ok);
});
ok("kordes tetap hanya boleh ubah status verifikasi (bukan nama)", () => {
  const k2 = login("kordes1", "Sandi-Kuat-456").data.token;
  const mine = S.call({ action: "list", table: "survey_rumah_tangga", token: k2 }).data[0];
  const r = S.call({ action: "update", table: "survey_rumah_tangga", id: mine.id, token: k2, data: { nama_kepala_keluarga: "Hack", status_verifikasi: "ditolak" } });
  assert.ok(r.ok && r.data.nama_kepala_keluarga === mine.nama_kepala_keluarga && r.data.status_verifikasi === "ditolak");
});
ok("super admin: ubah & hapus survey potensi; kordes tidak bisa", () => {
  const row = S.call({ action: "list", table: "survey_potensi", token: dev }).data[0];
  const k2 = login("kordes1", "Sandi-Kuat-456").data.token;
  assert.strictEqual(S.call({ action: "update", table: "survey_potensi", id: row.id, token: k2, data: { nama_objek: "x" } }).error.code, "FORBIDDEN");
  const u = S.call({ action: "update", table: "survey_potensi", id: row.id, token: dev, data: { nama_objek: "Sumur Baru", foto_urls: "https://example.com/z.jpg" } });
  assert.ok(u.ok && u.data.nama_objek === "Sumur Baru" && u.data.foto_urls === "https://example.com/z.jpg" && u.data.latitude === -7.1);
});
ok("hapus proker ikut menghapus rencana & monitoring", () => {
  assert.ok(S.call({ action: "delete", table: "proker", id: proker.id, token: dev }).ok);
  assert.strictEqual(S.call({ action: "list", table: "monitoring_mingguan" }).data.length, 0);
  assert.strictEqual(S.call({ action: "list", table: "rencana_mingguan" }).data.length, 0);
});
ok("logout mematikan token", () => {
  S.call({ action: "logout", token: kordes });
  assert.strictEqual(S.call({ action: "list", table: "survey_rumah_tangga", token: kordes }).error.code, "UNAUTHORIZED");
});
ok("buatSemuaAkunAwal: 7 akun, sandi acak kuat, bisa login & hak akses benar", () => {
  const T = createServer(); T.setup();
  const lines = T.buatSemua().slice(1).map((l) => l.split("  |  "));
  assert.strictEqual(lines.length, 7); // superadmin, admin, 5 kordes
  const pw = {}; lines.forEach(([u, p]) => { pw[u] = p; assert.ok(/^[A-Za-z2-9]{14}$/.test(p)); });
  assert.strictEqual(new Set(Object.values(pw)).size, 7, "sandi harus unik");
  assert.ok(T.logs.join("\n").includes("superadmin"));
  const sa = T.call({ action: "login", username: "superadmin", password: pw.superadmin });
  assert.ok(sa.ok && sa.data.user.role === "pengembang_web");
  assert.ok(T.call({ action: "login", username: "admin", password: pw.admin }).ok);
  const kb = T.call({ action: "login", username: "kordes_beji", password: pw.kordes_beji });
  assert.ok(kb.ok && kb.data.user.role === "kordes");
  const desaBeji = T.call({ action: "list", table: "desa" }).data.filter((d) => d.nama === "Beji")[0].id;
  assert.strictEqual(kb.data.user.desa_id, desaBeji);
  assert.strictEqual(T.call({ action: "list", table: "survey_potensi", token: kb.data.token }).error.code, "FORBIDDEN");
  assert.ok(T.call({ action: "login", username: "superadmin", password: "salah" }).error);
  // sandi tidak tersimpan polos di sheet
  assert.ok(!JSON.stringify(T.sheets.users.data).includes(pw.superadmin));
  // jalankan ulang = sandi lama tidak berlaku
  const lines2 = T.buatSemua().slice(1).map((l) => l.split("  |  ")); const pw2 = {}; lines2.forEach(([u, p]) => (pw2[u] = p));
  assert.ok(T.call({ action: "login", username: "superadmin", password: pw.superadmin }).error && T.call({ action: "login", username: "superadmin", password: pw2.superadmin }).ok);
});
console.log("\n" + n + " tes server lulus.");
