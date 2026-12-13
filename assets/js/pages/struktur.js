/* struktur.js — Struktur Pengembang Web. Data dari sheet "struktur"; ada cadangan bawaan bila server belum terhubung. */
(function () {
  "use strict";
  var FALLBACK = [
    { urutan: 1, peran: "Ketua Tim Pengembang Web", nama: "Dedy Indra Setiawan", foto: "assets/img/foto/dedy-indra-setiawan.jpg", tugas: "Merancang arsitektur portal, mengelola Google Sheets dan Apps Script, serta memastikan seluruh fitur berjalan stabil." },
    { urutan: 2, peran: "Pengembang Web — Konten & Dokumentasi", nama: "Adinda Putri Handayani", foto: "assets/img/foto/adinda-putri-handayani.jpg", tugas: "Menyusun teks antarmuka, panduan penggunaan, dan menguji alur pengguna di lapangan." },
    { urutan: 3, peran: "Pengembang Web — Data & Pengujian", nama: "Johan Dwi Setyo Utomo", foto: "assets/img/foto/johan-dwi-murtopo.jpg", tugas: "Mengelola data master desa, kelompok, dan proker, memeriksa kualitas data, serta membantu pengujian validasi." },
  ];
  var grid = document.getElementById("struktur-grid");

  function render(list) {
    if (!list.length) { grid.outerHTML = UI.emptyState("Belum ada data tim", "Isi sheet “struktur” untuk menampilkan anggota tim."); return; }
    grid.innerHTML = list.map(function (p, i) {
      var initials = String(p.nama || "?").split(" ").slice(0, 2).map(function (w) { return w[0]; }).join("").toUpperCase();
      return '<article class="card person-card"><img class="person-photo" data-i="' + i + '" src="' + UI.esc(p.foto) + '" alt="Foto ' + UI.esc(p.nama) + '">' +
        '<div class="person-role">' + UI.esc(p.peran) + '</div><div class="person-name">' + UI.esc(p.nama) + "</div>" +
        '<p class="person-task">' + UI.esc(p.tugas) + '</p><span hidden data-initials="' + UI.esc(initials) + '"></span></article>';
    }).join("");
    grid.querySelectorAll("img.person-photo").forEach(function (img) {
      img.addEventListener("error", function () {
        var m = document.createElement("div");
        m.className = "person-monogram";
        m.textContent = img.parentNode.querySelector("[data-initials]").dataset.initials;
        img.replaceWith(m);
      });
    });
  }

  UI.mountLayout();
  if (!Api.isConfigured()) { render(FALLBACK); return; }
  grid.innerHTML = UI.loadingState("Memuat struktur…");
  Api.master(["struktur"]).then(function (d) {
    render((d.struktur || []).sort(function (a, b) { return a.urutan - b.urutan; }));
  }).catch(function () { render(FALLBACK); });
})();
