/* ==========================================================================
   progress.js — Logika progres kumulatif proker (fungsi murni, tanpa DOM)
   --------------------------------------------------------------------------
   Aturan:
   - Progres bersifat KUMULATIF 0–100% per proker per minggu.
   - Minggu diisi berurutan (1, 2, 3, ...), tidak boleh melompat.
   - Progres minggu N >= progres minggu N-1.
   - Maksimum 100%. Setelah 100%, minggu berikutnya terkunci (status "Selesai").
   - Edit minggu lama: nilai harus berada di antara minggu sebelumnya dan sesudahnya.
   - Stagnan (sama dengan minggu sebelumnya) wajib catatan kendala.
   - Lonjakan > 40 poin dalam satu minggu: peringatan konfirmasi (tidak diblokir).
   - Status otomatis: Belum Mulai | Sesuai Target | Terlambat | Selesai.

   Format data:
     entries = [{ minggu: 1, progres: 30, catatan: "" }, ...]   (realisasi / actual)
     plans   = [{ minggu: 1, target: 20 }, ...]                  (rencana / planned)

   PENTING: logika yang sama ditulis ulang di apps-script/Code.gs (validasi
   sisi server). Kalau aturan diubah di sini, ubah juga di sana.
   ========================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Progress = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var LEAP_WARN = 40; // lonjakan > 40 poin => minta konfirmasi
  var LATE_GAP = 10;  // selisih target - realisasi >= 10 poin => Terlambat
  var STATUS = {
    BELUM: "Belum Mulai",
    SESUAI: "Sesuai Target",
    TERLAMBAT: "Terlambat",
    SELESAI: "Selesai",
  };

  /** Ubah entries (array) menjadi peta {minggu: entry}; data tidak valid diabaikan. */
  function toMap(entries) {
    var map = {};
    (entries || []).forEach(function (e) {
      var w = Number(e.minggu);
      var p = Number(e.progres);
      if (Number.isInteger(w) && w >= 1 && isFinite(p)) {
        map[w] = { minggu: w, progres: p, catatan: e.catatan || "" };
      }
    });
    return map;
  }

  function sortedWeeks(map) {
    return Object.keys(map).map(Number).sort(function (a, b) { return a - b; });
  }

  /** Minggu pertama yang mencapai 100%, atau null. */
  function firstCompleteWeek(entries) {
    var map = toMap(entries);
    var weeks = sortedWeeks(map);
    for (var i = 0; i < weeks.length; i++) {
      if (map[weeks[i]].progres >= 100) return weeks[i];
    }
    return null;
  }

  /** Batas bawah: progres minggu N-1 (minggu 1 => 0). */
  function getMinAllowed(week, entries) {
    var map = toMap(entries);
    return map[week - 1] ? map[week - 1].progres : 0;
  }

  /**
   * Batas atas: 100, atau — saat mengedit minggu lama — progres minggu
   * berikutnya yang sudah terisi (nilai tidak boleh melewatinya).
   */
  function getMaxAllowed(week, entries) {
    var map = toMap(entries);
    return map[week + 1] ? map[week + 1].progres : 100;
  }

  /** Apakah minggu ini boleh diisi? => { ok, code, reason, isEdit } */
  function canFillWeek(week, entries, totalWeeks) {
    var map = toMap(entries);
    if (!Number.isInteger(week) || week < 1) {
      return { ok: false, code: "WEEK_INVALID", reason: "Minggu tidak valid.", isEdit: false };
    }
    if (totalWeeks && week > totalWeeks) {
      return { ok: false, code: "WEEK_OVER", reason: "Rencana proker ini hanya " + totalWeeks + " minggu.", isEdit: false };
    }
    var isEdit = !!map[week];
    var done = firstCompleteWeek(entries);
    if (done !== null && week > done) {
      return { ok: false, code: "LOCKED", reason: "Terkunci: proker sudah selesai (100%) pada minggu " + done + ".", isEdit: false };
    }
    if (!isEdit && week > 1 && !map[week - 1]) {
      return { ok: false, code: "SKIP", reason: "Isi minggu " + (week - 1) + " lebih dulu (minggu tidak boleh dilompati).", isEdit: false };
    }
    return { ok: true, code: "OK", reason: "", isEdit: isEdit };
  }

  /** Minggu berikutnya yang boleh diisi: (minggu terakhir terisi) + 1, atau 1. */
  function getNextWeek(entries) {
    var weeks = sortedWeeks(toMap(entries));
    return weeks.length ? weeks[weeks.length - 1] + 1 : 1;
  }

  /** Batasan input satu minggu untuk UI => { min, max, locked, reason, code, hint, isEdit, prev } */
  function getConstraints(week, entries, totalWeeks) {
    var can = canFillWeek(week, entries, totalWeeks);
    var min = getMinAllowed(week, entries);
    var max = getMaxAllowed(week, entries);
    var hint = "";
    if (can.ok) {
      hint = week === 1 ? "Minggu pertama: isi 0–" + max + "%" : "Minimal " + min + "% (progres minggu lalu)";
      if (max < 100) hint += ", maksimal " + max + "% (progres minggu berikutnya)";
      hint += ".";
    }
    return { min: min, max: max, locked: !can.ok, reason: can.reason, code: can.code, hint: hint, isEdit: can.isEdit, prev: min };
  }

  /**
   * Validasi satu isian progres.
   * input = { week, value, note, entries, totalWeeks, confirmedLeap }
   * Hasil = { ok, errors[], warnings[], needsConfirm, needsNote, completes }
   *  - errors   : memblokir penyimpanan.
   *  - warnings : peringatan (LEAP dst) -> UI minta konfirmasi, lalu kirim ulang dengan confirmedLeap=true.
   */
  function validateProgress(input) {
    var week = Number(input.week);
    var value = Number(input.value);
    var note = String(input.note || "").trim();
    var entries = input.entries || [];
    var errors = [];
    var warnings = [];
    var needsNote = false;
    var completes = false;

    var can = canFillWeek(week, entries, input.totalWeeks);
    if (!can.ok) errors.push({ code: can.code, message: can.reason });

    var valueOk = Number.isInteger(value) && value >= 0 && value <= 100;
    if (!valueOk) errors.push({ code: "VALUE_INVALID", message: "Progres harus bilangan bulat 0–100." });

    if (can.ok && valueOk) {
      var min = getMinAllowed(week, entries);
      var max = getMaxAllowed(week, entries);

      if (value < min) {
        errors.push({ code: "BELOW_MIN", message: "Progres minggu " + week + " tidak boleh di bawah " + min + "% (progres minggu " + (week - 1) + ")." });
      }
      if (value > max) {
        errors.push({ code: "ABOVE_MAX", message: "Progres minggu " + week + " tidak boleh melebihi " + max + "% (progres minggu " + (week + 1) + ")." });
      }
      if (value === min && value < 100) {
        needsNote = true;
        if (!note) errors.push({ code: "NOTE_REQUIRED", message: "Progres tidak berubah dari minggu sebelumnya. Isi catatan kendala." });
      }
      if (value > min && value - min > LEAP_WARN) {
        warnings.push({ code: "LEAP", message: "Lonjakan " + (value - min) + " poin dalam satu minggu (batas wajar " + LEAP_WARN + " poin). Pastikan angkanya benar." });
      }
      var map = toMap(entries);
      if (map[week + 1] && value === map[week + 1].progres && value < 100 && !map[week + 1].catatan) {
        warnings.push({ code: "NEXT_STAGNAN", message: "Nilai ini sama dengan minggu " + (week + 1) + ", sehingga minggu itu menjadi stagnan tanpa catatan kendala." });
      }
      completes = value === 100;
    }

    return {
      ok: errors.length === 0,
      errors: errors,
      warnings: warnings,
      needsConfirm: warnings.length > 0 && !input.confirmedLeap,
      needsNote: needsNote,
      completes: completes,
    };
  }

  /** Validasi rencana (target) per minggu: bilangan bulat 0–100 dan tidak turun. */
  function validatePlan(plans) {
    var errors = [];
    var map = {};
    (plans || []).forEach(function (p) { map[Number(p.minggu)] = Number(p.target); });
    var prev = 0;
    Object.keys(map).map(Number).sort(function (a, b) { return a - b; }).forEach(function (w) {
      var t = map[w];
      if (!Number.isInteger(t) || t < 0 || t > 100) errors.push("Target minggu " + w + " harus bilangan bulat 0–100.");
      else if (t < prev) errors.push("Target minggu " + w + " (" + t + "%) tidak boleh di bawah minggu sebelumnya (" + prev + "%).");
      else prev = t;
    });
    return { ok: errors.length === 0, errors: errors };
  }

  /** Rencana linear bawaan: minggu w => round(100 * w / total). */
  function generateLinearPlan(totalWeeks) {
    var out = [];
    for (var w = 1; w <= totalWeeks; w++) out.push({ minggu: w, target: Math.round((100 * w) / totalWeeks) });
    return out;
  }

  /** Nilai terakhir yang diketahui pada/sebelum minggu tertentu (carry-forward). */
  function valueAtOrBefore(map, week, key) {
    var v = 0;
    sortedWeeks(map).forEach(function (w) { if (w <= week) v = map[w][key]; });
    return v;
  }

  /**
   * Status otomatis satu proker.
   * input = { entries, plans, currentWeek? }  (currentWeek = minggu acuan target;
   * default: minggu terakhir yang dilaporkan)
   * Hasil = { status, actual, target, gap, refWeek }
   */
  function computeStatus(input) {
    var eMap = toMap(input.entries);
    var weeks = sortedWeeks(eMap);
    if (!weeks.length) return { status: STATUS.BELUM, actual: 0, target: 0, gap: 0, refWeek: 0 };

    var lastWeek = weeks[weeks.length - 1];
    if (eMap[lastWeek].progres >= 100) {
      return { status: STATUS.SELESAI, actual: 100, target: 100, gap: 0, refWeek: lastWeek };
    }
    var ref = Number(input.currentWeek) || lastWeek;
    var pMap = {};
    (input.plans || []).forEach(function (p) { pMap[Number(p.minggu)] = { minggu: Number(p.minggu), target: Number(p.target) }; });

    var actual = valueAtOrBefore(eMap, ref, "progres");
    var target = valueAtOrBefore(pMap, ref, "target");
    var gap = target - actual;
    return { status: gap >= LATE_GAP ? STATUS.TERLAMBAT : STATUS.SESUAI, actual: actual, target: target, gap: gap, refWeek: ref };
  }

  /** Data grafik per minggu 1..total => [{ minggu, target|null, actual|null }] */
  function buildSeries(entries, plans, totalWeeks) {
    var eMap = toMap(entries);
    var pMap = {};
    (plans || []).forEach(function (p) { pMap[Number(p.minggu)] = Number(p.target); });
    var total = totalWeeks || Math.max(sortedWeeks(eMap).pop() || 0, Object.keys(pMap).length);
    var out = [];
    for (var w = 1; w <= total; w++) {
      out.push({ minggu: w, target: pMap[w] !== undefined ? pMap[w] : null, actual: eMap[w] ? eMap[w].progres : null });
    }
    return out;
  }

  /** Ringkasan dashboard dari daftar hasil computeStatus => { total, avg, late, done } */
  function summarize(items) {
    var total = items.length;
    var sum = items.reduce(function (s, i) { return s + (Number(i.actual) || 0); }, 0);
    return {
      total: total,
      avg: total ? Math.round(sum / total) : 0,
      late: items.filter(function (i) { return i.status === STATUS.TERLAMBAT; }).length,
      done: items.filter(function (i) { return i.status === STATUS.SELESAI; }).length,
    };
  }

  return {
    LEAP_WARN: LEAP_WARN,
    LATE_GAP: LATE_GAP,
    STATUS: STATUS,
    getMinAllowed: getMinAllowed,
    getMaxAllowed: getMaxAllowed,
    canFillWeek: canFillWeek,
    getNextWeek: getNextWeek,
    getConstraints: getConstraints,
    validateProgress: validateProgress,
    validatePlan: validatePlan,
    generateLinearPlan: generateLinearPlan,
    computeStatus: computeStatus,
    buildSeries: buildSeries,
    summarize: summarize,
  };
});
