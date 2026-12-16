# Separación por almacén

## 1. Servidor compartido (una sola vez)
1. Cree una hoja de Google nueva (solo para esto).
2. Extensiones -> Apps Script: pegue todo `SEPARACION_APPS_SCRIPT.gs` y guarde.
3. Implementar -> Nueva implementación -> Aplicación web. Ejecutar como: Yo. Acceso: Cualquier usuario.
4. Copie la URL que termina en `/exec`.

En cada celular y PC: operación **Separación**, pegue la URL al final de la pantalla y pulse **Guardar enlace**.
Quien tenga la URL puede leer y escribir: compártala solo con el equipo y no la suba al repositorio.

## 2. Cargar el pedido
Excel del inhouse (`.xlsx`, hoja `GENERAL`). Elija el archivo y pulse **SUBIR PEDIDO**.

- PC: botón o arrastrar y soltar.
- Android con la app instalada: en WhatsApp o el correo, Compartir -> CONTROL INV.
- iPhone: abra el archivo -> Compartir -> Guardar en Archivos; luego **Elegir archivo Excel**.

Si en Android no aparece CONTROL INV al compartir: abra la app con señal dos veces, espere unos minutos y, si sigue igual,
desinstálela y vuelva a instalarla desde Chrome. No borre los datos del sitio: ahí están sus registros.

## 3. Separar
1. Escriba su nombre en **Responsable**.
2. Filtre por ciudad y almacén y pulse **ABRIR ALMACÉN** (queda a su nombre).
3. Escanee el EAN13 (cámara, lector o digitado + Enter) y pulse **SEPARAR TODO** o digite la cantidad parcial.
4. Sin lector: **Confirmar manual** (pide nombre). Si falta producto: **Faltante** y motivo.
5. **CERRAR ALMACÉN** para enviarlo al servidor. Necesita señal; mientras tanto las marcas quedan en el equipo.

El avance de un almacén lo ven los demás equipos cuando se cierra.

## 4. Reportes
Reporte por turno (06-14, 14-22, 22-06), Exportar registro (Excel) y avisos por WhatsApp.
La hoja «Lecturas» del Excel contiene solo las lecturas hechas en ese equipo.

## Pruebas (desarrollo)
Requieren `jsdom` (indique con `NODE_PATH` un `node_modules` que lo tenga):

    node tests/test_apps_script_separacion.js
    node tests/test_sw_manifest.js
    node tests/test_separacion.js
    node tests/test_excel_real.js "ruta.xlsx=ALMACENES,UNIDADES"

No copie Excel reales ni nombres de clientes dentro del repositorio.
Al cambiar `index.html`, suba la versión de `CACHE` en `sw.js`.
