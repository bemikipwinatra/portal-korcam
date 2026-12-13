// Tiruan layanan Google Apps Script di memori, untuk menjalankan apps-script/Code.gs di Node.
const fs = require("fs"), vm = require("vm"), crypto = require("crypto");

function createServer() {
  const sheets = {}, props = {}, cache = {};
  function mkSheet(name) {
    const s = { name, data: [[]], cols: 26 };
    const api = {
      get data() { return s.data; },
      getLastRow: () => s.data.filter((r) => r && r.some((c) => c !== "" && c !== undefined)).length,
      getMaxRows: () => 1000, getMaxColumns: () => 40, insertColumnsAfter: () => { },
      setFrozenRows: () => { }, getRange(r, c, nr = 1, nc = 1) {
        return {
          getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (s.data[r - 1 + i] || [])[c - 1 + j] ?? "")),
          setValues(v) { v.forEach((row, i) => row.forEach((val, j) => { (s.data[r - 1 + i] = s.data[r - 1 + i] || [])[c - 1 + j] = val; })); return this; },
          setNumberFormat() { return this; }, setFontWeight() { return this; }, setBackground() { return this; },
        };
      },
      appendRow(row) { s.data.push(row.slice()); }, deleteRow(n) { s.data.splice(n - 1, 1); },
    };
    return api;
  }
  const ss = {
    getId: () => "SS1", getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = mkSheet(n)),
    getSheets: () => Object.values(sheets), deleteSheet: () => { },
  };
  const sandbox = {
    __log: [],
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => (props[k] = v) }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put: (k, v) => (cache[k] = v), remove: (k) => delete cache[k] }) },
    LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { } }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: "sha256" }, Charset: { UTF_8: "utf8" },
      computeDigest: (a, s) => Array.from(crypto.createHash("sha256").update(s).digest()).map((b) => (b > 127 ? b - 256 : b)),
      base64Decode: (s) => Array.from(Buffer.from(s, "base64")), base64Encode: (b) => Buffer.from(b).toString("base64"),
      newBlob: (b, m, n) => ({ b, m, n }),
    },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (t) => ({ getContent: () => t, setMimeType() { return this; } }) },
    DriveApp: {
      createFolder: () => ({ getId: () => "FOLDER" }),
      Access: { ANYONE_WITH_LINK: 1 }, Permission: { VIEW: 1 },
    },
    Logger: { log(x) { sandbox.__log.push(String(x)); } },
  };
  sandbox.ContentService.createTextOutput = (t) => ({ _t: t, setMimeType() { return this; }, getContent() { return this._t; } });
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(__dirname + "/../apps-script/Code.gs", "utf8") + "\nthis.__api={doPost,doGet,setupAwal,tambahUser_,buatSemuaAkunAwal};", sandbox);
  const api = sandbox.__api;
  return {
    sheets, logs: sandbox.__log, buatSemua: () => api.buatSemuaAkunAwal(), setup: () => api.setupAwal(), addUser: (...a) => api.tambahUser_(...a),
    call(body) { return JSON.parse(api.doPost({ postData: { contents: JSON.stringify(body) } }).getContent()); },
    get(params) { return JSON.parse(api.doGet({ parameter: params }).getContent()); },
  };
}
module.exports = { createServer };
