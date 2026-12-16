// Utilidades de prueba. jsdom: defina NODE_PATH hacia un node_modules que lo tenga.
const { JSDOM, VirtualConsole } = require("jsdom");
const fs = require("fs"), path = require("path");

let fallos = 0, total = 0;
function check(t, c, x) {
  total++;
  console.log((c ? "  OK    " : "  FALLA ") + t + (c || x === undefined ? "" : "  -> " + x));
  if (!c) fallos++;
}
function fin() {
  console.log("\n" + (total - fallos) + "/" + total + " verificaciones correctas");
  process.exit(fallos ? 1 : 0);
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function hasta(cond, ms = 8000) {
  const t = Date.now();
  while (Date.now() - t < ms) { if (cond()) return true; await espera(20); }
  return false;
}
function abrir(opciones = {}) {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const errores = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => { if (!/Not implemented/.test(e.message)) errores.push(e.message); });
  const dom = new JSDOM(html, {
    runScripts: "dangerously", pretendToBeVisual: true, url: "https://local.test/app/", virtualConsole: vc,
    beforeParse(w) {
      w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
      w.alert = () => {}; w.confirm = () => true; w.scrollTo = () => {};
      w.matchMedia = () => ({ matches: false, addEventListener() {} });
      if (opciones.antes) opciones.antes(w);
    }
  });
  return { w: dom.window, d: dom.window.document, errores };
}
module.exports = { check, fin, espera, hasta, abrir };
