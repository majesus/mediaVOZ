/* Copia los módulos fuente dentro de entrevistador-voz/entrevistador.html (página única, sin servidor).
   Uso: node scripts/sincroniza.mjs [--comprueba]   (con --comprueba no escribe y falla si hay diferencias) */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const destino = path.join(raiz, "entrevistador-voz", "entrevistador.html");
const MODULOS = ["base-documental.js", "turno-hibrido.js", "investigacion.js", "informe-swiss.js", "claves.js", "cuota.js", "gemini-live.js", "local-ollama.js", "ondas.js", "puerta.js", "silencio.js"];
const comprueba = process.argv.includes("--comprueba");

let html = fs.readFileSync(destino, "utf8"), difiere = [];
for (const m of [...MODULOS, "panel-configuracion.js"]) {
  const fuente = fs.readFileSync(path.join(raiz, m), "utf8");
  const re = new RegExp("(/\\* ---- [^\\n]*copia de " + m.replace(".", "\\.") + " ---- \\*/\\n)[\\s\\S]*?(</script>)");
  if (!re.test(html)) { console.error("Falta el bloque embebido de " + m); process.exit(2); }
  const nuevo = html.replace(re, (_, a, b) => a + fuente + b);
  if (nuevo !== html) { difiere.push(m); html = nuevo; }
}
const css = fs.readFileSync(path.join(raiz, "panel-configuracion.css"), "utf8");
const bloqueCss = /(<style id="css-panel-configuracion">\n)[\s\S]*?(<\/style>)/;
if (!bloqueCss.test(html)) { console.error("Falta el bloque de CSS del panel de configuración"); process.exit(2); }
const actualizado = html.replace(bloqueCss, (_, a, b) => a + css + b);
if (actualizado !== html) { difiere.push("panel-configuracion.css"); html = actualizado; }
if (comprueba) { if (difiere.length) { console.error("Copias desactualizadas en entrevistador.html: " + difiere.join(", ") + ". Ejecute: node scripts/sincroniza.mjs"); process.exit(1); } }
else if (difiere.length) { fs.writeFileSync(destino, html); console.log("Actualizado: " + difiere.join(", ")); }
else console.log("Sin cambios.");
