/* ==========================================================================
   api.js — Wrapper tunggal untuk semua panggilan ke Google Apps Script.
   --------------------------------------------------------------------------
   - Semua request = POST dengan Content-Type "text/plain" (JSON di body),
     supaya browser tidak mengirim preflight CORS yang tidak didukung Apps Script.
   - Loading state: bar tipis di atas halaman + event "api:start" / "api:end".
   - Error selalu berupa ApiError { code, message, details } dengan pesan ramah.
   - Token sesi admin disimpan di sessionStorage (bukan sandi).
   ========================================================================== */
(function () {
  "use strict";
  var cfg = window.PORTAL_CONFIG || {};
  var TOKEN_KEY = "portal_token";
  var USER_KEY = "portal_user";
  var pending = 0;
  var memo = {}; // cache sederhana untuk data master (desa, kelompok, dll.)

  function ApiError(code, message, details) {
    this.name = "ApiError";
    this.code = code;
    this.message = message;
    this.details = details || null;
  }
  ApiError.prototype = Object.create(Error.prototype);

  function isConfigured() {
    return /^https:\/\/script\.google\.com\/(a\/[^/]+\/)?macros\/s\/[^/]+\/exec/.test(cfg.API_URL || "");
  }

  function getToken() { try { return sessionStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; } }
  function setSession(token, user) {
    try {
      if (token) { sessionStorage.setItem(TOKEN_KEY, token); sessionStorage.setItem(USER_KEY, JSON.stringify(user || {})); }
      else { sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(USER_KEY); }
    } catch (e) { /* penyimpanan diblokir: abaikan */ }
  }
  function getUser() { try { return JSON.parse(sessionStorage.getItem(USER_KEY) || "null"); } catch (e) { return null; } }

  function loadingBar(delta) {
    pending += delta;
    var el = document.getElementById("topbar-loading");
    if (pending > 0 && !el) {
      el = document.createElement("div");
      el.id = "topbar-loading";
      el.className = "topbar-loading";
      el.setAttribute("role", "progressbar");
      el.setAttribute("aria-label", "Memuat");
      document.body.appendChild(el);
    } else if (pending <= 0 && el) {
      pending = 0;
      el.remove();
    }
    window.dispatchEvent(new CustomEvent(delta > 0 ? "api:start" : "api:end", { detail: { pending: pending } }));
  }

  /** Panggilan dasar. payload = isi tambahan di body JSON. */
  function call(action, payload, opts) {
    opts = opts || {};
    if (!isConfigured()) {
      return Promise.reject(new ApiError("NOT_CONFIGURED",
        "Alamat server belum diatur. Isi API_URL di assets/js/config.js (lihat docs/SETUP.md)."));
    }
    var body = Object.assign({ action: action, token: getToken() }, payload || {});
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, opts.timeout || cfg.REQUEST_TIMEOUT_MS || 30000);
    loadingBar(1);

    return fetch(cfg.API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
      redirect: "follow",
      signal: controller.signal,
    })
      .then(function (res) {
        if (!res.ok) throw new ApiError("HTTP_" + res.status, "Server tidak merespons dengan benar (kode " + res.status + "). Coba lagi.");
        return res.json().catch(function () {
          throw new ApiError("BAD_RESPONSE", "Balasan server tidak dapat dibaca. Pastikan Web App di-deploy dengan akses 'Anyone'.");
        });
      })
      .then(function (json) {
        if (json && json.ok) return json.data;
        var e = (json && json.error) || {};
        if ((e.code === "UNAUTHORIZED") && getToken()) {
          setSession(null);
          window.dispatchEvent(new CustomEvent("auth:expired"));
        }
        throw new ApiError(e.code || "SERVER_ERROR", e.message || "Terjadi kesalahan di server.", e.details);
      })
      .catch(function (err) {
        if (err instanceof ApiError) throw err;
        if (err && err.name === "AbortError") throw new ApiError("TIMEOUT", "Server terlalu lama merespons. Periksa koneksi lalu coba lagi.");
        throw new ApiError("NETWORK", "Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.");
      })
      .finally(function () { clearTimeout(timer); loadingBar(-1); });
  }

  /** Data master yang jarang berubah: di-cache di memori selama ttl ms. */
  function cached(key, ttl, loader) {
    var hit = memo[key];
    if (hit && Date.now() - hit.t < ttl) return Promise.resolve(hit.v);
    return loader().then(function (v) { memo[key] = { t: Date.now(), v: v }; return v; });
  }
  function clearCache() { memo = {}; }

  var Api = {
    ApiError: ApiError,
    isConfigured: isConfigured,
    call: call,
    clearCache: clearCache,
    getToken: getToken,
    getUser: getUser,
    setSession: setSession,

    /* sesi */
    login: function (username, password) {
      return call("login", { username: username, password: password }).then(function (r) { setSession(r.token, r.user); return r.user; });
    },
    logout: function () { return call("logout").catch(function () { }).then(function () { setSession(null); }); },
    me: function () { return call("me"); },
    changePassword: function (oldPw, newPw) { return call("change_password", { old_password: oldPw, new_password: newPw }); },

    /* CRUD generik */
    list: function (table, o) { o = o || {}; return call("list", { table: table, filter: o.filter, order_by: o.orderBy, order_dir: o.orderDir }); },
    listMany: function (tables, filters) { return call("list_many", { tables: tables, filters: filters }); },
    master: function (tables) { return cached("m:" + tables.join(","), 5 * 60 * 1000, function () { return call("list_many", { tables: tables }); }); },
    get: function (table, id) { return call("get", { table: table, id: id }); },
    create: function (table, data) { return call("create", { table: table, data: data }); },
    update: function (table, id, data) { return call("update", { table: table, id: id, data: data }); },
    updateMany: function (table, ids, data) { return call("update_many", { table: table, ids: ids, data: data }); },
    remove: function (table, id) { return call("delete", { table: table, id: id }); },

    /* modul proker */
    submitProgress: function (p) { return call("submit_progress", p); },
    deleteProgress: function (prokerId, minggu) { return call("delete_progress", { proker_id: prokerId, minggu: minggu }); },
    savePlan: function (prokerId, plans) { return call("save_plan", { proker_id: prokerId, plans: plans }); },
    submitKelompok: function (p) { return call("submit_kelompok", p); },
  };

  window.Api = Api;
})();
