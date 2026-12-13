// Memastikan validasi di Code.gs (PG) identik dengan assets/js/progress.js.
// Jalankan: node tests/server-parity.test.js
const fs = require("fs");
const vm = require("vm");
const assert = require("assert");
const P = require("../assets/js/progress.js");

const src = fs.readFileSync(__dirname + "/../apps-script/Code.gs", "utf8");
const ctx = { console, Utilities: {}, SpreadsheetApp: {}, PropertiesService: {}, CacheService: {}, LockService: {}, ContentService: {}, DriveApp: {}, Logger: {} };
vm.createContext(ctx);
vm.runInContext(src + "\nthis.PG = PG;", ctx);
const PG = ctx.PG;

let seed = 7;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
let checked = 0;
for (let i = 0; i < 4000; i++) {
  const len = rnd(5);
  const entries = [];
  for (let w = 1; w <= len; w++) {
    if (rnd(8) === 0) continue; // bolong sengaja
    entries.push({ minggu: w, progres: rnd(101), catatan: rnd(2) ? "ada" : "" });
  }
  const input = { week: 1 + rnd(7), value: rnd(120) - 5, note: rnd(2) ? "kendala" : "", entries, totalWeeks: rnd(2) ? 6 : 0, confirmedLeap: rnd(2) === 1 };
  const a = P.validateProgress(input), b = PG.validateProgress(input);
  assert.strictEqual(JSON.stringify(b.errors.map(e => e.code)), JSON.stringify(a.errors.map(e => e.code)), JSON.stringify(input));
  assert.strictEqual(JSON.stringify(b.warnings.map(e => e.code)), JSON.stringify(a.warnings.map(e => e.code)), JSON.stringify(input));
  assert.strictEqual(b.needsConfirm, a.needsConfirm);
  checked++;
}
assert.strictEqual(JSON.stringify(PG.generateLinearPlan(7)), JSON.stringify(P.generateLinearPlan(7)));
assert.strictEqual(PG.validatePlan([{ minggu: 1, target: 50 }, { minggu: 2, target: 40 }]).ok, false);
console.log("Paritas server/front-end OK pada " + checked + " kasus acak.");
