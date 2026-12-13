/**
 * ============================================================================
 *  PORTAL DIGITAL KKM IKIP PGRI BOJONEGORO — Backend Google Apps Script (Web App, REST JSON)
 * ============================================================================
 *  Database  : Google Spreadsheet (1 tab = 1 tabel, lihat SCHEMA di bawah)
 *  Foto      : disimpan sebagai TAUTAN (http/https) di kolom sheet — tidak ada unggahan file
 *  Akses     : Web App "Execute as: Me", "Who has access: Anyone"
 *
 *  Cara pakai ada di docs/SETUP.md. Ringkas:
 *    1. Tempel file ini ke Apps Script yang TERIKAT ke spreadsheet.
 *    2. Jalankan setupAwal()  -> membuat tab + header + data awal.
 *    3. Jalankan buatSemuaAkunAwal() -> semua akun dibuat, sandi acak tampil di Execution log.
 *       (atau cara manual: isi ADMIN_AWAL, jalankan buatAdminPertama(), lalu KOSONGKAN lagi.)
 *    4. Deploy > New deployment > Web app. Salin URL ke assets/js/config.js.
 *
 *  Protokol:
 *    - Semua panggilan memakai POST, Content-Type: text/plain (menghindari
 *      preflight CORS), isi berupa JSON: { action, table, ... , token }
 *    - Balasan selalu JSON: { ok:true, data } atau { ok:false, error:{code,message,details} }
 *
 *  Keamanan:
 *    - Tidak ada password/kunci di front-end. Password disimpan sebagai
 *      hash SHA-256 bergaram (sheet "users"). Sesi = token acak di CacheService.
 *    - Tabel berisi data pribadi (survey_rumah_tangga) hanya bisa dibaca admin.
 *    - Validasi progres proker diulang di server (fungsi PG di bawah) dan
 *      HARUS identik dengan assets/js/progress.js.
 * ============================================================================
 */

var VERSION = "1.0.0";
var SESSION_TTL = 6 * 60 * 60;      // detik (maksimum CacheService = 6 jam)
var HASH_ROUNDS = 300;
var MAX_FAIL = 5;                   // gagal login berturut-turut
var LOCK_SECONDS = 15 * 60;
var ROLE_PW = "pengembang_web";     // akses penuh semua desa
var ROLE_KORDES = "kordes";         // akses terbatas satu desa

// Isi sementara, jalankan buatAdminPertama(), lalu KOSONGKAN kembali.
var ADMIN_AWAL = { username: "", password: "", nama: "" };
// Untuk akun koordinator desa (hanya melihat desanya): isi, jalankan buatKordes(), lalu kosongkan lagi.
var KORDES_AWAL = { username: "", password: "", nama: "", desa_id: null };

/* ============================================================================
 *  SKEMA — nama kolom persis seperti header tab di spreadsheet.
 *  t: tipe  s=teks, i=bilangan bulat, n=desimal, b=boolean, j=JSON
 * ========================================================================== */
var STD = [{ n: "created_at", t: "s" }, { n: "updated_at", t: "s" }];
function cols_(list) {
  var out = [{ n: "id", t: "i" }];
  list.forEach(function (c) { out.push({ n: c[0], t: c[1] }); });
  return out.concat(STD);
}
var SCHEMA = {
  users: cols_([["username", "s"], ["nama", "s"], ["role", "s"], ["desa_id", "i"], ["password_hash", "s"], ["salt", "s"], ["aktif", "b"]]),
  desa: cols_([["nama", "s"], ["urutan", "i"]]),
  kelompok: cols_([["nomor", "i"], ["desa_id", "i"], ["nama_ketua", "s"], ["keterangan", "s"]]),
  struktur: cols_([["urutan", "i"], ["peran", "s"], ["nama", "s"], ["foto", "s"], ["tugas", "s"]]),
  proker: cols_([["kelompok_id", "i"], ["nama_proker", "s"], ["deskripsi", "s"], ["jumlah_minggu", "i"]]),
  rencana_mingguan: cols_([["proker_id", "i"], ["minggu", "i"], ["target_persen", "i"]]),
  monitoring_mingguan: cols_([["proker_id", "i"], ["minggu", "i"], ["progres_persen", "i"], ["catatan_kendala", "s"], ["dilaporkan_oleh", "s"]]),
  laporan_kelompok: cols_([["kelompok_id", "i"], ["minggu", "i"], ["progres_pendataan", "i"], ["butuh_bantuan", "s"], ["kendala_umum", "s"], ["status", "s"]]),
  survey_rumah_tangga: cols_([
    ["kelompok_id", "i"], ["desa_id", "i"], ["nama_kepala_keluarga", "s"], ["nomor_kk", "s"], ["nik", "s"], ["pekerjaan", "s"],
    ["alamat", "s"], ["rt", "s"], ["rw", "s"], ["foto_kk_url", "s"], ["foto_rumah_url", "s"], ["status_desil", "s"],
    ["anak_ingin_kuliah", "b"], ["rumah_lantai_tanah", "b"], ["belum_ada_listrik", "b"], ["anak_tidak_sekolah", "b"],
    ["nama_anak_tidak_sekolah", "j"], ["status_verifikasi", "s"], ["catatan_admin", "s"]]),
  survey_potensi: cols_([
    ["nama_surveyor", "s"], ["no_whatsapp", "s"], ["kelompok_kkm", "s"], ["desa", "s"], ["dusun", "s"], ["nama_objek", "s"],
    ["kategori", "s"], ["latitude", "n"], ["longitude", "n"], ["link_lokasi", "s"], ["potensi", "s"], ["kondisi", "s"],
    ["permasalahan", "s"], ["foto_urls", "s"], ["jarak_kecamatan", "s"], ["kondisi_jalan", "s"], ["akses_kendaraan", "s"],
    ["fasilitas", "s"], ["jam_operasional", "s"], ["tiket_masuk", "s"], ["pengelola", "s"], ["kontak_pengelola", "s"],
    ["keunikan", "s"], ["rencana_pengembangan", "s"], ["kendala_utama", "s"]])
};

