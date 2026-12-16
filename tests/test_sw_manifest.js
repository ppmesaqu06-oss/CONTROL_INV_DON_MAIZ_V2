// sw.js y manifest.json: actualización segura y «Compartir» hacia la app.
const fs = require("fs"), path = require("path"), vm = require("vm");
let fallos = 0, n = 0;
const check = (t, c, x) => { n++; console.log((c ? "  OK    " : "  FALLA ") + t + (c || x === undefined ? "" : "  -> " + x)); if (!c) fallos++; };
const raiz = path.join(__dirname, "..");
const m = JSON.parse(fs.readFileSync(path.join(raiz, "manifest.json"), "utf8"));

check("id sin cambios", m.id === "recinv-alpina-donmaiz");
check("start_url sin cambios", m.start_url === "./index.html");
const s = m.share_target || {};
check("share_target relativo, POST multipart", s.action === "./compartir" && s.method === "POST" && s.enctype === "multipart/form-data");
check("acepta xlsx", !!s.params && s.params.files[0].accept.includes(".xlsx"));

const BASE = "https://local.test/app/";
const almacen = new Map();
const nombre = (r) => new URL(typeof r === "string" ? r : r.url, BASE).href;
const abrirCache = async (c) => {
  if (!almacen.has(c)) almacen.set(c, new Map());
  const m2 = almacen.get(c);
  return { put: async (r, v) => { m2.set(nombre(r), v); }, addAll: async (l) => { l.forEach((r) => m2.set(nombre(r), { recarga: r.cache })); },
    match: async (r) => m2.get(nombre(r)), delete: async (r) => m2.delete(nombre(r)) };
};
const oyentes = {};
class Req { constructor(u, o = {}) { this.url = new URL(u, BASE).href; this.cache = o.cache; this.method = o.method || "GET"; } }
class Res { constructor(b, o = {}) { this.body = b; this.headers = o.headers || {}; this.status = o.status || 200; } static redirect(u, st) { return { redireccion: u, status: st }; } }
const sb = {
  self: { addEventListener: (t, f) => { oyentes[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} }, registration: { scope: BASE } },
  caches: { open: abrirCache, keys: async () => [...almacen.keys()], delete: async (k) => almacen.delete(k), match: async () => undefined },
  Request: Req, Response: Res, URL, fetch: async () => { throw new Error("sin red"); }
};
vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(raiz, "sw.js"), "utf8"), sb);
const lanzar = async (tipo, ev) => { let p; oyentes[tipo](Object.assign({ waitUntil: (x) => { p = x; }, respondWith: (x) => { p = x; } }, ev)); return p; };

(async () => {
  almacen.set("recinv-alpina-donmaiz-v2", new Map());
  almacen.set("otra-app-del-mismo-dominio", new Map());
  almacen.set("donmaiz-compartidos", new Map());
  await lanzar("install", {});
  const nueva = [...almacen.keys()].find((k) => /^recinv-alpina-donmaiz-v([3-9]|\d\d)$/.test(k));
  check("versión de caché nueva", !!nueva);
  check("descarga sin la caché HTTP del navegador", nueva && [...almacen.get(nueva).values()].every((v) => v.recarga === "reload"));
  await lanzar("activate", {});
  check("borra solo sus cachés viejas", !almacen.has("recinv-alpina-donmaiz-v2") && almacen.has("otra-app-del-mismo-dominio") && almacen.has("donmaiz-compartidos"));
  const archivo = { name: "Pedido de prueba.xlsx" };
  const r = await lanzar("fetch", { request: { method: "POST", url: BASE + "compartir", formData: async () => ({ getAll: () => [archivo] }) } });
  check("compartir redirige a la app", r && r.status === 303 && /index\.html\?compartido=1/.test(r.redireccion), JSON.stringify(r));
  const guardado = [...almacen.get("donmaiz-compartidos").values()][0];
  check("compartir guarda el archivo y su nombre", !!guardado && guardado.body === archivo && decodeURIComponent(guardado.headers["X-Nombre"]) === archivo.name);
  console.log("\n" + (n - fallos) + "/" + n + " verificaciones correctas");
  process.exit(fallos ? 1 : 0);
})();
