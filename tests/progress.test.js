// Jalankan: node tests/progress.test.js
const assert = require("assert");
const P = require("../assets/js/progress.js");

let pass = 0;
function t(name, fn) { fn(); pass++; console.log("  ok  " + name); }
const E = (...v) => v.map((p, i) => ({ minggu: i + 1, progres: p, catatan: "" }));
const codes = (r) => r.errors.map((e) => e.code);

t("minggu 1: batas 0..100", () => {
  assert.strictEqual(P.getMinAllowed(1, []), 0);
  assert.strictEqual(P.getMaxAllowed(1, []), 100);
});
t("30% -> 20% DITOLAK", () => {
  const r = P.validateProgress({ week: 2, value: 20, entries: E(30), note: "x" });
  assert.ok(!r.ok); assert.ok(codes(r).includes("BELOW_MIN"));
});
t("30% -> 30% tanpa catatan DITOLAK; dengan catatan OK", () => {
  assert.ok(codes(P.validateProgress({ week: 2, value: 30, entries: E(30) })).includes("NOTE_REQUIRED"));
  assert.ok(P.validateProgress({ week: 2, value: 30, entries: E(30), note: "Hujan terus" }).ok);
});
t("minggu dilompati DITOLAK (isi minggu 3 saat minggu 2 kosong)", () => {
  const r = P.validateProgress({ week: 3, value: 50, entries: E(30) });
  assert.ok(!r.ok); assert.ok(codes(r).includes("SKIP"));
});
t("setelah 100% minggu berikutnya terkunci + status Selesai", () => {
  assert.ok(codes(P.validateProgress({ week: 3, value: 100, entries: E(60, 100), note: "x" })).includes("LOCKED"));
  assert.strictEqual(P.computeStatus({ entries: E(60, 100), plans: [] }).status, "Selesai");
});
t("lonjakan > 40 poin = peringatan (bukan blokir); konfirmasi meloloskan", () => {
  const r = P.validateProgress({ week: 2, value: 80, entries: E(30) });
  assert.ok(r.ok); assert.ok(r.needsConfirm);
  assert.ok(!P.validateProgress({ week: 2, value: 80, entries: E(30), confirmedLeap: true }).needsConfirm);
});
t("lonjakan tepat 40 poin tidak memicu peringatan", () => {
  assert.ok(!P.validateProgress({ week: 2, value: 70, entries: E(30) }).needsConfirm);
});
t("edit minggu lama: harus di antara minggu sebelum & sesudah", () => {
  const en = E(20, 50, 80);
  assert.ok(P.validateProgress({ week: 2, value: 60, entries: en }).ok);
  assert.ok(codes(P.validateProgress({ week: 2, value: 85, entries: en })).includes("ABOVE_MAX"));
  assert.ok(codes(P.validateProgress({ week: 2, value: 10, entries: en })).includes("BELOW_MIN"));
  assert.strictEqual(P.getMinAllowed(2, en), 20);
  assert.strictEqual(P.getMaxAllowed(2, en), 80);
});
t("nilai di luar 0..100 / bukan bilangan bulat ditolak", () => {
  assert.ok(codes(P.validateProgress({ week: 1, value: 101, entries: [] })).includes("VALUE_INVALID"));
  assert.ok(codes(P.validateProgress({ week: 1, value: -1, entries: [] })).includes("VALUE_INVALID"));
  assert.ok(codes(P.validateProgress({ week: 1, value: 10.5, entries: [] })).includes("VALUE_INVALID"));
});
t("minggu melebihi rencana ditolak", () => {
  assert.ok(codes(P.validateProgress({ week: 5, value: 90, entries: E(10, 20, 30, 40), totalWeeks: 4 })).includes("WEEK_OVER"));
});
t("status: Belum Mulai / Sesuai Target / Terlambat", () => {
  const plans = P.generateLinearPlan(4); // 25, 50, 75, 100
  assert.strictEqual(P.computeStatus({ entries: [], plans }).status, "Belum Mulai");
  assert.strictEqual(P.computeStatus({ entries: E(25, 50), plans }).status, "Sesuai Target");
  assert.strictEqual(P.computeStatus({ entries: E(25, 41), plans }).status, "Sesuai Target"); // selisih 9
  assert.strictEqual(P.computeStatus({ entries: E(25, 40), plans }).status, "Terlambat");      // selisih 10
});
t("rencana linear & validasi rencana", () => {
  assert.deepStrictEqual(P.generateLinearPlan(4).map((p) => p.target), [25, 50, 75, 100]);
  assert.ok(P.validatePlan(P.generateLinearPlan(6)).ok);
  assert.ok(!P.validatePlan([{ minggu: 1, target: 50 }, { minggu: 2, target: 40 }]).ok);
});
t("ringkasan dashboard", () => {
  const s = P.summarize([{ actual: 100, status: "Selesai" }, { actual: 20, status: "Terlambat" }, { actual: 60, status: "Sesuai Target" }]);
  assert.deepStrictEqual(s, { total: 3, avg: 60, late: 1, done: 1 });
});

console.log("\n" + pass + " tes lulus.");
