/* sv-form.js — Formulir survei potensi (8 langkah). Foto berupa tautan; data -> sheet survey_potensi. */
(function () {
  "use strict";
  var esc = UI.esc, $ = function (id) { return document.getElementById(id); };
  var TOTAL = 8, step = 1, coords = { lat: null, lng: null };
  var form = $("form");
  var TEXT = ["nama_surveyor", "no_whatsapp", "kelompok_kkm", "desa", "dusun", "nama_objek", "kategori", "link_lokasi", "potensi", "kondisi", "permasalahan",
    "kondisi_jalan", "akses_kendaraan", "jarak_kecamatan", "pengelola", "jam_operasional", "tiket_masuk", "kontak_pengelola", "keunikan", "kendala_utama", "rencana_pengembangan"];

  UI.mountLayout();
  $("config-warning").innerHTML = UI.configWarning();

  function setErr(name, msg) {
    var el = form.querySelector('[data-err="' + name + '"]'); if (!el) return;
    el.hidden = !msg; el.textContent = msg || "";
    var g = el.closest(".form-group"); if (g) g.classList.toggle("has-error", !!msg);
  }
  function isUrl(v) { return /^https?:\/\/[^\s]+$/i.test(String(v).trim()); }
  function links() { return ["foto_1", "foto_2", "foto_3"].map(val).filter(Boolean); }
  function val(id) { return $(id).value.trim(); }
  function facilities() { return Array.prototype.map.call(form.querySelectorAll('input[name="fasilitas"]:checked'), function (c) { return c.value; }); }

  function validate(s) {
    var bad = 0;
    function need(name, ok, msg) { setErr(name, ok ? "" : msg); if (!ok) bad++; }
    if (s === 1) {
      need("nama_surveyor", val("nama_surveyor"), "Nama surveyor wajib diisi.");
      var wa = val("no_whatsapp");
      need("no_whatsapp", /^\d{9,16}$/.test(wa), wa ? "Nomor WhatsApp hanya angka, 9–16 digit." : "Nomor WhatsApp wajib diisi.");
      need("kelompok_kkm", val("kelompok_kkm"), "Kelompok KKM wajib diisi.");
    }
    if (s === 2) need("desa", val("desa"), "Pilih desa.");
    if (s === 3) { need("nama_objek", val("nama_objek"), "Nama objek wajib diisi."); need("kategori", val("kategori"), "Pilih kategori."); }
    if (s === 4) {
      need("gps", coords.lat !== null, "Ambil titik lokasi GPS sebelum melanjutkan.");
      need("link_lokasi", /^https?:\/\//i.test(val("link_lokasi")), "Link harus diawali http:// atau https://");
    }
    if (s === 5) { need("potensi", val("potensi"), "Potensi wajib diisi."); need("kondisi", val("kondisi"), "Kondisi wajib diisi."); }
    if (s === 6) {
      need("foto_1", isUrl(val("foto_1")), "Tempel tautan foto 1 (diawali https://).");
      ["foto_2", "foto_3"].forEach(function (id) { need(id, !val(id) || isUrl(val(id)), "Tautan harus diawali https://"); });
    }
    if (s === 7) {
      need("kondisi_jalan", val("kondisi_jalan"), "Pilih kondisi jalan."); need("akses_kendaraan", val("akses_kendaraan"), "Pilih akses kendaraan.");
      need("fasilitas", facilities().length, "Pilih minimal satu fasilitas (atau “Tidak ada fasilitas”).");
      need("pengelola", val("pengelola"), "Pengelola wajib diisi.");
    }
    return bad === 0;
  }

  function show(n) {
    step = n;
    form.querySelectorAll(".step-panel").forEach(function (p) { p.hidden = Number(p.dataset.step) !== n; });
    form.querySelectorAll("#stepper li").forEach(function (li) { var s = Number(li.dataset.s); li.className = s === n ? "is-active" : s < n ? "is-done" : ""; });
    $("btn-prev").style.visibility = n === 1 ? "hidden" : "visible";
    $("btn-next").hidden = n === TOTAL; $("btn-send").hidden = n !== TOTAL;
    if (n === TOTAL) summary();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function summary() {
    var rows = [["Surveyor", val("nama_surveyor")], ["WhatsApp", val("no_whatsapp")], ["Kelompok KKM", val("kelompok_kkm")], ["Desa / Dusun", val("desa") + (val("dusun") ? " / " + val("dusun") : "")], ["Objek", val("nama_objek")], ["Kategori", val("kategori")],
      ["Koordinat", coords.lat === null ? "-" : coords.lat.toFixed(6) + ", " + coords.lng.toFixed(6)], ["Potensi", val("potensi")], ["Kondisi", val("kondisi")], ["Permasalahan", val("permasalahan") || "-"], ["Tautan foto", links().length + " tautan"],
      ["Kondisi jalan", val("kondisi_jalan")], ["Akses kendaraan", val("akses_kendaraan")], ["Fasilitas", facilities().join(", ")], ["Pengelola", val("pengelola")]];
    $("summary").innerHTML = rows.map(function (r) { return "<div><dt>" + r[0] + "</dt><dd>" + esc(r[1]) + "</dd></div>"; }).join("");
  }

  $("btn-next").addEventListener("click", function () { if (validate(step)) show(step + 1); else { var f = form.querySelector(".has-error"); if (f) f.scrollIntoView({ block: "center" }); } });
  $("btn-prev").addEventListener("click", function () { show(Math.max(1, step - 1)); });
  $("no_whatsapp").addEventListener("input", function () { this.value = this.value.replace(/\D/g, ""); });

  $("btn-gps").addEventListener("click", function () {
    var btn = $("btn-gps"), info = $("gps-info");
    if (!navigator.geolocation) { info.textContent = "Perangkat ini tidak mendukung GPS. Isi link Google Maps secara manual."; return; }
    UI.busy(btn, true, "Mencari lokasi…");
    navigator.geolocation.getCurrentPosition(function (pos) {
      coords.lat = pos.coords.latitude; coords.lng = pos.coords.longitude;
      info.textContent = "Lokasi didapat: " + coords.lat.toFixed(6) + ", " + coords.lng.toFixed(6) + " (akurasi ±" + Math.round(pos.coords.accuracy) + " m)";
      if (!val("link_lokasi")) $("link_lokasi").value = "https://www.google.com/maps?q=" + coords.lat + "," + coords.lng;
      setErr("gps", ""); UI.busy(btn, false);
    }, function (err) {
      UI.busy(btn, false);
      info.textContent = err.code === 1 ? "Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan browser lalu coba lagi." : "Lokasi tidak dapat diambil. Pastikan GPS aktif lalu coba lagi.";
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    for (var s = 1; s < TOTAL; s++) if (!validate(s)) { show(s); return; }
    var btn = $("btn-send"); $("send-error").innerHTML = "";
    UI.busy(btn, true, "Menyimpan data…");
    Promise.resolve().then(function () {
      var data = { latitude: coords.lat, longitude: coords.lng, foto_urls: links().join("\n"), fasilitas: facilities().join(", ") };
      TEXT.forEach(function (k) { data[k] = val(k); });
      return Api.create("survey_potensi", data);
    }).then(function () {
      form.hidden = true; $("done").hidden = false; window.scrollTo({ top: 0, behavior: "smooth" });
    }).catch(function (err) {
      $("send-error").innerHTML = UI.alertBox("error", esc(UI.errMsg(err)) + " Data Anda masih tersimpan di formulir, silakan coba kirim ulang.");
    }).finally(function () { UI.busy(btn, false); });
  });
  $("btn-again").addEventListener("click", function () { form.reset(); coords = { lat: null, lng: null }; $("gps-info").textContent = "Belum ada titik lokasi."; $("done").hidden = true; form.hidden = false; show(1); });

  show(1);
})();
