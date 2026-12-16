// Nada se pierde: funciones, claves de almacenamiento, ids, opciones y botones de las
// apps anteriores siguen presentes. La referencia está en inventario_base.json
// (se genera con generar_inventario.js a partir de las versiones anteriores).
const fs = require("fs"), path = require("path");
const { check, fin, espera, abrir } = require("./_comun");
const { inventariar } = require("./_inventario");

const base = JSON.parse(fs.readFileSync(path.join(__dirname, "inventario_base.json"), "utf8"));
const actual = inventariar(fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8"));
// Retirado a propósito: el campo visible «Descripción» (el id «desc» sigue, oculto)
// y el aviso flotante «Instalar» (se instala desde el menú del navegador).
const RETIRADO = {
  funciones: ["cerrarBannerInstalacion", "instalarApp", "mostrarBanner"],
  claves: ["recinv_install_dismissed"],
  ids: ["installBanner", "installBtn", "installIcon", "installSub"],
  botones: ["Instalar", "✕"]
};

(async () => {
  for (const [origen, inv] of Object.entries(base)) {
    console.log(origen);
    for (const [tipo, lista] of Object.entries(inv)) {
      const faltan = lista.filter((x) => !actual[tipo].includes(x) && !(RETIRADO[tipo] || []).includes(x));
      check(tipo + " (" + lista.length + ")", faltan.length === 0, JSON.stringify(faltan));
    }
  }
  const { w, d, errores } = abrir({ antes: (x) => x.localStorage.setItem("inv_centro_v1", "4803") });
  await espera(200);
  console.log("En ejecución");
  check("carga sin errores", errores.length === 0, errores.join(" | "));
  check("campo Descripción retirado (queda oculto)", d.getElementById("desc").type === "hidden");
  const s = d.getElementById("search");
  s.value = "46"; s.dispatchEvent(new w.Event("input", { bubbles: true }));
  check("la búsqueda muestra código - descripción", /46.+[A-Z]{3}/.test(d.getElementById("suggestions").textContent), d.getElementById("suggestions").textContent.slice(0, 80));
  const modo = d.getElementById("operation_mode");
  const elegir = (v) => { modo.value = v; w.toggleMode(); };
  elegir("recibo");
  check("Recibo muestra pesos por viaje", d.getElementById("pesoSection").style.display === "block");
  elegir("separacion");
  check("Separación oculta los pesos y se activa", d.getElementById("pesoSection").style.display === "none" && d.body.classList.contains("sep-on"));
  check("centro y «Actualizar app» en pantalla principal", !!d.querySelector(".brand-card #centroBtn") && !!d.querySelector(".brand-card #btnActualizarApp"));
  check("sin aviso flotante de instalación", !d.getElementById("installBanner") && !/pantalla de inicio/.test(d.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, "")));
  const ev = new w.Event("beforeinstallprompt", { cancelable: true });
  w.dispatchEvent(ev);
  check("se evita el mini-aviso del navegador", ev.defaultPrevented);
  check("aviso de versión nueva disponible", !!d.getElementById("updateToast"));
  fin();
})().catch((e) => { console.log(e); process.exit(1); });