/* Kebijakan akses per tabel.  public = siapa saja | admin = pengembang_web & kordes
 * pw = hanya pengembang_web | none = tidak lewat jalur generik.
 * scope = kolom desa untuk membatasi kordes. */
var POLICY = {
  users: { read: "none", create: "none", update: "none", delete: "none" },
  desa: { read: "public", create: "pw", update: "pw", delete: "pw" },
  kelompok: { read: "public", create: "pw", update: "pw", delete: "pw" },
  struktur: { read: "public", create: "pw", update: "pw", delete: "pw" },
  proker: { read: "public", create: "pw", update: "pw", delete: "pw" },
  rencana_mingguan: { read: "public", create: "none", update: "none", delete: "none" },       // lewat save_plan
  monitoring_mingguan: { read: "public", create: "none", update: "none", delete: "none" },    // lewat submit_progress
  laporan_kelompok: { read: "pw", create: "none", update: "pw", delete: "pw" },               // isi lewat submit_kelompok
  survey_rumah_tangga: { read: "admin", create: "public", update: "admin", delete: "admin", scope: "desa_id" },
  survey_potensi: { read: "pw", create: "public", update: "pw", delete: "pw" }
};

// Kolom yang boleh diisi pengunjung publik saat create (whitelist = kolom skema minus kolom sistem).
var SYSTEM_COLS = ["id", "created_at", "updated_at"];

/* ============================================================================
 *  ENTRY POINT
 * ========================================================================== */
function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    if (p.action === "ping" || !p.action) return json_({ ok: true, data: { name: "Portal Digital KKM IKIP PGRI Bojonegoro", version: VERSION, time: now_() } });
    if (p.action === "list" && p.table) return json_({ ok: true, data: list_({ table: p.table }, null) });
    throw fail_("BAD_REQUEST", "Aksi GET tidak dikenal.");
  } catch (err) { return errorOut_(err); }
}

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    var handler = ACTIONS[req.action];
    if (!handler) throw fail_("BAD_REQUEST", "Aksi tidak dikenal: " + req.action);
    var session = getSession_(req.token);
    return json_({ ok: true, data: handler(req, session) });
  } catch (err) { return errorOut_(err); }
}

var ACTIONS = {
  ping: function () { return { name: "Portal Digital KKM IKIP PGRI Bojonegoro", version: VERSION, time: now_() }; },
  login: login_, logout: logout_, me: me_, change_password: changePassword_,
  list: list_, list_many: listMany_, get: get_,
  create: create_, update: update_, update_many: updateMany_, delete: delete_,
  submit_progress: submitProgress_, delete_progress: deleteProgress_, save_plan: savePlan_,
  submit_kelompok: submitKelompok_
};

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function errorOut_(err) {
  if (!err || !err.code) {
    console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, error: { code: "SERVER_ERROR", message: "Terjadi kesalahan di server. Coba lagi sebentar lagi." } });
  }
  return json_({ ok: false, error: { code: err.code, message: err.message, details: err.details || null } });
}
function fail_(code, message, details) {
  var e = new Error(message);
  e.code = code;
  e.details = details || null;
  return e;
}
function now_() { return new Date().toISOString(); }

/* ============================================================================
 *  SPREADSHEET HELPERS
 * ========================================================================== */
function ss_() {
  var s = SpreadsheetApp.getActiveSpreadsheet();
  if (s) return s;
  var id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!id) throw fail_("CONFIG", "Skrip tidak terikat ke spreadsheet.");
  return SpreadsheetApp.openById(id);
}
function schema_(table) {
  if (!SCHEMA[table]) throw fail_("BAD_REQUEST", "Tabel tidak dikenal: " + table);
  return SCHEMA[table];
}
function sheet_(table) {
  schema_(table);
  var sh = ss_().getSheetByName(table);
  if (!sh) throw fail_("CONFIG", "Tab '" + table + "' belum ada. Jalankan setupAwal().");
  return sh;
}
function cast_(type, v) {
  if (v === "" || v === null || v === undefined) return type === "b" ? false : (type === "j" ? [] : (type === "s" ? "" : null));
  if (type === "i") { var i = parseInt(v, 10); return isNaN(i) ? null : i; }
  if (type === "n") { var n = Number(v); return isNaN(n) ? null : n; }
  if (type === "b") return v === true || String(v).toUpperCase() === "TRUE" || String(v) === "1";
  if (type === "j") { try { return JSON.parse(v); } catch (e) { return []; } }
  return String(v);
}
function serialize_(type, v) {
  if (v === null || v === undefined) return "";
  if (type === "b") return v ? "TRUE" : "FALSE";
  if (type === "j") return JSON.stringify(v);
  return String(v);
}
function readAll_(table) {
  var sc = schema_(table);
  var sh = sheet_(table);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var values = sh.getRange(2, 1, last - 1, sc.length).getValues();
  return values.map(function (row) {
    var o = {};
    sc.forEach(function (c, i) { o[c.n] = cast_(c.t, row[i]); });
    return o;
  }).filter(function (o) { return o.id !== null; });
}
function toRow_(table, obj) {
  return schema_(table).map(function (c) { return serialize_(c.t, obj[c.n]); });
}
function nextId_(table) {
  var sh = sheet_(table);
  var last = sh.getLastRow();
  if (last < 2) return 1;
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  var max = 0;
  ids.forEach(function (r) { var n = parseInt(r[0], 10); if (!isNaN(n) && n > max) max = n; });
  return max + 1;
}
function insert_(table, data) {
  var obj = {};
  schema_(table).forEach(function (c) { obj[c.n] = data[c.n]; });
  obj.id = nextId_(table);
  obj.created_at = obj.updated_at = now_();
  sheet_(table).appendRow(toRow_(table, obj));
  return obj;
}
function rowIndexById_(table, id) {
  var sh = sheet_(table);
  var last = sh.getLastRow();
  if (last < 2) return -1;
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}
function updateById_(table, id, patch) {
  var idx = rowIndexById_(table, id);
  if (idx < 0) throw fail_("NOT_FOUND", "Data tidak ditemukan.");
  var sc = schema_(table);
  var sh = sheet_(table);
  var cur = {};
  var raw = sh.getRange(idx, 1, 1, sc.length).getValues()[0];
  sc.forEach(function (c, i) { cur[c.n] = cast_(c.t, raw[i]); });
  Object.keys(patch).forEach(function (k) { if (SYSTEM_COLS.indexOf(k) < 0 && cur.hasOwnProperty(k)) cur[k] = patch[k]; });
  cur.updated_at = now_();
  sh.getRange(idx, 1, 1, sc.length).setValues([toRow_(table, cur)]);
  return cur;
}
function deleteWhere_(table, predicate) {
  var rows = readAll_(table);
  var sh = sheet_(table);
  var idxs = [];
  var all = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).getValues();
  for (var i = all.length - 1; i >= 0; i--) {
    var row = rows.filter(function (r) { return String(r.id) === String(all[i][0]); })[0];
    if (row && predicate(row)) idxs.push(i + 2);
  }
  idxs.forEach(function (n) { sh.deleteRow(n); });
  return idxs.length;
}
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (e) { throw fail_("BUSY", "Server sedang sibuk. Coba lagi beberapa detik lagi."); }
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ============================================================================
 *  OTORISASI
 * ========================================================================== */
