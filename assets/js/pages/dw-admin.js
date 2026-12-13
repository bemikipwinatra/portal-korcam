/* dw-admin.js — Panel admin Data Warga. Pengembang Web: semua desa. Kordes: hanya desanya (dijaga server). */
(function () {
  "use strict";
  var esc = UI.esc, $ = function (id) { return document.getElementById(id); };
  var D = { desa: [], kelompok: [] }, rows = [], selected = {}, user = null;
  var STATUS = { menunggu: ["Menunggu", "badge-warning"], terverifikasi: ["Terverifikasi", "badge-success"], ditolak: ["Ditolak", "badge-danger"] };

  UI.mountLayout();
  Auth.guard({ roles: ["pengembang_web", "kordes"], onReady: function (u) { user = u; load(); } });

  function desil(v) { return !v || v === "tidak_terdaftar" ? "Tidak terdaftar" : "Desil " + v; }
  function desaName(id) { var d = D.desa.filter(function (x) { return x.id === id; })[0]; return d ? d.nama : "-"; }
  function kelNo(id) { var k = D.kelompok.filter(function (x) { return x.id === id; })[0]; return k ? "Kelompok " + k.nomor : "-"; }
  function badge(s) { var m = STATUS[s] || [s, ""]; return '<span class="badge ' + m[1] + '">' + m[0] + "</span>"; }
  function yn(v) { return v ? "Ya" : "Tidak"; }

  function load() {
    $("table").innerHTML = UI.loadingState();
    return Promise.all([Api.master(["desa", "kelompok"]), Api.list("survey_rumah_tangga", { orderBy: "created_at", orderDir: "desc" })]).then(function (r) {
      D = r[0]; rows = r[1]; selected = {}; $("alert-area").innerHTML = "";
      var d = D.desa.sort(function (a, b) { return a.urutan - b.urutan; });
      var cur = $("f-desa").value;
      UI.fillSelect($("f-desa"), d.map(function (x) { return { value: x.id, label: x.nama }; }), "Semua desa"); $("f-desa").value = cur;
      if (!$("f-desil").dataset.ready) { for (var i = 1; i <= 10; i++) $("f-desil").insertAdjacentHTML("beforeend", "<option value='" + i + "'>Desil " + i + "</option>"); $("f-desil").dataset.ready = "1"; }
      fillKel(); render();
    }).catch(function (e) { $("alert-area").innerHTML = UI.alertBox("error", esc(UI.errMsg(e))); $("table").innerHTML = ""; });
  }
  function fillKel() {
    var d = $("f-desa").value, cur = $("f-kel").value;
    UI.fillSelect($("f-kel"), D.kelompok.filter(function (k) { return !d || String(k.desa_id) === d; }).sort(function (a, b) { return a.nomor - b.nomor; }).map(function (k) { return { value: k.id, label: "Kelompok " + k.nomor }; }), "Semua kelompok");
    $("f-kel").value = cur;
  }
  function filtered() {
    var q = $("f-search").value.trim().toLowerCase(), d = $("f-desa").value, k = $("f-kel").value, s = $("f-status").value, dl = $("f-desil").value;
    return rows.filter(function (r) {
      if (d && String(r.desa_id) !== d) return false; if (k && String(r.kelompok_id) !== k) return false;
      if (s && r.status_verifikasi !== s) return false; if (dl && r.status_desil !== dl) return false;
      return !q || [r.nama_kepala_keluarga, r.nik, r.nomor_kk, r.alamat].join(" ").toLowerCase().indexOf(q) >= 0;
    });
  }
  function count(list, key, val) { return list.filter(function (r) { return r[key] === val; }).length; }

  function render() {
    var s = function (v, l, c) { return '<div class="stat-card ' + (c || "") + '"><div class="stat-value">' + v + '</div><div class="stat-label">' + l + "</div></div>"; };
    $("stats").innerHTML = s(rows.length, "Total data") + s(count(rows, "status_verifikasi", "menunggu"), "Menunggu verifikasi", "is-warning") + s(count(rows, "status_verifikasi", "terverifikasi"), "Terverifikasi", "is-success") + s(count(rows, "status_verifikasi", "ditolak"), "Ditolak", "is-accent");

    var dl = D.desa.filter(function (d) { return user.role !== "kordes" || d.id === user.desa_id; });
    $("desa-summary").innerHTML = rows.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Desa</th><th class="num">Total</th><th class="num">Menunggu</th><th class="num">Terverifikasi</th><th class="num">Ditolak</th><th class="num">Lantai tanah</th><th class="num">Tanpa listrik</th><th class="num">Anak tidak sekolah</th></tr></thead><tbody>' +
      dl.map(function (d) {
        var l = rows.filter(function (r) { return r.desa_id === d.id; });
        return "<tr><td>" + esc(d.nama) + "</td><td class='num'>" + l.length + "</td><td class='num'>" + count(l, "status_verifikasi", "menunggu") + "</td><td class='num'>" + count(l, "status_verifikasi", "terverifikasi") + "</td><td class='num'>" + count(l, "status_verifikasi", "ditolak") + "</td><td class='num'>" + l.filter(function (r) { return r.rumah_lantai_tanah; }).length + "</td><td class='num'>" + l.filter(function (r) { return r.belum_ada_listrik; }).length + "</td><td class='num'>" + l.filter(function (r) { return r.anak_tidak_sekolah; }).length + "</td></tr>";
      }).join("") + "</tbody></table></div>" : UI.emptyState("Belum ada data", "Data akan tampil setelah formulir diisi.");

    var list = filtered();
    if (!rows.length) { $("table").innerHTML = UI.emptyState("Belum ada data rumah tangga"); updateBulk(); return; }
    if (!list.length) { $("table").innerHTML = UI.emptyState("Tidak ada data yang cocok", "Ubah kata kunci atau filter."); updateBulk(); return; }
    $("table").innerHTML = '<div class="table-wrap"><table class="table"><thead><tr><th><input type="checkbox" id="chk-all" aria-label="Pilih semua"></th><th>Kepala keluarga</th><th>Desa / Kelompok</th><th>Desil</th><th>Kondisi</th><th>Status</th><th></th></tr></thead><tbody>' +
      list.map(function (r) {
        var k = []; if (r.rumah_lantai_tanah) k.push("Lantai tanah"); if (r.belum_ada_listrik) k.push("Tanpa listrik"); if (r.anak_tidak_sekolah) k.push("Anak tidak sekolah");
        return "<tr><td><input type='checkbox' data-pick='" + r.id + "'" + (selected[r.id] ? " checked" : "") + " aria-label='Pilih'></td><td><strong>" + esc(r.nama_kepala_keluarga) + "</strong><div class='small muted'>" + esc(r.alamat) + " RT " + esc(r.rt) + "/RW " + esc(r.rw) + "</div></td><td class='nowrap'>" + esc(desaName(r.desa_id)) + "<div class='small muted'>" + kelNo(r.kelompok_id) + "</div></td><td class='nowrap'>" + desil(r.status_desil) + "</td><td class='small'>" + (k.join(", ") || "-") + "</td><td>" + badge(r.status_verifikasi) + "</td><td><button class='btn btn-secondary btn-sm' data-open='" + r.id + "' type='button'>Detail</button></td></tr>";
      }).join("") + "</tbody></table></div>";
    updateBulk();
  }
  function updateBulk() { var n = Object.keys(selected).length; $("bulk").hidden = !n; $("bulk-count").textContent = n; }

  function openDetail(id) {
    var r = rows.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    var items = [["Nama kepala keluarga", r.nama_kepala_keluarga], ["Nomor KK", r.nomor_kk], ["NIK", r.nik], ["Pekerjaan", r.pekerjaan], ["Alamat", r.alamat + ", RT " + r.rt + "/RW " + r.rw], ["Desa / Kelompok", desaName(r.desa_id) + " · " + kelNo(r.kelompok_id)], ["Status desil", desil(r.status_desil)],
      ["Anak ingin kuliah", yn(r.anak_ingin_kuliah)], ["Rumah lantai tanah", yn(r.rumah_lantai_tanah)], ["Belum ada listrik", yn(r.belum_ada_listrik)], ["Anak tidak sekolah", yn(r.anak_tidak_sekolah) + (r.nama_anak_tidak_sekolah.length ? " (" + r.nama_anak_tidak_sekolah.join(", ") + ")" : "")], ["Dikirim", UI.fmtDate(r.created_at)]];
    var m = UI.modal({
      title: "Detail data warga",
      html: "<p>" + badge(r.status_verifikasi) + "</p><dl class='summary-list'>" + items.map(function (i) { return "<div><dt>" + i[0] + "</dt><dd>" + esc(i[1]) + "</dd></div>"; }).join("") + "</dl>" +
        "<div class='grid grid-2 mt-4'><div><div class='label'>Foto KK</div>" + UI.linkButtons(r.foto_kk_url, "Buka foto KK") + "</div><div><div class='label'>Foto rumah</div>" + UI.linkButtons(r.foto_rumah_url, "Buka foto rumah") + "</div></div>" +
        "<div class='form-group mt-4'><label for='cat'>Catatan admin</label><textarea class='input' id='cat' rows='2' maxlength='500'>" + esc(r.catatan_admin) + "</textarea></div>",
      footer: "<button class='btn btn-danger btn-sm' id='m-del' type='button'>Hapus</button><button class='btn btn-secondary' id='m-rej' type='button'>Tolak</button><button class='btn btn-primary' id='m-ok' type='button'>Verifikasi</button>",
    });
    function setStatus(s) {
      Api.update("survey_rumah_tangga", id, { status_verifikasi: s, catatan_admin: m.el.querySelector("#cat").value }).then(function () { UI.toast("Status diperbarui.", "success"); m.close(); return load(); }).catch(function (e) { UI.toast(UI.errMsg(e), "error"); });
    }
    m.el.querySelector("#m-ok").addEventListener("click", function () { setStatus("terverifikasi"); });
    m.el.querySelector("#m-rej").addEventListener("click", function () { setStatus("ditolak"); });
    m.el.querySelector("#m-del").addEventListener("click", function () {
      UI.confirm({ title: "Hapus data", message: "Data " + r.nama_kepala_keluarga + " dihapus permanen dari spreadsheet.", danger: true, confirmText: "Hapus" }).then(function (ok) {
        if (ok) Api.remove("survey_rumah_tangga", id).then(function () { UI.toast("Data dihapus.", "success"); m.close(); return load(); }).catch(function (e) { UI.toast(UI.errMsg(e), "error"); });
      });
    });
  }

  document.addEventListener("click", function (e) {
    var t = e.target;
    if (t.dataset && t.dataset.open) openDetail(parseInt(t.dataset.open, 10));
    if (t.dataset && t.dataset.bulk) {
      var ids = Object.keys(selected).map(Number), s = t.dataset.bulk;
      UI.confirm({ title: "Ubah status massal", message: ids.length + " data akan diubah menjadi “" + STATUS[s][0] + "”." }).then(function (ok) {
        if (ok) Api.updateMany("survey_rumah_tangga", ids, { status_verifikasi: s }).then(function (r) { UI.toast(r.updated + " data diperbarui.", "success"); return load(); }).catch(function (er) { UI.toast(UI.errMsg(er), "error"); });
      });
    }
  });
  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t.id === "chk-all") { filtered().forEach(function (r) { if (t.checked) selected[r.id] = true; else delete selected[r.id]; }); render(); }
    if (t.dataset && t.dataset.pick) { if (t.checked) selected[t.dataset.pick] = true; else delete selected[t.dataset.pick]; updateBulk(); }
  });
  $("bulk-clear").addEventListener("click", function () { selected = {}; render(); });
  ["f-search", "f-kel", "f-status", "f-desil"].forEach(function (id) { $(id).addEventListener("input", render); });
  $("f-desa").addEventListener("change", function () { $("f-kel").value = ""; fillKel(); render(); });
  $("btn-reset").addEventListener("click", function () { ["f-search", "f-desa", "f-kel", "f-status", "f-desil"].forEach(function (id) { $(id).value = ""; }); fillKel(); render(); });
  $("btn-refresh").addEventListener("click", load);
  $("btn-export").addEventListener("click", function () {
    UI.downloadCsv("data-warga.csv", [
      { label: "Desa", get: function (r) { return desaName(r.desa_id); } }, { label: "Kelompok", get: function (r) { return kelNo(r.kelompok_id); } },
      { label: "Nama kepala keluarga", key: "nama_kepala_keluarga" }, { label: "Nomor KK", key: "nomor_kk", asText: true }, { label: "NIK", key: "nik", asText: true },
      { label: "Pekerjaan", key: "pekerjaan" }, { label: "Alamat", key: "alamat" }, { label: "RT", key: "rt" }, { label: "RW", key: "rw" }, { label: "Desil", get: function (r) { return desil(r.status_desil); } },
      { label: "Anak ingin kuliah", get: function (r) { return yn(r.anak_ingin_kuliah); } }, { label: "Lantai tanah", get: function (r) { return yn(r.rumah_lantai_tanah); } },
      { label: "Belum ada listrik", get: function (r) { return yn(r.belum_ada_listrik); } }, { label: "Anak tidak sekolah", get: function (r) { return yn(r.anak_tidak_sekolah); } },
      { label: "Nama anak tidak sekolah", key: "nama_anak_tidak_sekolah" }, { label: "Status verifikasi", get: function (r) { return (STATUS[r.status_verifikasi] || [r.status_verifikasi])[0]; } }, { label: "Foto KK", key: "foto_kk_url" }, { label: "Foto rumah", key: "foto_rumah_url" }, { label: "Catatan admin", key: "catatan_admin" }, { label: "Dikirim", key: "created_at" }], filtered());
  });
})();
