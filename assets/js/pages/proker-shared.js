/* proker-shared.js — komponen input progres kumulatif, dipakai form publik & panel admin.
   Aturan validasi ada di assets/js/progress.js (Progress). Di sini hanya UI-nya. */
(function () {
  "use strict";
  var uid = 0;

  function entriesOf(monitoring, prokerId) {
    return monitoring.filter(function (m) { return m.proker_id === prokerId; })
      .map(function (m) { return { minggu: m.minggu, progres: m.progres_persen, catatan: m.catatan_kendala, pelapor: m.dilaporkan_oleh, updated_at: m.updated_at }; })
      .sort(function (a, b) { return a.minggu - b.minggu; });
  }
  function plansOf(rencana, prokerId) {
    return rencana.filter(function (r) { return r.proker_id === prokerId; })
      .map(function (r) { return { minggu: r.minggu, target: r.target_persen }; })
      .sort(function (a, b) { return a.minggu - b.minggu; });
  }
  function kelompokLabel(k, desaById) {
    var d = desaById[k.desa_id];
    return "Kelompok " + k.nomor + (d ? " — " + d.nama : "");
  }

  /**
   * Pasang kolom input progres satu proker untuk satu minggu.
   * opts = { proker, entries, week, allowSkip }
   * Mengembalikan controller { locked, isSkipped(), read(), validate(confirmed), showResult(result) }
   */
  function mount(container, opts) {
    var P = window.Progress, esc = window.UI.esc;
    var id = "pf" + (++uid);
    var c = P.getConstraints(opts.week, opts.entries, opts.proker.jumlah_minggu);

    if (c.locked) {
      container.innerHTML = '<p class="small muted mb-0">' + esc(c.reason) + "</p>";
      return { locked: true, isSkipped: function () { return true; }, read: function () { return null; }, validate: function () { return { ok: true, warnings: [], needsConfirm: false }; }, showResult: function () { } };
    }
    var existing = opts.entries.filter(function (e) { return e.minggu === opts.week; })[0];
    var startVal = existing ? existing.progres : c.min;
    container.innerHTML =
      (opts.allowSkip ? '<label class="choice mb-4"><input type="checkbox" id="' + id + '-skip"> Lewati proker ini minggu ini</label>' : "") +
      '<div id="' + id + '-body"><div class="form-group"><label for="' + id + '-num">Progres kumulatif minggu ' + opts.week + (c.isEdit ? " (ubah data lama)" : "") + "</label>" +
      '<div class="slider-row"><input type="range" id="' + id + '-rng" min="' + c.min + '" max="' + c.max + '" step="1" value="' + startVal + '" aria-label="Geser progres">' +
      '<input class="input" type="number" id="' + id + '-num" min="' + c.min + '" max="' + c.max + '" step="1" value="' + startVal + '" inputmode="numeric"><span>%</span></div>' +
      '<div class="hint">' + esc(c.hint) + "</div></div>" +
      '<div class="form-group" id="' + id + '-notegrp"><label for="' + id + '-note">Catatan kendala <span class="req" id="' + id + '-req" hidden>*</span></label>' +
      '<textarea class="input" id="' + id + '-note" rows="2" maxlength="500" placeholder="Tulis kendala atau catatan (wajib bila progres tidak naik)">' + esc(existing ? existing.catatan : "") + "</textarea></div>" +
      '<div class="error-text" id="' + id + '-err" role="alert" hidden></div></div>';

    var rng = container.querySelector("#" + id + "-rng"), num = container.querySelector("#" + id + "-num"),
      note = container.querySelector("#" + id + "-note"), req = container.querySelector("#" + id + "-req"),
      err = container.querySelector("#" + id + "-err"), body = container.querySelector("#" + id + "-body"),
      skip = container.querySelector("#" + id + "-skip");

    function sync() { req.hidden = !(Number(num.value) === c.min && c.min < 100); }
    rng.addEventListener("input", function () { num.value = rng.value; sync(); });
    num.addEventListener("input", function () { if (num.value !== "" && !isNaN(num.value)) rng.value = Math.max(c.min, Math.min(c.max, Number(num.value))); sync(); });
    if (skip) skip.addEventListener("change", function () { body.hidden = skip.checked; });
    sync();

    function read() { return { value: num.value === "" ? NaN : Number(num.value), note: note.value.trim() }; }
    return {
      locked: false,
      isSkipped: function () { return !!(skip && skip.checked); },
      read: read,
      validate: function (confirmed) {
        var r = read();
        return P.validateProgress({ week: opts.week, value: r.value, note: r.note, entries: opts.entries, totalWeeks: opts.proker.jumlah_minggu, confirmedLeap: confirmed });
      },
      showResult: function (result) {
        var grp = container.querySelector("#" + id + "-notegrp");
        err.hidden = result.ok;
        err.textContent = result.ok ? "" : result.errors.map(function (e) { return e.message; }).join(" ");
        grp.classList.toggle("has-error", !result.ok);
      },
      showMessage: function (msg) { err.hidden = !msg; err.textContent = msg || ""; },
    };
  }

  window.ProkerShared = { entriesOf: entriesOf, plansOf: plansOf, kelompokLabel: kelompokLabel, mount: mount };
})();
