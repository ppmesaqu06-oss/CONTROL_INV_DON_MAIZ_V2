// Vista «Separación» de punta a punta en jsdom, contra el .gs real en memoria. Datos ficticios.
const { check, fin, hasta, espera, abrir } = require("./_comun");
const { entorno } = require("./_entorno_gs");

const ENC = ["Factura desde pedido", " Desc. sucursal despacho ", "Item resumen", "Código barra principal", "Referencia", "Cant. factura ", "Dependencia", "Ciudad"];
const EAN_A = "7700000000017", EAN_B = "7700000000024", EAN_C = "7700000000031";
const F = (alm, ref, ean, cant, fac = "FV1", dep = "0101", ciu = "CIUDAD X", item = "PRODUCTO FICTICIO") => [fac, alm, item, ean, ref, cant, dep, ciu];
const FILAS = [ENC,
  F("TIENDA NORTE", "46", EAN_A, 6), F("Tienda Norte ", 46, Number(EAN_A), 4),
  F("TIENDA NORTE", "46 DESPACHAR DE LA FECHA  24-12-2026", EAN_A, 4, "FV2"),
  F("TIENDA NORTE", "12", EAN_B, 3), F("TIENDA NORTE", "99", EAN_C, 0),
  F("TIENDA <SUR>", "12", EAN_B, 5, "FV3", "", "CIUDAD Y", "<img src=x onerror=alert(1)>"),
  F("TIENDA SUR 2", "7", EAN_C, 2, "FV4", "0303", "CIUDAD Y"),
  ["", "", "", "", "", "", "", ""]];

async function xlsx(w, filas, hoja = "GENERAL") {
  const wb = new w.ExcelJS.Workbook();
  wb.addWorksheet("OTRA").addRow(["no es esta"]);
  const ws = wb.addWorksheet(hoja);
  filas.forEach((f) => ws.addRow(w.Array.from(f))); // arreglo del mismo "realm" que ExcelJS
  return new w.Uint8Array(await wb.xlsx.writeBuffer());
}

