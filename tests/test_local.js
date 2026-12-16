// Modo «en este celular» (sin servidor). Datos ficticios.
const { check, fin, hasta, espera, abrir } = require("./_comun");
const { entorno } = require("./_entorno_gs");

const ENC = ["Factura desde pedido", "Desc. sucursal despacho", "Item resumen", "Código barra principal", "Referencia", "Cant. factura", "Dependencia", "Ciudad"];
const EAN_A = "7700000000017", EAN_B = "7700000000024";
const F = (alm, ref, ean, cant, fac, ciu) => [fac, alm, "PRODUCTO FICTICIO", ean, ref, cant, "", ciu];
const FILAS = [ENC, F("TIENDA NORTE", "46", EAN_A, 6, "FV1", "CIUDAD X"), F("TIENDA NORTE", "12", EAN_B, 3, "FV1", "CIUDAD X"),
  F("TIENDA SUR", "46", EAN_A, 5, "FV2", "CIUDAD Y"), F("TIENDA ESTE", "46", EAN_A, 2, "FV3", "CIUDAD Y")];

async function xlsx(w, filas) {
  const wb = new w.ExcelJS.Workbook();
  const ws = wb.addWorksheet("GENERAL");
  filas.forEach((f) => ws.addRow(w.Array.from(f)));
  return new w.Uint8Array(await wb.xlsx.writeBuffer());
}
// Abre la app con el localStorage que se le pase: simula cerrar y volver a abrir.
function app(almacen, extra = {}) {
  const enviados = [], abiertos = [], red = [];
  const r = abrir({ antes: (w) => {
    Object.entries(almacen).forEach(([k, v]) => w.localStorage.setItem(k, v));
    w.fetch = async (u) => { red.push(u); throw new Error("no debe haber red"); };
    w.open = (u) => abiertos.push(decodeURIComponent(u));
    if (extra.antes) extra.antes(w);
  } });
  const { w, d } = r;
  const $ = (id) => d.getElementById(id);
  return Object.assign(r, {
    $, red, abiertos, enviados,
    click: (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true })),
    cambiar: (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event("change", { bubbles: true })); },
    texto: (id) => ($(id) ? $(id).textContent : "(no existe)"),
    escanear: (c) => { $("sepScan").value = c; $("sepScan").dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); },
    foto: () => Object.fromEntries(Object.keys(w.localStorage).map((k) => [k, w.localStorage.getItem(k)])),
    opcion: (re) => [...$("sepAlm").options].find((o) => re.test(o.textContent)).value
  });
}

