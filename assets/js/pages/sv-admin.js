/* sv-admin.js — Panel admin Survey Potensi (khusus Pengembang Web). */
(function () {
  "use strict";
  var esc = UI.esc, $ = function (id) { return document.getElementById(id); };
  var rows = [];

  UI.mountLayout();
  Auth.guard({ roles: ["pengembang_web"], onReady: load });

  function uniq(key) { var s = {}; rows.forEach(function (r) { if (r[key]) s[r[key]] = 1; }); return Object.keys(s).sort(); }

  function load() {
    $("list").innerHTML = UI.loadingState();
    Api.list("survey_potensi", { orderBy: "created_at", orderDir: "desc" }).then(function (d) {
      rows = d; $("alert-area").innerHTML = "";
      var cur = [$("f-desa").value, $("f-kat").value, $("f-kel").value];
      UI.fillSelect($("f-desa"), uniq("desa").map(function (x) { return { value: x, label: x }; }), "Semua desa");
      UI.fillSelect($("f-kat"), uniq("kategori").map(function (x) { return { value: x, label: x }; }), "Semua kategori");
      UI.fillSelect($("f-kel"), uniq("kelompok_kkm").map(function (x) { return { value: x, label: x }; }), "Semua kelompok");
      $("f-desa").value = cur[0]; $("f-kat").value = cur[1]; $("f-kel").value = cur[2];
      render();
    }).catch(function (e) { $("list").innerHTML = ""; $("alert-area").innerHTML = UI.alertBox("error", esc(UI.errMsg(e))); });
  }
  function filtered() {
    var q = $("f-search").value.trim().toLowerCase(), d = $("f-desa").value, k = $("f-kat").value, g = $("f-kel").value;
    return rows.filter(function (r) {
      return (!d || r.desa === d) && (!k || r.kategori === k) && (!g || r.kelompok_kkm === g) && (!q || [r.nama_objek, r.dusun, r.nama_surveyor, r.potensi].join(" ").toLowerCase().indexOf(q) >= 0);
    });
  }
  function render() {
    var s = function (v, l, c) { return '<div class="stat-card ' + (c || "") + '"><div class="stat-value">' + v + '</div><div class="stat-label">' + l + "</div></div>"; };
    $("stats").innerHTML = s(rows.length, "Total objek") + s(uniq("desa").length, "Desa tercakup", "is-accent") + s(uniq("kategori").length, "Kategori", "is-success") + s(uniq("kelompok_kkm").length, "Kelompok pengirim", "is-warning");
    var list = filtered();
    if (!rows.length) { $("list").innerHTML = UI.emptyState("Belum ada data survei", "Data akan tampil setelah formulir survei diisi."); return; }
    if (!list.length) { $("list").innerHTML = UI.emptyState("Tidak ada data yang cocok", "Ubah kata kunci atau filter."); return; }
    $("list").innerHTML = list.map(function (r) {
      return '<article class="obj-card"><div class="obj-head"><div><h3 class="mb-0">' + esc(r.nama_objek) + '</h3><div class="small muted">' + esc(r.desa) + (r.dusun ? " · " + esc(r.dusun) : "") + " · " + esc(r.kelompok_kkm) + '</div></div><span class="badge badge-info">' + esc(r.kategori) + "</span></div>" +
        '<p class="small mb-0">' + esc(String(r.potensi).substring(0, 180)) + (r.potensi.length > 180 ? "…" : "") + "</p>" +
        '<div class="mt-4">' + UI.linkButtons(r.foto_urls, "Foto") + "</div>" +
        '<div class="btn-group mt-4"><button class="btn btn-secondary btn-sm" data-open="' + r.id + '" type="button">Detail</button></div></article>';
    }).join("");
  }
  function openDetail(id) {
    var r = rows.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    var f = [["Surveyor", r.nama_surveyor], ["WhatsApp", r.no_whatsapp], ["Kelompok KKM", r.kelompok_kkm], ["Desa / Dusun", r.desa + (r.dusun ? " / " + r.dusun : "")], ["Kategori", r.kategori], ["Koordinat", r.latitude + ", " + r.longitude],
      ["Potensi", r.potensi], ["Kondisi", r.kondisi], ["Permasalahan", r.permasalahan], ["Kondisi jalan", r.kondisi_jalan], ["Akses kendaraan", r.akses_kendaraan], ["Jarak dari kecamatan", r.jarak_kecamatan], ["Fasilitas", r.fasilitas], ["Pengelola", r.pengelola],
      ["Jam operasional", r.jam_operasional], ["Tiket masuk", r.tiket_masuk], ["Kontak pengelola", r.kontak_pengelola], ["Keunikan", r.keunikan], ["Rencana pengembangan", r.rencana_pengembangan], ["Kendala utama", r.kendala_utama], ["Dikirim", UI.fmtDate(r.created_at)]];
    var safeLink = /^https?:\/\//i.test(r.link_lokasi) ? '<a class="btn btn-secondary btn-sm" target="_blank" rel="noopener" href="' + esc(r.link_lokasi) + '">Buka peta</a>' : "";
    var m = UI.modal({ title: r.nama_objek, html: "<dl class='summary-list'>" + f.map(function (i) { return "<div><dt>" + i[0] + "</dt><dd>" + esc(i[1] || "-") + "</dd></div>"; }).join("") + "</dl><div class='mt-4'><div class='label'>Foto</div>" + UI.linkButtons(r.foto_urls, "Buka foto") + "</div><div class='mt-4'>" + safeLink + "</div>",
      footer: "<button class='btn btn-danger btn-sm' id='m-del' type='button'>Hapus data</button>" });
    m.el.querySelector("#m-del").addEventListener("click", function () {
      UI.confirm({ title: "Hapus data survei", message: "Data “" + r.nama_objek + "” dihapus permanen dari spreadsheet.", danger: true, confirmText: "Hapus" }).then(function (ok) {
        if (ok) Api.remove("survey_potensi", id).then(function () { UI.toast("Data dihapus.", "success"); m.close(); return load(); }).catch(function (e) { UI.toast(UI.errMsg(e), "error"); });
      });
    });
  }
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (t.dataset && t.dataset.open) openDetail(parseInt(t.dataset.open, 10));
  });
  ["f-search", "f-desa", "f-kat", "f-kel"].forEach(function (id) { $(id).addEventListener("input", render); });
  $("btn-refresh").addEventListener("click", load);
  $("btn-export").addEventListener("click", function () {
    var cols = ["nama_surveyor", "no_whatsapp", "kelompok_kkm", "desa", "dusun", "nama_objek", "kategori", "latitude", "longitude", "link_lokasi", "potensi", "kondisi", "permasalahan", "kondisi_jalan", "akses_kendaraan", "jarak_kecamatan", "fasilitas", "jam_operasional", "tiket_masuk", "pengelola", "kontak_pengelola", "keunikan", "rencana_pengembangan", "kendala_utama", "foto_urls", "created_at"];
    UI.downloadCsv("survey-potensi.csv", cols.map(function (c) { return { key: c, label: c.replace(/_/g, " ") }; }), filtered());
  });
})();