(async () => {
  const servidor = entorno();
  const red = { caida: false, pedidos: [] };
  const antes = (w) => {
    w.localStorage.setItem("inv_seg_excel_v7", JSON.stringify([{ REFERENCIA: "1", "DESCRIPCIÓN": "PREVIO", MODO: "ciclico", CUBETAS: 1, UNIDADES: 0, FISICO: 1, FECHA_VENCIMIENTO: "01/01/30", TIMESTAMP: 1 }]));
    w.fetch = async (url, op) => {
      red.pedidos.push(String(url));
      if (red.caida) throw new Error("sin red");
      const cuerpo = op && op.body ? servidor.post(op.body) : servidor.get(Object.fromEntries(new URL(url).searchParams));
      return { json: async () => cuerpo };
    };
  };
  const { w, d, errores } = abrir({ antes });
  const $ = (id) => d.getElementById(id);
  const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  const cambiar = (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event("change", { bubbles: true })); };
  const texto = (id) => ($(id) ? $(id).textContent : "(no existe)");
  await espera(100);

  console.log("La app anterior sigue igual");
  check("la app carga sin errores", errores.length === 0, errores.join(" | "));
  check("sin URL de servidor en el código", !/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}/.test(d.documentElement.innerHTML));
  cambiar("operation_mode", "ciclico"); w.toggleMode();
  check("el registro previo sigue en la tabla", /PREVIO/.test(d.querySelector("#table").textContent));
  check("existe la opción Separación", !!d.querySelector('#operation_mode option[value="separacion"]'));
  check("el manifiesto es el archivo (necesario para Compartir)", d.querySelector('link[rel="manifest"]').getAttribute("href") === "./manifest.json");
  check("el selector de archivo no restringe tipos", $("sepFile") && !$("sepFile").hasAttribute("accept"));
  cambiar("operation_mode", "separacion"); w.toggleMode();
  check("al elegir Separación se activa la vista", d.body.classList.contains("sep-on"));
  if (!w.sepDM) { check("existe el módulo de separación", false); return fin(); }

  console.log("Lectura del Excel");
  const p = await w.sepDM.parsear(await xlsx(w, FILAS), "Pedido.xlsx");
  check("3 almacenes", p.almacenes.length === 3, p.almacenes.length);
  check("24 unidades", p.unidades === 24, p.unidades);
  const norte = p.almacenes.find((a) => a.nombre === "TIENDA NORTE");
  check("agrupa por referencia + nota + EAN", norte.lineas.length === 3, JSON.stringify(norte.lineas));
  const conNota = norte.lineas.find((l) => l.nota);
  check("separa número y nota de la referencia", conNota.ref === "46" && conNota.nota === "DESPACHAR DE LA FECHA 24-12-2026");
  check("guarda el EAN", conNota.ean === EAN_A);
  check("suma filas iguales (EAN como texto o número)", norte.lineas.find((l) => !l.nota && l.ref === "46").pedida === 10);
  check("junta las facturas del almacén", norte.facturas.join(",") === "FV1,FV2");
  const malo = async (filas, hoja) => w.sepDM.parsear(await xlsx(w, filas, hoja), "x.xlsx").then(() => "", (e) => e.message);
  check("sin hoja GENERAL avisa", /GENERAL/.test(await malo(FILAS, "OTRA2")));
  check("sin columna EAN avisa", /Código barra principal/.test(await malo([ENC.map((h) => (h === "Código barra principal" ? "x" : h))])));
  check("cantidad no entera avisa", /Fila 2/.test(await malo([ENC, F("A", "1", EAN_A, 1.5)])));
  check("un .xls antiguo avisa", /antiguo/.test(await w.sepDM.parsear(new w.Uint8Array([0xd0, 0xcf, 1, 2]), "a.xls").then(() => "", (e) => e.message)));

  console.log("Cargar y abrir");
  $("sepResp").value = "OPERARIO UNO"; $("sepResp").dispatchEvent(new w.Event("input", { bubbles: true }));
  $("sepUrl").value = "http://inseguro"; click($("sepUrlGuardar"));
  check("rechaza enlace sin https", !w.localStorage.getItem("donmaiz_sep_url"));
  $("sepUrl").value = "https://servidor.prueba/exec"; click($("sepUrlGuardar"));
  check("guarda el enlace en localStorage", w.localStorage.getItem("donmaiz_sep_url") === "https://servidor.prueba/exec");
  await w.sepDM.cargarArchivo(new w.File([await xlsx(w, FILAS)], "Pedido.xlsx"));
  check("muestra resumen antes de subir", /3 almacenes/.test(texto("sepPreview")), texto("sepPreview"));
  check("alerta de almacén con más de una factura", /más de una factura/.test(texto("sepPreview")) && /TIENDA NORTE|0101/.test(texto("sepPreview")));
  click($("sepSubir"));
  check("el pedido queda cargado", await hasta(() => /TIENDA/.test(texto("sepLista"))), texto("sepMsg"));
  check("por separar / total", texto("sepPorSep") === "24" && texto("sepTotal") === "24", texto("sepPorSep") + "/" + texto("sepTotal"));
  check("resumen por referencia", /46/.test(texto("sepResumenRef")) && /14/.test(texto("sepResumenRef")));
  check("el HTML del Excel no se interpreta", !d.querySelector("#sepView img[src=x]"));
  cambiar("sepCiudad", "CIUDAD Y");
  check("filtro por ciudad limita almacenes", $("sepAlm").options.length === 3, $("sepAlm").options.length);
  check("filtro por ciudad limita el total", texto("sepTotal") === "7", texto("sepTotal"));
  cambiar("sepCiudad", "");
  const opNorte = [...$("sepAlm").options].find((o) => /0101/.test(o.textContent));
  cambiar("sepAlm", opNorte.value);
  click($("sepAbrir"));
  check("abre el almacén (lo toma)", await hasta(() => !!$("sepScan")), texto("sepMsg"));
  check("avisa las facturas al abrir", /FV1/.test(texto("sepDetalle")) && /FV2/.test(texto("sepDetalle")));

  console.log("Escaneo");
  const escanear = (c) => { $("sepScan").value = c; $("sepScan").dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); };
  escanear("7709999999999");
  check("EAN ajeno al almacén = error rojo", $("sepBanner").className.includes("mal") && /NO ES DE ESTE ALMACÉN/.test(texto("sepBanner")), texto("sepBanner"));
  escanear(EAN_A);
  const opciones = () => [...d.querySelectorAll("#sepSel [data-sep-elegir]")];
  check("EAN con varias líneas: hay que elegir", opciones().length === 2, texto("sepSel"));
  click(opciones().find((b) => /24-12-2026/.test(b.textContent)));
  check("muestra referencia, pendiente y la nota destacada", /46/.test(texto("sepSel")) && /24-12-2026/.test(d.querySelector("#sepSel .sep-nota").textContent) && !!$("sepTodo"));
  $("sepParcialQ").value = "9"; click($("sepParcial"));
  check("no acepta más de lo pendiente", $("sepBanner").className.includes("mal"));
  $("sepParcialQ").value = "1"; click($("sepParcial"));
  check("con almacén abierto el panel es el del almacén", texto("sepTotal") === "17", texto("sepTotal"));
  check("parcial: descuenta 1", texto("sepPorSep") === "16", texto("sepPorSep"));
  check("mensaje verde", $("sepBanner").className.includes("bien"), $("sepBanner").className);
  escanear(EAN_A);
  click(opciones().find((b) => !/24-12-2026/.test(b.textContent)));
  click($("sepTodo"));
  check("un toque separa todo lo pendiente", texto("sepPorSep") === "6", texto("sepPorSep"));
  escanear(EAN_B); click($("sepTodo"));
  escanear(EAN_B);
  check("EAN ya completo = error", $("sepBanner").className.includes("mal") && /COMPLETO/.test(texto("sepBanner")));
  check("las marcas quedan guardadas en el celular", /OPERARIO UNO/.test(w.localStorage.getItem("donmaiz_sep_marcas") || ""));

  console.log("Manual, faltante y cierre");
  click($("sepManual"));
  $("sepManNombre").value = ""; click($("sepDlgOk"));
  check("manual exige el nombre", !!$("sepManNombre"));
  $("sepManNombre").value = "SUPERVISOR"; $("sepManQ").value = "1"; click($("sepDlgOk"));
  check("manual descuenta", texto("sepPorSep") === "2", texto("sepPorSep"));
  click($("sepCerrarAlm"));
  check("cerrar con faltante pide motivo", !!d.querySelector("#sepDlg [data-sep-motivo]"), texto("sepDlg"));
  click($("sepDlgOk"));
  check("sin motivo no cierra", !!d.querySelector("#sepDlg [data-sep-motivo]"));
  red.caida = true;
  d.querySelectorAll("#sepDlg [data-sep-motivo]").forEach((s) => { s.value = "Faltante físico"; });
  click($("sepDlgOk"));
  check("sin señal avisa y conserva las marcas", await hasta(() => /No se pudo conectar/.test(texto("sepMsg"))) && /SUPERVISOR/.test(w.localStorage.getItem("donmaiz_sep_marcas")), texto("sepMsg"));
  red.caida = false;
  click($("sepCerrarAlm"));
  d.querySelectorAll("#sepDlg [data-sep-motivo]").forEach((s) => { s.value = "Faltante físico"; });
  click($("sepDlgOk"));
  check("confirma en el servidor", await hasta(() => /Separado por/.test(texto("sepDetalle"))), texto("sepMsg"));
  const reg = servidor.get({ action: "registro", pedido: p.id });
  const lins = reg.lineas.filter((l) => l.clave === norte.clave);
  check("servidor guarda motivo, manual y hora", lins.some((l) => l.motivo === "Faltante físico" && l.faltante === 2) && lins.some((l) => l.manual && l.por === "SUPERVISOR") && lins.filter((l) => l.separada > 0).every((l) => !!l.hora), JSON.stringify(lins));
  click($("sepVolver"));
  check("el almacén cerrado queda en cero", await hasta(() => texto("sepPorSep") === "0"), texto("sepPorSep"));
  cambiar("sepAlm", "");
  check("el total descuenta lo cerrado", texto("sepPorSep") === "7" && texto("sepTotal") === "24", texto("sepPorSep"));

  console.log("Reportes");
  const turno = (h) => ({ hora: new w.Date(2026, 11, 16, h, 30).toISOString() });
  const L = [turno(5), turno(7), turno(15), turno(23), { hora: "" }];
  check("turno 1 (06-14)", w.sepDM.lineasTurno(L, "2026-12-16", "1").length === 1);
  check("turno 3 cruza la medianoche", w.sepDM.lineasTurno(L, "2026-12-16", "3").length === 1 && w.sepDM.lineasTurno(L, "2026-12-15", "3").length === 1);
  const libro = await w.sepDM.libroRegistro(reg.lineas, reg.almacenes, "Registro");
  const wb = new w.ExcelJS.Workbook(); await wb.xlsx.load(libro);
  check("el Excel exportado trae líneas y resumen", !!wb.getWorksheet("Lineas") && !!wb.getWorksheet("Referencias") && wb.getWorksheet("Lineas").rowCount === reg.lineas.length + 1);

  console.log("Cámara y arrastrar");
  cambiar("sepAlm", [...$("sepAlm").options].find((o) => /SUR 2|0303/.test(o.textContent)).value);
  click($("sepAbrir"));
  await hasta(() => !!$("sepScan"));
  w.sepDM.escanear(EAN_C);
  check("la lectura de cámara llega a la separación", /PRODUCTO FICTICIO/.test(texto("sepSel")), texto("sepSel"));
  const soltar = new w.Event("drop", { bubbles: true, cancelable: true });
  soltar.dataTransfer = { files: [new w.File([await xlsx(w, FILAS)], "Otro.xlsx")] };
  click($("sepVolver"));
  d.body.dispatchEvent(soltar);
  check("arrastrar y soltar lee el archivo", soltar.defaultPrevented && await hasta(() => /Otro/.test(texto("sepPreview"))), texto("sepPreview"));
  cambiar("operation_mode", "ciclico"); w.toggleMode();
  check("al volver a inventario se oculta la vista", !d.body.classList.contains("sep-on") && /PREVIO/.test(d.querySelector("#table").textContent));
  check("sin errores durante la prueba", errores.length === 0, errores.join(" | "));
  fin();
})().catch((e) => { console.log(e); process.exit(1); });
