/* proker-admin.js — Dashboard admin monitoring proker (khusus Pengembang Web). */
(function () {
  "use strict";
  var P = Progress, S = ProkerShared, esc = UI.esc;
  var D = {}, rows = [], desaById = {}, kelById = {};
  var $ = function (id) { return document.getElementById(id); };

  UI.mountLayout();
  var showTab = UI.initTabs(document.getElementById("admin-root"));
  Auth.guard({ roles: ["pengembang_web"], onReady: function () { load(); } });

  function load() {
    $("tbl-ringkasan").innerHTML = UI.loadingState();
    return Api.listMany(["desa", "kelompok", "proker", "rencana_mingguan", "monitoring_mingguan", "laporan_kelompok"]).then(function (d) {
      D = d;
      desaById = {}; kelById = {};
      D.desa.forEach(function (x) { desaById[x.id] = x; });
      D.kelompok.forEach(function (x) { kelById[x.id] = x; });
      $("alert-area").innerHTML = "";
      compute(); fillFilters(); renderAll();
    }).catch(function (err) {
      $("alert-area").innerHTML = UI.alertBox("error", esc(UI.errMsg(err)));
      $("tbl-ringkasan").innerHTML = "";
    });
  }

  function compute() {
    rows = D.proker.map(function (p) {
      var entries = S.entriesOf(D.monitoring_mingguan, p.id), plans = S.plansOf(D.rencana_mingguan, p.id);
      var st = P.computeStatus({ entries: entries, plans: plans });
      var k = kelById[p.kelompok_id] || {};
      return { p: p, k: k, desa: desaById[k.desa_id] || {}, entries: entries, plans: plans, st: st, last: entries.length ? entries[entries.length - 1].minggu : 0 };
    });
  }
  function fillFilters() {
    var cur = $("flt-desa").value;
    UI.fillSelect($("flt-desa"), D.desa.map(function (d) { return { value: d.id, label: d.nama }; }), "Semua desa");
    $("flt-desa").value = cur;
    UI.fillSelect($("n-desa"), D.desa.map(function (d) { return { value: d.id, label: d.nama }; }));
    fillKel();
    if (!$("n-minggu").value) $("n-minggu").value = PORTAL_CONFIG.DEFAULT_JUMLAH_MINGGU || 8;
  }
  function fillKel() {
    UI.fillSelect($("n-kel"), D.kelompok.filter(function (k) { return String(k.desa_id) === $("n-desa").value; }).map(function (k) { return { value: k.id, label: "Kelompok " + k.nomor }; }));
  }
  function filtered() {
    var d = $("flt-desa").value, s = $("flt-status").value;
    return rows.filter(function (r) { return (!d || String(r.k.desa_id) === d) && (!s || r.st.status === s); });
  }
  function renderAll() { renderStats(); renderTable(); renderBelum(); renderKelompok(); renderKelola(); }

  function renderStats() {
    var s = P.summarize(rows.map(function (r) { return { actual: r.st.actual, status: r.st.status }; }));
    function card(v, l, cls) { return '<div class="stat-card ' + (cls || "") + '"><div class="stat-value">' + v + '</div><div class="stat-label">' + l + "</div></div>"; }
    $("stats").innerHTML = card(s.total, "Total proker") + card(s.avg + "%", "Rata-rata progres", "is-accent") + card(s.late, "Proker terlambat", "is-warning") + card(s.done, "Proker selesai", "is-success");
  }
  function renderTable() {
    var list = filtered();
    if (!rows.length) { $("tbl-ringkasan").innerHTML = UI.emptyState("Belum ada proker", "Tambahkan proker lewat tab Kelola Proker."); return; }
    if (!list.length) { $("tbl-ringkasan").innerHTML = UI.emptyState("Tidak ada data yang cocok", "Ubah filter desa atau status."); return; }
    $("tbl-ringkasan").innerHTML = '<div class="table-wrap"><table class="table"><thead><tr><th>Desa / Kelompok</th><th>Proker</th><th class="min-w">Progres</th><th class="num">Target</th><th>Status</th><th class="num">Minggu</th><th></th></tr></thead><tbody>' +
      list.map(function (r) {
        return "<tr><td class='nowrap'>" + esc(r.desa.nama || "-") + "<br><span class='small muted'>Kelompok " + esc(r.k.nomor || "-") + "</span></td><td>" + esc(r.p.nama_proker) + "</td><td>" +
          UI.progressBar(r.st.actual, r.st.target, r.st.status) + "<div class='progress-meta'><span>" + r.st.actual + "%</span></div></td><td class='num'>" + r.st.target + "%</td><td>" + UI.statusBadge(r.st.status) +
          "</td><td class='num'>" + r.last + "/" + r.p.jumlah_minggu + "</td><td><button class='btn btn-secondary btn-sm' data-detail='" + r.p.id + "' type='button'>Detail</button></td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  /* ---------- detail proker ---------- */
  function openDetail(prokerId, selectedWeek) {
    var r = rows.filter(function (x) { return x.p.id === prokerId; })[0];
    if (!r) return;
    var week = selectedWeek || P.getNextWeek(r.entries);
    if (week > r.p.jumlah_minggu) week = r.p.jumlah_minggu;
    var byWeek = {}; r.entries.forEach(function (e) { byWeek[e.minggu] = e; });
    var planBy = {}; r.plans.forEach(function (p) { planBy[p.minggu] = p.target; });
    var table = "";
    for (var w = 1; w <= r.p.jumlah_minggu; w++) {
      var e = byWeek[w];
      table += "<tr><td class='num'>" + w + "</td><td class='num'>" + (planBy[w] !== undefined ? planBy[w] + "%" : "-") + "</td><td class='num'>" + (e ? e.progres + "%" : "-") + "</td><td>" + esc(e ? e.catatan : "") + "</td><td class='small muted'>" + (e ? esc(e.pelapor || "") + "<br>" + UI.fmtDate(e.updated_at) : "") + "</td></tr>";
    }
    var weekOpts = ""; for (var i = 1; i <= r.p.jumlah_minggu; i++) weekOpts += "<option value='" + i + "'" + (i === week ? " selected" : "") + ">Minggu " + i + (byWeek[i] ? " (terisi)" : "") + "</option>";
    var m = UI.modal({
      title: r.p.nama_proker,
      html: "<p class='muted small'>" + esc(r.desa.nama || "") + " · Kelompok " + esc(r.k.nomor || "") + " · " + UI.statusBadge(r.st.status) + "</p>" + UI.lineChart(P.buildSeries(r.entries, r.plans, r.p.jumlah_minggu)) +
        "<div class='table-wrap mt-4'><table class='table'><thead><tr><th class='num'>Mgg</th><th class='num'>Target</th><th class='num'>Realisasi</th><th>Catatan</th><th>Pelapor</th></tr></thead><tbody>" + table + "</tbody></table></div>" +
        "<h4 class='mt-5'>Isi / ubah progres</h4><div class='form-group'><label for='d-week'>Minggu</label><select class='input' id='d-week'>" + weekOpts + "</select></div><div id='d-field'></div><div id='d-msg'></div>",
      footer: "<button class='btn btn-danger btn-sm' id='d-del' type='button'>Hapus minggu terakhir</button><button class='btn btn-primary' id='d-save' type='button'>Simpan progres</button>",
    });
    var ctrl = S.mount(m.el.querySelector("#d-field"), { proker: r.p, entries: r.entries, week: week });
    m.el.querySelector("#d-week").addEventListener("change", function (ev) { m.close(); openDetail(prokerId, parseInt(ev.target.value, 10)); });
    m.el.querySelector("#d-del").disabled = !r.entries.length;
    m.el.querySelector("#d-del").addEventListener("click", function () {
      var last = r.entries[r.entries.length - 1].minggu;
      UI.confirm({ title: "Hapus progres", message: "Hapus progres minggu " + last + "? Hanya minggu terakhir yang bisa dihapus agar urutan tidak bolong.", danger: true, confirmText: "Hapus" }).then(function (ok) {
        if (ok) Api.deleteProgress(prokerId, last).then(function () { UI.toast("Progres dihapus.", "success"); m.close(); return load().then(function () { openDetail(prokerId); }); }).catch(function (e) { UI.toast(UI.errMsg(e), "error"); });
      });
    });
    m.el.querySelector("#d-save").addEventListener("click", function () {
      if (ctrl.locked) { UI.toast("Minggu ini terkunci.", "error"); return; }
      var res = ctrl.validate(false); ctrl.showResult(res);
      if (!res.ok) return;
      var go = res.needsConfirm ? UI.confirm({ title: "Periksa kembali", html: "<ul>" + res.warnings.map(function (x) { return "<li>" + esc(x.message) + "</li>"; }).join("") + "</ul>Tetap simpan?" }) : Promise.resolve(true);
      go.then(function (ok) {
        if (!ok) return;
        var v = ctrl.read();
        return Api.submitProgress({ proker_id: prokerId, minggu: week, progres: v.value, catatan: v.note, pelapor: "Admin", confirmed_leap: true })
          .then(function () { UI.toast("Progres tersimpan.", "success"); m.close(); return load().then(function () { openDetail(prokerId, week); }); })
          .catch(function (e) { ctrl.showMessage(UI.errMsg(e)); });
      });
    });
  }

  /* ---------- belum lapor ---------- */
  function renderBelum() {
    var maxWeek = D.monitoring_mingguan.reduce(function (a, m) { return Math.max(a, m.minggu); }, 0);
    if (!maxWeek) { $("belum-desc").textContent = "Belum ada laporan masuk."; $("belum-list").innerHTML = UI.emptyState("Belum ada laporan", "Daftar akan muncul setelah laporan pertama masuk."); return; }
    $("belum-desc").textContent = "Kelompok yang punya proker belum selesai tetapi belum melapor untuk minggu " + maxWeek + ".";
    var seen = {}, out = [];
    rows.forEach(function (r) {
      if (r.st.status === "Selesai" || r.last >= maxWeek) return;
      if (!seen[r.k.id]) { seen[r.k.id] = true; out.push(S.kelompokLabel(r.k, desaById)); }
    });
    $("belum-list").innerHTML = out.length ? '<div class="chip-list">' + out.map(function (o) { return '<span class="chip">' + esc(o) + "</span>"; }).join("") + "</div>" : UI.alertBox("success", "Semua kelompok sudah melapor untuk minggu " + maxWeek + ".");
  }

  /* ---------- laporan kelompok ---------- */
  function renderKelompok() {
    var list = D.laporan_kelompok.slice().sort(function (a, b) { return b.minggu - a.minggu || (b.updated_at > a.updated_at ? 1 : -1); });
    if (!list.length) { $("tbl-kelompok").innerHTML = UI.emptyState("Belum ada laporan kelompok"); return; }
    $("tbl-kelompok").innerHTML = '<div class="table-wrap"><table class="table"><thead><tr><th class="num">Mgg</th><th>Kelompok</th><th class="num">Pendataan</th><th>Bantuan</th><th>Kendala umum</th><th>Status</th></tr></thead><tbody>' +
      list.map(function (r) {
        var k = kelById[r.kelompok_id] || {};
        var opts = ["Baru", "Diproses", "Selesai"].map(function (s) { return "<option" + (s === r.status ? " selected" : "") + ">" + s + "</option>"; }).join("");
        return "<tr><td class='num'>" + r.minggu + "</td><td class='nowrap'>" + esc(S.kelompokLabel(k, desaById)) + "</td><td class='num'>" + r.progres_pendataan + "%</td><td>" + (r.butuh_bantuan === "Ya" ? "<span class='badge badge-warning'>Ya</span>" : "Tidak") +
          "</td><td class='min-w'>" + esc(r.kendala_umum || "-") + "</td><td><select class='input' data-lk='" + r.id + "' aria-label='Status'>" + opts + "</select></td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  /* ---------- kelola proker ---------- */
  function renderKelola() {
    if (!rows.length) { $("tbl-kelola").innerHTML = UI.emptyState("Belum ada proker"); return; }
    $("tbl-kelola").innerHTML = '<div class="table-wrap"><table class="table"><thead><tr><th>Kelompok</th><th>Proker</th><th class="num">Minggu</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        return "<tr><td class='nowrap'>" + esc(S.kelompokLabel(r.k, desaById)) + "</td><td>" + esc(r.p.nama_proker) + "<div class='small muted'>" + esc(r.p.deskripsi || "") + "</div></td><td class='num'>" + r.p.jumlah_minggu +
          "</td><td><div class='btn-group'><button class='btn btn-secondary btn-sm' data-plan='" + r.p.id + "' type='button'>Target</button><button class='btn btn-secondary btn-sm' data-edit='" + r.p.id + "' type='button'>Ubah</button><button class='btn btn-danger btn-sm' data-del='" + r.p.id + "' type='button'>Hapus</button></div></td></tr>";
      }).join("") + "</tbody></table></div>";
  }
  function openPlan(prokerId) {
    var r = rows.filter(function (x) { return x.p.id === prokerId; })[0];
    var planBy = {}; r.plans.forEach(function (p) { planBy[p.minggu] = p.target; });
    var inputs = ""; for (var w = 1; w <= r.p.jumlah_minggu; w++) inputs += "<div class='form-group'><label for='pl-" + w + "'>Minggu " + w + " (%)</label><input class='input' type='number' min='0' max='100' step='1' id='pl-" + w + "' value='" + (planBy[w] !== undefined ? planBy[w] : "") + "'></div>";
    var m = UI.modal({ title: "Target mingguan — " + r.p.nama_proker, html: "<p class='small muted'>Target bersifat kumulatif dan tidak boleh turun dari minggu sebelumnya.</p><div class='form-grid'>" + inputs + "</div><div id='pl-msg'></div>",
      footer: "<button class='btn btn-secondary' id='pl-reset' type='button'>Reset linear</button><button class='btn btn-primary' id='pl-save' type='button'>Simpan target</button>" });
    function read() { var a = []; for (var w = 1; w <= r.p.jumlah_minggu; w++) a.push({ minggu: w, target: Number(m.el.querySelector("#pl-" + w).value) }); return a; }
    m.el.querySelector("#pl-reset").addEventListener("click", function () { P.generateLinearPlan(r.p.jumlah_minggu).forEach(function (p) { m.el.querySelector("#pl-" + p.minggu).value = p.target; }); });
    m.el.querySelector("#pl-save").addEventListener("click", function () {
      var plans = read(), v = P.validatePlan(plans);
      if (!v.ok) { m.el.querySelector("#pl-msg").innerHTML = UI.alertBox("error", esc(v.errors[0])); return; }
      Api.savePlan(prokerId, plans).then(function () { UI.toast("Target tersimpan.", "success"); m.close(); return load(); }).catch(function (e) { m.el.querySelector("#pl-msg").innerHTML = UI.alertBox("error", esc(UI.errMsg(e))); });
    });
  }
  function openEdit(prokerId) {
    var r = rows.filter(function (x) { return x.p.id === prokerId; })[0];
    var m = UI.modal({ title: "Ubah proker", html: "<div class='form-group'><label for='e-nama'>Nama proker</label><input class='input' id='e-nama' maxlength='150' value='" + esc(r.p.nama_proker) + "'></div><div class='form-group'><label for='e-desk'>Deskripsi</label><input class='input' id='e-desk' maxlength='500' value='" + esc(r.p.deskripsi) + "'></div><div id='e-msg'></div>",
      footer: "<button class='btn btn-primary' id='e-save' type='button'>Simpan</button>" });
    m.el.querySelector("#e-save").addEventListener("click", function () {
      Api.update("proker", prokerId, { kelompok_id: r.p.kelompok_id, jumlah_minggu: r.p.jumlah_minggu, nama_proker: m.el.querySelector("#e-nama").value, deskripsi: m.el.querySelector("#e-desk").value })
        .then(function () { UI.toast("Proker diperbarui.", "success"); m.close(); return load(); }).catch(function (e) { m.el.querySelector("#e-msg").innerHTML = UI.alertBox("error", esc(UI.errMsg(e))); });
    });
  }

  /* ---------- event ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target.closest("button"); if (!t) return;
    if (t.dataset.detail) openDetail(parseInt(t.dataset.detail, 10));
    if (t.dataset.plan) openPlan(parseInt(t.dataset.plan, 10));
    if (t.dataset.edit) openEdit(parseInt(t.dataset.edit, 10));
    if (t.dataset.del) {
      UI.confirm({ title: "Hapus proker", message: "Proker beserta seluruh laporan progres dan targetnya akan dihapus permanen.", danger: true, confirmText: "Hapus" }).then(function (ok) {
        if (ok) Api.remove("proker", parseInt(t.dataset.del, 10)).then(function () { UI.toast("Proker dihapus.", "success"); return load(); }).catch(function (er) { UI.toast(UI.errMsg(er), "error"); });
      });
    }
  });
  document.addEventListener("change", function (e) {
    if (e.target.dataset && e.target.dataset.lk) Api.update("laporan_kelompok", parseInt(e.target.dataset.lk, 10), { status: e.target.value }).then(function () { UI.toast("Status diperbarui.", "success"); }).catch(function (er) { UI.toast(UI.errMsg(er), "error"); });
  });
  $("flt-desa").addEventListener("change", renderTable);
  $("flt-status").addEventListener("change", renderTable);
  $("btn-refresh").addEventListener("click", load);
  $("n-desa").addEventListener("change", fillKel);
  $("btn-export").addEventListener("click", function () {
    UI.downloadCsv("monitoring-proker.csv", [
      { label: "Desa", get: function (r) { return r.desa.nama; } }, { label: "Kelompok", get: function (r) { return r.k.nomor; } }, { label: "Proker", get: function (r) { return r.p.nama_proker; } },
      { label: "Realisasi (%)", get: function (r) { return r.st.actual; } }, { label: "Target (%)", get: function (r) { return r.st.target; } }, { label: "Status", get: function (r) { return r.st.status; } },
      { label: "Minggu terakhir", get: function (r) { return r.last; } }], filtered());
  });
  $("btn-add").addEventListener("click", function () {
    var btn = $("btn-add"), nama = $("n-nama").value.trim();
    if (!$("n-kel").value) { UI.toast("Pilih kelompok dulu.", "error"); return; }
    if (!nama) { UI.toast("Isi nama proker.", "error"); return; }
    UI.busy(btn, true, "Menyimpan…");
    Api.create("proker", { kelompok_id: $("n-kel").value, nama_proker: nama, deskripsi: $("n-desk").value, jumlah_minggu: $("n-minggu").value })
      .then(function () { UI.toast("Proker ditambahkan.", "success"); $("n-nama").value = ""; $("n-desk").value = ""; return load(); })
      .catch(function (e) { UI.toast(UI.errMsg(e), "error"); }).finally(function () { UI.busy(btn, false); });
  });
})();
