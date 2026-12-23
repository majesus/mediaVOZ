/* Asistente profesional y académico en un navegador real, con Google, OpenAlex, Crossref y Ollama simulados. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { servidor, lanza, CUOTA } from "./helpers.mjs";

let srv, nav;
before(async () => { srv = await servidor(); nav = await lanza(); });
after(async () => { await nav.close(); await srv.cierra(); });

const sse = (...e) => ({ status: 200, contentType: "text/event-stream", body: e.map(x => "data: " + JSON.stringify(x) + "\n\n").join("") });
const parte = (parts, fin) => ({ candidates: [{ content: { role: "model", parts }, ...(fin ? { finishReason: fin } : {}) }] });
const llama = (name, args) => sse(parte([{ functionCall: { id: "c-" + name, name, args }, thoughtSignature: "F" }], "STOP"));
const dice = t => sse(parte([{ text: t }], "STOP"));

/* PDF mínimo con una página por texto; un texto vacío deja la página en blanco. */
function pdf(paginas) {
  const o = ["<</Type/Catalog/Pages 2 0 R>>", `<</Type/Pages/Count ${paginas.length}/Kids[${paginas.map((_, i) => 4 + i * 2 + " 0 R").join(" ")}]>>`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>"];
  paginas.forEach((t, i) => { const s = t ? `BT /F1 12 Tf 50 700 Td (${t}) Tj ET` : ""; o.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + i * 2} 0 R>>`, `<</Length ${s.length}>>stream\n${s}\nendstream`); });
  let s = "%PDF-1.4\n"; const pos = o.map((x, i) => { const n = s.length; s += `${i + 1} 0 obj${x}endobj\n`; return n; }), x = s.length;
  return Buffer.from(s + `xref\n0 ${o.length + 1}\n0000000000 65535 f \n${pos.map(n => String(n).padStart(10, "0") + " 00000 n \n").join("")}trailer<</Size ${o.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`, "latin1");
}
async function abre({ respuestas = [], consulta = "", clave = "AIzaPRUEBA", opciones = {} } = {}) {
  const ctx = await nav.newContext({ permissions: ["microphone"], ...opciones }), p = await ctx.newPage(), errores = [], cuerpos = [], externas = [];
  p.on("pageerror", e => errores.push(e.message)); p.on("console", m => { if (m.type() === "error" && /Content Security|Refused/.test(m.text())) errores.push(m.text()); });
  await ctx.route(u => u.hostname !== "127.0.0.1", r => { externas.push(r.request().url()); return r.abort(); });
  await ctx.route("https://generativelanguage.googleapis.com/**", async r => { cuerpos.push({ url: r.request().url(), cabeceras: r.request().headers(), json: r.request().postDataJSON() }); const x = respuestas[Math.min(cuerpos.length, respuestas.length) - 1]; if (typeof x === "function") return x(r); return r.fulfill(x || { status: 500, body: "{}" }); });
  await p.goto(srv.url + "/asistente/asistente.html" + consulta); await p.waitForFunction(() => document.documentElement.dataset.listo === "si");
  if (clave) await p.evaluate(k => { const c = document.getElementById("clave"); c.value = k; c.dispatchEvent(new Event("input")); }, clave);
  return { ctx, p, errores, cuerpos, externas };
}
const pide = async (p, t) => { await p.fill("#pregunta", t); await p.click("#enviar"); };
const espera = p => p.waitForFunction(() => document.getElementById("parar").hidden && document.querySelector(".turno.asistente .acc"));

test("al abrirse no contacta con terceros y ofrece los seis servicios", async () => {
  const { ctx, p, errores, externas } = await abre({ clave: "" });
  assert.equal(await p.locator("#servicio option").count(), 6); assert.deepEqual(externas, []); assert.deepEqual(errores, []);
  await pide(p, "Hola"); assert.ok(await p.locator("#config").evaluate(d => d.open), "sin clave se abre la configuración"); assert.equal(await p.locator(".turno").count(), 0);
  await ctx.close();
});

test("resolución de dudas: consulta el material, cita el pasaje y permite abrirlo", async () => {
  const { ctx, p, errores, cuerpos } = await abre({ consulta: "?espacio=ejemplo", respuestas: [llama("consultar_documentos", { consulta: "coste por mil" }), dice("## Respuesta\n\nEl coste por mil relaciona **coste** e impactos [D1]. Se afirma «una frase que nadie ha escrito aquí» [D1] y [D99].")] });
  await pide(p, "¿Qué es el coste por mil?"); await espera(p);
  assert.equal(cuerpos.length, 2); assert.equal(cuerpos[0].cabeceras["x-goog-api-key"], "AIzaPRUEBA"); assert.doesNotMatch(cuerpos[0].url, /AIza/); assert.match(cuerpos[0].json.systemInstruction.parts[0].text, /Planificación|Tema/i);
  const r = p.locator(".turno.asistente"); assert.equal(await r.locator(".cuerpo strong").textContent(), "coste"); assert.match(await r.locator(".cuerpo").innerText(), /impactos D1\. Se afirma[\s\S]*D99\.$/); assert.match(await r.locator(".alerta").innerText(), /D99[\s\S]*no coincide literalmente con D1/);
  await r.locator(".fuentes button, .fuentes a").first().click(); assert.ok(await p.locator("#fuente").evaluate(d => d.open)); assert.ok((await p.textContent("#fTexto")).length > 40); await p.click("#fCierra");
  const [d] = await Promise.all([p.waitForEvent("download"), p.click("#menu summary").then(() => p.click("#cMd"))]); assert.match(d.suggestedFilename(), /\.md$/);
  assert.deepEqual(errores, []); await ctx.close();
});

test("un PDF se lee en el navegador y conserva la página; el escaneado se rechaza sin clave", async () => {
  const { ctx, p, errores, cuerpos, externas } = await abre({ respuestas: [llama("consultar_documentos", { consulta: "elasticidad publicitaria" }), dice("La elasticidad mide la respuesta [D1].")] });
  await p.setInputFiles("#matArchivo", { name: "Apuntes.pdf", mimeType: "application/pdf", buffer: pdf(["Primera pagina con una introduccion general al curso de publicidad.", "La elasticidad publicitaria mide la respuesta de las ventas al gasto."]) });
  await p.waitForSelector("#matLista li"); assert.match(await p.textContent("#matLista"), /PDF · 2 páginas/); assert.deepEqual(externas, []); assert.equal(cuerpos.length, 0, "leer el PDF no envía nada");
  await pide(p, "¿Qué es la elasticidad publicitaria?"); await espera(p); assert.match(await p.textContent(".fuentes"), /Apuntes\.pdf.*p\. 2/);
  await p.evaluate(() => { const c = document.getElementById("clave"); c.value = ""; c.dispatchEvent(new Event("input")); });
  await p.setInputFiles("#matArchivo", { name: "Escaneado.pdf", mimeType: "application/pdf", buffer: pdf(["", ""]) }); await p.waitForFunction(() => /escaneado/.test(document.getElementById("matEstado").textContent)); assert.equal(await p.locator("#matLista li").count(), 1);
  assert.deepEqual(errores, []); await ctx.close();
});

test("Internet: declara las fuentes y muestra aisladas las sugerencias de Google", async () => {
  const web = r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: "La tasa es del 5 %." }] }, groundingMetadata: { searchEntryPoint: { renderedContent: "<b id=g>tasa</b><script>parent.document.title='ataque'</script>" }, groundingChunks: [{ web: { uri: "https://example.org/a", title: "example.org" } }], groundingSupports: [{ segment: { text: "La tasa es del 5 %." }, groundingChunkIndices: [0] }] } }] }) });
  const { ctx, p, cuerpos } = await abre({ respuestas: [llama("buscar_web", { consulta: "tasa" }), web, dice("Es del 5 % [W1].")] });
  await p.check("[data-permiso=web]"); await pide(p, "¿Cuál es la tasa?"); await espera(p);
  assert.ok(cuerpos[1].json.tools.some(t => t.googleSearch)); assert.match(await p.textContent(".fuentes"), /example\.org/); assert.equal(await p.frameLocator(".sug-google").locator("#g").textContent(), "tasa"); assert.doesNotMatch(await p.title(), /ataque/);
  await ctx.close();
});

test("cuota agotada: explica la causa, recupera la consulta y no reintenta", async () => {
  const { ctx, p, cuerpos } = await abre({ respuestas: [{ status: 429, contentType: "application/json", body: JSON.stringify({ error: { message: CUOTA } }) }] });
  await pide(p, "Consulta que no debe perderse"); await p.waitForFunction(() => document.getElementById("error").textContent); assert.match(await p.textContent("#error"), /Límite de uso/); assert.doesNotMatch(await p.textContent("#error"), /palabras clave/); assert.equal(await p.inputValue("#pregunta"), "Consulta que no debe perderse"); assert.equal(cuerpos.length, 1); assert.equal(await p.locator(".turno").count(), 0);
  await ctx.close();
});

test("detener cancela la petición en curso", async () => {
  const { ctx, p, errores } = await abre({ respuestas: [() => {}] });
  await pide(p, "Pregunta larga"); await p.click("#parar"); await p.waitForFunction(() => document.getElementById("parar").hidden); assert.equal(await p.inputValue("#pregunta"), "Pregunta larga"); assert.equal(await p.textContent("#error"), ""); assert.deepEqual(errores, []);
  await ctx.close();
});

test("el espacio solo se conserva si se pide, y nunca con la clave", async () => {
  const { ctx, p } = await abre({ respuestas: [dice("Respuesta guardada.")] }), recarga = async () => { await p.reload(); await p.waitForFunction(() => document.documentElement.dataset.listo === "si"); };
  await p.click("#pegar summary"); await p.fill("#pegaNombre", "Nota"); await p.fill("#pegaTexto", "Texto propio."); await p.click("#pegaOk"); await recarga(); assert.equal(await p.locator("#matLista li").count(), 0);
  await p.evaluate(() => { const c = document.getElementById("clave"); c.value = "AIzaSECRETA"; }); await p.click("#pegar summary"); await p.fill("#pegaTexto", "Texto propio."); await p.click("#pegaOk"); await p.check("#espGuarda"); await pide(p, "Hola"); await espera(p); await p.waitForTimeout(700);
  const bd = await p.evaluate(async () => JSON.stringify([await Biblioteca.guardados(), { ...localStorage }, { ...sessionStorage }])); assert.match(bd, /Respuesta guardada/); assert.doesNotMatch(bd, /AIza/);
  await recarga(); assert.equal(await p.locator("#matLista li").count(), 1); assert.match(await p.textContent("#log"), /Respuesta guardada/);
  await p.uncheck("#espGuarda"); await p.waitForTimeout(200); await recarga(); assert.equal(await p.locator("#matLista li").count(), 0); await ctx.close();
});

test("Ollama: la conversación se procesa en el equipo y no contacta con Google", async () => {
  const { ctx, p, cuerpos, externas } = await abre({ clave: "", consulta: "?espacio=ejemplo" }); let c;
  await ctx.route("http://localhost:11434/**", r => { c = r.request().postDataJSON(); return r.fulfill({ status: 200, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/x-ndjson", body: JSON.stringify({ message: { content: "Respuesta local [D1]." } }) + "\n" + JSON.stringify({ done: true, done_reason: "stop" }) + "\n" }); });
  await p.click("#btnCfg"); await p.selectOption("#prov", "ollama"); await p.click(".config-close"); assert.ok(await p.isDisabled("[data-permiso=web]")); assert.ok(await p.isHidden("#hablar"));
  await pide(p, "coste por mil"); await espera(p); assert.match(await p.textContent("#log"), /Respuesta local/); assert.ok(c.messages.length); assert.equal(cuerpos.length, 0); assert.deepEqual(externas, []); await ctx.close();
});

test("voz: declara las herramientas, atiende la consulta y registra la conversación", async () => {
  const ctx = await nav.newContext({ permissions: ["microphone"] }), p = await ctx.newPage(), errores = []; p.on("pageerror", e => errores.push(e.message));
  await ctx.route("**/auth_tokens", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ name: "auth_tokens/prueba" }) }));
  await ctx.addInitScript(() => { window.__env = []; window.WebSocket = class { static OPEN = 1; constructor(u) { this.url = u; this.readyState = 0; window.__s = this; setTimeout(() => { this.readyState = 1; this.onopen(); }, 20); } send(t) { const m = JSON.parse(t); window.__env.push(m); if (m.setup) setTimeout(() => this.r({ setupComplete: {} }), 20); } r(o) { this.onmessage({ data: JSON.stringify(o) }); } close() { this.readyState = 3; } }; });
  await p.goto(srv.url + "/asistente/asistente.html?espacio=ejemplo"); await p.waitForFunction(() => document.documentElement.dataset.listo === "si"); await p.evaluate(() => { document.getElementById("clave").value = "AIzaPRUEBA"; });
  await p.click("#hablar"); await p.waitForFunction(() => window.__env.some(m => m.realtimeInput?.text)); const s = await p.evaluate(() => window.__env[0].setup); assert.ok(s.tools[0].functionDeclarations.some(f => f.name === "consultar_documentos"));
  await p.evaluate(() => { __s.r({ serverContent: { inputTranscription: { text: "¿Qué es el coste por mil?" } } }); __s.r({ toolCall: { functionCalls: [{ id: "v1", name: "consultar_documentos", args: { consulta: "coste por mil" } }] } }); });
  await p.waitForFunction(() => window.__env.some(m => m.toolResponse)); const r = await p.evaluate(() => window.__env.find(m => m.toolResponse).toolResponse.functionResponses[0]); assert.equal(r.id, "v1"); assert.match(JSON.stringify(r), /D1/);
  await p.evaluate(() => { __s.r({ serverContent: { outputTranscription: { text: "Es el coste de mil impactos." } } }); __s.r({ serverContent: { turnComplete: true } }); }); await p.click("#vozFin");
  assert.match(await p.textContent("#log"), /coste de mil impactos/); assert.match(await p.textContent(".fuentes"), /Fuentes consultadas/); assert.ok(await p.isHidden("#bandaVoz")); assert.deepEqual(errores, []); await ctx.close();
});

for (const ancho of [320, 390, 768, 1280]) test("sin desbordamiento horizontal a " + ancho + " px", async () => {
  const { ctx, p } = await abre({ consulta: "?espacio=ejemplo", opciones: { viewport: { width: ancho, height: 720 } }, respuestas: [dice("| Una columna | Otra columna larga | Tercera columna | Cuarta |\n|---|---|---|---|\n| 1 | 2 | 3 | 4 |\n\n" + "palabralarguisima".repeat(12))] });
  if (ancho < 900) { await p.click("#latAbre"); assert.ok(await p.isVisible("#servicio")); await p.click("#latCierra"); }
  await pide(p, "x"); await espera(p); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector("#log").scrollWidth <= document.querySelector("#log").clientWidth + 1)); assert.ok(await p.isVisible("#enviar")); await ctx.close();
});
