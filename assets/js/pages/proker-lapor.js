/* proker-lapor.js — Form laporan progres mingguan (publik). */
(function () {
  "use strict";
  var P = Progress, S = ProkerShared, esc = UI.esc;
  var D = { desa: [], kelompok: [], proker: [], rencana_mingguan: [], monitoring_mingguan: [] };
  var els = {
    desa: document.getElementById("f-desa"), kel: document.getElementById("f-kelompok"),
    week: document.getElementById("f-minggu"), hint: document.getElementById("f-minggu-hint"), area: document.getElementById("area"),
  };
  var controllers = []; // { proker, ctrl }

  UI.mountLayout();
  document.getElementById("config-warning").innerHTML = UI.configWarning();

  function kelompokOfDesa() { return D.kelompok.filter(function (k) { return String(k.desa_id) === els.desa.value; }).sort(function (a, b) { return a.nomor - b.nomor; }); }
  function currentKelompok() { return D.kelompok.filter(function (k) { return String(k.id) === els.kel.value; })[0]; }
  function prokersOf(k) { return D.proker.filter(function (p) { return k && p.kelompok_id === k.id; }); }

  function load(keepSelection) {
    els.area.innerHTML = UI.loadingState("Memuat data proker…");
    return Api.listMany(Object.keys(D)).then(function (d) {
      D = d;
      var oldDesa = els.desa.value, oldKel = els.kel.value;
      UI.fillSelect(els.desa, D.desa.sort(function (a, b) { return a.urutan - b.urutan; }).map(function (x) { return { value: x.id, label: x.nama }; }), "Pilih desa");
      if (keepSelection) els.desa.value = oldDesa;
      fillKelompok();
      if (keepSelection) els.kel.value = oldKel;
      suggestWeek();
      render();
    }).catch(function (err) {
      els.area.innerHTML = UI.alertBox("error", esc(UI.errMsg(err)) + ' <button class="btn btn-secondary btn-sm" id="retry" type="button">Coba lagi</button>');
      document.getElementById("retry").addEventListener("click", function () { load(true); });
    });
  }
  function fillKelompok() {
    var list = kelompokOfDesa();
    UI.fillSelect(els.kel, list.map(function (k) { return { value: k.id, label: "Kelompok " + k.nomor }; }), list.length ? "Pilih kelompok" : "Belum ada kelompok");
  }
  /** Minggu yang disarankan = minggu berikutnya paling awal di antara proker yang belum selesai. */
  function suggestWeek() {
    var ps = prokersOf(currentKelompok());
    var weeks = ps.map(function (p) {
      var e = S.entriesOf(D.monitoring_mingguan, p.id);
      return P.computeStatus({ entries: e, plans: [] }).status === "Selesai" ? null : P.getNextWeek(e);
    }).filter(function (w) { return w !== null; });
    var w = weeks.length ? Math.min.apply(null, weeks) : 1;
    els.week.value = w;
    els.hint.textContent = ps.length ? "Disarankan: minggu " + w + " (minggu berikutnya yang belum diisi)." : "";
  }

  function render() {
    controllers = [];
    var k = currentKelompok();
    if (!k) { els.area.innerHTML = UI.emptyState("Pilih desa dan kelompok", "Daftar proker kelompok akan tampil di sini."); return; }
    var week = parseInt(els.week.value, 10);
    var ps = prokersOf(k);
    if (!ps.length) { els.area.innerHTML = UI.emptyState("Belum ada proker", "Pengembang Web perlu mendaftarkan proker kelompok ini di panel admin."); return; }
    if (!week || week < 1) { els.area.innerHTML = UI.emptyState("Isi minggu terlebih dahulu"); return; }

    els.area.innerHTML =
      '<h2 class="section-title">2. Progres proker — minggu ' + week + "</h2>" +
      '<div id="proker-list"></div>' +
      '<div class="card"><h2 class="card-title">3. Laporan kelompok</h2><p class="card-sub">Pendataan sosial ekonomi dan kebutuhan bantuan.</p>' +
      '<div class="form-group"><label for="k-pend">Progres pendataan sosial ekonomi</label><div class="slider-row"><input type="range" id="k-pend" min="0" max="100" step="5" value="0"><input class="input" type="number" id="k-pend-n" min="0" max="100" value="0"><span>%</span></div></div>' +
      '<div class="form-group"><span class="label">Butuh bantuan Pengembang Web / koordinator?</span><div class="choice-row"><label class="choice"><input type="radio" name="bantuan" value="Tidak" checked> Tidak</label><label class="choice"><input type="radio" name="bantuan" value="Ya"> Ya</label></div></div>' +
      '<div class="form-group"><label for="k-kendala">Kendala umum (jika ada)</label><textarea class="input" id="k-kendala" rows="3" maxlength="1000"></textarea></div></div>' +
      '<div id="submit-errors"></div><button class="btn btn-primary btn-block mt-4" id="submit-btn" type="button">Kirim laporan minggu ' + week + "</button>";

    var list = document.getElementById("proker-list");
    ps.forEach(function (p) {
      var entries = S.entriesOf(D.monitoring_mingguan, p.id), plans = S.plansOf(D.rencana_mingguan, p.id);
      var st = P.computeStatus({ entries: entries, plans: plans });
      var card = document.createElement("article");
      card.className = "card proker-card" + (st.status === "Selesai" ? " is-locked" : "");
      card.innerHTML =
        '<div class="head"><div><h3 class="mb-0">' + esc(p.nama_proker) + '</h3><div class="small muted">' + esc(p.deskripsi || "") + "</div></div>" + UI.statusBadge(st.status) + "</div>" +
        UI.progressBar(st.actual, st.target, st.status) +
        '<div class="progress-meta"><span>Realisasi ' + st.actual + "%</span><span>Target " + st.target + "% (minggu " + (st.refWeek || "-") + ")</span></div>" +
        '<div class="mt-4" data-field></div>' +
        '<details class="mt-4"><summary class="small">Lihat grafik target vs realisasi</summary><div class="mt-2">' + UI.lineChart(P.buildSeries(entries, plans, p.jumlah_minggu)) + "</div></details>";
      list.appendChild(card);
      controllers.push({ proker: p, ctrl: S.mount(card.querySelector("[data-field]"), { proker: p, entries: entries, week: week, allowSkip: true }) });
    });

    var rng = document.getElementById("k-pend"), n = document.getElementById("k-pend-n");
    rng.addEventListener("input", function () { n.value = rng.value; });
    n.addEventListener("input", function () { rng.value = n.value || 0; });
    document.getElementById("submit-btn").addEventListener("click", submit);
  }

  function submit() {
    var week = parseInt(els.week.value, 10), k = currentKelompok();
    var btn = document.getElementById("submit-btn"), errBox = document.getElementById("submit-errors");
    errBox.innerHTML = "";
    var active = controllers.filter(function (c) { return !c.ctrl.locked && !c.ctrl.isSkipped(); });
    var bad = 0, warnings = [];
    active.forEach(function (c) {
      var r = c.ctrl.validate(false);
      c.ctrl.showResult(r);
      if (!r.ok) bad++;
      else if (r.needsConfirm) r.warnings.forEach(function (w) { warnings.push(c.proker.nama_proker + ": " + w.message); });
    });
    if (bad) { errBox.innerHTML = UI.alertBox("error", "Ada " + bad + " isian yang belum sesuai aturan. Periksa pesan merah di tiap proker."); return; }

    var pend = parseInt(document.getElementById("k-pend-n").value, 10);
    if (isNaN(pend) || pend < 0 || pend > 100) { errBox.innerHTML = UI.alertBox("error", "Progres pendataan harus 0–100."); return; }

    var go = warnings.length
      ? UI.confirm({ title: "Periksa kembali angka Anda", html: "<ul>" + warnings.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>Tetap simpan?", confirmText: "Ya, simpan" })
      : Promise.resolve(true);
    go.then(function (ok) {
      if (!ok) return;
      UI.busy(btn, true, "Mengirim…");
      var chain = Promise.resolve(), failed = [];
      active.forEach(function (c) {
        chain = chain.then(function () {
          var r = c.ctrl.read();
          return Api.submitProgress({ proker_id: c.proker.id, minggu: week, progres: r.value, catatan: r.note, pelapor: "Kelompok " + k.nomor, confirmed_leap: true })
            .catch(function (e) { failed.push(c.proker.nama_proker + ": " + UI.errMsg(e)); c.ctrl.showMessage(UI.errMsg(e)); });
        });
      });
      chain = chain.then(function () {
        return Api.submitKelompok({
          kelompok_id: k.id, minggu: week, progres_pendataan: pend,
          butuh_bantuan: (document.querySelector('input[name="bantuan"]:checked') || {}).value,
          kendala_umum: document.getElementById("k-kendala").value,
        }).catch(function (e) { failed.push("Laporan kelompok: " + UI.errMsg(e)); });
      });
      return chain.then(function () {
        UI.busy(btn, false);
        if (failed.length) { errBox.innerHTML = UI.alertBox("error", "Sebagian gagal disimpan:<ul><li>" + failed.map(esc).join("</li><li>") + "</li></ul>"); }
        else UI.toast("Laporan minggu " + week + " berhasil disimpan.", "success");
        return load(true).then(function () { els.week.value = week; render(); });
      });
    });
  }

  els.desa.addEventListener("change", function () { fillKelompok(); els.week.value = ""; render(); });
  els.kel.addEventListener("change", function () { suggestWeek(); render(); });
  els.week.addEventListener("change", render);

  if (Api.isConfigured()) load(false); else els.area.innerHTML = "";
})();