function allowed_(level, session) {
  if (level === "public") return true;
  if (!session) return false;
  if (level === "pw") return session.role === ROLE_PW;
  if (level === "admin") return session.role === ROLE_PW || session.role === ROLE_KORDES;
  return false;
}
function authorize_(table, op, session) {
  var pol = POLICY[table];
  if (!pol) throw fail_("BAD_REQUEST", "Tabel tidak dikenal: " + table);
  var level = pol[op];
  if (!allowed_(level, session)) {
    if (!session && level !== "none") throw fail_("UNAUTHORIZED", "Silakan masuk terlebih dahulu.");
    throw fail_("FORBIDDEN", "Anda tidak punya izin untuk tindakan ini.");
  }
  return pol;
}
function requireRole_(session, level) {
  if (!allowed_(level, session)) {
    throw fail_(session ? "FORBIDDEN" : "UNAUTHORIZED", session ? "Anda tidak punya izin untuk tindakan ini." : "Silakan masuk terlebih dahulu.");
  }
}
function inScope_(pol, session, row) {
  if (!pol.scope || !session || session.role !== ROLE_KORDES) return true;
  return String(row[pol.scope]) === String(session.desa_id);
}

/* ============================================================================
 *  LOGIN / SESI
 * ========================================================================== */
function bytesToHex_(bytes) {
  return bytes.map(function (b) { var v = (b < 0 ? b + 256 : b).toString(16); return v.length === 1 ? "0" + v : v; }).join("");
}
function hash_(password, salt) {
  var h = salt + ":" + password;
  for (var i = 0; i < HASH_ROUNDS; i++) {
    h = bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt, Utilities.Charset.UTF_8));
  }
  return h;
}
function safeEq_(a, b) {
  if (a.length !== b.length) return false;
  var r = 0;
  for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function getSession_(token) {
  if (!token) return null;
  var raw = CacheService.getScriptCache().get("s_" + token);
  return raw ? JSON.parse(raw) : null;
}
function login_(req) {
  var username = String(req.username || "").trim().toLowerCase();
  var password = String(req.password || "");
  if (!username || !password) throw fail_("VALIDATION", "Isi nama pengguna dan kata sandi.");
  var cache = CacheService.getScriptCache();
  var failKey = "f_" + username;
  var fails = parseInt(cache.get(failKey) || "0", 10);
  if (fails >= MAX_FAIL) throw fail_("LOCKED", "Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit.");

  var user = readAll_("users").filter(function (u) { return u.username.toLowerCase() === username && u.aktif; })[0];
  var ok = user && safeEq_(hash_(password, user.salt), user.password_hash);
  if (!ok) {
    cache.put(failKey, String(fails + 1), LOCK_SECONDS);
    throw fail_("INVALID_LOGIN", "Nama pengguna atau kata sandi salah.");
  }
  cache.remove(failKey);
  var token = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
  var session = { user_id: user.id, username: user.username, nama: user.nama, role: user.role, desa_id: user.desa_id };
  cache.put("s_" + token, JSON.stringify(session), SESSION_TTL);
  return { token: token, user: session, expires_in: SESSION_TTL };
}
function logout_(req) {
  if (req.token) CacheService.getScriptCache().remove("s_" + req.token);
  return { logged_out: true };
}
function me_(req, session) {
  if (!session) throw fail_("UNAUTHORIZED", "Sesi berakhir. Silakan masuk lagi.");
  return session;
}
function changePassword_(req, session) {
  requireRole_(session, "admin");
  var np = String(req.new_password || "");
  if (np.length < 8) throw fail_("VALIDATION", "Kata sandi baru minimal 8 karakter.");
  return withLock_(function () {
    var user = readAll_("users").filter(function (u) { return u.id === session.user_id; })[0];
    if (!user || !safeEq_(hash_(String(req.old_password || ""), user.salt), user.password_hash)) {
      throw fail_("INVALID_LOGIN", "Kata sandi lama salah.");
    }
    var salt = Utilities.getUuid();
    updateById_("users", user.id, { salt: salt, password_hash: hash_(np, salt) });
    return { changed: true };
  });
}

/* ============================================================================
 *  CRUD GENERIK
 * ========================================================================== */
function applyFilter_(rows, filter) {
  if (!filter) return rows;
  return rows.filter(function (r) {
    return Object.keys(filter).every(function (k) { return String(r[k]) === String(filter[k]); });
  });
}
function list_(req, session) {
  var pol = authorize_(req.table, "read", session);
  var rows = readAll_(req.table).filter(function (r) { return inScope_(pol, session, r); });
  rows = applyFilter_(rows, req.filter);
  if (req.order_by) {
    var k = req.order_by, dir = req.order_dir === "desc" ? -1 : 1;
    rows.sort(function (a, b) { return (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * dir; });
  }
  return rows;
}
function listMany_(req, session) {
  var out = {};
  (req.tables || []).forEach(function (t) { out[t] = list_({ table: t, filter: (req.filters || {})[t] }, session); });
  return out;
}
function get_(req, session) {
  var pol = authorize_(req.table, "read", session);
  var row = readAll_(req.table).filter(function (r) { return String(r.id) === String(req.id); })[0];
  if (!row || !inScope_(pol, session, row)) throw fail_("NOT_FOUND", "Data tidak ditemukan.");
  return row;
}
function pick_(table, data) {
  var out = {};
  schema_(table).forEach(function (c) { if (SYSTEM_COLS.indexOf(c.n) < 0 && data && data.hasOwnProperty(c.n)) out[c.n] = data[c.n]; });
  return out;
}
function text_(v, max) { return String(v === undefined || v === null ? "" : v).trim().substring(0, max || 500); }

function create_(req, session) {
  authorize_(req.table, "create", session);
  var data = pick_(req.table, req.data || {});
  return withLock_(function () {
    if (req.table === "survey_rumah_tangga") data = cleanSurveyRumah_(data, !!session && session.role === ROLE_PW);
    else if (req.table === "survey_potensi") data = cleanSurveyPotensi_(data);
    else if (req.table === "proker") data = cleanProker_(data, null);
    else if (req.table === "desa") { if (!text_(data.nama)) throw fail_("VALIDATION", "Nama desa wajib diisi."); }
    else if (req.table === "kelompok") {
      if (!data.desa_id || !data.nomor) throw fail_("VALIDATION", "Desa dan nomor kelompok wajib diisi.");
    }
    var row = insert_(req.table, data);
    if (req.table === "proker") {
      PG.generateLinearPlan(row.jumlah_minggu).forEach(function (p) {
        insert_("rencana_mingguan", { proker_id: row.id, minggu: p.minggu, target_persen: p.target });
      });
    }
    return req.table.indexOf("survey_") === 0 && !session ? { id: row.id } : row;
  });
}
function update_(req, session) {
  var pol = authorize_(req.table, "update", session);
  return withLock_(function () {
    var cur = readAll_(req.table).filter(function (r) { return String(r.id) === String(req.id); })[0];
    if (!cur || !inScope_(pol, session, cur)) throw fail_("NOT_FOUND", "Data tidak ditemukan.");
    var patch = pick_(req.table, req.data || {});
    if (req.table === "survey_rumah_tangga") {
      // Pengembang Web boleh mengubah semua kolom; kordes hanya status verifikasi & catatan.
      patch = session.role === ROLE_PW ? cleanSurveyRumah_(Object.assign({}, cur, patch), true) : cleanVerifikasiPatch_(patch);
    }
    if (req.table === "survey_potensi") patch = cleanSurveyPotensi_(Object.assign({}, cur, patch));
    if (req.table === "proker") {
      patch = cleanProker_(Object.assign({}, cur, patch), cur);
      if (patch.jumlah_minggu !== cur.jumlah_minggu) regeneratePlan_(cur.id, patch.jumlah_minggu);
    }
    return updateById_(req.table, req.id, patch);
  });
}
function updateMany_(req, session) {
  var pol = authorize_(req.table, "update", session);
  if (req.table !== "survey_rumah_tangga") throw fail_("BAD_REQUEST", "update_many hanya untuk survey_rumah_tangga.");
  var patch = cleanVerifikasiPatch_(pick_(req.table, req.data || {}));
  return withLock_(function () {
    var ids = (req.ids || []).map(String);
    var count = 0;
    readAll_(req.table).forEach(function (r) {
      if (ids.indexOf(String(r.id)) >= 0 && inScope_(pol, session, r)) { updateById_(req.table, r.id, patch); count++; }
    });
    return { updated: count };
  });
}
function delete_(req, session) {
  var pol = authorize_(req.table, "delete", session);
  return withLock_(function () {
    var cur = readAll_(req.table).filter(function (r) { return String(r.id) === String(req.id); })[0];
    if (!cur || !inScope_(pol, session, cur)) throw fail_("NOT_FOUND", "Data tidak ditemukan.");
    if (req.table === "proker") {
      deleteWhere_("monitoring_mingguan", function (r) { return r.proker_id === cur.id; });
      deleteWhere_("rencana_mingguan", function (r) { return r.proker_id === cur.id; });
    }
    if (req.table === "kelompok" && readAll_("proker").some(function (p) { return p.kelompok_id === cur.id; })) {
      throw fail_("IN_USE", "Kelompok masih punya proker. Hapus proker-nya lebih dulu.");
    }
    if (req.table === "desa" && readAll_("kelompok").some(function (k) { return k.desa_id === cur.id; })) {
      throw fail_("IN_USE", "Desa masih punya kelompok. Hapus kelompoknya lebih dulu.");
    }
    deleteWhere_(req.table, function (r) { return r.id === cur.id; });
    return { deleted: 1 };
  });
}

/* ---------- pembersih data per tabel ---------- */
function cleanProker_(d, existing) {
  var weeks = parseInt(d.jumlah_minggu, 10);
  if (isNaN(weeks)) weeks = 8;
  if (weeks < 1 || weeks > 24) throw fail_("VALIDATION", "Jumlah minggu harus 1–24.");
  if (!text_(d.nama_proker)) throw fail_("VALIDATION", "Nama proker wajib diisi.");
  if (!d.kelompok_id) throw fail_("VALIDATION", "Pilih kelompok.");
  if (existing) {
    var filled = readAll_("monitoring_mingguan").filter(function (m) { return m.proker_id === existing.id; });
    var maxWeek = filled.reduce(function (a, m) { return Math.max(a, m.minggu); }, 0);
    if (weeks !== existing.jumlah_minggu && maxWeek > 0) {
      throw fail_("VALIDATION", "Jumlah minggu tidak bisa diubah karena laporan sudah masuk (sampai minggu " + maxWeek + ").");
    }
  }
  return { kelompok_id: parseInt(d.kelompok_id, 10), nama_proker: text_(d.nama_proker, 150), deskripsi: text_(d.deskripsi, 500), jumlah_minggu: weeks };
}
function regeneratePlan_(prokerId, weeks) {
  deleteWhere_("rencana_mingguan", function (r) { return r.proker_id === prokerId; });
  PG.generateLinearPlan(weeks).forEach(function (p) { insert_("rencana_mingguan", { proker_id: prokerId, minggu: p.minggu, target_persen: p.target }); });
}
function cleanVerifikasiPatch_(p) {
  var out = {};
  if (p.status_verifikasi !== undefined) {
    if (["menunggu", "terverifikasi", "ditolak"].indexOf(p.status_verifikasi) < 0) throw fail_("VALIDATION", "Status verifikasi tidak valid.");
    out.status_verifikasi = p.status_verifikasi;
  }
  if (p.catatan_admin !== undefined) out.catatan_admin = text_(p.catatan_admin, 500);
  return out;
}
/** Satu tautan http(s). Tolak skema lain (javascript:, data:, dll.). */
function cleanUrl_(v, label) {
  var u = String(v === undefined || v === null ? "" : v).trim();
  if (!/^https?:\/\/[^\s]+$/i.test(u) || u.length > 500) throw fail_("VALIDATION", label + " harus berupa tautan http(s) yang valid.");
  return u;
}
/** Beberapa tautan (dipisah baris baru/spasi/koma), maks 5, disimpan satu per baris. */
function cleanUrls_(v, label) {
  var list = (Array.isArray(v) ? v : String(v || "").split(/[\s,]+/)).map(function (x) { return String(x).trim(); }).filter(Boolean);
  if (!list.length) throw fail_("VALIDATION", label + " minimal satu tautan.");
  if (list.length > 5) throw fail_("VALIDATION", label + " maksimal 5 tautan.");
  return list.map(function (u) { return cleanUrl_(u, label); }).join("\n");
}
function cleanSurveyRumah_(d, asAdmin) {
  var req = ["kelompok_id", "desa_id", "nama_kepala_keluarga", "nomor_kk", "nik", "pekerjaan", "alamat", "rt", "rw", "status_desil"];
  req.forEach(function (k) { if (!text_(d[k])) throw fail_("VALIDATION", "Kolom wajib belum diisi: " + k); });
  if (!/^\d{16}$/.test(String(d.nomor_kk))) throw fail_("VALIDATION", "Nomor KK harus 16 digit angka.");
  if (!/^\d{16}$/.test(String(d.nik))) throw fail_("VALIDATION", "NIK harus 16 digit angka.");
  if (["tidak_terdaftar", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].indexOf(String(d.status_desil)) < 0) throw fail_("VALIDATION", "Status desil tidak valid.");
  var kel = readAll_("kelompok").filter(function (k) { return k.id === parseInt(d.kelompok_id, 10); })[0];
  if (!kel || kel.desa_id !== parseInt(d.desa_id, 10)) throw fail_("VALIDATION", "Kelompok tidak cocok dengan desa yang dipilih.");
  var names = (Array.isArray(d.nama_anak_tidak_sekolah) ? d.nama_anak_tidak_sekolah : []).map(function (n) { return text_(n, 100); }).filter(Boolean).slice(0, 20);
  var status = "menunggu", catatan = "";
  if (asAdmin) {
    status = d.status_verifikasi || "menunggu";
    if (["menunggu", "terverifikasi", "ditolak"].indexOf(status) < 0) throw fail_("VALIDATION", "Status verifikasi tidak valid.");
    catatan = text_(d.catatan_admin, 500);
  }
  return {
    kelompok_id: kel.id, desa_id: kel.desa_id,
    nama_kepala_keluarga: text_(d.nama_kepala_keluarga, 120), nomor_kk: String(d.nomor_kk), nik: String(d.nik),
    pekerjaan: text_(d.pekerjaan, 100), alamat: text_(d.alamat, 200), rt: text_(d.rt, 3), rw: text_(d.rw, 3),
    foto_kk_url: cleanUrl_(d.foto_kk_url, "Tautan foto KK"), foto_rumah_url: cleanUrl_(d.foto_rumah_url, "Tautan foto rumah"),
    status_desil: String(d.status_desil),
    anak_ingin_kuliah: d.anak_ingin_kuliah === true, rumah_lantai_tanah: d.rumah_lantai_tanah === true,
    belum_ada_listrik: d.belum_ada_listrik === true, anak_tidak_sekolah: d.anak_tidak_sekolah === true,
    nama_anak_tidak_sekolah: d.anak_tidak_sekolah === true ? names : [],
    status_verifikasi: status, catatan_admin: catatan
  };
}
function cleanSurveyPotensi_(d) {
  ["nama_surveyor", "no_whatsapp", "kelompok_kkm", "desa", "nama_objek", "kategori", "link_lokasi", "potensi", "kondisi"].forEach(function (k) {
    if (!text_(d[k])) throw fail_("VALIDATION", "Kolom wajib belum diisi: " + k);
  });
  var lat = Number(d.latitude), lng = Number(d.longitude);
  if (isNaN(lat) || isNaN(lng) || d.latitude === "" || d.longitude === "" || lat < -90 || lat > 90 || lng < -180 || lng > 180) throw fail_("VALIDATION", "Koordinat GPS tidak valid.");
  var out = {};
  schema_("survey_potensi").forEach(function (c) {
    if (SYSTEM_COLS.indexOf(c.n) >= 0) return;
    out[c.n] = c.t === "n" ? Number(d[c.n]) : text_(d[c.n], c.n === "potensi" || c.n === "kondisi" || c.n === "permasalahan" ? 2000 : 300);
  });
  out.link_lokasi = cleanUrl_(d.link_lokasi, "Link lokasi");
  out.foto_urls = cleanUrls_(d.foto_urls, "Tautan foto");
  return out;
}

/* ============================================================================
 *  VALIDASI PROGRES (SALINAN progress.js — harus identik)
 * ========================================================================== */
var PG = (function () {
  var LEAP_WARN = 40;
  function toMap(entries) {
    var m = {};
    (entries || []).forEach(function (e) { m[e.minggu] = { minggu: e.minggu, progres: Number(e.progres), catatan: e.catatan || "" }; });
    return m;
  }
  function firstComplete(entries) {
    var m = toMap(entries), ws = Object.keys(m).map(Number).sort(function (a, b) { return a - b; });
    for (var i = 0; i < ws.length; i++) if (m[ws[i]].progres >= 100) return ws[i];
    return null;
  }
  function getMin(week, entries) { var m = toMap(entries); return m[week - 1] ? m[week - 1].progres : 0; }
  function getMax(week, entries) { var m = toMap(entries); return m[week + 1] ? m[week + 1].progres : 100; }
  function canFill(week, entries, total) {
    var m = toMap(entries);
    if (!Number.isInteger(week) || week < 1) return { ok: false, code: "WEEK_INVALID", reason: "Minggu tidak valid." };
    if (total && week > total) return { ok: false, code: "WEEK_OVER", reason: "Rencana proker ini hanya " + total + " minggu." };
    var done = firstComplete(entries);
    if (done !== null && week > done) return { ok: false, code: "LOCKED", reason: "Terkunci: proker sudah selesai (100%) pada minggu " + done + "." };
    if (!m[week] && week > 1 && !m[week - 1]) return { ok: false, code: "SKIP", reason: "Isi minggu " + (week - 1) + " lebih dulu (minggu tidak boleh dilompati)." };
    return { ok: true, code: "OK", reason: "" };
  }
  function validateProgress(i) {
    var week = Number(i.week), value = Number(i.value), note = String(i.note || "").trim(), entries = i.entries || [];
    var errors = [], warnings = [];
    var can = canFill(week, entries, i.totalWeeks);
    if (!can.ok) errors.push({ code: can.code, message: can.reason });
    var valueOk = Number.isInteger(value) && value >= 0 && value <= 100;
    if (!valueOk) errors.push({ code: "VALUE_INVALID", message: "Progres harus bilangan bulat 0–100." });
    if (can.ok && valueOk) {
      var min = getMin(week, entries), max = getMax(week, entries), m = toMap(entries);
      if (value < min) errors.push({ code: "BELOW_MIN", message: "Progres minggu " + week + " tidak boleh di bawah " + min + "% (progres minggu " + (week - 1) + ")." });
      if (value > max) errors.push({ code: "ABOVE_MAX", message: "Progres minggu " + week + " tidak boleh melebihi " + max + "% (progres minggu " + (week + 1) + ")." });
      if (value === min && value < 100 && !note) errors.push({ code: "NOTE_REQUIRED", message: "Progres tidak berubah dari minggu sebelumnya. Isi catatan kendala." });
      if (value > min && value - min > LEAP_WARN) warnings.push({ code: "LEAP", message: "Lonjakan " + (value - min) + " poin dalam satu minggu (batas wajar " + LEAP_WARN + " poin). Pastikan angkanya benar." });
      if (m[week + 1] && value === m[week + 1].progres && value < 100 && !m[week + 1].catatan) warnings.push({ code: "NEXT_STAGNAN", message: "Nilai ini sama dengan minggu " + (week + 1) + ", sehingga minggu itu menjadi stagnan tanpa catatan kendala." });
    }
    return { ok: errors.length === 0, errors: errors, warnings: warnings, needsConfirm: warnings.length > 0 && !i.confirmedLeap };
  }
  function validatePlan(plans) {
    var errors = [], prev = 0, m = {};
    plans.forEach(function (p) { m[Number(p.minggu)] = Number(p.target); });
    Object.keys(m).map(Number).sort(function (a, b) { return a - b; }).forEach(function (w) {
      var t = m[w];
      if (!Number.isInteger(t) || t < 0 || t > 100) errors.push("Target minggu " + w + " harus bilangan bulat 0–100.");
      else if (t < prev) errors.push("Target minggu " + w + " (" + t + "%) tidak boleh di bawah minggu sebelumnya (" + prev + "%).");
      else prev = t;
    });
    return { ok: errors.length === 0, errors: errors };
  }
  function generateLinearPlan(total) {
    var out = [];
    for (var w = 1; w <= total; w++) out.push({ minggu: w, target: Math.round((100 * w) / total) });
    return out;
  }
  return { validateProgress: validateProgress, validatePlan: validatePlan, generateLinearPlan: generateLinearPlan, toMap: toMap };
})();

function prokerEntries_(prokerId) {
  return readAll_("monitoring_mingguan").filter(function (m) { return m.proker_id === prokerId; })
    .map(function (m) { return { minggu: m.minggu, progres: m.progres_persen, catatan: m.catatan_kendala }; });
}

/** Simpan progres mingguan (publik; dipakai form laporan & admin). Dengan LockService + validasi penuh. */
function submitProgress_(req) {
  var prokerId = parseInt(req.proker_id, 10);
  var week = parseInt(req.minggu, 10);
  var value = (req.progres === "" || req.progres === null || req.progres === undefined) ? NaN : Number(req.progres);
  return withLock_(function () {
    var proker = readAll_("proker").filter(function (p) { return p.id === prokerId; })[0];
    if (!proker) throw fail_("NOT_FOUND", "Proker tidak ditemukan.");
    var entries = prokerEntries_(prokerId);
    var v = PG.validateProgress({ week: week, value: value, note: req.catatan, entries: entries, totalWeeks: proker.jumlah_minggu, confirmedLeap: req.confirmed_leap === true });
    if (!v.ok) throw fail_("VALIDATION", v.errors[0].message, v.errors);
    if (v.needsConfirm) throw fail_("NEEDS_CONFIRM", v.warnings[0].message, v.warnings);
    var existing = readAll_("monitoring_mingguan").filter(function (m) { return m.proker_id === prokerId && m.minggu === week; })[0];
    var data = { proker_id: prokerId, minggu: week, progres_persen: value, catatan_kendala: text_(req.catatan, 500), dilaporkan_oleh: text_(req.pelapor, 80) };
    return existing ? updateById_("monitoring_mingguan", existing.id, data) : insert_("monitoring_mingguan", data);
  });
}
/** Hapus progres: hanya minggu TERAKHIR agar urutan tidak bolong. */
function deleteProgress_(req, session) {
  requireRole_(session, "pw");
  return withLock_(function () {
    var prokerId = parseInt(req.proker_id, 10), week = parseInt(req.minggu, 10);
    var maxWeek = prokerEntries_(prokerId).reduce(function (a, e) { return Math.max(a, e.minggu); }, 0);
    if (week !== maxWeek) throw fail_("VALIDATION", "Hanya minggu terakhir (minggu " + maxWeek + ") yang boleh dihapus.");
    return { deleted: deleteWhere_("monitoring_mingguan", function (m) { return m.proker_id === prokerId && m.minggu === week; }) };
  });
}
/** Ganti rencana (target) mingguan satu proker (admin). */
function savePlan_(req, session) {
  requireRole_(session, "pw");
  var prokerId = parseInt(req.proker_id, 10);
  var plans = (req.plans || []).map(function (p) { return { minggu: parseInt(p.minggu, 10), target: Number(p.target) }; });
  return withLock_(function () {
    var proker = readAll_("proker").filter(function (p) { return p.id === prokerId; })[0];
    if (!proker) throw fail_("NOT_FOUND", "Proker tidak ditemukan.");
    plans.forEach(function (p) { if (p.minggu < 1 || p.minggu > proker.jumlah_minggu) throw fail_("VALIDATION", "Minggu " + p.minggu + " di luar rencana proker."); });
    var v = PG.validatePlan(plans);
    if (!v.ok) throw fail_("VALIDATION", v.errors[0], v.errors);
    deleteWhere_("rencana_mingguan", function (r) { return r.proker_id === prokerId; });
    plans.forEach(function (p) { insert_("rencana_mingguan", { proker_id: prokerId, minggu: p.minggu, target_persen: p.target }); });
    return { saved: plans.length };
  });
}
/** Laporan tingkat kelompok per minggu (pendataan, bantuan, kendala umum) — upsert. */
function submitKelompok_(req) {
  var kelompokId = parseInt(req.kelompok_id, 10), week = parseInt(req.minggu, 10), pend = parseInt(req.progres_pendataan, 10);
  if (!kelompokId || !week || week < 1 || week > 52) throw fail_("VALIDATION", "Kelompok dan minggu wajib diisi.");
  if (isNaN(pend) || pend < 0 || pend > 100) throw fail_("VALIDATION", "Progres pendataan harus 0–100.");
  return withLock_(function () {
    if (!readAll_("kelompok").some(function (k) { return k.id === kelompokId; })) throw fail_("NOT_FOUND", "Kelompok tidak ditemukan.");
    var ex = readAll_("laporan_kelompok").filter(function (r) { return r.kelompok_id === kelompokId && r.minggu === week; })[0];
    var data = { kelompok_id: kelompokId, minggu: week, progres_pendataan: pend, butuh_bantuan: req.butuh_bantuan === "Ya" ? "Ya" : "Tidak", kendala_umum: text_(req.kendala_umum, 1000), status: ex ? ex.status : "Baru" };
    return ex ? updateById_("laporan_kelompok", ex.id, data) : insert_("laporan_kelompok", data);
  });
}

/* ============================================================================
 *  SETUP (dijalankan manual dari editor Apps Script)
 * ========================================================================== */
function setupAwal() {
  var ss = ss_();
  PropertiesService.getScriptProperties().setProperty("SPREADSHEET_ID", ss.getId());
  Object.keys(SCHEMA).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var sc = SCHEMA[name];
    if (sh.getMaxColumns() < sc.length) sh.insertColumnsAfter(sh.getMaxColumns(), sc.length - sh.getMaxColumns());
    sh.getRange(1, 1, sh.getMaxRows(), sc.length).setNumberFormat("@");   // semua teks: NIK/KK tidak kehilangan angka 0
    sh.getRange(1, 1, 1, sc.length).setValues([sc.map(function (c) { return c.n; })]).setFontWeight("bold").setBackground("#e8edf3");
    sh.setFrozenRows(1);
  });
  var def = ss.getSheetByName("Sheet1") || ss.getSheetByName("Sheet 1") || ss.getSheetByName("Lembar1");
  if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);

  withLock_(function () {
    if (!readAll_("desa").length) {
      ["Hargomulyo", "Kedewan", "Beji", "Wonocolo", "Kawengan"].forEach(function (n, i) { insert_("desa", { nama: n, urutan: i + 1 }); });
    }
    if (!readAll_("kelompok").length) {
      var desa = readAll_("desa");
      // Pembagian bawaan: 2 kelompok per desa. EDIT di tab "kelompok" bila berbeda.
      for (var n = 1; n <= 10; n++) insert_("kelompok", { nomor: n, desa_id: desa[Math.ceil(n / 2) - 1].id, nama_ketua: "", keterangan: "" });
    }
    if (!readAll_("struktur").length) {
      insert_("struktur", { urutan: 1, peran: "Ketua Tim Pengembang Web", nama: "Dedy Indra Setiawan", foto: "assets/img/foto/dedy-indra-setiawan.jpg", tugas: "Merancang arsitektur portal, mengelola Google Sheets dan Apps Script, serta memastikan seluruh fitur berjalan stabil." });
      insert_("struktur", { urutan: 2, peran: "Pengembang Web — Konten & Dokumentasi", nama: "Adinda Putri Handayani", foto: "assets/img/foto/adinda-putri-handayani.jpg", tugas: "Menyusun teks antarmuka, panduan penggunaan, dan menguji alur pengguna di lapangan." });
      insert_("struktur", { urutan: 3, peran: "Pengembang Web — Data & Pengujian", nama: "Johan Dwi Setyo Utomo", foto: "assets/img/foto/johan-dwi-murtopo.jpg", tugas: "Mengelola data master desa, kelompok, dan proker, memeriksa kualitas data, serta membantu pengujian validasi." });
    }
  });
  Logger.log("Setup selesai.");
}

