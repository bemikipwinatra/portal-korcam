/* dw-form.js — Formulir pendataan rumah warga (publik). Foto berupa tautan; data -> Google Sheets. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var form = $("form"), D = { desa: [], kelompok: [] };

  UI.mountLayout();
  $("config-warning").innerHTML = UI.configWarning();

  function setErr(name, msg) {
    var el = form.querySelector('[data-err="' + name + '"]');
    if (!el) return;
    el.hidden = !msg; el.textContent = msg || "";
    var grp = el.closest(".form-group"); if (grp) grp.classList.toggle("has-error", !!msg);
  }
  function radio(name) { var r = form.querySelector('input[name="' + name + '"]:checked'); return r ? r.value : ""; }

  if (Api.isConfigured()) {
    Api.master(["desa", "kelompok"]).then(function (d) {
      D = d;
      UI.fillSelect($("desa_id"), d.desa.sort(function (a, b) { return a.urutan - b.urutan; }).map(function (x) { return { value: x.id, label: x.nama }; }), "Pilih desa");
    }).catch(function (e) { $("result").innerHTML = UI.alertBox("error", UI.esc(UI.errMsg(e))); UI.fillSelect($("desa_id"), [], "Gagal memuat desa"); });
  } else UI.fillSelect($("desa_id"), [], "Server belum terhubung");

  $("desa_id").addEventListener("change", function () {
    var list = D.kelompok.filter(function (k) { return String(k.desa_id) === $("desa_id").value; }).sort(function (a, b) { return a.nomor - b.nomor; });
    UI.fillSelect($("kelompok_id"), list.map(function (k) { return { value: k.id, label: "Kelompok " + k.nomor }; }), list.length ? "Pilih kelompok" : "Belum ada kelompok");
    $("kelompok_id").disabled = !list.length;
  });
  $("status_desil").addEventListener("change", function () {
    var show = ["1", "2", "3", "4", "5"].indexOf($("status_desil").value) >= 0;
    $("wrap-kuliah").hidden = !show;
    if (!show) $("anak_ingin_kuliah").checked = false;
  });
  form.addEventListener("change", function (e) {
    if (e.target.name === "anak_tidak_sekolah") {
      $("wrap-nama-anak").hidden = e.target.value !== "ya";
      if (e.target.value !== "ya") $("nama_anak").value = "";
    }
  });
  ["nomor_kk", "nik", "rt", "rw"].forEach(function (id) { $(id).addEventListener("input", function () { $(id).value = $(id).value.replace(/\D/g, ""); }); });

  function isUrl(v) { return /^https?:\/\/[^\s]+$/i.test(String(v).trim()); }
  if (PORTAL_CONFIG.EMAIL_ADMIN) $("admin-email").textContent = " (" + PORTAL_CONFIG.EMAIL_ADMIN + ")";

  function validate() {
    var bad = 0;
    function need(name, cond, msg) { setErr(name, cond ? "" : msg); if (!cond) bad++; }
    need("desa_id", $("desa_id").value, "Pilih desa.");
    need("kelompok_id", $("kelompok_id").value, "Pilih kelompok.");
    need("nama_kepala_keluarga", $("nama_kepala_keluarga").value.trim(), "Nama wajib diisi.");
    need("nomor_kk", /^\d{16}$/.test($("nomor_kk").value), "Nomor KK harus 16 digit angka.");
    need("nik", /^\d{16}$/.test($("nik").value), "NIK harus 16 digit angka.");
    need("pekerjaan", $("pekerjaan").value.trim(), "Pekerjaan wajib diisi.");
    need("alamat", $("alamat").value.trim(), "Alamat wajib diisi.");
    need("rt", $("rt").value, "RT wajib diisi.");
    need("rw", $("rw").value, "RW wajib diisi.");
    need("foto_kk_url", isUrl($("foto_kk_url").value), "Tempel tautan foto KK (diawali https://).");
    need("foto_rumah_url", isUrl($("foto_rumah_url").value), "Tempel tautan foto rumah (diawali https://).");
    need("status_desil", $("status_desil").value, "Pilih status desil.");
    ["rumah_lantai_tanah", "belum_ada_listrik", "anak_tidak_sekolah"].forEach(function (n) { need(n, radio(n), "Pilih salah satu."); });
    need("persetujuan", $("persetujuan").checked, "Centang persetujuan untuk melanjutkan.");
    return bad === 0;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    $("result").innerHTML = "";
    if (!validate()) { var f = form.querySelector(".has-error"); if (f) f.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    var btn = $("submit-btn");
    UI.busy(btn, true, "Menyimpan data…");
    var anak = radio("anak_tidak_sekolah") === "ya";
    Api.create("survey_rumah_tangga", {
      desa_id: $("desa_id").value, kelompok_id: $("kelompok_id").value,
      nama_kepala_keluarga: $("nama_kepala_keluarga").value.trim(), nomor_kk: $("nomor_kk").value, nik: $("nik").value, pekerjaan: $("pekerjaan").value.trim(),
      alamat: $("alamat").value.trim(), rt: $("rt").value, rw: $("rw").value,
      foto_kk_url: $("foto_kk_url").value.trim(), foto_rumah_url: $("foto_rumah_url").value.trim(),
      status_desil: $("status_desil").value, anak_ingin_kuliah: $("anak_ingin_kuliah").checked,
      rumah_lantai_tanah: radio("rumah_lantai_tanah") === "ya", belum_ada_listrik: radio("belum_ada_listrik") === "ya", anak_tidak_sekolah: anak,
      nama_anak_tidak_sekolah: anak ? $("nama_anak").value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean) : [],
    })
      .then(function () {
        $("result").innerHTML = '<div class="section">' + UI.alertBox("success", "<strong>Data berhasil dikirim.</strong> Terima kasih atas partisipasinya.") + "</div>";
        form.reset(); $("kelompok_id").disabled = true; UI.fillSelect($("kelompok_id"), [], "Pilih desa dahulu"); $("wrap-kuliah").hidden = true; $("wrap-nama-anak").hidden = true;
        window.scrollTo({ top: 0, behavior: "smooth" });
      })
      .catch(function (err) { $("result").innerHTML = '<div class="section">' + UI.alertBox("error", UI.esc(UI.errMsg(err)) + " Data yang Anda isi masih tersimpan di formulir, silakan coba kirim ulang.") + "</div>"; window.scrollTo({ top: 0, behavior: "smooth" }); })
      .finally(function () { UI.busy(btn, false); });
  });
})();
