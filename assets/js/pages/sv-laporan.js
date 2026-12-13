/* sv-laporan.js — Laporan cetak Survey Potensi (sampul, ringkasan, kartu objek per desa). */
(function () {
  "use strict";
  var esc = UI.esc, $ = function (id) { return document.getElementById(id); }, rows = [];

  UI.mountLayout();
  Auth.guard({ roles: ["pengembang_web"], onReady: load });

  function uniq(key) { var s = {}; rows.forEach(function (r) { if (r[key]) s[r[key]] = 1; }); return Object.keys(s).sort(); }
  function load() {
    $("report").innerHTML = UI.loadingState("Menyiapkan laporan…");
    Api.list("survey_potensi", { orderBy: "nama_objek", orderDir: "asc" }).then(function (d) {
      rows = d;
      UI.fillSelect($("r-desa"), uniq("desa").map(function (x) { return { value: x, label: x }; }), "Semua desa");
      UI.fillSelect($("r-kat"), uniq("kategori").map(function (x) { return { value: x, label: x }; }), "Semua kategori");
      render();
    }).catch(function (e) { $("report").innerHTML = ""; $("alert-area").innerHTML = UI.alertBox("error", esc(UI.errMsg(e))); });
  }
  function card(r, i) {
    var urls = String(r.foto_urls || "").split(/\s+/).filter(UI.safeUrl);
    return '<div class="obj-card"><div class="obj-head"><strong>' + (i + 1) + ". " + esc(r.nama_objek) + '</strong><span class="badge badge-info">' + esc(r.kategori) + "</span></div>" +
      '<p class="small muted mb-4">' + (r.dusun ? "Dusun " + esc(r.dusun) + " · " : "") + "Koordinat " + esc(r.latitude) + ", " + esc(r.longitude) + "</p>" +
      '<dl class="summary-list"><div><dt>Potensi</dt><dd>' + esc(r.potensi) + "</dd></div><div><dt>Kondisi</dt><dd>" + esc(r.kondisi) + "</dd></div><div><dt>Permasalahan</dt><dd>" + esc(r.permasalahan || "-") + "</dd></div><div><dt>Akses</dt><dd>" + esc(r.kondisi_jalan) + " · " + esc(r.akses_kendaraan) + "</dd></div><div><dt>Fasilitas</dt><dd>" + esc(r.fasilitas || "-") + "</dd></div><div><dt>Pengelola</dt><dd>" + esc(r.pengelola || "-") + "</dd></div></dl>" +
      '<p class="small mb-0 mt-4"><strong>Foto:</strong> ' + (urls.length ? urls.map(function (u) { return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(u) + "</a>"; }).join("<br>") : "-") + "</p>"+ "</div>";
  }
  function render() {
    var d = $("r-desa").value, k = $("r-kat").value;
    var list = rows.filter(function (r) { return (!d || r.desa === d) && (!k || r.kategori === k); });
    if (!list.length) { $("report").innerHTML = UI.emptyState("Tidak ada data untuk dilaporkan", "Ubah filter desa atau kategori."); return; }
    var desa = uniq("desa").filter(function (x) { return list.some(function (r) { return r.desa === x; }); });
    var now = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    var cover = '<section class="sheet sheet-cover"><img src="../assets/img/logo-kkm.png" alt="Logo KKM"><p class="muted">KKM IKIP PGRI Bojonegoro · ' + PORTAL_CONFIG.TAHUN + '</p><h2>Laporan Survey Potensi<br>Kecamatan Kedewan</h2><dl><dt>Cakupan</dt><dd>' + esc((d || "Seluruh desa") + (k ? " · " + k : "")) + "</dd><dt>Total objek</dt><dd>" + list.length + "</dd><dt>Tanggal cetak</dt><dd>" + now + "</dd></dl></section>";
    var summary = '<section class="sheet"><h2>Ringkasan per desa</h2><div class="table-wrap"><table class="table"><thead><tr><th>Desa</th><th class="num">Jumlah objek</th></tr></thead><tbody>' + desa.map(function (x) { return "<tr><td>" + esc(x) + "</td><td class='num'>" + list.filter(function (r) { return r.desa === x; }).length + "</td></tr>"; }).join("") + "</tbody></table></div></section>";
    var pages = desa.map(function (x) { var l = list.filter(function (r) { return r.desa === x; }); return '<section class="sheet"><h2>Desa ' + esc(x) + "</h2>" + l.map(card).join("") + "</section>"; }).join("");
    $("report").innerHTML = cover + summary + pages;
  }
  $("r-desa").addEventListener("change", render);
  $("r-kat").addEventListener("change", render);
  $("btn-print").addEventListener("click", function () { window.print(); });
})();
