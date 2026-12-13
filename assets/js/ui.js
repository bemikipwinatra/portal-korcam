/* ==========================================================================
   ui.js — Kerangka halaman seragam + komponen kecil yang dipakai semua halaman.
   Setiap halaman cukup menaruh atribut di <body>:
     data-base  = jalur relatif ke akar proyek ("" atau "../")
     data-nav   = home | proker | datawarga | survey | struktur
     data-title / data-desc = judul & deskripsi singkat page header
     data-hero  = "true" untuk beranda (memakai hero + penghargaan)
   lalu memanggil UI.mountLayout() di akhir <body>.
   ========================================================================== */
(function () {
  "use strict";
  var cfg = window.PORTAL_CONFIG || {};

  /* ---------- util ---------- */
  function esc(v) {
    return String(v === null || v === undefined ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function fmtDate(iso) {
    if (!iso) return "-";
    var d = new Date(iso);
    if (isNaN(d)) return esc(iso);
    return d.toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  /** Hanya izinkan tautan http(s) — mencegah javascript: pada href. */
  function safeUrl(u) { return /^https?:\/\/[^\s]+$/i.test(String(u || "")) ? String(u) : ""; }
  /** Tombol tautan aman (hanya http/https), untuk foto yang berupa link. */
  function linkButtons(value, label) {
    var list = Array.isArray(value) ? value : String(value || "").split(/\s+/).filter(Boolean);
    var html = list.map(function (u, i) {
      return safeUrl(u) ? '<a class="btn btn-secondary btn-sm" target="_blank" rel="noopener noreferrer" href="' + esc(u) + '">' + esc(label + (list.length > 1 ? " " + (i + 1) : "")) + "</a>" : "";
    }).join("");
    return html ? '<div class="link-list">' + html + "</div>" : '<span class="muted small">Tidak ada tautan</span>';
  }
  function errMsg(err) { return (err && err.message) || "Terjadi kesalahan. Coba lagi."; }

  /** Piala kecil (aset SVG sendiri) + keterangan "Juara 1". Dipakai di hero beranda. */
  function awardTrophy(base) {
    var a = cfg.PENGHARGAAN || { judul: "Juara 1", nama: "Bojonegoro Innovative Award 2026" };
    return '<div class="hero-award">' +
      '<img src="' + base + 'assets/img/piala-emas.svg" alt="Piala ' + esc(a.judul + " " + a.nama) + '" width="52" height="150">' +
      '<div class="hero-award-text"><strong>' + esc(a.judul) + "</strong><span>" + esc(a.nama) + "</span></div></div>";
  }

  /* ---------- kerangka halaman ---------- */
  var NAV = [
    ["home", "Beranda", "index.html"],
    ["proker", "Monitoring Proker", "proker/index.html"],
    ["datawarga", "Data Warga", "datawarga/index.html"],
    ["survey", "Survey Potensi", "survey/index.html"],
    ["struktur", "Pengembang Web", "struktur.html"],
  ];

  function mountLayout() {
    var b = document.body;
    var base = b.dataset.base || "";
    var nav = b.dataset.nav || "";
    var title = b.dataset.title || cfg.APP_NAME;
    var desc = b.dataset.desc || "";
    document.title = (b.dataset.hero === "true" ? cfg.APP_NAME : title + " — " + cfg.APP_NAME);

    var logo = base + "assets/img/logo-kkm.png";
    var links = NAV.map(function (n) {
      return '<li><a href="' + base + n[2] + '"' + (n[0] === nav ? ' aria-current="page"' : "") + ">" + n[1] + "</a></li>";
    }).join("");

    var navbar =
      '<nav class="navbar" aria-label="Navigasi utama"><div class="container">' +
      '<div class="navbar-inner"><a class="navbar-brand" href="' + base + 'index.html"><img src="' + logo + '" alt="">' +
      "<span>" + esc(cfg.APP_SHORT) + "<small>" + esc(cfg.APP_INSTITUSI) + '</small></span></a><button class="navbar-toggle" type="button" aria-expanded="false" aria-controls="nav-links">Menu</button></div>' +
      '<ul class="navbar-links" id="nav-links">' + links + "</ul></div></nav>";

    var actionsTpl = document.getElementById("header-actions");
    var actions = actionsTpl ? '<div class="btn-group mt-4">' + actionsTpl.innerHTML + "</div>" : "";

    var header;
    if (b.dataset.hero === "true") {
      header =
        '<header class="hero"><div class="container hero-grid"><div class="hero-copy"><p class="eyebrow">Kuliah Kerja Mahasiswa · ' + esc(cfg.TAHUN) + "</p>" +
        "<h1>" + esc(title) + "</h1><p>" + esc(desc) + "</p>" +
        '<div class="hero-meta"><span>Kecamatan Kedewan</span><span>5 desa</span><span>10 kelompok</span></div></div>' + awardTrophy(base) + "</div></header>";
    } else {
      header =
        '<header class="page-header"><div class="container"><h1>' + esc(title) + "</h1>" + (desc ? "<p>" + esc(desc) + "</p>" : "") + actions + "</div></header>";
    }

    var footer =
      '<footer class="footer"><div class="container footer-inner">' +
      '<div class="footer-brand"><img src="' + logo + '" alt=""><div><strong>' + esc(cfg.APP_NAME) + "</strong><br><small>Kecamatan Kedewan · " + esc(cfg.TAHUN) + "</small></div></div>" +
      '<small>Dikelola <a href="' + base + 'struktur.html">Tim Pengembang Web</a></small></div></footer>';

    b.insertAdjacentHTML("afterbegin", navbar + header);
    var main = document.querySelector("main");
    if (main) main.insertAdjacentHTML("afterend", footer); else b.insertAdjacentHTML("beforeend", footer);

    var toggle = b.querySelector(".navbar-toggle");
    var list = document.getElementById("nav-links");
    toggle.addEventListener("click", function () {
      var open = list.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", String(open));
    });
  }

  /* ---------- komponen kecil ---------- */
  function statusBadge(status) {
    var map = { "Belum Mulai": "badge-neutral", "Sesuai Target": "badge-info", "Terlambat": "badge-danger", "Selesai": "badge-success" };
    return '<span class="badge ' + (map[status] || "") + '">' + esc(status) + "</span>";
  }
  function progressBar(actual, target, status) {
    var cls = status === "Selesai" ? "is-success" : status === "Terlambat" ? "is-danger" : "";
    var a = Math.max(0, Math.min(100, Number(actual) || 0));
    var marker = target !== null && target !== undefined && target > 0 ? '<span class="progress-target" style="left:' + Math.min(100, target) + '%" title="Target ' + target + '%"></span>' : "";
    return '<div class="progress-bar" role="progressbar" aria-valuenow="' + a + '" aria-valuemin="0" aria-valuemax="100"><div class="progress-fill ' + cls + '" style="width:' + a + '%"></div>' + marker + "</div>";
  }
  function emptyState(title, text) {
    return '<div class="empty-state"><strong>' + esc(title) + "</strong>" + esc(text || "") + "</div>";
  }
  function loadingState(text) {
    return '<div class="loading" role="status"><span class="spinner" aria-hidden="true"></span><span>' + esc(text || "Memuat data…") + "</span></div>";
  }
  function alertBox(type, html) { return '<div class="alert alert-' + type + '" role="alert">' + html + "</div>"; }

  /** Grafik garis sederhana: target (putus-putus emas) vs realisasi (navy). series = [{minggu,target,actual}] */
  function lineChart(series) {
    if (!series || !series.length) return emptyState("Belum ada data grafik");
    var W = 520, H = 220, L = 34, R = 12, T = 12, B = 28;
    var n = series.length;
    var x = function (i) { return L + (n === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1)); };
    var y = function (v) { return T + (H - T - B) * (1 - v / 100); };
    var grid = [0, 25, 50, 75, 100].map(function (g) {
      return '<line class="grid-line" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(g) + '" y2="' + y(g) + '"/><text x="' + (L - 6) + '" y="' + (y(g) + 4) + '" text-anchor="end">' + g + "%</text>";
    }).join("");
    var labels = series.map(function (s, i) { return '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">M' + s.minggu + "</text>"; }).join("");
    function path(key) {
      var d = "", pen = false;
      series.forEach(function (s, i) {
        if (s[key] === null || s[key] === undefined) { pen = false; return; }
        d += (pen ? "L" : "M") + x(i).toFixed(1) + " " + y(s[key]).toFixed(1) + " ";
        pen = true;
      });
      return d;
    }
    var dots = series.map(function (s, i) {
      return s.actual === null || s.actual === undefined ? "" : '<circle class="dot-actual" cx="' + x(i) + '" cy="' + y(s.actual) + '" r="3.5"><title>Minggu ' + s.minggu + ": " + s.actual + "%</title></circle>";
    }).join("");
    return '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Grafik target dan realisasi progres per minggu">' + grid + labels +
      '<path class="line-target" d="' + path("target") + '"/><path class="line-actual" d="' + path("actual") + '"/>' + dots + "</svg>" +
      '<div class="legend"><span><i></i>Realisasi</span><span><i class="t"></i>Target</span></div>';
  }

  /* ---------- toast, tombol sibuk ---------- */
  var toastTimer;
  function toast(msg, type) {
    var el = document.getElementById("toast");
    if (!el) { el = document.createElement("div"); el.id = "toast"; el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.textContent = msg;
    el.className = "toast" + (type ? " is-" + type : "");
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3800);
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.textContent; btn.disabled = true; btn.textContent = label || "Memproses…"; }
    else { btn.disabled = false; if (btn.dataset.label) btn.textContent = btn.dataset.label; }
  }

  /* ---------- modal ---------- */
  function modal(opts) {
    var el = document.createElement("div");
    el.className = "modal";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.innerHTML =
      '<div class="modal-dialog' + (opts.size === "sm" ? " sm" : "") + '"><div class="modal-head"><h3>' + esc(opts.title || "") +
      '</h3><button class="modal-close" type="button" aria-label="Tutup">&times;</button></div><div class="modal-body">' + (opts.html || "") + "</div>" +
      (opts.footer ? '<div class="modal-foot">' + opts.footer + "</div>" : "") + "</div>";
    function close() { el.remove(); document.removeEventListener("keydown", onKey); if (opts.onClose) opts.onClose(); }
    function onKey(e) { if (e.key === "Escape") close(); }
    el.addEventListener("click", function (e) { if (e.target === el) close(); });
    el.querySelector(".modal-close").addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    document.body.appendChild(el);
    var first = el.querySelector("input,select,textarea,button:not(.modal-close)");
    if (first) first.focus();
    return { el: el, close: close, body: el.querySelector(".modal-body") };
  }
  /** Dialog konfirmasi => Promise<boolean> */
  function confirmBox(o) {
    return new Promise(function (resolve) {
      var done = false;
      var m = modal({
        title: o.title || "Konfirmasi", size: "sm",
        html: "<p>" + (o.html || esc(o.message || "")) + "</p>",
        footer: '<button class="btn btn-secondary" data-no type="button">' + esc(o.cancelText || "Batal") + '</button><button class="btn ' + (o.danger ? "btn-danger" : "btn-primary") + '" data-yes type="button">' + esc(o.confirmText || "Ya, lanjutkan") + "</button>",
        onClose: function () { if (!done) { done = true; resolve(false); } },
      });
      m.el.querySelector("[data-yes]").addEventListener("click", function () { done = true; m.close(); resolve(true); });
      m.el.querySelector("[data-no]").addEventListener("click", function () { m.close(); });
    });
  }
  /* ---------- tab (aksesibel) ---------- */
  function initTabs(root) {
    var tabs = root.querySelectorAll('[role="tab"]');
    function show(id) {
      tabs.forEach(function (t) { t.setAttribute("aria-selected", String(t.dataset.tab === id)); });
      root.querySelectorAll(".tab-panel").forEach(function (p) { p.hidden = p.id !== "panel-" + id; });
    }
    tabs.forEach(function (t) { t.addEventListener("click", function () { show(t.dataset.tab); }); });
    return show;
  }

  /* ---------- ekspor CSV & Excel ----------
     columns = [{ label, key | get(row), asText? }]  — asText: angka panjang (NIK/KK) dijaga sebagai teks. */
  function cellValue(c, r) { return typeof c.get === "function" ? c.get(r) : r[c.key]; }
  function save(blob, filename) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function downloadCsv(filename, columns, rows) {
    function cell(v, c) {
      var s = v === null || v === undefined ? "" : Array.isArray(v) ? v.join("; ") : String(v);
      if (c && c.asText && /^\d+$/.test(s)) return '"=""' + s + '"""';  // Excel menampilkannya sebagai teks utuh
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // cegah injeksi rumus
      return '"' + s.replace(/"/g, '""') + '"';
    }
    var lines = [columns.map(function (c) { return cell(c.label); }).join(",")];
    rows.forEach(function (r) { lines.push(columns.map(function (c) { return cell(cellValue(c, r), c); }).join(",")); });
    save(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), filename);
  }
  var XLSX_URL = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = XLSX_URL; s.async = true;
      s.onload = function () { resolve(window.XLSX); };
      s.onerror = function () { reject(new Error("Pustaka Excel gagal dimuat. Periksa koneksi, atau gunakan unduhan CSV.")); };
      document.head.appendChild(s);
    });
  }
  /** sheets = [{ name, columns, rows }] -> satu file .xlsx berisi banyak sheet. */
  function downloadXlsx(filename, sheets) {
    return loadXlsx().then(function (X) {
      var wb = X.utils.book_new();
      sheets.forEach(function (sh) {
        var aoa = [sh.columns.map(function (c) { return c.label; })];
        sh.rows.forEach(function (r) {
          aoa.push(sh.columns.map(function (c) {
            var v = cellValue(c, r);
            if (v === null || v === undefined) return "";
            if (Array.isArray(v)) return v.join("; ");
            return typeof v === "number" || typeof v === "boolean" ? v : String(v);
          }));
        });
        var ws = X.utils.aoa_to_sheet(aoa);
        ws["!cols"] = sh.columns.map(function (c) { return { wch: Math.max(10, Math.min(40, String(c.label).length + 6)) }; });
        X.utils.book_append_sheet(wb, ws, String(sh.name).replace(/[\\/?*\[\]:]/g, " ").substring(0, 31));
      });
      var out = X.write(wb, { bookType: "xlsx", type: "array" });
      save(new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename);
    });
  }

  /** Pesan bila API belum diatur — dipakai halaman sebelum memuat data. */
  function configWarning() {
    if (window.Api && window.Api.isConfigured()) return "";
    return alertBox("warning", "<strong>Server belum terhubung.</strong> Isi <code>API_URL</code> di <code>assets/js/config.js</code> dengan URL Web App Apps Script. Panduan: <code>docs/SETUP.md</code>.");
  }

  /** Isi <select> dari array [{value,label}] */
  function fillSelect(sel, items, placeholder) {
    sel.innerHTML = (placeholder !== undefined ? '<option value="">' + esc(placeholder) + "</option>" : "") +
      items.map(function (i) { return '<option value="' + esc(i.value) + '">' + esc(i.label) + "</option>"; }).join("");
  }

  window.UI = {
    esc: esc, fmtDate: fmtDate, errMsg: errMsg, awardTrophy: awardTrophy, safeUrl: safeUrl, linkButtons: linkButtons, mountLayout: mountLayout,
    statusBadge: statusBadge, progressBar: progressBar, emptyState: emptyState, loadingState: loadingState,
    alertBox: alertBox, lineChart: lineChart, toast: toast, busy: busy, modal: modal, confirm: confirmBox,
    initTabs: initTabs, downloadCsv: downloadCsv, downloadXlsx: downloadXlsx, configWarning: configWarning, fillSelect: fillSelect,
  };
})();
