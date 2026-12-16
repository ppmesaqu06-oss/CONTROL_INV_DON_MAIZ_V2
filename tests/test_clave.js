// Clave del centro: «Alpina» + código, tolerando mayúsculas, espacios y guiones.
const { check, fin, espera, abrir } = require("./_comun");

(async () => {
  const { w, d, errores } = abrir();
  await espera(200);
  const campo = d.getElementById("gateClave"), error = d.getElementById("gateError");
  for (const cod of ["4803", "4801", "4812", "4811", "4817"]) {
    const variantes = ["Alpina" + cod, "alpina" + cod, "ALPINA" + cod, " Alpina " + cod + " ", "Alpina-" + cod, "alpina - " + cod, "Al pina" + cod.slice(0, 2) + " " + cod.slice(2)];
    const fallan = variantes.filter((v) => { w.centroActual = null; return !w.intentarLogin(v) || w.centroActual !== cod; });
    check(cod + ": entra en todas las variantes", fallan.length === 0, JSON.stringify(fallan));
    w.centroActual = null;
    campo.value = " " + cod + " ";
    w.gateEntrar();
    check(cod + ": el número solo no entra y explica el formato", w.centroActual === null && error.textContent === "Escriba Alpina" + cod + " (la palabra Alpina antes del número)", error.textContent);
  }
  for (const mala of ["9999", "Alpina9999", "Alpina", "", "toString"]) {
    w.centroActual = null;
    campo.value = mala;
    w.gateEntrar();
    check("«" + mala + "» no entra", w.centroActual === null && /^Clave incorrecta/.test(error.textContent), error.textContent);
  }
  check("sin errores", errores.length === 0, errores.join(" | "));
  fin();
})().catch((e) => { console.log(e); process.exit(1); });
