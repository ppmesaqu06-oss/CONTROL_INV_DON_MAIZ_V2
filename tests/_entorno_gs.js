// Entorno mínimo de Apps Script (hojas y candado en memoria) que carga el .gs real.
const fs = require("fs"), path = require("path"), vm = require("vm");

function entorno() {
  const hojas = {};
  const candado = { libre: true };
  const hoja = () => {
    const f = [];
    let max = 1000;
    return {
      _f: f,
      getMaxRows: () => max,
      insertRowsAfter: (r, n) => { max += n; },
      getDataRange: () => ({ getValues: () => (f.length ? f.map((r) => r.slice()) : [[""]]) }),
      getLastRow: () => f.length,
      getRange: (r, c, nf = 1, nc = 1) => ({
        setValues: (vs) => {
          if (r + nf - 1 > max) throw new Error("filas fuera de la hoja");
          if (vs.length !== nf || vs.some((x) => x.length !== nc)) throw new Error("rango no coincide");
          vs.forEach((fila, i) => {
            while (f.length < r + i) f.push([]);
            fila.forEach((v, j) => { f[r - 1 + i][c - 1 + j] = v; });
          });
        }
      })
    };
  };
  const libro = { getSheetByName: (n) => hojas[n] || null, insertSheet: (n) => (hojas[n] = hoja()) };
  const sb = {
    SpreadsheetApp: { getActiveSpreadsheet: () => libro, flush() {} },
    LockService: { getScriptLock: () => ({ waitLock: () => { if (!candado.libre) throw new Error("timeout"); }, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (t) => ({ t, setMimeType() { return this; } }) }
  };
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "SEPARACION_APPS_SCRIPT.gs"), "utf8"), sb);
  const post = (o) => JSON.parse(sb.doPost({ postData: { contents: typeof o === "string" ? o : JSON.stringify(o) } }).t);
  const get = (p) => JSON.parse(sb.doGet({ parameter: p }).t);
  return { sb, hojas, candado, post, get };
}
module.exports = { entorno };
