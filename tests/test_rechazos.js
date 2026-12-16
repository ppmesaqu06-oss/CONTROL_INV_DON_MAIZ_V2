// Recibo de Rechazos en Cliente. Datos ficticios.
const { check, fin, espera, abrir } = require("./_comun");

const PREVIO = JSON.stringify([{ REFERENCIA: "46", "DESCRIPCIÓN": "46 PRODUCTO", EMBALAJE: 10, CUBETAS: 1, UNIDADES: 0, FISICO: 10, FECHA_VENCIMIENTO: "01/01/27", TIMESTAMP: 1, MODO: "ciclico" }]);

function app(almacen) {
  const alertas = [];
  const r = abrir({ antes: (w) => {
    Object.entries(almacen).forEach(([k, v]) => w.localStorage.setItem(k, v));
    w.alert = (t) => alertas.push(String(t));
  } });
  const { w, d } = r;
  const $ = (id) => d.getElementById(id);
  const escribir = (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event("input", { bubbles: true })); };
  const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  return Object.assign(r, {
    $, alertas, escribir, click,
    modo: (v) => { $("operation_mode").value = v; w.toggleMode(); },
    boton: (t) => [...$("conceptoBotones").querySelectorAll("button.concepto-btn")].find((b) => b.textContent === t),
    conceptos: () => [...$("conceptoBotones").querySelectorAll("button.concepto-btn")].map((b) => b.textContent),
    producto: (ref, cub, uni, venc) => {
      escribir("search", ref);
      click($("suggestions").firstElementChild);
      escribir("emb", "10"); escribir("cub", cub); escribir("uni", uni); escribir("vencimiento", venc);
      w.calcFis();
    },
    registros: () => JSON.parse(w.localStorage.getItem("inv_seg_excel_v7") || "[]"),
    rechazos: () => JSON.parse(w.localStorage.getItem("inv_seg_excel_v7") || "[]").filter((x) => x.MODO === "rechazo"),
    foto: () => Object.fromEntries(Object.keys(w.localStorage).map((k) => [k, w.localStorage.getItem(k)]))
  });
}
const celdas = (wb) => { const f = []; wb.worksheets[0].eachRow((r) => f.push(r.values.slice(1).map((v) => (v == null ? "" : String(v))).join("|"))); return f.join("\n"); };