/** Buat/atur ulang akun pengembang_web dari ADMIN_AWAL. KOSONGKAN ADMIN_AWAL setelah dijalankan. */
function buatAdminPertama() {
  if (!ADMIN_AWAL.username || !ADMIN_AWAL.password) throw new Error("Isi ADMIN_AWAL.username dan ADMIN_AWAL.password dulu.");
  if (ADMIN_AWAL.password.length < 8) throw new Error("Kata sandi minimal 8 karakter.");
  tambahUser_(ADMIN_AWAL.username, ADMIN_AWAL.password, ADMIN_AWAL.nama || ADMIN_AWAL.username, ROLE_PW, null);
  Logger.log("Akun '" + ADMIN_AWAL.username + "' siap. Sekarang KOSONGKAN ADMIN_AWAL di kode.");
}
/** Buat/atur ulang akun koordinator desa dari KORDES_AWAL (desa_id = id di tab "desa"). KOSONGKAN setelah dijalankan. */
function buatKordes() {
  if (!KORDES_AWAL.username || !KORDES_AWAL.password || !KORDES_AWAL.desa_id) throw new Error("Isi KORDES_AWAL (username, password, desa_id) dulu.");
  if (KORDES_AWAL.password.length < 8) throw new Error("Kata sandi minimal 8 karakter.");
  tambahUser_(KORDES_AWAL.username, KORDES_AWAL.password, KORDES_AWAL.nama || KORDES_AWAL.username, ROLE_KORDES, KORDES_AWAL.desa_id);
  Logger.log("Akun kordes '" + KORDES_AWAL.username + "' siap. KOSONGKAN KORDES_AWAL di kode.");
}
/**
 * Buat SEMUA akun awal sekaligus dengan sandi ACAK yang kuat (14 karakter).
 * Jalankan SETELAH setupAwal(). Sandi hanya ditampilkan di "Execution log" (Log eksekusi)
 * milik Anda — tidak ada sandi di kode maupun di sheet (yang tersimpan hanya hash).
 *   - superadmin, admin  : peran pengembang_web (akses penuh; /admin/ dan semua panel)
 *   - kordes_<desa>      : peran kordes, hanya melihat data warga desanya masing-masing
 * Menjalankan ulang = sandi semua akun diganti baru. Salin sandi ke pengelola sandi, lalu serahkan ke pemiliknya.
 */
