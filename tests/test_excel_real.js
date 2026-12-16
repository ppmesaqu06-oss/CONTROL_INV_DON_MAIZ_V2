// Opcional: lee Excel reales (NO se guardan en el repo).
// Uso: node tests/test_excel_real.js "ruta.xlsx=ALMACENES,UNIDADES" ...
const fs = require("fs");
const { check, fin, abrir } = require("./_comun");
(async () => {
  const { w } = abrir();
  for (const arg of process.argv.slice(2)) {
    const i = arg.lastIndexOf("="), [alm, und] = arg.slice(i + 1).split(",").map(Number);
    const p = await w.sepDM.parsear(new w.Uint8Array(fs.readFileSync(arg.slice(0, i))), "real");
    check("almacenes " + alm, p.almacenes.length === alm, p.almacenes.length);
    check("unidades " + und, p.unidades === und, p.unidades);
    const lineas = p.almacenes.flatMap((a) => a.lineas);
    console.log("        líneas " + lineas.length + ", sin EAN13 " + lineas.filter((l) => !/^\d{13}$/.test(l.ean)).length +
      ", con nota " + p.notas + ", almacenes con varias facturas " + p.almacenes.filter((a) => a.facturas.length > 1).length);
  }
  fin();
})().catch((e) => { console.log(e.message); process.exit(1); });
