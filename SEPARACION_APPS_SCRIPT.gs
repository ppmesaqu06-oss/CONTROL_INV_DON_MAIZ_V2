/* ============================================================================
   SEPARACIÓN DON MAÍZ — estado compartido entre celulares y PC
   ============================================================================
   Va en una hoja de Google NUEVA y propia (no reutilice la de otra app).

   1. sheets.google.com -> hoja nueva. El script crea solo las pestañas.
   2. Extensiones -> Apps Script. Borre lo que aparece, pegue TODO este archivo
      y guarde.
   3. Implementar -> Nueva implementación -> Aplicación web.
      Ejecutar como: Yo. Quién tiene acceso: Cualquier usuario.
   4. Copie la URL (termina en /exec) y péguela en la app, vista Separación.
   Si luego edita el script: Implementar -> Gestionar implementaciones ->
   editar -> Nueva versión (la URL no cambia).

   Ojo: con "Cualquier usuario", quien tenga la URL puede leer y escribir.
   Compártala solo con el equipo y no la publique.

   API (respuesta JSON; {ok:true,...} o {error:"..."}):
     GET  ?action=pedidos | registro&pedido=
     POST (Content-Type text/plain, cuerpo JSON) accion:
          cargar | tomar | liberar | confirmar
     Si un Excel distinto trae facturas de un pedido ya cargado, "cargar" no lo
     guarda y responde {error, duplicado:[...]}; con forzar:true sí.
   ========================================================================== */

var HOJAS = {
  Pedidos:   ["Pedido", "Nombre", "Cargado", "CargadoPor", "Almacenes", "Unidades"],
  Almacenes: ["Pedido", "Clave", "Almacen", "Dependencia", "Ciudad", "Lineas", "Unidades", "Estado",
              "Operario", "Dispositivo", "Tomado", "Separado", "SeparadoUnd", "Faltantes", "LiberadoPor", "Liberado", "Facturas"],
  Lineas:    ["Pedido", "Clave", "Linea", "Referencia", "Item", "Nota", "Pedida", "Separada", "Faltante", "Motivo", "Manual", "Por", "Hora", "EAN"],
  Historial: ["Fecha", "Pedido", "Clave", "Accion", "Operario", "Detalle"]
};

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.action === "pedidos") return listarPedidos();
    if (p.action === "registro") return registro(p.pedido);
    return salida({ error: "accion desconocida" });
  } catch (err) {
    return salida({ error: "error del servidor: " + err.message });
  }
}

function doPost(e) {
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return salida({ error: "solicitud invalida" }); }
  var acciones = { cargar: cargar, tomar: tomar, liberar: liberar, confirmar: confirmar };
  if (!d || !acciones.hasOwnProperty(d.accion)) return salida({ error: "accion desconocida" });
  var operario = String(d.operario || "").trim();
  if (!operario) return salida({ error: "falta el nombre del responsable" });
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return salida({ error: "ocupado, reintente" }); }
  try {
    var res = acciones[d.accion](d, operario);
    SpreadsheetApp.flush();
    return salida(res);
  } catch (err) {
    return salida({ error: "error del servidor: " + err.message });
  } finally {
    lock.releaseLock();
  }
}

