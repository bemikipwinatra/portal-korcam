/* ==========================================================================
   config.js — SATU-SATUNYA tempat konfigurasi front-end.
   Tempel URL Web App Google Apps Script (hasil Deploy) di API_URL.
   Bentuknya: https://script.google.com/macros/s/XXXXXXXX/exec
   JANGAN menaruh sandi, token, atau kunci rahasia di file ini.
   ========================================================================== */
window.PORTAL_CONFIG = {
  API_URL: "https://script.google.com/macros/s/AKfycbxL-2fRGo-VnSBE_KKluES_jag3FEhZDnS4tXXsK4eKhHjd7dP1r_XLxdbDnNQS-d0MIQ/exec",
  REQUEST_TIMEOUT_MS: 30000,
  APP_NAME: "Portal Digital KKM IKIP PGRI Bojonegoro",
  APP_SHORT: "Portal Digital KKM",
  APP_INSTITUSI: "IKIP PGRI Bojonegoro",
  // Email admin untuk berbagi foto KK (opsional, tampil di petunjuk formulir).
  EMAIL_ADMIN: "",
  PENGHARGAAN: { judul: "Juara 1", nama: "Bojonegoro Innovative Award 2026" },
  TAHUN: 2026,
  // Minggu bawaan rencana proker baru (bisa diubah per proker di panel admin).
  DEFAULT_JUMLAH_MINGGU: 8,
};
