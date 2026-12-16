// Inventario comparable de un index.html (sin librerías ni imágenes en base64).
function inventariar(html) {
  const s = html.replace(/\r\n/g, "\n")
    .replace(/<script[^>]*>\/\*! ExcelJS[\s\S]*?<\/script>|<script type="application\/x-zxing-source"[\s\S]*?<\/script>/g, "")
    .replace(/[A-Za-z0-9+/=]{300,}/g, "B64");
  const de = (...res) => [...new Set(res.flatMap((r) => [...s.matchAll(r)].map((m) => m[1])))].sort();
  const botones = [...s.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)]
    .map((m) => m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim())
    .filter((t) => t && !t.includes("' +"));
  return {
    funciones: de(/^\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/gm, /window\.([A-Za-z_]\w*)\s*=\s*(?:async\s*)?(?:function|\()/g),
    claves: de(/localStorage\.\w+Item\(\s*['"]([^'"]+)['"]/g, /['"]((?:donmaiz|inv_|recinv_)\w*)['"]/g),
    ids: de(/\bid="([^"'+]+)"/g),
    opciones: de(/<option value="([^"'+]*)"/g),
    botones: [...new Set(botones)].sort()
  };
}
module.exports = { inventariar };