(async () => {
  let a = app({ inv_centro_v1: "4803", inv_seg_excel_v7: PREVIO });
  await espera(100);

  console.log("Operación");
  check("opción en «Seleccione la Operación»", [...a.$("operation_mode").options].some((o) => o.value === "rechazo" && o.textContent === "Recibo de Rechazos en Cliente"));
  a.modo("rechazo");
  check("muestra datos y concepto", a.$("rechazo_fields").style.display !== "none" && a.$("rechazo_captura").style.display !== "none");
  check("título propio", /Rechazos en Cliente/.test(a.$("main_title").innerText));
  check("oculta pesos", a.$("pesoSection").style.display === "none");
  check("conceptos fijos como botones", ["Buen estado", "Fecha corta", "Mal estado", "No pedido"].every((c) => a.boton(c)));
  check("los fijos no se pueden eliminar", a.$("conceptoBotones").querySelectorAll(".concepto-del").length === 0);

  console.log("Validaciones");
  a.producto("46", "2", "3", "101027");
  a.w.save();
  check("exige cliente", a.rechazos().length === 0 && /cliente/i.test(a.alertas.at(-1)));
  a.escribir("rz_cliente", "Tienda Ficticia <b>");
  a.w.save();
  check("exige responsable", a.rechazos().length === 0 && /responsable/i.test(a.alertas.at(-1)));
  a.escribir("rz_responsable", "Persona Prueba");
  a.w.save();
  check("exige concepto", a.rechazos().length === 0 && /concepto/i.test(a.alertas.at(-1)));

  console.log("Guardar");
  a.escribir("rz_documento", "FV-1");
  a.escribir("rz_placa", "abc123");
  a.click(a.boton("Mal estado"));
  check("botón marcado", a.boton("Mal estado").getAttribute("aria-pressed") === "true");
  a.escribir("rz_obs", "Empaque roto");
  a.w.save();
  const r = a.rechazos()[0] || {};
  check("registro completo", r.CLIENTE === "Tienda Ficticia <b>" && r.DOCUMENTO === "FV-1" && r.PLACA === "ABC123" && r.RESPONSABLE === "Persona Prueba" && r.CONCEPTO === "Mal estado" && r.OBSERVACION === "Empaque roto" && r.FISICO === 23 && r.FECHA_VENCIMIENTO === "10/10/27", JSON.stringify(r));
  check("conserva registros de otras operaciones", a.registros().some((x) => x.MODO === "ciclico" && x.TIMESTAMP === 1));
  check("concepto y observación se limpian", !a.$("conceptoBotones").querySelector('[aria-pressed="true"]') && a.$("rz_obs").value === "");
  check("datos del rechazo se mantienen", a.$("rz_cliente").value === "Tienda Ficticia <b>");

  console.log("Otro concepto");
  a.click(a.$("btnOtroConcepto"));
  a.escribir("rz_nuevo", "Vencido en ruta");
  a.click(a.$("btnCrearConcepto"));
  check("se crea y queda seleccionado", a.boton("Vencido en ruta") && a.boton("Vencido en ruta").getAttribute("aria-pressed") === "true");
  a.escribir("rz_nuevo", "mal ESTADO"); a.click(a.$("btnCrearConcepto"));
  check("no duplica", a.conceptos().length === 5, a.conceptos().join(","));
  a.click(a.boton("Vencido en ruta"));
  await espera(5);
  a.producto("46", "1", "0", "101027"); a.w.save();
  check("se usa en el registro", a.rechazos().some((x) => x.CONCEPTO === "Vencido en ruta"));

  console.log("Lista y totales");
  const tabla = () => a.d.querySelector("#table").textContent;
  check("resumen separa por concepto", /Mal estado/.test(tabla()) && /Vencido en ruta/.test(tabla()));
  check("cliente escapado en la lista", !a.d.querySelector("#table b") && /Tienda Ficticia <b>/.test(tabla()));
  check("totales por concepto", /Mal estado.*23/.test(a.$("totalesConcepto").textContent) && /Vencido en ruta.*10/.test(a.$("totalesConcepto").textContent), a.$("totalesConcepto").textContent);
  a.w.setVista("detalle");
  check("detalle con editar y borrar", a.d.querySelectorAll("#table tbody button").length === 4 && /Empaque roto/.test(tabla()));
  a.modo("ciclico");
  check("en otra operación se oculta", a.$("rechazo_fields").style.display === "none" && a.$("rechazo_captura").style.display === "none" && a.$("totalesConcepto").textContent === "");
  a.modo("rechazo");

  console.log("Eliminar concepto propio");
  const antes = a.foto().inv_seg_excel_v7;
  const del = a.$("conceptoBotones").querySelector(".concepto-del");
  check("solo el propio tiene eliminar", a.$("conceptoBotones").querySelectorAll(".concepto-del").length === 1);
  a.click(del);
  check("se elimina sin tocar registros", !a.boton("Vencido en ruta") && a.foto().inv_seg_excel_v7 === antes);
  a.escribir("rz_nuevo", "Sobrante"); a.click(a.$("btnCrearConcepto"));

  console.log("Recargar");
  a = app(a.foto());
  await espera(100);
  a.modo("rechazo");
  check("conceptos propios persisten", !!a.boton("Sobrante") && !a.boton("Vencido en ruta"));
  check("datos del rechazo persisten", a.$("rz_cliente").value === "Tienda Ficticia <b>" && a.$("rz_placa").value === "ABC123" && a.$("rz_documento").value === "FV-1" && a.$("rz_responsable").value === "Persona Prueba");

  console.log("Editar y borrar");
  a.w.setVista("detalle");
  const malo = a.rechazos().find((x) => x.CONCEPTO === "Mal estado");
  a.escribir("rz_cliente", "Otro");
  a.w.editRecord(malo.TIMESTAMP);
  check("editar devuelve todo al formulario", a.$("rz_cliente").value === malo.CLIENTE && a.$("rz_obs").value === "Empaque roto" && a.boton("Mal estado").getAttribute("aria-pressed") === "true" && a.$("uni").value === "3");
  a.click(a.boton("Fecha corta")); a.w.save();
  check("guarda la corrección", a.rechazos().length === 2 && a.rechazos().some((x) => x.CONCEPTO === "Fecha corta"));
  const viejo = a.rechazos().find((x) => x.CONCEPTO === "Vencido en ruta");
  a.w.editRecord(viejo.TIMESTAMP);
  check("editar conserva un concepto ya eliminado", !!a.boton("Vencido en ruta") && a.boton("Vencido en ruta").getAttribute("aria-pressed") === "true");
  a.w.save();
  a.w.deleteRecord(a.rechazos().find((x) => x.CONCEPTO === "Fecha corta").TIMESTAMP);
  check("borrar registro", a.rechazos().length === 1);

  console.log("Excel y compartir");
  for (const vista of ["resumen", "detalle"]) {
    const wb = await a.w.construirLibro("rechazo", vista);
    const t = celdas(wb);
    check("Excel " + vista, wb.worksheets[0].name === "Rechazos" && /CONCEPTO/.test(t) && /Tienda Ficticia/.test(t) && /Vencido en ruta/.test(t) && /TOTALES POR CONCEPTO/.test(t), t);
    if (vista === "detalle") check("Excel con documento, placa y responsable", /FV-1/.test(t) && /ABC123/.test(t) && /Persona Prueba/.test(t));
  }
  let compartido = null;
  a.w.navigator.canShare = () => true;
  a.w.navigator.share = async (x) => { compartido = x.files[0].name; };
  await a.w.exportarExcel("share");
  check("comparte con nombre propio", /^DONMAIZ_RECHAZO_TIENDA-FICTICIA/.test(compartido || ""), compartido);
  a.w.borrarTodo();
  check("borrar todo solo afecta rechazos", a.rechazos().length === 0 && a.registros().length === 1);
  check("sin errores", a.errores.length === 0, a.errores.join(" | "));
  fin();
})().catch((e) => { console.log(e); process.exit(1); });
