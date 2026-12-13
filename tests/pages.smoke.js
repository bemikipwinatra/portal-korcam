// Uji asap halaman di jsdom dengan backend tiruan. Jalankan: NODE_PATH=<folder jsdom>/node_modules node tests/pages.smoke.js
const path = require("path"), assert = require("assert");
const { JSDOM, VirtualConsole } = require("jsdom");
const { createServer } = require("./mock-gas");

const S = createServer(); S.setup();
S.addUser("dev", "Sandi-Kuat-123", "Dev", "pengembang_web", null);
const TOKEN = S.call({ action: "login", username: "dev", password: "Sandi-Kuat-123" }).data.token;
const P = S.call({ action: "create", table: "proker", token: TOKEN, data: { kelompok_id: 5, nama_proker: "Bimbel", jumlah_minggu: 4 } }).data;
S.call({ action: "submit_progress", proker_id: P.id, minggu: 1, progres: 30 });
S.call({ action: "create", table: "survey_rumah_tangga", data: { kelompok_id: 5, desa_id: 3, nama_kepala_keluarga: "Budi", nomor_kk: "3522010101010001", nik: "3522010101010002", pekerjaan: "Petani", alamat: "Dsn A", rt: "1", rw: "2", status_desil: "3", anak_tidak_sekolah: false, foto_kk_url: "https://drive.google.com/a", foto_rumah_url: "https://drive.google.com/b" } });
S.call({ action: "create", table: "survey_potensi", data: { nama_surveyor: "A", no_whatsapp: "08123456789", kelompok_kkm: "K5", desa: "Beji", nama_objek: "Sumur Tua", kategori: "Lainnya", latitude: -7.1, longitude: 111.8, link_lokasi: "https://maps.google.com/x", potensi: "p", kondisi: "k", foto_urls: "https://drive.google.com/f1" } });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(page, { admin } = {}) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errors.push("jsdomError: " + (e.detail && e.detail.message || e.message)));
  vc.on("error", (m) => errors.push("console.error: " + m));
  const dom = await JSDOM.fromFile(path.join(__dirname, "..", page), {
    runScripts: "dangerously", resources: "usable", pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      let cfg; Object.defineProperty(w, "PORTAL_CONFIG", { get: () => cfg, set: (v) => { cfg = Object.assign(v, { API_URL: "https://script.google.com/macros/s/TEST/exec" }); } });
      const mem = {}; Object.defineProperty(w, "sessionStorage", { value: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => (mem[k] = String(v)), removeItem: (k) => delete mem[k] } });
      w.fetch = async (url, o) => { const j = S.call(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => j }; };
      if (admin) w.sessionStorage.setItem("portal_token", TOKEN), w.sessionStorage.setItem("portal_user", "{}");
      w.__xlsx = null;
      w.XLSX = { utils: { book_new: () => ({ sheets: [] }), aoa_to_sheet: (aoa) => ({ aoa }), book_append_sheet: (wb, ws, name) => wb.sheets.push({ name, ws }) }, write: (wb) => { w.__xlsx = wb; return new Uint8Array([1]); } };
      w.URL.createObjectURL = () => "blob:x"; w.URL.revokeObjectURL = () => { }; w.HTMLAnchorElement.prototype.click = () => { };
      w.scrollTo = () => { }; w.HTMLElement.prototype.scrollIntoView = () => { };
    },
  });
  await sleep(700);
  return { dom, w: dom.window, d: dom.window.document, errors };
}
let n = 0; const ok = (m) => { n++; console.log("  ok  " + m); };

