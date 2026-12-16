// sw.js y manifest.json: actualización segura y «Compartir» hacia la app.
const fs = require("fs"), path = require("path"), vm = require("vm");
let fallos = 0, n = 0;
const check = (t, c, x) => { n++; console.log((c ? "  OK    " : "  FALLA ") + t + (c || x === undefined ? "" : "  -> " + x)); if (!c) fallos++; };
const raiz = path.join(__dirname, "..");
const m = JSON.parse(fs.readFileSync(path.join(raiz, "manifest.json"), "utf8"));

check("nombre nuevo", m.name === "DON MAÍZ OpsFlow" && m.short_name === "DON MAÍZ OpsFlow" && m.start_url === "./index.html");
check("id sin cambios", m.id === "recinv-alpina-donmaiz");
check("start_url sin cambios", m.start_url === "./index.html");
const s = m.share_target || {};
check("share_target relativo, POST multipart", s.action === "./compartir" && s.method === "POST" && s.enctype === "multipart/form-data");
check("acepta xlsx", !!s.params && s.params.files[0].accept.includes(".xlsx"));

const BASE = "https://local.test/app/";
const almacen = new Map();
const fallaRed = new Set();
const nombre = (r) => new URL(typeof r === "string" ? r : r.url, BASE).href;
const abrirCache = async (c) => {
  if (!almacen.has(c)) almacen.set(c, new Map());
  const m2 = almacen.get(c);
  return { put: async (r, v) => { m2.set(nombre(r), v); }, add: async (r) => { if (fallaRed.has(nombre(r))) throw new Error('sin red'); m2.set(nombre(r), { recarga: r.cache }); }, addAll: async (l) => { l.forEach((r) => m2.set(nombre(r), { recarga: r.cache })); },
    match: async (r) => m2.get(nombre(r)), delete: async (r) => m2.delete(nombre(r)),
    keys: async () => [...m2.keys()].map((u) => ({ url: u })) };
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
let directo = false;
const lanzar = async (tipo, ev) => { let p; oyentes[tipo](Object.assign({ waitUntil: (x) => { p = x; }, respondWith: (x) => { p = x; } }, ev)); return p; };

(async () => {
  const con = (c, u) => almacen.set(c, new Map([[u, {}]]));
  const OTRA = "https://local.test/otra-app/";
  con("recinv-alpina-donmaiz-v3.5", BASE + "index.html");
  con("recinv-alpina-donmaiz-v3", OTRA + "index.html");
  con("recinv-alpina-donmaiz:/app/:v4", BASE + "index.html");
  con("recinv-alpina-donmaiz:/otra-app/:v4", OTRA + "index.html");
  con("donmaiz-compartidos:/otra-app/", OTRA + "compartido");
  con("otra-app-del-mismo-dominio", OTRA);
  await lanzar("install", {});
  const nueva = [...almacen.keys()].find((k) => /^recinv-alpina-donmaiz:\/app\/:v([6-9]|\d\d)(\.\d+)?$/.test(k));
  check("versión de caché nueva", !!nueva);
  check("descarga sin la caché HTTP del navegador", nueva && [...almacen.get(nueva).values()].every((v) => v.recarga === "reload"));
  await lanzar("activate", {});
  check("borra solo sus cachés viejas", !almacen.has("recinv-alpina-donmaiz-v3.5") && !almacen.has("recinv-alpina-donmaiz:/app/:v4"));
  check("no borra las de otras rutas", ["recinv-alpina-donmaiz-v3", "recinv-alpina-donmaiz:/otra-app/:v4", "donmaiz-compartidos:/otra-app/", "otra-app-del-mismo-dominio"].every((c) => almacen.has(c)));
  const archivo = { name: "Pedido de prueba.xlsx" };
  const r = await lanzar("fetch", { request: { method: "POST", url: BASE + "compartir", formData: async () => ({ getAll: () => [archivo] }) } });
  check("compartir redirige a la app", r && r.status === 303 && /index\.html\?compartido=1/.test(r.redireccion), JSON.stringify(r));
  const guardado = [...almacen.get("donmaiz-compartidos:/app/").values()][0];
  check("compartir guarda el archivo y su nombre", !!guardado && guardado.body === archivo && decodeURIComponent(guardado.headers["X-Nombre"]) === archivo.name);
  oyentes.fetch({ request: { method: "GET", url: BASE + "index.html", cache: "no-store" }, respondWith: () => { directo = true; } });
  check("las consultas sin caché van directo a la red", directo === false);
  check("el código no depende del nombre del repositorio", !/CONTROL_INV|github/i.test(fs.readFileSync(path.join(raiz, "sw.js"), "utf8")));
  fallaRed.add(BASE + "index.html");
  almacen.delete(nueva);
  const error = await lanzar("install", {}).then(() => "", (e) => e.message);
  check("si no baja la página, no instala y no deja caché a medias", /No se pudo guardar/.test(error) && !almacen.has(nueva), error);
  console.log("\n" + (n - fallos) + "/" + n + " verificaciones correctas");
  process.exit(fallos ? 1 : 0);
})();
