// EAN13 en «Administrar Catálogo» y su reconocimiento al escanear. Datos ficticios.
const { check, fin, espera, abrir } = require("./_comun");

const BUENO = "7700000000019", OTRO = "7700000000026", MALO = "7700000000013";

function app(almacen) {
  const alertas = [], confirmaciones = [];
  const resp = { si: true };
  const r = abrir({ antes: (w) => {
    Object.entries(almacen).forEach(([k, v]) => w.localStorage.setItem(k, v));
    w.alert = (t) => alertas.push(String(t));
    w.confirm = (t) => { confirmaciones.push(String(t)); return resp.si; };
    Object.defineProperty(w, "isSecureContext", { value: true, configurable: true });
    Object.defineProperty(w.navigator, "mediaDevices", { value: { getUserMedia: () => new Promise(() => {}) }, configurable: true });
  } });
  const { w, d } = r;
  const $ = (id) => d.getElementById(id);
  const poner = (id, v, ev = "input") => { $(id).value = v; $(id).dispatchEvent(new w.Event(ev, { bubbles: true })); };
  const guardar = (ref, desc, ean) => { poner("newRef", ref); $("newRef").dispatchEvent(new w.Event("change")); if (desc !== null) poner("newDesc", desc); poner("newEan", ean); w.addReference(); };
  const escanear = (c) => { w.abrirScanner(); w.manejarCodigoEscaneado(c); const t = $("search").value; w.cerrarScanner(); $("search").value = ""; return t; };
  return Object.assign(r, {
    $, poner, guardar, escanear, alertas, confirmaciones, resp,
    foto: () => Object.fromEntries(Object.keys(w.localStorage).map((k) => [k, w.localStorage.getItem(k)])),
    eans: () => JSON.parse(w.localStorage.getItem("donmaiz_eans_v1") || "{}")
  });
}

(async () => {
  let a = app({ inv_centro_v1: "4803" });
  await espera(100);
  console.log("Crear y validar");
  check("campo EAN13 y botón de escaneo", !!a.$("newEan") && !!a.$("btnEanScan"));
  a.guardar("999001", "PRODUCTO FICTICIO UNO", BUENO);
  check("guarda SKU con EAN", a.eans()[BUENO] === "999001");
  check("el escaneo lo reconoce", a.escanear(BUENO).startsWith("999001 - "));
  a.guardar("999002", "PRODUCTO FICTICIO DOS", BUENO);
  check("no permite un EAN en dos SKU", a.eans()[BUENO] === "999001" && /999001/.test(a.alertas.at(-1)) && !/999002/.test(a.foto().donmaiz_catalog_v7));
  a.guardar("999002", "PRODUCTO FICTICIO DOS", "7702417000460");
  check("tampoco con un EAN de fábrica", !a.eans()["7702417000460"] && /\b46\b/.test(a.alertas.at(-1)));
  a.guardar("999002", "PRODUCTO FICTICIO DOS", MALO);
  check("dígito de control errado se rechaza (catálogo sin EAN no estándar)", !a.eans()[MALO] && /EAN13/.test(a.alertas.at(-1)));
  a.guardar("999002", "PRODUCTO FICTICIO DOS", "12345");
  check("menos de 13 dígitos se rechaza", !a.eans()["12345"]);
  a = app(Object.assign(a.foto(), { donmaiz_eans_v1: JSON.stringify({ [BUENO]: "999001", "55555": "1" }) }));
  await espera(100);
  a.resp.si = false;
  a.guardar("999002", "PRODUCTO FICTICIO DOS", MALO);
  check("con EAN no estándar en catálogo advierte; cancelar no guarda", !a.eans()[MALO] && a.confirmaciones.length === 1);
  a.resp.si = true;
  a.guardar("999002", "PRODUCTO FICTICIO DOS", MALO);
  check("al confirmar sí guarda", a.eans()[MALO] === "999002");

  console.log("Agregar o cambiar EAN de un SKU existente");
  a.poner("newRef", "46", "change");
  check("precarga descripción y EAN actual", a.$("newDesc").value !== "" && a.$("newEan").value === "7702417000460");
  a.poner("newRef", "999001", "change");
  check("al cambiar de referencia actualiza la precarga", a.$("newDesc").value === "PRODUCTO FICTICIO UNO" && a.$("newEan").value === BUENO);
  a.poner("newRef", "", "change");
  a.guardar("46", null, OTRO);
  check("agrega EAN sin reescribir la descripción", a.eans()[OTRO] === "46" && /46 - /.test(a.escanear(OTRO)));
  check("el EAN de fábrica sigue funcionando", /^46 - /.test(a.escanear("7702417000460")));
  a.guardar("999001", null, "");
  check("EAN vacío no borra el existente", a.eans()[BUENO] === "999001");

  console.log("Persistencia y otras operaciones");
  a = app(a.foto());
  await espera(100);
  check("se conserva al recargar", a.escanear(BUENO).startsWith("999001 - ") && /^46 - /.test(a.escanear(OTRO)));
  for (const m of ["ciclico", "recibo", "averias", "cortafecha", "rechazo"]) {
    a.$("operation_mode").value = m; a.w.toggleMode();
    await espera(2600);
    check("escaneo en " + m, a.escanear(BUENO).startsWith("999001 - "));
    if (m === "recibo") break;
  }
  a.poner("search", BUENO);
  check("digitar el EAN en el buscador", /999001/.test(a.$("suggestions").textContent));

  console.log("Cámara en el catálogo");
  a.$("search").value = "";
  a.w.escanearEan();
  a.w.manejarCodigoEscaneado(OTRO);
  check("el escaneo llena el campo EAN", a.$("newEan").value === OTRO && a.$("search").value === "");
  await espera(2600);
  check("el siguiente escaneo vuelve al producto", a.escanear(BUENO).startsWith("999001 - "));
  check("sin errores", a.errores.length === 0, a.errores.join(" | "));
  fin();
})().catch((e) => { console.log(e); process.exit(1); });