(async () => {
  for (const [page, admin, expect] of [
    ["index.html", false, "Layanan"], ["struktur.html", false, "Dedy Indra Setiawan"], ["proker/index.html", false, "Pilih kelompok"],
    ["datawarga/index.html", false, "Formulir"], ["survey/index.html", false, "Data surveyor"],
    ["proker/admin.html", true, "Total proker"], ["datawarga/admin.html", true, "Rekap per desa"], ["datawarga/laporan.html", true, "Laporan Data Rumah Warga"],
    ["survey/admin.html", true, "Sumur Tua"], ["survey/laporan.html", true, "Laporan Survey Potensi"], ["admin/index.html", true, "Ekspor semua data"],
  ]) {
    const { d, errors, w } = await open(page, { admin });
    const text = d.body.textContent;
    assert.ok(text.includes(expect), page + " tidak memuat: " + expect + "\n" + text.slice(0, 300));
    assert.ok(d.querySelector(".navbar") && d.querySelector(".footer"), page + " tanpa navbar/footer");
    assert.ok(!d.querySelector(".footer .award-banner, .hero .award-banner"), page + ": penghargaan tidak boleh di hero/footer");
    if (!/admin|laporan/.test(page)) assert.ok(!d.querySelector('a[href*="admin"]'), page + " menampilkan tautan admin");
    assert.deepStrictEqual(errors, [], page + " error: " + errors.join(" | "));
    ok(page + " tampil tanpa error");
    w.close();
  }

  // beranda: piala kecil di hero + keterangan "Juara 1"
  { const { d, w } = await open("index.html");
    const hA = d.querySelector(".hero .hero-award");
    assert.ok(hA && hA.querySelector('img[src$="assets/img/piala-emas.svg"]'), "piala tidak ada di hero");
    assert.strictEqual(hA.querySelector("strong").textContent, "Juara 1");
    assert.ok(/Bojonegoro Innovative Award 2026/.test(hA.textContent));
    assert.ok(!d.querySelector(".award-banner, .medallion, .footer .hero-award"), "sisa banner/medali lama");
    assert.ok(/Portal Digital KKM IKIP PGRI Bojonegoro/.test(d.querySelector(".hero h1").textContent));
    ok("beranda: piala kecil di hero + keterangan Juara 1 (tanpa banner besar)"); w.close(); }

  // form proker: alur utama
  { const { d, w, errors } = await open("proker/index.html");
    const set = (id, v) => { const el = d.getElementById(id); el.value = v; el.dispatchEvent(new w.Event("change", { bubbles: true })); };
    set("f-desa", "3"); set("f-kelompok", "5"); await sleep(100);
    assert.strictEqual(d.getElementById("f-minggu").value, "2", "minggu disarankan harus 2");
    const num = d.querySelector('input[type="number"][id$="-num"]');
    assert.strictEqual(num.min, "30"); ok("proker: minggu 2, batas minimal slider = 30 (progres minggu lalu)");
    num.value = "20"; d.getElementById("submit-btn").click(); await sleep(150);
    assert.ok(/di bawah 30%/.test(d.getElementById("proker-list").textContent)); ok("proker: 30% -> 20% ditolak di UI");
    num.value = "30"; d.getElementById("submit-btn").click(); await sleep(150);
    assert.ok(/Catatan kendala|catatan/i.test(d.getElementById("proker-list").textContent) && !S.call({ action: "list", table: "monitoring_mingguan" }).data.some((m) => m.minggu === 2)); ok("proker: stagnan tanpa catatan ditolak");
    d.getElementById("f-minggu").value = "3"; d.getElementById("f-minggu").dispatchEvent(new w.Event("change")); await sleep(100);
    assert.ok(/Isi minggu 2 lebih dulu/.test(d.getElementById("proker-list").textContent)); ok("proker: minggu dilompati terkunci di UI");
    d.getElementById("f-minggu").value = "2"; d.getElementById("f-minggu").dispatchEvent(new w.Event("change")); await sleep(100);
    const n2 = d.querySelector('input[type="number"][id$="-num"]'); n2.value = "55"; d.querySelector('textarea[id$="-note"]').value = "ok";
    d.getElementById("submit-btn").click(); await sleep(600);
    const saved = S.call({ action: "list", table: "monitoring_mingguan" }).data.filter((m) => m.minggu === 2);
    assert.strictEqual(saved.length, 1); assert.strictEqual(saved[0].progres_persen, 55); ok("proker: progres 55% minggu 2 tersimpan ke sheet");
    assert.ok(S.call({ action: "list", table: "monitoring_mingguan" }).ok && errors.length === 0, errors.join()); w.close(); }

  // admin proker: statistik
  { const { d, w } = await open("proker/admin.html", { admin: true }); const t = d.getElementById("stats").textContent; assert.ok(/Total proker/.test(t) && /Proker terlambat/.test(t)); ok("admin proker: 4 kartu ringkasan"); w.close(); }

  // super admin: tambah data warga lewat UI, lalu ekspor Excel semua sheet
  { const { d, w, errors } = await open("admin/index.html", { admin: true });
    assert.ok(d.querySelector("#table-warga").textContent.includes("Budi") && d.querySelector("#table-potensi").textContent.includes("Sumur Tua"));
    ok("super admin: 3 sumber data tampil");
    d.querySelector('[data-add="warga"]').click(); await sleep(50);
    const set = (id, v) => { const el = d.getElementById("ff-" + id); el.value = v; el.dispatchEvent(new w.Event("change", { bubbles: true })); };
    set("desa_id", "3"); set("kelompok_id", "5"); set("nama_kepala_keluarga", "Siti Aminah"); set("nomor_kk", "3522010101010055"); set("nik", "3522010101010056"); set("pekerjaan", "Guru");
    set("alamat", "Dsn B"); set("rt", "2"); set("rw", "3"); set("foto_kk_url", "https://drive.google.com/x"); set("foto_rumah_url", "https://drive.google.com/y"); set("status_desil", "2");
    d.getElementById("f-save").click(); await sleep(500);
    const added = S.call({ action: "list", table: "survey_rumah_tangga", token: TOKEN }).data.filter((r) => r.nama_kepala_keluarga === "Siti Aminah");
    assert.strictEqual(added.length, 1); assert.ok(d.querySelector("#table-warga").textContent.includes("Siti Aminah")); ok("super admin: tambah data warga lewat formulir -> masuk sheet & tabel");
    d.querySelector('[data-add="warga"]').click(); await sleep(50);
    d.getElementById("ff-nik").value = "1"; set("nama_kepala_keluarga", "X"); d.getElementById("f-save").click(); await sleep(100);
    assert.ok(/Lengkapi dulu/.test(d.getElementById("f-msg").textContent)); d.querySelector(".modal-close").click(); ok("super admin: kolom wajib divalidasi");
    const id = added[0].id;
    d.querySelector('[data-edit="warga:' + id + '"]').click(); await sleep(50);
    d.getElementById("ff-pekerjaan").value = "Kepala Sekolah"; d.getElementById("f-save").click(); await sleep(500);
    assert.strictEqual(S.call({ action: "get", table: "survey_rumah_tangga", id, token: TOKEN }).data.pekerjaan, "Kepala Sekolah"); ok("super admin: ubah data tersimpan");
    d.querySelector('[data-del="warga:' + id + '"]').click(); await sleep(50); d.querySelector("[data-yes]").click(); await sleep(500);
    assert.ok(!S.call({ action: "list", table: "survey_rumah_tangga", token: TOKEN }).data.some((r) => r.id === id)); ok("super admin: hapus data");
    d.getElementById("btn-all-xlsx").click(); await sleep(300);
    const names = w.__xlsx.sheets.map((x) => x.name);
    assert.strictEqual(JSON.stringify(names), JSON.stringify(["Proker", "Progres Mingguan", "Laporan Kelompok", "Data Warga", "Survey Potensi"]));
    const warga = w.__xlsx.sheets[3].ws.aoa; assert.ok(warga[0].includes("NIK") && warga.length >= 2);
    const prog = w.__xlsx.sheets[1].ws.aoa; assert.ok(prog.length > 4 && prog[0][3] === "Minggu"); ok("super admin: ekspor Excel 5 sheet (" + names.join(", ") + ")");
    assert.deepStrictEqual(errors, [], errors.join()); w.close(); }

  // survey: validasi langkah
  { const { d, w } = await open("survey/index.html"); d.getElementById("btn-next").click(); await sleep(50);
    assert.ok(/Nama surveyor wajib/.test(d.body.textContent)); ok("survey: validasi langkah 1 bekerja");
    assert.ok(!d.querySelector('input[type="file"]'), "survey tidak boleh punya input file"); ok("survey: foto berupa tautan (tanpa input file)"); w.close(); }

  { const { d, w } = await open("datawarga/index.html"); assert.ok(!d.querySelector('input[type="file"]') && d.getElementById("foto_kk_url") && d.getElementById("foto_rumah_url")); ok("datawarga: foto berupa tautan (tanpa input file)"); w.close(); }
  console.log("\n" + n + " tes halaman lulus.");
})().catch((e) => { console.error("GAGAL:", e.message); process.exit(1); });
