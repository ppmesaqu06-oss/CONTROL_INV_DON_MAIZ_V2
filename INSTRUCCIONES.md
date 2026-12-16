# DON MAÍZ OpsFlow — una sola app
Incluye Recibo (con pesos por viaje, correo y Drive), Inventario Cíclico, Averías, Corta Fecha, acceso por centro y Separación.
Los mismos `index.html`, `sw.js`, `manifest.json` e iconos sirven en cualquier repositorio: se copian tal cual.

## Recibo de Rechazos en Cliente
Operación **Recibo de Rechazos en Cliente**: cliente y responsable (obligatorios), factura y placa (opcionales), y por cada línea
producto, cantidad, vencimiento, **concepto** y observación. Con **➕ Otro concepto** se crean conceptos propios; solo esos se
pueden eliminar, sin alterar registros ya hechos. Se exporta o comparte con los mismos botones de las demás operaciones.

## EAN13 en el catálogo
En **Administrar Catálogo** digite o escanee el EAN13 al crear o editar una referencia (para una existente basta referencia + EAN).
Un EAN no puede quedar en dos referencias. Se guarda en ese celular.

# Separación por almacén

## 1. Dos formas de trabajar

**En este celular (sin servidor, la normal).** No hay que configurar nada: cargue el Excel y pulse
**USAR EN ESTE CELULAR**. Todo queda guardado en ese equipo.
- Los demás no ven su avance: repartan los almacenes antes de empezar y cada quien cargue el mismo Excel.
- Filtre por ciudad, marque los suyos con **☆ Marcar como mío** y active **Ver solo mis almacenes**.
- Cada operario envía su avance por WhatsApp y exporta su registro; no hay un consolidado automático.
- Volver a cargar el mismo Excel no borra el avance. **Quitar este pedido** lo borra (pide confirmación).
- No borre los datos del sitio o del navegador: ahí está el avance. Exporte el registro al terminar.

**Compartida (opcional, solo si la empresa permite publicar el Apps Script).**
1. Cree una hoja de Google nueva (solo para esto).
2. Extensiones -> Apps Script: pegue todo `SEPARACION_APPS_SCRIPT.gs` y guarde.
3. Implementar -> Nueva implementación -> Aplicación web. Ejecutar como: Yo. Acceso: Cualquier usuario.
4. Copie la URL que termina en `/exec` y péguela en cada equipo, en **Opción avanzada: servidor compartido**.

Quien tenga la URL puede leer y escribir: compártala solo con el equipo y no la suba al repositorio.
El avance guardado en modo «En este celular» no se traslada al servidor.

## 2. Cargar el pedido
Excel del inhouse (`.xlsx`, hoja `GENERAL`). Elija el archivo y pulse **USAR EN ESTE CELULAR** (o **SUBIR PEDIDO** si hay servidor).

- PC: botón o arrastrar y soltar.
- Android con la app instalada: en WhatsApp o el correo, Compartir -> DON MAÍZ OpsFlow.
- iPhone: abra el archivo -> Compartir -> Guardar en Archivos; luego **Elegir archivo Excel**.

Si en Android no aparece DON MAÍZ OpsFlow al compartir: abra la app con señal dos veces, espere unos minutos y, si sigue igual,
desinstálela y vuelva a instalarla desde Chrome. No borre los datos del sitio: ahí están sus registros.

## 3. Separar
1. Escriba su nombre en **Responsable**.
2. Filtre por ciudad y almacén y pulse **ABRIR ALMACÉN**.
3. Escanee el EAN13 (cámara, lector o digitado + Enter) y pulse **SEPARAR TODO** o digite la cantidad parcial.
4. Sin lector: **Confirmar manual** (pide nombre). Si falta producto: **Faltante** y motivo.
5. **CERRAR ALMACÉN**. Con servidor se necesita señal; en este celular no.

Con servidor, el avance de un almacén lo ven los demás equipos cuando se cierra.

## 4. Reportes
Reporte por turno (06-14, 14-22, 22-06), Exportar registro (Excel) y avisos por WhatsApp.
La hoja «Lecturas» del Excel contiene solo las lecturas hechas en ese equipo.

## Actualizar la app
Botón **🔄 Actualizar app** (arriba, junto a la versión). Con señal descarga la última versión y recarga;
sin señal avisa y no cambia nada. No borra registros ni avance.

## Pruebas (desarrollo)
Requieren `jsdom` (indique con `NODE_PATH` un `node_modules` que lo tenga):

    node tests/test_apps_script_separacion.js
    node tests/test_sw_manifest.js
    node tests/test_separacion.js
    node tests/test_local.js
    node tests/test_actualizar.js
    node tests/test_rechazos.js
    node tests/test_ean.js
    node tests/test_clave.js
    node tests/test_regresion.js

`test_regresion.js` compara con `tests/inventario_base.json` (funciones, claves, ids, opciones y botones de las versiones anteriores).
No regenere ese archivo para ocultar una pérdida; solo al retirar algo a propósito.
    node tests/test_excel_real.js "ruta.xlsx=ALMACENES,UNIDADES"

No copie Excel reales ni nombres de clientes dentro del repositorio.
Al cambiar `index.html`, suba `VERSION` en `sw.js`, y `APP_VERSION` y `appVersion` en `index.html` (los tres iguales).
