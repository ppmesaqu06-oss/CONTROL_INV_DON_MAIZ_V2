// Backend compartido (SEPARACION_APPS_SCRIPT.gs). Datos ficticios.
const { entorno } = require("./_entorno_gs");
let fallos = 0, n = 0;
const check = (t, c, x) => { n++; console.log((c ? "  OK    " : "  FALLA ") + t + (c || x === undefined ? "" : "  -> " + x)); if (!c) fallos++; };

const PEDIDO = (id = "Pabc123") => ({
  id, nombre: "Pedido de prueba",
  almacenes: [
    { clave: "A001", nombre: "TIENDA NORTE", dependencia: "0101", ciudad: "CIUDAD X", facturas: ["FV1", "FV2"],
      lineas: [{ id: "L1", ref: "46", item: "FICTICIO", ean: "0000000000017", nota: "", pedida: 10 },
               { id: "L2", ref: "46", item: "FICTICIO", ean: "0000000000017", nota: "OTRA FECHA", pedida: 4 }] },
    { clave: "A002", nombre: "=HYPERLINK(\"x\")", dependencia: "", ciudad: "-1+1", facturas: [],
      lineas: [{ id: "L1", ref: "+9", item: "@item", ean: "", nota: "=nota", pedida: 3 }] }
  ]
});
const e = entorno();
const cargar = (p, extra) => e.post(Object.assign({ accion: "cargar", operario: "ANA", pedido: p }, extra));
const ANA = { pedido: "Pabc123", clave: "A001", operario: "ANA", disp: "d1" };
const LUIS = { pedido: "Pabc123", clave: "A001", operario: "LUIS", disp: "d2" };
const HORA = "2026-12-16T13:00:00.000Z";
const L = (id, separada, extra) => Object.assign({ id, separada, motivo: "", manual: false, por: "ANA", hora: HORA }, extra);

check("carga el pedido", cargar(PEDIDO()).nuevo === true);
check("cargar dos veces no duplica", cargar(PEDIDO()).nuevo === false && e.get({ action: "registro", pedido: "Pabc123" }).lineas.length === 3);
check("facturas repetidas avisan", !!cargar(PEDIDO("Pdef456")).duplicado);
check("nombre que parece fórmula queda como texto", e.hojas.Almacenes._f.some((f) => String(f[2]).startsWith("'=")));
check("conserva ceros del EAN", e.get({ action: "registro", pedido: "Pabc123" }).lineas[0].ean === "0000000000017");
check("sin responsable no escribe", !!e.post({ accion: "tomar", pedido: "Pabc123", clave: "A001" }).error);
check("tomar", e.post(Object.assign({ accion: "tomar" }, ANA)).ok === true);
check("otro no puede tomarlo", /ANA/.test(e.post(Object.assign({ accion: "tomar" }, LUIS)).error || ""));
check("otro no puede confirmarlo", !!e.post(Object.assign({ accion: "confirmar", lineas: [] }, LUIS)).error);
check("liberar ajeno exige forzar", !!e.post(Object.assign({ accion: "liberar" }, LUIS)).error);
const confirmar = (lineas) => e.post(Object.assign({ accion: "confirmar", lineas }, ANA));
check("exige todas las líneas", !!confirmar([L("L1", 10)]).error);
check("rechaza más de lo pedido", !!confirmar([L("L1", 11), L("L2", 4)]).error);
check("faltante sin motivo se rechaza", /motivo/.test(confirmar([L("L1", 8), L("L2", 4)]).error || ""));
const buenas = [L("L1", 8, { motivo: "Faltante físico" }), L("L2", 4, { manual: true, por: "SUPERVISOR" })];
const r = confirmar(buenas);
check("confirma", r.ok && r.separadas === 12 && r.faltantes === 2, JSON.stringify(r));
check("reintento idéntico no falla", confirmar(buenas).ya === true);
const reg = e.get({ action: "registro", pedido: "Pabc123" });
const [a, b] = reg.lineas.filter((x) => x.clave === "A001");
check("guarda motivo y hora por línea", a.motivo === "Faltante físico" && a.faltante === 2 && a.hora === HORA);
check("guarda manual y quién", b.manual === true && b.por === "SUPERVISOR" && a.manual === false);
check("registro trae almacenes con facturas", reg.almacenes[0].facturas.join(",") === "FV1,FV2" && reg.almacenes[0].estado === "Separado");
check("candado ocupado", (e.candado.libre = false, /ocupado/.test(cargar(PEDIDO("Pzzz999")).error || "")));
console.log("\n" + (n - fallos) + "/" + n + " verificaciones correctas");
process.exit(fallos ? 1 : 0);
