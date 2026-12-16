// Con cubetas y sin Uds/Cubeta la app pide el dato antes de guardar. Datos ficticios.
const { check, fin, espera, abrir } = require("./_comun");

const PREVIO = JSON.stringify([{ REFERENCIA: "6", "DESCRIPCIÓN": "6 PRODUCTO", EMBALAJE: 0, CUBETAS: 2, UNIDADES: 0, FISICO: 0, FECHA_VENCIMIENTO: "01/01/27", TIMESTAMP: 1, MODO: "ciclico" }]);
const CLAVE = "donmaiz_udscubeta_v1";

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
    elegir: (ref) => {
      escribir("search", ref);
      click([...$("suggestions").children].find((x) => x.querySelector("strong").textContent === ref));
    },
    linea: (cub, uni) => { escribir("cub", cub); escribir("uni", uni); escribir("vencimiento", "101027"); },
    guardar: () => click(d.querySelector('button[onclick="save()"]')),
    abierto: () => !!$("udsModal") && $("udsModal").classList.contains("show"),
    aceptar: (v) => { $("udsValor").value = v; click($("udsGuardar")); },
    registros: () => JSON.parse(w.localStorage.getItem("inv_seg_excel_v7") || "[]"),
    nuevos: () => JSON.parse(w.localStorage.getItem("inv_seg_excel_v7") || "[]").filter((x) => x.TIMESTAMP !== 1),
    foto: () => Object.fromEntries(Object.keys(w.localStorage).map((k) => [k, w.localStorage.getItem(k)]))
  });
}

(async () => {
  const base = { inv_centro_v1: "4803", inv_seg_excel_v7: PREVIO };
  let a = app(base);
  await espera(100);

  console.log("Cubetas sin Uds/Cubeta");
  a.elegir("6");
  check("la referencia 6 no trae Uds/Cubeta", a.$("emb").value === "");
  for (const vacio of ["", "0"]) {
    a.escribir("emb", vacio); a.linea("3", "2"); a.guardar();
    check("no guarda con «" + vacio + "»", a.nuevos().length === 0);
    check("pide el dato", a.abierto() && /unidades trae la cubeta de 6/.test(a.$("udsModal").textContent));
    if (a.abierto()) a.click(a.$("udsCancelar"));
  }
  check("Cancelar no guarda nada", !a.abierto() && a.nuevos().length === 0 && a.w.localStorage.getItem(CLAVE) === null);
  check("resalta y enfoca Uds/Cubeta", a.$("emb").classList.contains("campo-error") && a.d.activeElement === a.$("emb"));
  check("conserva lo digitado", a.$("cub").value === "3" && a.$("uni").value === "2");

  a.guardar();
  check("teclado numérico", a.$("udsValor") && a.$("udsValor").getAttribute("inputmode") === "numeric");
  for (const malo of ["", "0", "-4", "2.5"]) {
    a.aceptar(malo);
    check("no acepta «" + malo + "»", a.abierto() && a.nuevos().length === 0 && /Escriba las unidades por cubeta/.test(a.$("udsError").textContent));
  }
  a.aceptar("12");
  const r = a.nuevos()[0] || {};
  check("acepta, calcula y guarda", !a.abierto() && r.EMBALAJE === 12 && r.CUBETAS === 3 && r.UNIDADES === 2 && r.FISICO === 38, JSON.stringify(r));
  check("recuerda el valor", JSON.parse(a.w.localStorage.getItem(CLAVE) || "{}")["6"] === 12);
  check("no toca el registro previo", JSON.stringify(a.registros().find((x) => x.TIMESTAMP === 1)) === JSON.stringify(JSON.parse(PREVIO)[0]));

  console.log("A mano y precarga");
  const soloNueva = Object.assign({}, base, { [CLAVE]: a.foto()[CLAVE] });
  a = app(soloNueva); await espera(100);
  a.elegir("6");
  check("precarga lo recordado", a.$("emb").value === "12");
  a.escribir("emb", "20"); a.linea("2", "1"); a.guardar();
  check("digitado a mano suma bien", !a.abierto() && (a.nuevos()[0] || {}).FISICO === 41);
  check("actualiza lo recordado", JSON.parse(a.w.localStorage.getItem(CLAVE) || "{}")["6"] === 20);

  console.log("Sueltas solas");
  a = app(base); await espera(100);
  a.elegir("6"); a.linea("", "5"); a.guardar();
  check("se guardan sin preguntar", !a.abierto() && (a.nuevos()[0] || {}).FISICO === 5);

  console.log("Al salir del campo de cubetas");
  a = app(base); await espera(100);
  a.elegir("6");
  a.$("cub").focus(); a.escribir("cub", "4");
  check("no pregunta mientras escribe", !a.abierto());
  a.$("uni").focus();
  check("pregunta al salir", a.abierto());
  if (a.abierto()) a.aceptar("10");
  check("llena y calcula sin guardar", a.$("emb").value === "10" && a.$("fis").value === "40" && a.nuevos().length === 0);
  a.elegir("6"); a.escribir("emb", "");
  a.$("cub").focus(); a.escribir("cub", "4"); a.$("emb").focus();
  check("no pregunta si va a digitarlo a mano", !a.abierto());

  console.log("Todas las operaciones y edición");
  for (const modo of ["ciclico", "recibo", "averias", "cortafecha", "rechazo"]) {
    a = app(base); await espera(100);
    a.$("operation_mode").value = modo; a.w.toggleMode();
    if (modo === "rechazo") {
      a.escribir("rz_cliente", "Tienda Ficticia"); a.escribir("rz_responsable", "Persona Prueba");
      a.click([...a.$("conceptoBotones").querySelectorAll("button.concepto-btn")][0]);
    }
    a.elegir("6"); a.linea("2", "0"); a.guardar();
    const pidio = a.abierto() && a.nuevos().length === 0;
    if (a.abierto()) a.aceptar("8");
    check(modo, pidio && (a.nuevos()[0] || {}).FISICO === 16 && a.nuevos()[0].MODO === modo, JSON.stringify(a.nuevos()));
  }
  a = app(base); await espera(100);
  a.w.editRecord(1); a.guardar();
  check("editar un registro sin dato también lo pide", a.abierto() && a.registros().length === 0);
  if (a.abierto()) a.aceptar("6");
  check("y guarda la corrección", a.registros().length === 1 && a.registros()[0].FISICO === 12);
  check("sin errores", a.errores.length === 0, a.errores.join(" | "));
  fin();
})().catch((e) => { console.log(e); process.exit(1); });
