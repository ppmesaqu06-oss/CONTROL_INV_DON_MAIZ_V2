// Uso: node tests/generar_inventario.js "NOMBRE=ruta/index.html" ...
const fs = require("fs"), path = require("path");
const { inventariar } = require("./_inventario");
const base = {};
for (const arg of process.argv.slice(2)) {
  const i = arg.indexOf("=");
  base[arg.slice(0, i)] = inventariar(fs.readFileSync(arg.slice(i + 1), "utf8"));
}
fs.writeFileSync(path.join(__dirname, "inventario_base.json"), JSON.stringify(base, null, 1) + "\n");
