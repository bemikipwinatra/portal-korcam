/* super-admin.js — Halaman Super Admin (khusus Pengembang Web).
   Satu mesin CRUD generik untuk tiga sumber data: proker, data warga, survey potensi.
   Tiap sumber dideskripsikan oleh objek di SOURCES (kolom tabel, field formulir, kolom ekspor).
   Semua aturan data tetap divalidasi server (Code.gs). */
(function () {
  "use strict";
  var P = Progress, S = ProkerShared, esc = UI.esc;
  var $ = function (id) { return document.getElementById(id); };
  var TABLES = ["desa", "kelompok", "proker", "rencana_mingguan", "monitoring_mingguan", "laporan_kelompok", "survey_rumah_tangga", "survey_potensi"];
  var D = {}, desaById = {}, kelById = {};
  var KATEGORI = ["Bangunan", "Industri", "Olahraga", "Pariwisata Seni dan Budaya", "Pemerintahan", "Pendidikan", "Peribadatan", "Sarana Kesehatan", "Sosial", "Transportasi", "Perekonomian/Perdagangan", "Pemakaman", "Permukiman", "Pertahanan dan Keamanan", "Lainnya"];
  var ST_V = { menunggu: "Menunggu", terverifikasi: "Terverifikasi", ditolak: "Ditolak" };

  function desaName(id) { return (desaById[id] || {}).nama || "-"; }
  function kelNo(id) { var k = kelById[id]; return k ? "Kelompok " + k.nomor : "-"; }
  function desil(v) { return !v || v === "tidak_terdaftar" ? "Tidak terdaftar" : "Desil " + v; }
  function yn(v) { return v ? "Ya" : "Tidak"; }
  function desaOptions() { return D.desa.slice().sort(function (a, b) { return a.urutan - b.urutan; }).map(function (d) { return { value: d.id, label: d.nama }; }); }
  function kelOptions(desaId) { return D.kelompok.filter(function (k) { return String(k.desa_id) === String(desaId); }).sort(function (a, b) { return a.nomor - b.nomor; }).map(function (k) { return { value: k.id, label: "Kelompok " + k.nomor }; }); }
  function T(name, label, o) { return Object.assign({ name: name, label: label, type: "text" }, o || {}); }

  /* ---------- deskripsi tiga sumber data ---------- */
  function prokerRows() {
    return D.proker.map(function (p) {
      var entries = S.entriesOf(D.monitoring_mingguan, p.id), plans = S.plansOf(D.rencana_mingguan, p.id), k = kelById[p.kelompok_id] || {};
      return { p: p, k: k, desa: desaById[k.desa_id] || {}, entries: entries, plans: plans, st: P.computeStatus({ entries: entries, plans: plans }), last: entries.length ? entries[entries.length - 1].minggu : 0 };
    });
  }
  var SOURCES = [
    {
      key: "proker", label: "Monitoring Proker", table: "proker", noun: "proker",
      rows: prokerRows, idOf: function (r) { return r.p.id; },
      val: function (r, n) { return n === "_desa" ? r.k.desa_id : r.p[n]; },
      text: function (r) { return [r.p.nama_proker, r.desa.nama, r.k.nomor, r.p.deskripsi].join(" "); },
      cols: [
        { label: "Desa / Kelompok", get: function (r) { return esc(r.desa.nama || "-") + "<br><span class='small muted'>Kelompok " + esc(r.k.nomor || "-") + "</span>"; }, cls: "nowrap" },
        { label: "Proker", get: function (r) { return "<strong>" + esc(r.p.nama_proker) + "</strong><div class='small muted'>" + esc(r.p.deskripsi || "") + "</div>"; } },
        { label: "Progres", get: function (r) { return UI.progressBar(r.st.actual, r.st.target, r.st.status) + "<div class='progress-meta'><span>" + r.st.actual + "% · minggu " + r.last + "/" + r.p.jumlah_minggu + "</span></div>"; }, cls: "min-w" },
        { label: "Status", get: function (r) { return UI.statusBadge(r.st.status); } },
      ],
      extraAction: function (r) { return "<button class='btn btn-secondary btn-sm' data-progress='" + r.p.id + "' type='button'>Progres</button>"; },
      fields: [
        T("_desa", "Desa", { type: "select", virtual: true, options: desaOptions }),
        T("kelompok_id", "Kelompok", { type: "select", dependsOn: "_desa", options: kelOptions, required: true }),
        T("nama_proker", "Nama proker", { required: true, wide: true, maxlength: 150 }),
        T("deskripsi", "Deskripsi singkat", { wide: true, maxlength: 500 }),
        T("jumlah_minggu", "Jumlah minggu rencana", { type: "number", def: PORTAL_CONFIG.DEFAULT_JUMLAH_MINGGU || 8, hint: "1–24. Tidak bisa diubah setelah ada laporan progres." }),
      ],
      sheet: function () {
        return {
          name: "Proker", rows: prokerRows(),
          columns: [
            { label: "Desa", get: function (r) { return r.desa.nama; } }, { label: "Kelompok", get: function (r) { return r.k.nomor; } }, { label: "Proker", get: function (r) { return r.p.nama_proker; } },
            { label: "Deskripsi", get: function (r) { return r.p.deskripsi; } }, { label: "Jumlah minggu", get: function (r) { return r.p.jumlah_minggu; } }, { label: "Minggu terakhir", get: function (r) { return r.last; } },
            { label: "Realisasi (%)", get: function (r) { return r.st.actual; } }, { label: "Target (%)", get: function (r) { return r.st.target; } }, { label: "Status", get: function (r) { return r.st.status; } },
          ],
        };
      },
      extraSheets: function () {
        var rows = [];
        prokerRows().forEach(function (r) {
          var plan = {}, act = {}; r.plans.forEach(function (x) { plan[x.minggu] = x.target; }); r.entries.forEach(function (x) { act[x.minggu] = x; });
          for (var w = 1; w <= r.p.jumlah_minggu; w++) rows.push({ r: r, w: w, plan: plan[w], e: act[w] });
        });
        var lap = D.laporan_kelompok.slice().sort(function (a, b) { return a.minggu - b.minggu; });
        return [
          {
            name: "Progres Mingguan", rows: rows,
            columns: [
              { label: "Desa", get: function (x) { return x.r.desa.nama; } }, { label: "Kelompok", get: function (x) { return x.r.k.nomor; } }, { label: "Proker", get: function (x) { return x.r.p.nama_proker; } },
              { label: "Minggu", get: function (x) { return x.w; } }, { label: "Target (%)", get: function (x) { return x.plan; } }, { label: "Realisasi (%)", get: function (x) { return x.e ? x.e.progres : ""; } },
              { label: "Catatan kendala", get: function (x) { return x.e ? x.e.catatan : ""; } }, { label: "Dilaporkan oleh", get: function (x) { return x.e ? x.e.pelapor : ""; } }, { label: "Diperbarui", get: function (x) { return x.e ? x.e.updated_at : ""; } },
            ],
          },
          {
            name: "Laporan Kelompok", rows: lap,
            columns: [
              { label: "Desa", get: function (x) { return desaName((kelById[x.kelompok_id] || {}).desa_id); } }, { label: "Kelompok", get: function (x) { return (kelById[x.kelompok_id] || {}).nomor; } }, { label: "Minggu", key: "minggu" },
              { label: "Progres pendataan (%)", key: "progres_pendataan" }, { label: "Butuh bantuan", key: "butuh_bantuan" }, { label: "Kendala umum", key: "kendala_umum" }, { label: "Status", key: "status" },
            ],
          },
        ];
      },
    },
    {
      key: "warga", label: "Data Warga", table: "survey_rumah_tangga", noun: "data warga",
      rows: function () { return D.survey_rumah_tangga.slice().sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; }); },
      idOf: function (r) { return r.id; }, val: function (r, n) { return r[n]; },
      text: function (r) { return [r.nama_kepala_keluarga, r.nik, r.nomor_kk, r.alamat, desaName(r.desa_id)].join(" "); },
      cols: [
        { label: "Kepala keluarga", get: function (r) { return "<strong>" + esc(r.nama_kepala_keluarga) + "</strong><div class='small muted'>NIK " + esc(r.nik) + "</div>"; } },
        { label: "Desa / Kelompok", get: function (r) { return esc(desaName(r.desa_id)) + "<br><span class='small muted'>" + esc(kelNo(r.kelompok_id)) + "</span>"; }, cls: "nowrap" },
        { label: "Desil", get: function (r) { return esc(desil(r.status_desil)); }, cls: "nowrap" },
        { label: "Status", get: function (r) { var c = r.status_verifikasi === "terverifikasi" ? "badge-success" : r.status_verifikasi === "ditolak" ? "badge-danger" : "badge-warning"; return "<span class='badge " + c + "'>" + esc(ST_V[r.status_verifikasi] || r.status_verifikasi) + "</span>"; } },
      ],
      fields: [
        T("desa_id", "Desa", { type: "select", options: desaOptions, required: true }),
        T("kelompok_id", "Kelompok", { type: "select", dependsOn: "desa_id", options: kelOptions, required: true }),
        T("nama_kepala_keluarga", "Nama kepala keluarga", { required: true, wide: true, maxlength: 120 }),
        T("nomor_kk", "Nomor KK", { required: true, maxlength: 16, inputmode: "numeric", hint: "16 digit angka" }),
        T("nik", "NIK", { required: true, maxlength: 16, inputmode: "numeric", hint: "16 digit angka" }),
        T("pekerjaan", "Pekerjaan", { required: true, wide: true }),
        T("alamat", "Alamat", { required: true, wide: true }),
        T("rt", "RT", { required: true, maxlength: 3 }), T("rw", "RW", { required: true, maxlength: 3 }),
        T("foto_kk_url", "Tautan foto KK", { type: "url", required: true, wide: true }),
        T("foto_rumah_url", "Tautan foto rumah", { type: "url", required: true, wide: true }),
        T("status_desil", "Status desil", { type: "select", required: true, options: function () { return [{ value: "tidak_terdaftar", label: "Tidak terdaftar" }].concat([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) { return { value: String(n), label: "Desil " + n }; })); } }),
        T("status_verifikasi", "Status verifikasi", { type: "select", def: "menunggu", options: function () { return Object.keys(ST_V).map(function (k) { return { value: k, label: ST_V[k] }; }); } }),
        T("anak_ingin_kuliah", "Ada anak yang ingin kuliah", { type: "checkbox" }), T("rumah_lantai_tanah", "Rumah berlantai tanah", { type: "checkbox" }),
        T("belum_ada_listrik", "Belum ada listrik", { type: "checkbox" }), T("anak_tidak_sekolah", "Ada anak tidak sekolah", { type: "checkbox" }),
        T("nama_anak_tidak_sekolah", "Nama anak tidak sekolah", { type: "list", wide: true, hint: "Satu nama per baris" }),
        T("catatan_admin", "Catatan admin", { type: "textarea", wide: true, maxlength: 500 }),
      ],
      sheet: function () {
        return {
          name: "Data Warga", rows: this.rows(),
          columns: [
            { label: "Desa", get: function (r) { return desaName(r.desa_id); } }, { label: "Kelompok", get: function (r) { return (kelById[r.kelompok_id] || {}).nomor; } },
            { label: "Nama kepala keluarga", key: "nama_kepala_keluarga" }, { label: "Nomor KK", key: "nomor_kk", asText: true }, { label: "NIK", key: "nik", asText: true }, { label: "Pekerjaan", key: "pekerjaan" },
            { label: "Alamat", key: "alamat" }, { label: "RT", key: "rt" }, { label: "RW", key: "rw" }, { label: "Desil", get: function (r) { return desil(r.status_desil); } },
            { label: "Anak ingin kuliah", get: function (r) { return yn(r.anak_ingin_kuliah); } }, { label: "Lantai tanah", get: function (r) { return yn(r.rumah_lantai_tanah); } },
            { label: "Belum ada listrik", get: function (r) { return yn(r.belum_ada_listrik); } }, { label: "Anak tidak sekolah", get: function (r) { return yn(r.anak_tidak_sekolah); } },
            { label: "Nama anak tidak sekolah", key: "nama_anak_tidak_sekolah" }, { label: "Foto KK", key: "foto_kk_url" }, { label: "Foto rumah", key: "foto_rumah_url" },
            { label: "Status verifikasi", get: function (r) { return ST_V[r.status_verifikasi] || r.status_verifikasi; } }, { label: "Catatan admin", key: "catatan_admin" }, { label: "Dikirim", key: "created_at" },
          ],
        };
      },
    },
    {
      key: "potensi", label: "Survey Potensi", table: "survey_potensi", noun: "survey",
      rows: function () { return D.survey_potensi.slice().sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; }); },
      idOf: function (r) { return r.id; }, val: function (r, n) { return r[n]; },
      text: function (r) { return [r.nama_objek, r.desa, r.dusun, r.kategori, r.nama_surveyor, r.potensi].join(" "); },
      cols: [
        { label: "Objek", get: function (r) { return "<strong>" + esc(r.nama_objek) + "</strong><div class='small muted'>" + esc(r.kelompok_kkm) + " · " + esc(r.nama_surveyor) + "</div>"; } },
        { label: "Lokasi", get: function (r) { return esc(r.desa) + (r.dusun ? "<br><span class='small muted'>" + esc(r.dusun) + "</span>" : ""); }, cls: "nowrap" },
        { label: "Kategori", get: function (r) { return "<span class='badge badge-info'>" + esc(r.kategori) + "</span>"; } },
        { label: "Dikirim", get: function (r) { return "<span class='small'>" + UI.fmtDate(r.created_at) + "</span>"; }, cls: "nowrap" },
      ],
      fields: [
        T("nama_surveyor", "Nama surveyor", { required: true }), T("no_whatsapp", "Nomor WhatsApp", { required: true, inputmode: "numeric" }), T("kelompok_kkm", "Kelompok KKM", { required: true }),
        T("desa", "Desa", { type: "select", required: true, options: function () { return desaOptions().map(function (d) { return { value: d.label, label: d.label }; }); } }), T("dusun", "Dusun"),
        T("nama_objek", "Nama objek", { required: true, wide: true }), T("kategori", "Kategori", { type: "select", required: true, options: function () { return KATEGORI.map(function (k) { return { value: k, label: k }; }); } }),
        T("latitude", "Latitude", { type: "number", step: "any", required: true }), T("longitude", "Longitude", { type: "number", step: "any", required: true }),
        T("link_lokasi", "Link lokasi (Google Maps)", { type: "url", required: true, wide: true }),
        T("potensi", "Potensi", { type: "textarea", required: true, wide: true }), T("kondisi", "Kondisi", { type: "textarea", required: true, wide: true }), T("permasalahan", "Permasalahan", { type: "textarea", wide: true }),
        T("kondisi_jalan", "Kondisi jalan"), T("akses_kendaraan", "Akses kendaraan"), T("jarak_kecamatan", "Jarak dari kecamatan"), T("fasilitas", "Fasilitas"),
        T("jam_operasional", "Jam operasional"), T("tiket_masuk", "Tiket masuk"), T("pengelola", "Pengelola"), T("kontak_pengelola", "Kontak pengelola"),
        T("keunikan", "Keunikan", { type: "textarea", wide: true }), T("rencana_pengembangan", "Rencana pengembangan", { type: "textarea", wide: true }), T("kendala_utama", "Kendala utama", { type: "textarea", wide: true }),
        T("foto_urls", "Tautan foto", { type: "lines", required: true, wide: true, hint: "Satu tautan per baris (maksimal 5)" }),
      ],
      sheet: function () {
        var keys = ["nama_surveyor", "no_whatsapp", "kelompok_kkm", "desa", "dusun", "nama_objek", "kategori", "latitude", "longitude", "link_lokasi", "potensi", "kondisi", "permasalahan", "kondisi_jalan", "akses_kendaraan", "jarak_kecamatan", "fasilitas", "jam_operasional", "tiket_masuk", "pengelola", "kontak_pengelola", "keunikan", "rencana_pengembangan", "kendala_utama", "foto_urls", "created_at"];
        return { name: "Survey Potensi", rows: this.rows(), columns: keys.map(function (k) { return { label: k.replace(/_/g, " "), key: k }; }) };
      },
    },
  ];
  function src(key) { return SOURCES.filter(function (s) { return s.key === key; })[0]; }

  /* ---------- kerangka panel ---------- */
  function buildPanels() {
    $("panels").innerHTML = SOURCES.map(function (s, i) {
      return '<section class="tab-panel" id="panel-' + s.key + '"' + (i ? " hidden" : "") + ">" +
        '<div class="src-bar"><div><h2 class="section-title mb-0">' + s.label + '</h2><p class="section-desc mb-0" id="count-' + s.key + '"></p></div>' +
        '<div class="btn-group"><button class="btn btn-primary btn-sm" data-add="' + s.key + '" type="button">Tambah data</button><button class="btn btn-secondary btn-sm" data-csv="' + s.key + '" type="button">Unduh CSV</button><button class="btn btn-secondary btn-sm" data-xlsx="' + s.key + '" type="button">Unduh Excel</button></div></div>' +
        '<div class="toolbar"><input class="input grow" type="search" data-search="' + s.key + '" placeholder="Cari ' + s.noun + '…" aria-label="Cari"></div>' +
        '<div id="table-' + s.key + '"></div></section>';
    }).join("");
  }
  function renderSource(s) {
    var q = (document.querySelector('[data-search="' + s.key + '"]').value || "").trim().toLowerCase();
    var all = s.rows(), rows = all.filter(function (r) { return !q || s.text(r).toLowerCase().indexOf(q) >= 0; });
    $("count-" + s.key).textContent = all.length + " data" + (q ? " · " + rows.length + " cocok" : "");
    if (!all.length) { $("table-" + s.key).innerHTML = UI.emptyState("Belum ada " + s.noun, "Klik “Tambah data” untuk membuat data pertama."); return; }
    if (!rows.length) { $("table-" + s.key).innerHTML = UI.emptyState("Tidak ada yang cocok", "Ubah kata kunci pencarian."); return; }
    $("table-" + s.key).innerHTML = '<div class="table-wrap"><table class="table"><thead><tr>' + s.cols.map(function (c) { return "<th>" + c.label + "</th>"; }).join("") + "<th></th></tr></thead><tbody>" +
      rows.map(function (r) {
        var id = s.idOf(r);
        return "<tr>" + s.cols.map(function (c) { return "<td class='" + (c.cls || "") + "'>" + c.get(r) + "</td>"; }).join("") +
          "<td class='nowrap'><div class='btn-group'>" + (s.extraAction ? s.extraAction(r) : "") + "<button class='btn btn-secondary btn-sm' data-edit='" + s.key + ":" + id + "' type='button'>Ubah</button><button class='btn btn-danger btn-sm' data-del='" + s.key + ":" + id + "' type='button'>Hapus</button></div></td></tr>";
      }).join("") + "</tbody></table></div>";
  }
  function renderAll() { SOURCES.forEach(renderSource); }

  function load() {
    $("alert-area").innerHTML = "";
    SOURCES.forEach(function (s) { $("table-" + s.key).innerHTML = UI.loadingState(); });
    return Api.listMany(TABLES).then(function (d) {
      D = d; desaById = {}; kelById = {};
      D.desa.forEach(function (x) { desaById[x.id] = x; }); D.kelompok.forEach(function (x) { kelById[x.id] = x; });
      renderAll();
    }).catch(function (e) { $("alert-area").innerHTML = UI.alertBox("error", esc(UI.errMsg(e))); SOURCES.forEach(function (s) { $("table-" + s.key).innerHTML = ""; }); });
  }

  /* ---------- formulir generik ---------- */
  function optHtml(opts, sel) { return '<option value="">Pilih…</option>' + opts.map(function (o) { return '<option value="' + esc(o.value) + '"' + (String(o.value) === String(sel) ? " selected" : "") + ">" + esc(o.label) + "</option>"; }).join(""); }
  function fieldHtml(f, value, valuesByName) {
    var id = "ff-" + f.name, req = f.required ? ' <span class="req">*</span>' : "", hint = f.hint ? '<div class="hint">' + esc(f.hint) + "</div>" : "", cls = "form-group" + (f.wide ? " wide" : "");
    if (f.type === "checkbox") return '<div class="' + cls + '"><label class="choice"><input type="checkbox" id="' + id + '"' + (value ? " checked" : "") + "> " + esc(f.label) + "</label></div>";
    var ctl;
    if (f.type === "select") {
      var opts = f.dependsOn ? f.options(valuesByName[f.dependsOn]) : f.options();
      ctl = '<select class="input" id="' + id + '">' + optHtml(opts, value) + "</select>";
    } else if (f.type === "textarea" || f.type === "list" || f.type === "lines") {
      var v = Array.isArray(value) ? value.join("\n") : (value === null || value === undefined ? "" : value);
      ctl = '<textarea class="input" id="' + id + '" rows="' + (f.type === "textarea" ? 3 : 3) + '"' + (f.maxlength ? ' maxlength="' + f.maxlength + '"' : "") + ">" + esc(v) + "</textarea>";
    } else {
      ctl = '<input class="input" id="' + id + '" type="' + (f.type === "number" ? "number" : f.type === "url" ? "url" : "text") + '"' + (f.step ? ' step="' + f.step + '"' : "") + (f.maxlength ? ' maxlength="' + f.maxlength + '"' : "") + (f.inputmode ? ' inputmode="' + f.inputmode + '"' : "") + ' value="' + esc(value === null || value === undefined ? "" : value) + '">';
    }
    return '<div class="' + cls + '"><label for="' + id + '">' + esc(f.label) + req + "</label>" + ctl + hint + "</div>";
  }
  function openForm(s, row) {
    var vals = {};
    s.fields.forEach(function (f) { vals[f.name] = row ? s.val(row, f.name) : (f.def !== undefined ? f.def : (f.type === "checkbox" ? false : "")); });
    var m = UI.modal({
      title: (row ? "Ubah " : "Tambah ") + s.noun,
      html: '<div class="form-grid">' + s.fields.map(function (f) { return fieldHtml(f, vals[f.name], vals); }).join("") + '</div><div id="f-msg"></div>',
      footer: '<button class="btn btn-secondary" id="f-cancel" type="button">Batal</button><button class="btn btn-primary" id="f-save" type="button">Simpan</button>',
    });
    // select bergantung (kelompok mengikuti desa)
    s.fields.forEach(function (f) {
      if (!f.dependsOn) return;
      m.el.querySelector("#ff-" + f.dependsOn).addEventListener("change", function (e) {
        m.el.querySelector("#ff-" + f.name).innerHTML = optHtml(f.options(e.target.value), "");
      });
    });
    m.el.querySelector("#f-cancel").addEventListener("click", m.close);
    m.el.querySelector("#f-save").addEventListener("click", function () {
      var data = {}, missing = [];
      s.fields.forEach(function (f) {
        var el = m.el.querySelector("#ff-" + f.name), v = f.type === "checkbox" ? el.checked : el.value;
        if (f.type === "list") v = v.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
        else if (typeof v === "string") v = v.trim();
        if (f.required && (v === "" || v === null)) missing.push(f.label);
        if (!f.virtual) data[f.name] = v;
      });
      var msg = m.el.querySelector("#f-msg");
      if (missing.length) { msg.innerHTML = UI.alertBox("error", "Lengkapi dulu: " + esc(missing.join(", ")) + "."); return; }
      var btn = m.el.querySelector("#f-save");
      UI.busy(btn, true, "Menyimpan…");
      (row ? Api.update(s.table, s.idOf(row), data) : Api.create(s.table, data))
        .then(function () { UI.toast(row ? "Perubahan tersimpan." : "Data ditambahkan.", "success"); m.close(); Api.clearCache(); return load(); })
        .catch(function (e) { msg.innerHTML = UI.alertBox("error", esc(UI.errMsg(e))); })
        .finally(function () { UI.busy(btn, false); });
    });
  }

  /* ---------- progres proker (edit tervalidasi) ---------- */
  function openProgress(prokerId, selectedWeek) {
    var r = prokerRows().filter(function (x) { return x.p.id === prokerId; })[0]; if (!r) return;
    var week = selectedWeek || Math.min(P.getNextWeek(r.entries), r.p.jumlah_minggu);
    var byWeek = {}; r.entries.forEach(function (e) { byWeek[e.minggu] = e; });
    var plan = {}; r.plans.forEach(function (p) { plan[p.minggu] = p.target; });
    var table = "", opts = "";
    for (var w = 1; w <= r.p.jumlah_minggu; w++) {
      var e = byWeek[w];
      table += "<tr><td class='num'>" + w + "</td><td class='num'>" + (plan[w] !== undefined ? plan[w] + "%" : "-") + "</td><td class='num'>" + (e ? e.progres + "%" : "-") + "</td><td>" + esc(e ? e.catatan : "") + "</td></tr>";
      opts += "<option value='" + w + "'" + (w === week ? " selected" : "") + ">Minggu " + w + (byWeek[w] ? " (terisi)" : "") + "</option>";
    }
    var m = UI.modal({
      title: "Progres — " + r.p.nama_proker,
      html: "<p class='small muted'>" + esc(r.desa.nama || "") + " · Kelompok " + esc(r.k.nomor || "") + " · " + UI.statusBadge(r.st.status) + "</p>" + UI.lineChart(P.buildSeries(r.entries, r.plans, r.p.jumlah_minggu)) +
        "<div class='table-wrap mt-4'><table class='table'><thead><tr><th class='num'>Mgg</th><th class='num'>Target</th><th class='num'>Realisasi</th><th>Catatan</th></tr></thead><tbody>" + table + "</tbody></table></div>" +
        "<h4 class='mt-5'>Isi / ubah progres</h4><div class='form-group'><label for='p-week'>Minggu</label><select class='input' id='p-week'>" + opts + "</select></div><div id='p-field'></div>",
      footer: "<button class='btn btn-danger btn-sm' id='p-del' type='button'>Hapus minggu terakhir</button><button class='btn btn-primary' id='p-save' type='button'>Simpan progres</button>",
    });
    var ctrl = S.mount(m.el.querySelector("#p-field"), { proker: r.p, entries: r.entries, week: week });
    m.el.querySelector("#p-week").addEventListener("change", function (ev) { m.close(); openProgress(prokerId, parseInt(ev.target.value, 10)); });
    m.el.querySelector("#p-del").disabled = !r.entries.length;
    m.el.querySelector("#p-del").addEventListener("click", function () {
      var last = r.entries[r.entries.length - 1].minggu;
      UI.confirm({ title: "Hapus progres", message: "Hapus progres minggu " + last + "? (hanya minggu terakhir yang bisa dihapus)", danger: true, confirmText: "Hapus" }).then(function (ok) {
        if (ok) Api.deleteProgress(prokerId, last).then(function () { UI.toast("Progres dihapus.", "success"); m.close(); return load().then(function () { openProgress(prokerId); }); }).catch(function (e) { UI.toast(UI.errMsg(e), "error"); });
      });
    });
    m.el.querySelector("#p-save").addEventListener("click", function () {
      if (ctrl.locked) { UI.toast("Minggu ini terkunci.", "error"); return; }
      var res = ctrl.validate(false); ctrl.showResult(res); if (!res.ok) return;
      var go = res.needsConfirm ? UI.confirm({ title: "Periksa kembali", html: "<ul>" + res.warnings.map(function (x) { return "<li>" + esc(x.message) + "</li>"; }).join("") + "</ul>Tetap simpan?" }) : Promise.resolve(true);
      go.then(function (ok) {
        if (!ok) return;
        var v = ctrl.read();
        return Api.submitProgress({ proker_id: prokerId, minggu: week, progres: v.value, catatan: v.note, pelapor: "Super Admin", confirmed_leap: true })
          .then(function () { UI.toast("Progres tersimpan.", "success"); m.close(); return load().then(function () { openProgress(prokerId, week); }); })
          .catch(function (e) { ctrl.showMessage(UI.errMsg(e)); });
      });
    });
  }

  /* ---------- ekspor ---------- */
  function stamp() { return new Date().toISOString().slice(0, 10); }
  function exportCsv(s) { var sh = s.sheet(); UI.downloadCsv(s.key + "-" + stamp() + ".csv", sh.columns, sh.rows); UI.toast("CSV diunduh.", "success"); }
  function exportXlsx(sheets, name, btn) {
    UI.busy(btn, true, "Menyiapkan…");
    UI.downloadXlsx(name + "-" + stamp() + ".xlsx", sheets).then(function () { UI.toast("Excel diunduh.", "success"); })
      .catch(function (e) { UI.toast(UI.errMsg(e), "error"); }).finally(function () { UI.busy(btn, false); });
  }
  function sheetsOf(s) { return [s.sheet()].concat(s.extraSheets ? s.extraSheets() : []); }

  /* ---------- event ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target.closest("button"); if (!t) return;
    var d = t.dataset;
    if (d.add) openForm(src(d.add), null);
    if (d.edit) { var p = d.edit.split(":"), s = src(p[0]); openForm(s, s.rows().filter(function (r) { return String(s.idOf(r)) === p[1]; })[0]); }
    if (d.del) {
      var q = d.del.split(":"), s2 = src(q[0]);
      UI.confirm({ title: "Hapus " + s2.noun, message: s2.key === "proker" ? "Proker beserta seluruh progres dan targetnya akan dihapus permanen." : "Data dihapus permanen dari spreadsheet.", danger: true, confirmText: "Hapus" }).then(function (ok) {
        if (ok) Api.remove(s2.table, parseInt(q[1], 10)).then(function () { UI.toast("Data dihapus.", "success"); return load(); }).catch(function (er) { UI.toast(UI.errMsg(er), "error"); });
      });
    }
    if (d.progress) openProgress(parseInt(d.progress, 10));
    if (d.csv) exportCsv(src(d.csv));
    if (d.xlsx) exportXlsx(sheetsOf(src(d.xlsx)), d.xlsx, t);
  });
  document.addEventListener("input", function (e) { if (e.target.dataset && e.target.dataset.search) renderSource(src(e.target.dataset.search)); });

  UI.mountLayout();
  Auth.guard({
    roles: ["pengembang_web"],
    onReady: function () {
      buildPanels();
      UI.initTabs($("admin-root"));
      load();
      $("btn-reload").addEventListener("click", function () { Api.clearCache(); load(); });
      $("btn-all-xlsx").addEventListener("click", function () {
        var all = []; SOURCES.forEach(function (s) { all = all.concat(sheetsOf(s)); });
        exportXlsx(all, "portal-kkm-semua-data", $("btn-all-xlsx"));
      });
    },
  });
})();