function salida(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------- acceso a la hoja ---------- */
function _hoja(nombre) {
  var libro = SpreadsheetApp.getActiveSpreadsheet();
  var h = libro.getSheetByName(nombre);
  if (!h) {
    h = libro.insertSheet(nombre);
    _escribir(h, 1, 1, [HOJAS[nombre]]);
  }
  return h;
}
/* Un texto que empiece con = + - @ no puede convertirse en fórmula. */
function _seguro(v) {
  return typeof v === "string" && /^\s*[=+\-@]/.test(v) ? "'" + v : v;
}
function _leer(v) {
  if (v instanceof Date) return v.toISOString();
  var s = String(v === null || v === undefined ? "" : v);
  return s.charAt(0) === "'" ? s.slice(1) : s;
}
function _escribir(h, fila, col, valores) {
  var faltan = fila + valores.length - 1 - h.getMaxRows();   /* la hoja nueva trae 1.000 filas */
  if (faltan > 0) h.insertRowsAfter(h.getMaxRows(), faltan);
  var rango = h.getRange(fila, col, valores.length, valores[0].length);
  if (rango.setNumberFormat) rango.setNumberFormat("@");      /* conserva ceros a la izquierda (0101) */
  rango.setValues(valores.map(function (r) { return r.map(_seguro); }));
}
function _agregar(nombre, filas) {
  if (!filas.length) return;
  var h = _hoja(nombre);
  _escribir(h, h.getLastRow() + 1, 1, filas);
}
/* Filas como objetos {Encabezado: texto, _fila: número real en la hoja}. */
function _filas(nombre) {
  var datos = _hoja(nombre).getDataRange().getValues(), cab = HOJAS[nombre], out = [];
  for (var i = 1; i < datos.length; i++) {
    var o = { _fila: i + 1 };
    for (var j = 0; j < cab.length; j++) o[cab[j]] = _leer(datos[i][j]);
    if (o[cab[0]] !== "") out.push(o);
  }
  return out;
}
function _cambiar(nombre, fila, cambios) {
  var h = _hoja(nombre), cab = HOJAS[nombre];
  var actual = h.getDataRange().getValues()[fila - 1];
  var nueva = cab.map(function (k, j) { return cambios.hasOwnProperty(k) ? cambios[k] : _leer(actual[j]); });
  _escribir(h, fila, 1, [nueva]);
}
function _ahora() { return new Date().toISOString(); }
function _historial(d, accion, operario, detalleTxt) {
  _agregar("Historial", [[_ahora(), String(d.pedido), String(d.clave), accion, operario, detalleTxt || ""]]);
}
function _almacen(pedido, clave) {
  var l = _filas("Almacenes");
  for (var i = 0; i < l.length; i++) if (l[i].Pedido === String(pedido) && l[i].Clave === String(clave)) return l[i];
  return null;
}
function _lineas(pedido, clave) {
  return _filas("Lineas").filter(function (x) { return x.Pedido === String(pedido) && x.Clave === String(clave); });
}
function _vistaAlmacen(a) {
  return {
    clave: a.Clave, nombre: a.Almacen, dependencia: a.Dependencia, ciudad: a.Ciudad,
    lineas: Number(a.Lineas) || 0, unidades: Number(a.Unidades) || 0,
    estado: a.Estado, operario: a.Operario, tomado: a.Tomado, separado: a.Separado,
    separadas: Number(a.SeparadoUnd) || 0, faltantes: Number(a.Faltantes) || 0, liberadoPor: a.LiberadoPor,
    facturas: _facturas(a.Facturas)
  };
}
function _vistaLinea(x) {
  return {
    clave: x.Clave, id: x.Linea, ref: x.Referencia, item: x.Item, ean: x.EAN, nota: x.Nota, pedida: Number(x.Pedida),
    separada: x.Separada === "" ? null : Number(x.Separada), faltante: x.Faltante === "" ? null : Number(x.Faltante),
    motivo: x.Motivo, manual: x.Manual === "SI", por: x.Por, hora: x.Hora
  };
}
function _esMio(a, d, operario) {
  return a.Operario === operario && a.Dispositivo === String(d.disp || "");
}

/* ---------- consultas ---------- */
function listarPedidos() {
  return salida({ ok: true, pedidos: _filas("Pedidos").map(function (p) {
    return { id: p.Pedido, nombre: p.Nombre, cargado: p.Cargado, por: p.CargadoPor,
             almacenes: Number(p.Almacenes), unidades: Number(p.Unidades) };
  }) });
}
/* Todo el pedido en una sola consulta: almacenes y líneas. */
function registro(pedido) {
  return salida({ ok: true,
    almacenes: _filas("Almacenes").filter(function (a) { return a.Pedido === String(pedido); }).map(_vistaAlmacen),
    lineas: _filas("Lineas").filter(function (l) { return l.Pedido === String(pedido); }).map(_vistaLinea) });
}

/* ---------- cargar ---------- */
function _pedidoValido(p) {
  if (!p || !/^P[0-9A-Za-z]{3,40}$/.test(String(p.id)) || !p.almacenes || !p.almacenes.length) return false;
  return p.almacenes.every(function (a) {
    return a.clave && a.nombre && a.lineas && a.lineas.length && a.lineas.every(function (l) {
      return l.id && typeof l.pedida === "number" && l.pedida > 0 && l.pedida % 1 === 0;
    });
  });
}
function _facturas(v) {
  return (Array.isArray(v) ? v : String(v || "").split("\n"))
    .map(function (x) { return String(x).trim().toUpperCase(); })
    .filter(function (x) { return x !== ""; });
}
/* Pedidos anteriores que ya traen alguna de las facturas del pedido p. */
function _repetidas(p, anteriores) {
  var nuevas = {}, almacenes = _filas("Almacenes");
  p.almacenes.forEach(function (a) { _facturas(a.facturas).forEach(function (f) { nuevas[f] = true; }); });
  return anteriores.map(function (ant) {
    var comunes = {}, n = 0, separados = 0;
    almacenes.forEach(function (a) {
      if (a.Pedido !== ant.Pedido) return;
      var hay = _facturas(a.Facturas).filter(function (f) { return nuevas.hasOwnProperty(f); });
      if (!hay.length) return;
      hay.forEach(function (f) { comunes[f] = true; });
      n++;
      if (a.Estado === "Separado") separados++;
    });
    return { pedido: ant.Pedido, nombre: ant.Nombre, cargado: ant.Cargado, por: ant.CargadoPor,
             facturas: Object.keys(comunes).length, almacenes: n, separados: separados };
  }).filter(function (x) { return x.facturas > 0; });
}

/* Cargar dos veces el mismo pedido no borra avance ni duplica. La fila de
   "Pedidos" se escribe de última: si la carga se corta, el reintento agrega
   solo lo que faltó. */
function cargar(d, operario) {
  var p = d.pedido;
  if (!_pedidoValido(p)) return { error: "pedido invalido" };
  var id = String(p.id);
  var anteriores = _filas("Pedidos");
  if (anteriores.some(function (x) { return x.Pedido === id; })) return { ok: true, nuevo: false, pedido: id };

  var repetidas = _repetidas(p, anteriores);
  if (repetidas.length) {
    if (d.forzar !== true) return { error: "hay facturas que ya estan en otro pedido", duplicado: repetidas };
    _agregar("Historial", [[_ahora(), id, "", "cargar forzado", operario, "facturas repetidas con " +
      repetidas.map(function (r) { return r.pedido + " (" + r.facturas + ")"; }).join(", ")]]);
  }

  var yaAlm = {}, yaLin = {};
  _filas("Almacenes").forEach(function (a) { if (a.Pedido === id) yaAlm[a.Clave] = true; });
  _filas("Lineas").forEach(function (l) { if (l.Pedido === id) yaLin[l.Clave + "|" + l.Linea] = true; });

  var almacenes = [], lineas = [], total = 0;
  p.almacenes.forEach(function (a) {
    var und = 0;
    a.lineas.forEach(function (l) {
      und += l.pedida;
      if (!yaLin[a.clave + "|" + l.id]) {
        lineas.push([id, String(a.clave), String(l.id), String(l.ref || ""), String(l.item || ""),
                     String(l.nota || ""), l.pedida, "", "", "", "", "", "", String(l.ean || "")]);
      }
    });
    total += und;
    if (!yaAlm[a.clave]) {
      almacenes.push([id, String(a.clave), String(a.nombre), String(a.dependencia || ""), String(a.ciudad || ""),
                      a.lineas.length, und, "Pendiente", "", "", "", "", "", "", "", "", _facturas(a.facturas).join("\n")]);
    }
  });
  _agregar("Lineas", lineas);
  _agregar("Almacenes", almacenes);
  _agregar("Pedidos", [[id, String(p.nombre || "pedido"), _ahora(), operario, p.almacenes.length, total]]);
  return { ok: true, nuevo: true, pedido: id };
}

/* ---------- tomar / liberar / confirmar ---------- */
function tomar(d, operario) {
  var a = _almacen(d.pedido, d.clave);
  if (!a) return { error: "almacen no encontrado" };
  if (a.Estado === "Separado") return { error: "ese almacen ya esta separado" };
  if (a.Estado === "Ocupado" && !_esMio(a, d, operario)) return { error: "lo tiene " + a.Operario, titular: a.Operario };
  if (a.Estado !== "Ocupado") {
    _cambiar("Almacenes", a._fila, { Estado: "Ocupado", Operario: operario, Dispositivo: String(d.disp || ""), Tomado: _ahora() });
    _historial(d, "tomar", operario);
  }
  return { ok: true, almacen: _vistaAlmacen(_almacen(d.pedido, d.clave)), lineas: _lineas(d.pedido, d.clave).map(_vistaLinea) };
}

/* Liberar lo de otra persona (almacén abandonado) exige forzar:true y queda
   registrado. "titular" es a quién vio el celular: si cambió, no se libera. */
function liberar(d, operario) {
  var a = _almacen(d.pedido, d.clave);
  if (!a) return { error: "almacen no encontrado" };
  if (a.Estado === "Separado") return { error: "ese almacen ya esta separado" };
  if (a.Estado !== "Ocupado") return { ok: true };
  if (!_esMio(a, d, operario)) {
    if (d.forzar !== true) return { error: "lo tiene " + a.Operario, titular: a.Operario };
    if (d.titular !== undefined && String(d.titular) !== a.Operario) return { error: "ahora lo tiene " + a.Operario, titular: a.Operario };
  }
  _historial(d, "liberar", operario, "estaba a nombre de " + a.Operario);
  _cambiar("Almacenes", a._fila, { Estado: "Pendiente", Operario: "", Dispositivo: "", Tomado: "",
                                   LiberadoPor: operario, Liberado: _ahora() });
  return { ok: true };
}

function confirmar(d, operario) {
  var a = _almacen(d.pedido, d.clave);
  if (!a) return { error: "almacen no encontrado" };
  if (a.Estado === "Pendiente") return { error: "el almacen fue liberado, tomelo de nuevo" };
  if (!_esMio(a, d, operario)) return { error: "lo tiene " + a.Operario, titular: a.Operario };

  var lineas = _lineas(d.pedido, d.clave), enviadas = {};
  (d.lineas || []).forEach(function (l) { enviadas[String(l.id)] = l; });
  var valida = lineas.every(function (x) {
    var l = enviadas[x.Linea], v = l && l.separada;
    return typeof v === "number" && v % 1 === 0 && v >= 0 && v <= Number(x.Pedida);
  });
  if (!valida) return { error: "cantidades invalidas o incompletas" };
  var sinMotivo = lineas.some(function (x) {
    var l = enviadas[x.Linea];
    return l.separada < Number(x.Pedida) && !String(l.motivo || "").trim();
  });
  if (sinMotivo) return { error: "falta el motivo del faltante" };

  var total = 0, falta = 0;
  lineas.forEach(function (x) { total += enviadas[x.Linea].separada; falta += Number(x.Pedida) - enviadas[x.Linea].separada; });

  if (a.Estado === "Separado") {
    var iguales = lineas.every(function (x) { return Number(x.Separada) === enviadas[x.Linea].separada; });
    return iguales ? { ok: true, ya: true, separadas: total, faltantes: falta }
                   : { error: "ya estaba confirmado con otras cantidades" };
  }
  /* Primero las líneas y de último el estado: si se corta, el reintento completa. */
  lineas.forEach(function (x) {
    var l = enviadas[x.Linea], falt = Number(x.Pedida) - l.separada;
    _escribir(_hoja("Lineas"), x._fila, 8, [[l.separada, falt, falt ? String(l.motivo).slice(0, 200) : "",
      l.manual === true ? "SI" : "NO", String(l.por || operario).slice(0, 80), String(l.hora || _ahora()).slice(0, 30)]]);
  });
  _cambiar("Almacenes", a._fila, { Estado: "Separado", Separado: _ahora(), SeparadoUnd: total, Faltantes: falta });
  _historial(d, "confirmar", operario, "separadas " + total + ", faltantes " + falta);
  return { ok: true, separadas: total, faltantes: falta };
}