function buatSemuaAkunAwal() {
  var desa = readAll_("desa");
  if (!desa.length) throw new Error("Jalankan setupAwal() dulu (tab desa masih kosong).");
  var akun = [
    { username: "superadmin", nama: "Super Admin", role: ROLE_PW, desa_id: null },
    { username: "admin", nama: "Admin Portal", role: ROLE_PW, desa_id: null }
  ];
  desa.forEach(function (d) {
    akun.push({ username: "kordes_" + String(d.nama).toLowerCase().replace(/[^a-z0-9]+/g, ""), nama: "Kordes " + d.nama, role: ROLE_KORDES, desa_id: d.id });
  });
  var baris = ["=== AKUN AWAL (salin sekarang; sandi tidak dapat dilihat lagi) ==="];
  akun.forEach(function (a) {
    var sandi = sandiAcak_(14);
    tambahUser_(a.username, sandi, a.nama, a.role, a.desa_id);
    baris.push(a.username + "  |  " + sandi + "  |  " + (a.role === ROLE_PW ? "Pengembang Web (akses penuh)" : "Kordes desa " + a.nama.replace("Kordes ", "")));
  });
  Logger.log(baris.join("\n"));
  return baris;
}
/** Sandi acak dari UUID v4 (acak kriptografis), tanpa karakter yang mudah tertukar (0/O, 1/l/I). */
function sandiAcak_(n) {
  var abjad = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid(), Utilities.Charset.UTF_8);
  var out = "";
  for (var i = 0; i < n; i++) out += abjad.charAt((bytes[i] < 0 ? bytes[i] + 256 : bytes[i]) % abjad.length);
  return out;
}
/** Tambah/ubah akun: tambahUser_('budi','sandi-kuat','Budi', 'kordes', 3)  (3 = id desa) */
function tambahUser_(username, password, nama, role, desaId) {
  if ([ROLE_PW, ROLE_KORDES].indexOf(role) < 0) throw new Error("role harus pengembang_web atau kordes");
  if (role === ROLE_KORDES && !desaId) throw new Error("kordes wajib punya desaId");
  withLock_(function () {
    var salt = Utilities.getUuid();
    var data = { username: String(username).trim().toLowerCase(), nama: nama, role: role, desa_id: desaId, salt: salt, password_hash: hash_(password, salt), aktif: true };
    var ex = readAll_("users").filter(function (u) { return u.username.toLowerCase() === data.username; })[0];
    if (ex) updateById_("users", ex.id, data); else insert_("users", data);
  });
}