(async () => {
  let a = app({});
  await espera(100);
  a.cambiar("operation_mode", "separacion"); a.w.toggleMode();
  await espera(50);

  console.log("Sin enlace no hay errores");
  check("aviso de modo en este celular", /Modo en este celular: los demás no ven su avance; repartan los almacenes/.test(a.texto("sepModo")) && a.$("sepModo").style.display !== "none");
  check("no pide configurar el enlace", !/Configure el enlace/.test(a.d.getElementById("sepView").textContent));
  check("el enlace queda en una sección plegada", a.$("sepUrl").closest("details") && !a.$("sepUrl").closest("details").open);

  console.log("Cargar");
  a.$("sepResp").value = "OPERARIO UNO"; a.$("sepResp").dispatchEvent(new a.w.Event("input", { bubbles: true }));
  const libro = await xlsx(a.w, FILAS);
  await a.w.sepDM.cargarArchivo(new a.w.File([libro], "Pedido.xlsx"));
  check("el botón dice USAR EN ESTE CELULAR", /USAR EN ESTE CELULAR/.test(a.texto("sepSubir")), a.texto("sepSubir"));
  a.click(a.$("sepSubir"));
  check("lista los almacenes", await hasta(() => a.d.querySelectorAll("#sepLista [data-sep-clave]").length === 3), a.texto("sepMsg"));
  check("total del pedido", a.texto("sepTotal") === "16", a.texto("sepTotal"));
  check("sin ninguna petición de red", a.red.length === 0);

  console.log("Separar y cerrar la app");
  a.cambiar("sepCiudad", "CIUDAD X");
  a.cambiar("sepAlm", a.opcion(/NORTE/));
  a.click(a.$("sepAbrir"));
  check("abre el almacén", await hasta(() => !!a.$("sepScan")), a.texto("sepMsg"));
  a.escanear(EAN_A); a.click(a.$("sepTodo"));
  check("descuenta", a.texto("sepPorSep") === "3", a.texto("sepPorSep"));
  a = app(a.foto());
  await hasta(() => a.d.body.classList.contains("sep-on") && a.texto("sepPorSep") === "3");
  check("al reabrir sigue el almacén y el avance", !!a.$("sepScan") && a.texto("sepPorSep") === "3" && a.texto("sepTotal") === "9", a.texto("sepPorSep") + "/" + a.texto("sepTotal"));
  a.click(a.$("sepManual"));
  a.$("sepManNombre").value = "SUPERVISOR"; a.$("sepManQ").value = "1"; a.click(a.$("sepDlgOk"));
  a.click(a.$("sepCerrarAlm"));
  a.d.querySelectorAll("#sepDlg [data-sep-motivo]").forEach((s) => { s.value = "Faltante físico"; });
  a.click(a.$("sepDlgOk"));
  check("cierra sin servidor", await hasta(() => /Separado por/.test(a.texto("sepDetalle"))), a.texto("sepMsg"));
  a.click(a.$("sepWA"));
  check("reporte por WhatsApp", /Faltantes: 2/.test(a.abiertos[0] || ""), a.abiertos[0]);
  a = app(a.foto());
  await hasta(() => /Separado por/.test(a.texto("sepDetalle")));
  a.click(a.$("sepVolver"));
  await hasta(() => a.d.querySelectorAll("#sepLista [data-sep-clave]").length > 0);
  check("se recuerda el filtro de ciudad", a.$("sepCiudad").value === "CIUDAD X", a.$("sepCiudad").value);
  a.cambiar("sepCiudad", "");
  check("cerrado sigue cerrado", a.texto("sepPorSep") === "7" && /Separado/.test(a.texto("sepLista")), a.texto("sepPorSep"));

  console.log("Mis almacenes");
  const deAlm = (re) => [...a.d.querySelectorAll("#sepLista [data-sep-clave]")].find((x) => re.test(x.textContent));
  a.click(deAlm(/SUR/).querySelector("[data-sep-acc=mio]"));
  a.$("sepSoloMios").checked = true; a.$("sepSoloMios").dispatchEvent(new a.w.Event("change", { bubbles: true }));
  check("solo los míos: lista y total", a.d.querySelectorAll("#sepLista [data-sep-clave]").length === 1 && a.texto("sepTotal") === "5", a.texto("sepTotal"));
  a.click(a.$("sepAvance"));
  check("avance por WhatsApp de lo visible", /0 de 1 almacenes/.test(a.abiertos[0] || ""), a.abiertos[0]);
  a = app(a.foto());
  await hasta(() => a.texto("sepTotal") === "5");
  check("la marca de «míos» sobrevive", a.$("sepSoloMios").checked && a.texto("sepTotal") === "5", a.texto("sepTotal"));
  a.$("sepSoloMios").checked = false; a.$("sepSoloMios").dispatchEvent(new a.w.Event("change", { bubbles: true }));

  console.log("Otro nombre puede continuar en el mismo celular");
  a.click(deAlm(/ESTE/).querySelector("[data-sep-acc=tomar]"));
  await hasta(() => !!a.$("sepScan"));
  a.click(a.$("sepVolver"));
  a.$("sepResp").value = "OPERARIO DOS"; a.$("sepResp").dispatchEvent(new a.w.Event("input", { bubbles: true }));
  await hasta(() => !!deAlm(/ESTE/));
  a.click(deAlm(/ESTE/).querySelector("[data-sep-acc=tomar]"));
  check("continúa sin bloqueo", await hasta(() => !!a.$("sepScan")), a.texto("sepMsg"));
  a.click(a.$("sepVolver"));

  console.log("Recargar el mismo Excel, exportar y quitar");
  await a.w.sepDM.cargarArchivo(new a.w.File([libro], "Pedido.xlsx"));
  a.click(a.$("sepSubir"));
  check("mismo Excel: conserva el avance", await hasta(() => /se conserva el avance/.test(a.texto("sepMsg"))) && a.texto("sepPorSep") === "7", a.texto("sepMsg") + " " + a.texto("sepPorSep"));
  const local = JSON.parse(a.w.localStorage.getItem("donmaiz_sep_local"));
  const ped = local.pedidos[0].id;
  const reg = local.porPedido[ped];
  const ex = new a.w.ExcelJS.Workbook();
  await ex.xlsx.load(await a.w.sepDM.libroRegistro(reg.lineas, reg.almacenes, "x"));
  check("exporta las líneas", ex.getWorksheet("Lineas").rowCount === reg.lineas.length + 1);

  // Las respuestas locales tienen la misma forma que las del .gs
  const gs = entorno();
  const p = await a.w.sepDM.parsear(a.w.Uint8Array.from(libro), "Pedido.xlsx") /* copia en el realm de esta ventana */;
  gs.post({ accion: "cargar", operario: "X", pedido: { id: p.id, nombre: p.nombre, almacenes: p.almacenes } });
  const remoto = gs.get({ action: "registro", pedido: p.id });
  const claves = (o) => Object.keys(o).sort().join(",");
  check("misma forma de almacén que el backend", claves(reg.almacenes[0]) === claves(remoto.almacenes[0]), claves(reg.almacenes[0]) + " | " + claves(remoto.almacenes[0]));
  check("misma forma de línea que el backend", claves(reg.lineas[0]) === claves(remoto.lineas[0]), claves(reg.lineas[0]) + " | " + claves(remoto.lineas[0]));

  await a.w.sepDM.cargarArchivo(new a.w.File([await xlsx(a.w, [...FILAS, F("TIENDA OESTE", "46", EAN_A, 1, "FV9", "CIUDAD X")])], "Nuevo.xlsx"));
  a.click(a.$("sepSubir"));
  check("facturas repetidas avisan", await hasta(() => !!a.$("sepForzar")), a.texto("sepMsg"));
  a.click(a.$("sepCancelar"));
  let pregunta = "";
  a.w.confirm = (m) => { pregunta = m; return false; };
  a.click(a.$("sepQuitar"));
  check("quitar pide confirmación y respeta el no", /Quitar/.test(pregunta) && JSON.parse(a.w.localStorage.getItem("donmaiz_sep_local")).pedidos.length === 1, pregunta);
  a.w.confirm = () => true;
  a.click(a.$("sepQuitar"));
  check("quita el pedido y sus marcas", await hasta(() => a.texto("sepTotal") === "0") && JSON.parse(a.w.localStorage.getItem("donmaiz_sep_local")).pedidos.length === 0 && !a.w.localStorage.getItem("donmaiz_sep_marcas").includes(ped), a.texto("sepTotal"));
  check("sin errores", a.errores.length === 0, a.errores.join(" | "));

  console.log("Sin espacio");
  const lleno = app({ donmaiz_sep_vista: "1", donmaiz_sep_resp: "OPERARIO UNO" }, { antes: (w) => {
    const orig = w.Storage.prototype.setItem;
    w.Storage.prototype.setItem = function (k, v) { if (k === "donmaiz_sep_local") throw new Error("QuotaExceededError"); return orig.call(this, k, v); };
  } });
  await espera(100);
  await lleno.w.sepDM.cargarArchivo(new lleno.w.File([await xlsx(lleno.w, FILAS)], "Pedido.xlsx"));
  lleno.click(lleno.$("sepSubir"));
  check("avisa que no hay espacio y no pierde el pedido leído", await hasta(() => /No hay espacio/.test(lleno.texto("sepMsg"))) && !!lleno.$("sepSubir"), lleno.texto("sepMsg"));

  console.log("Con enlace no cambia");
  const con = app({ donmaiz_sep_vista: "1", donmaiz_sep_url: "https://servidor.prueba/exec" });
  await espera(150);
  check("sin aviso de modo local ni opciones locales", con.$("sepModo").style.display === "none" && con.$("sepQuitar").style.display === "none" && con.$("sepSoloMiosBox").style.display === "none");
  check("consulta el servidor", con.red.length > 0);
  fin();
})().catch((e) => { console.log(e); process.exit(1); });
