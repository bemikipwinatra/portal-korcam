/* ==========================================================================
   auth.js — Gerbang login halaman admin.
   Sandi TIDAK pernah disimpan di front-end: form mengirim ke Apps Script,
   server mengembalikan token sesi (6 jam) yang disimpan di sessionStorage.

   Pemakaian:
     Auth.guard({ roles: ["pengembang_web"], onReady: function (user) { ... } });
   Halaman wajib punya <div id="auth-root"></div> dan <div id="admin-root" hidden>.
   ========================================================================== */
(function () {
  "use strict";
  var ROLE_LABEL = { pengembang_web: "Pengembang Web", kordes: "Koordinator Desa" };

  function loginCard(message) {
    return '<div class="card login-card"><h2 class="card-title">Masuk Admin</h2>' +
      '<p class="card-sub">Khusus pengelola portal. Gunakan akun yang diberikan Pengembang Web.</p>' +
      window.UI.configWarning() +
      (message ? window.UI.alertBox("error", window.UI.esc(message)) : "") +
      '<form id="login-form" novalidate>' +
      '<div class="form-group"><label for="login-user">Nama pengguna</label><input class="input" id="login-user" autocomplete="username" autocapitalize="none" required></div>' +
      '<div class="form-group"><label for="login-pass">Kata sandi</label><input class="input" id="login-pass" type="password" autocomplete="current-password" required></div>' +
      '<button class="btn btn-primary btn-block" type="submit">Masuk</button></form></div>';
  }

  function showLogin(opts, message) {
    var authRoot = document.getElementById("auth-root");
    var adminRoot = document.getElementById("admin-root");
    adminRoot.hidden = true;
    authRoot.hidden = false;
    authRoot.innerHTML = '<div class="container">' + loginCard(message) + "</div>";
    var form = document.getElementById("login-form");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var u = document.getElementById("login-user").value.trim();
      var p = document.getElementById("login-pass").value;
      var btn = form.querySelector("button");
      if (!u || !p) { window.UI.toast("Isi nama pengguna dan kata sandi.", "error"); return; }
      window.UI.busy(btn, true, "Memeriksa…");
      window.Api.login(u, p).then(function (user) { enter(opts, user); })
        .catch(function (err) { window.UI.busy(btn, false); showLogin(opts, window.UI.errMsg(err)); });
    });
  }

  function enter(opts, user) {
    var roles = opts.roles || [];
    if (roles.length && roles.indexOf(user.role) < 0) {
      var authRoot = document.getElementById("auth-root");
      authRoot.hidden = false;
      document.getElementById("admin-root").hidden = true;
      authRoot.innerHTML = '<div class="container"><div class="card login-card"><h2 class="card-title">Akses ditolak</h2>' +
        "<p>Akun <strong>" + window.UI.esc(user.nama) + "</strong> (" + window.UI.esc(ROLE_LABEL[user.role] || user.role) + ") tidak punya izin untuk halaman ini.</p>" +
        '<button class="btn btn-secondary" id="deny-logout" type="button">Keluar</button></div></div>';
      document.getElementById("deny-logout").addEventListener("click", function () { window.Api.logout().then(function () { location.reload(); }); });
      return;
    }
    document.getElementById("auth-root").hidden = true;
    var adminRoot = document.getElementById("admin-root");
    adminRoot.hidden = false;
    var bar = document.getElementById("user-bar");
    if (bar) {
      bar.innerHTML = '<span class="small muted">Masuk sebagai <strong>' + window.UI.esc(user.nama) + "</strong> · " + window.UI.esc(ROLE_LABEL[user.role] || user.role) +
        '</span><button class="btn btn-secondary btn-sm" id="logout-btn" type="button">Keluar</button>';
      document.getElementById("logout-btn").addEventListener("click", function () { window.Api.logout().then(function () { location.reload(); }); });
    }
    if (typeof opts.onReady === "function") opts.onReady(user);
  }

  function guard(opts) {
    window.addEventListener("auth:expired", function () { showLogin(opts, "Sesi berakhir. Silakan masuk lagi."); });
    if (!window.Api.getToken() || !window.Api.isConfigured()) { showLogin(opts); return; }
    var authRoot = document.getElementById("auth-root");
    authRoot.innerHTML = '<div class="container">' + window.UI.loadingState("Memeriksa sesi…") + "</div>";
    window.Api.me().then(function (user) { enter(opts, user); }).catch(function () { showLogin(opts); });
  }

  window.Auth = { guard: guard, ROLE_LABEL: ROLE_LABEL };
})();
