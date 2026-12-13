/* dw-laporan.js — Laporan cetak Data Rumah Warga (sampul, ringkasan, tabel per desa). */
(function () {
  "use strict";
  var esc = UI.esc, $ = function (id) { return document.getElementById(id); };
  var D = { desa: [], kelompok: [] }, rows = [];
  var ST = { menunggu: "Menunggu", terverifikasi: "Terverifikasi", ditolak: "Ditolak" };

  UI.mountLayout();
  Auth.guard({ roles: ["pengembang_web", "kordes"], onReady: load });

  function desil(v) { return !v || v === "tidak_terdaftar" ? "Tidak terdaftar" : "Desil " + v; }
  function kelNo(id) { var k = D.kelompok.filter(function (x) { return x.id === id; })[0]; return k ? k.nomor : "-"; }

  function load() {
    $("report").innerHTML = UI.loadingState("Menyiapkan laporan…");
    Promise.all([Api.master(["desa", "kelompok"]), Api.list("survey_rumah_tangga", { orderBy: "created_at", orderDir: "asc" })]).then(function (r) {
      D = r[0]; rows = r[1];
      UI.fillSelect($("r-desa"), D.desa.sort(function (a, b) { return a.urutan - b.urutan; }).map(function (d) { return { value: d.id, label: d.nama }; }), "Semua desa");
      render();
    }).catch(function (e) { $("report").innerHTML = ""; $("alert-area").innerHTML = UI.alertBox("error", esc(UI.errMsg(e))); });
  }

  function render() {
    var d = $("r-desa").value, s = $("r-status").value;
    var list = rows.filter(function (r) { return (!d || String(r.desa_id) === d) && (!s || r.status_verifikasi === s); });
    if (!list.length) { $("report").innerHTML = UI.emptyState("Tidak ada data untuk dilaporkan", "Ubah filter desa atau status."); return; }
    var desaList = D.desa.filter(function (x) { return list.some(function (r) { return r.desa_id === x.id; }); });
    var cakupan = (d ? desaList[0].nama : "Seluruh desa") + (s ? " · " + ST[s] : "");
    var now = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    var cnt = function (l, f) { return l.filter(f).length; };

    var cover = '<section class="sheet sheet-cover"><img src="../assets/img/logo-kkm.png" alt="Logo KKM"><p class="muted">KKM IKIP PGRI Bojonegoro · ' + PORTAL_CONFIG.TAHUN + '</p><h2>Laporan Data Rumah Warga<br>Kecamatan Kedewan</h2>' +
      '<p class="muted">Rekapitulasi pendataan kondisi rumah tangga sebagai dasar penyusunan program kerja.</p><dl><dt>Cakupan</dt><dd>' + esc(cakupan) + "</dd><dt>Total data</dt><dd>" + list.length + "</dd><dt>Tanggal cetak</dt><dd>" + now + "</dd></dl>" +
      '<p class="small muted mt-5">Dokumen internal — memuat data pribadi warga. Jangan disebarluaskan.</p></section>';

    var summary = '<section class="sheet"><h2>Ringkasan</h2><div class="table-wrap"><table class="table"><thead><tr><th>Desa</th><th class="num">Total</th><th class="num">Terverifikasi</th><th class="num">Menunggu</th><th class="num">Ditolak</th><th class="num">Lantai tanah</th><th class="num">Tanpa listrik</th><th class="num">Anak tidak sekolah</th></tr></thead><tbody>' +
      desaList.map(function (x) {
        var l = list.filter(function (r) { return r.desa_id === x.id; });
        return "<tr><td>" + esc(x.nama) + "</td><td class='num'>" + l.length + "</td><td class='num'>" + cnt(l, function (r) { return r.status_verifikasi === "terverifikasi"; }) + "</td><td class='num'>" + cnt(l, function (r) { return r.status_verifikasi === "menunggu"; }) + "</td><td class='num'>" + cnt(l, function (r) { return r.status_verifikasi === "ditolak"; }) + "</td><td class='num'>" + cnt(l, function (r) { return r.rumah_lantai_tanah; }) + "</td><td class='num'>" + cnt(l, function (r) { return r.belum_ada_listrik; }) + "</td><td class='num'>" + cnt(l, function (r) { return r.anak_tidak_sekolah; }) + "</td></tr>";
      }).join("") + "</tbody></table></div></section>";

    var pages = desaList.map(function (x) {
      var l = list.filter(function (r) { return r.desa_id === x.id; });
      return '<section class="sheet"><h2>Desa ' + esc(x.nama) + '</h2><p class="muted small">' + l.length + ' rumah tangga</p><div class="table-wrap"><table class="table"><thead><tr><th class="num">No</th><th>Kepala keluarga</th><th>Kel.</th><th>Alamat</th><th>Desil</th><th>Kondisi</th><th>Status</th></tr></thead><tbody>' +
        l.map(function (r, i) {
          var k = []; if (r.rumah_lantai_tanah) k.push("Lantai tanah"); if (r.belum_ada_listrik) k.push("Tanpa listrik"); if (r.anak_tidak_sekolah) k.push("Anak tidak sekolah");
          return "<tr><td class='num'>" + (i + 1) + "</td><td>" + esc(r.nama_kepala_keluarga) + "</td><td>" + kelNo(r.kelompok_id) + "</td><td>" + esc(r.alamat) + " RT " + esc(r.rt) + "/" + esc(r.rw) + "</td><td>" + desil(r.status_desil) + "</td><td>" + (k.join(", ") || "-") + "</td><td>" + (ST[r.status_verifikasi] || "") + "</td></tr>";
        }).join("") + "</tbody></table></div></section>";
    }).join("");
    $("report").innerHTML = cover + summary + pages;
  }
  $("r-desa").addEventListener("change", render);
  $("r-status").addEventListener("change", render);
  $("btn-print").addEventListener("click", function () { window.print(); });
})();
