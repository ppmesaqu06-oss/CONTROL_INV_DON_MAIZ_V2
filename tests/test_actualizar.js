// Botón «Actualizar app»: no borra datos, no toca cachés ajenas y sin señal no cambia nada.
const fs = require("fs"), path = require("path");
const { check, fin, hasta, espera, abrir } = require("./_comun");

const BASE = "https://local.test/app/";
const OTRA = "https://local.test/otra-app/";
const PROPIA = "recinv-alpina-donmaiz:/app/:";
const AJENAS = ["recinv-alpina-donmaiz:/otra-app/:v1", "donmaiz-compartidos:/otra-app/", "cualquier-otra-cosa"];
const version = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8").match(/const VERSION = '(v[\d.]+)'/)[1];

function mundo({ red = true, nuevaVersion = false, instalacionFalla = false } = {}) {
  const almacen = new Map(), pedidos = [];
  const poner = (c, urls) => almacen.set(c, new Map(urls.map((u) => [u, "viejo"])));
  poner(PROPIA + "v1", [BASE + "index.html"]);
  poner(PROPIA + version, [BASE, BASE + "index.html", BASE + "manifest.json"]);
  poner("recinv-alpina-donmaiz-v4", [BASE + "index.html"]);       // formato anterior, de esta app
  poner("recinv-alpina-donmaiz-v3", [OTRA + "index.html"]);       // formato anterior, de otra ruta
  AJENAS.forEach((c) => poner(c, [OTRA + "index.html"]));
  const url = (r) => new URL(typeof r === "string" ? r : r.url, BASE).href;
  const caches = {
    keys: async () => [...almacen.keys()],
    delete: async (c) => almacen.delete(c),
    open: async (c) => {
      if (!almacen.has(c)) almacen.set(c, new Map());
      const m = almacen.get(c);
      return { keys: async () => [...m.keys()].map((u) => ({ url: u })), put: async (r, v) => { m.set(url(r), v); }, match: async () => undefined };
    }
  };
  let actualizado = false;
  const registro = {
    installing: null, waiting: null,
    update: async () => {
      actualizado = true;
      if (!nuevaVersion) return;
      const oyentes = [];
      const sw = { state: "installing", addEventListener: (t, f) => oyentes.push(f) };
      registro.installing = sw;
      setTimeout(() => { sw.state = instalacionFalla ? "redundant" : "activated"; oyentes.forEach((f) => f()); }, 30);
    }
  };
  const sw = { controller: {}, addEventListener() {}, register: async () => registro, getRegistration: async () => registro };
  const estado = { recargas: 0 };
  const r = abrir({ antes: (w) => {
    w.localStorage.setItem("inv_seg_excel_v7", "[]");
    w.localStorage.setItem("donmaiz_sep_marcas", '{"x":1}');
    Object.defineProperty(w, "caches", { value: caches, configurable: true });
    Object.defineProperty(w.navigator, "serviceWorker", { value: sw, configurable: true });
    Object.defineProperty(w.navigator, "onLine", { get: () => red !== false, configurable: true });
    Object.defineProperty(w, "indexedDB", { value: { deleteDatabase: () => { throw new Error("no se debe borrar IndexedDB"); } }, configurable: true });
    w.fetch = async (u, op) => {
      pedidos.push({ u: url(u), cache: op && op.cache });
      if (red !== true) throw new Error("sin red");
      return { ok: true, status: 200, clone() { return this; }, nuevo: true };
    };
  } });
  r.w.appRecargar = () => { estado.recargas++; };
  const foto = () => JSON.stringify([...almacen].map(([k, v]) => [k, [...v.keys()]]));
  return Object.assign(r, { almacen, pedidos, estado, foto, fueActualizado: () => actualizado, $: (id) => r.d.getElementById(id) });
}
const pulsar = (m) => m.$("btnActualizarApp").dispatchEvent(new m.w.MouseEvent("click", { bubbles: true }));
const datos = (m) => JSON.stringify({ ...m.w.localStorage });

(async () => {
  let m = mundo();
  await espera(100);
  console.log("Pantalla principal");
  check("botón visible fuera de Separación", !!m.$("btnActualizarApp") && /Actualizar app/.test(m.$("btnActualizarApp").textContent) && m.$("btnActualizarApp").closest(".brand-card") !== null);
  if (!m.$("btnActualizarApp")) return fin();
  check("versión al lado, igual a la de sw.js", m.$("appVersion").textContent.trim() === version, m.$("appVersion").textContent + " vs " + version);
  check("la versión supera la publicada (v3.5)", parseFloat(version.slice(1)) > 3.5, version);

  console.log("Con señal, sin versión nueva");
  let antes = datos(m);
  pulsar(m);
  check("recarga", await hasta(() => m.estado.recargas === 1), m.$("appActualizarMsg").textContent);
  check("pide la actualización del service worker", m.fueActualizado());
  check("descarga sin caché", m.pedidos.length > 0 && m.pedidos.every((p) => p.cache === "no-store"), JSON.stringify(m.pedidos));
  check("la caché vigente queda completa y renovada", [...m.almacen.get(PROPIA + version).values()].every((v) => v.nuevo) && m.almacen.get(PROPIA + version).size === 3);
  check("borra sus cachés viejas", !m.almacen.has(PROPIA + "v1") && !m.almacen.has("recinv-alpina-donmaiz-v4"));
  check("no toca las de otras rutas", AJENAS.every((c) => m.almacen.has(c)) && m.almacen.has("recinv-alpina-donmaiz-v3"));
  check("localStorage intacto", datos(m) === antes);

  console.log("Sin señal");
  for (const [nombre, red] of [["sin conexión", false], ["con señal aparente pero sin internet", "rota"]]) {
    m = mundo({ red });
    await espera(100);
    antes = datos(m);
    const caches = m.foto();
    pulsar(m);
    check(nombre + ": avisa", await hasta(() => /Sin señal/.test(m.$("appActualizarMsg").textContent)), m.$("appActualizarMsg").textContent);
    check(nombre + ": no borra nada ni recarga", m.foto() === caches && datos(m) === antes && m.estado.recargas === 0);
  }

  console.log("Con versión nueva");
  m = mundo({ nuevaVersion: true });
  await espera(100);
  pulsar(m);
  check("espera a que se active y recarga", await hasta(() => m.estado.recargas === 1), m.$("appActualizarMsg").textContent);
  m = mundo({ nuevaVersion: true, instalacionFalla: true });
  await espera(100);
  const caches = m.foto();
  pulsar(m);
  check("si la instalación falla, avisa y conserva la versión actual", await hasta(() => /No se pudo actualizar/.test(m.$("appActualizarMsg").textContent)) && m.foto() === caches && m.estado.recargas === 0, m.$("appActualizarMsg").textContent);
  check("el botón vuelve a quedar disponible", !m.$("btnActualizarApp").disabled);
  fin();
})().catch((e) => { console.log(e); process.exit(1); });
