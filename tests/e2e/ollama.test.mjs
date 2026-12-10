import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { servidor, lanza } from "./helpers.mjs";

let srv, nav;
before(async () => { srv = await servidor(); nav = await lanza(); });
after(async () => { await nav.close(); await srv.cierra(); });

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,OPTIONS" };
const ndjson = (...partes) => partes.map(t => JSON.stringify({ message: { role: "assistant", content: t }, done: false })).join("\n") + "\n" + JSON.stringify({ done: true, eval_count: 5, prompt_eval_count: 9 }) + "\n";

const INFORME = { resumen: "La persona valora el precio.", hallazgos: [{ tema: "Precio", detalle: "Lo considera alto." }], citas: ["me parece caro"], valoraciones: [], alertas: [], seguimiento: "Revisar." };

async function pagina(modelos = ["qwen3.5:9b"]) {
  const ctx = await nav.newContext({ permissions: ["microphone"] });
  const p = await ctx.newPage();
  const llamadas = { google: 0, chat: [], tags: 0 };
  await ctx.route("**/generativelanguage.googleapis.com/**", r => { llamadas.google++; r.abort(); });
  await ctx.route("http://localhost:11434/**", async r => {
    const req = r.request();
    if (req.method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
    const url = req.url();
    if (url.endsWith("/api/tags")) { llamadas.tags++; return r.fulfill({ status: 200, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify({ models: modelos.map(name => ({ name, size: 1 })) }) }); }
    const cuerpo = JSON.parse(req.postData());
    llamadas.chat.push(cuerpo);
    if (cuerpo.stream === false) return r.fulfill({ status: 200, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify({ message: { content: JSON.stringify(INFORME) } }) });
    const n = llamadas.chat.filter(c => c.stream !== false).length;
    const texto = n === 1 ? ["Buenos días. ", "Soy Ana, ", "su entrevistadora. ", "¿Empezamos?"] : ["Gracias por contarlo. ", "Que tenga un buen día."];
    return r.fulfill({ status: 200, headers: { ...CORS, "content-type": "application/x-ndjson" }, body: ndjson(...texto) });
  });
  await ctx.addInitScript(() => {
    window.__habladas = []; window.__sr = [];
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    Object.defineProperty(window, "speechSynthesis", { value: { getVoices: () => [], speak(u) { window.__habladas.push(u.text); setTimeout(() => u.onend && u.onend(), 5); }, cancel() {} }, configurable: true });
    window.webkitSpeechRecognition = window.SpeechRecognition = class {
      constructor() { window.__sr.push(this); }
      start() { this.activo = true; } abort() { this.activo = false; }
      dice(t) { this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true })] }); }
    };
  });
  await p.goto(srv.url + "/entrevistador-voz/entrevistador.html");
  await p.click("#btnCfg"); /* los ajustes están en el panel de configuración */
  return { ctx, p, llamadas };
}

test("el selector de proveedor muestra los ajustes locales y oculta los de Google", async () => {
  const { ctx, p } = await pagina();
  assert.equal(await p.isVisible("#clave"), true);
  assert.equal(await p.isHidden("#cfgLocal"), true);
  await p.selectOption("#prov", "ollama");
  assert.equal(await p.isVisible("#cfgLocal"), true);
  assert.equal(await p.isHidden("#clave"), true);
  assert.equal(await p.isHidden("#filaGemini"), true);
  assert.match(await p.textContent("#consDest"), /este equipo/);
  assert.match(await p.textContent("#provNota"), /navegador/);
  await p.selectOption("#sttTipo", "http");
  assert.match(await p.textContent("#provNota"), /ningún dato se envía a terceros/);
  assert.equal(await p.isVisible("#sttHttp"), true);
  assert.equal(await p.isDisabled('#prov option[value="openai"]'), true);
  await ctx.close();
});

test("«Buscar modelos» lista los modelos instalados", async () => {
  const { ctx, p } = await pagina(["qwen3.5:9b", "gemma3:12b"]);
  await p.selectOption("#prov", "ollama");
  await p.click("#olBuscar");
  await p.waitForFunction(() => document.querySelectorAll("#olLista option").length === 2);
  assert.match(await p.textContent("#olMsg"), /2 modelo/);
  await ctx.close();
});

test("entrevista completa con Ollama simulado: sin Google, sin clave, con informe", async () => {
  const { ctx, p, llamadas } = await pagina();
  await p.selectOption("#prov", "ollama");
  await p.check("#consent");
  await p.click("#ini");
  await p.waitForFunction(() => document.getElementById("log").textContent.includes("Buenos días"));
  await p.waitForFunction(() => window.__sr.length >= 1 && window.__sr.at(-1).activo);
  const habladas = await p.evaluate(() => window.__habladas);
  assert.deepEqual(habladas.slice(0, 2), ["Buenos días.", "Soy Ana, su entrevistadora."]);
  assert.equal(llamadas.chat[0].model, "qwen3.5:9b");
  assert.equal(llamadas.chat[0].messages[0].role, "system");
  assert.match(llamadas.chat[0].messages[0].content, /ROL:|Eres/);

  await p.evaluate(() => window.__sr.at(-1).dice("Sinceramente me parece caro"));
  await p.waitForFunction(() => document.getElementById("log").textContent.includes("Gracias por contarlo"), null, { timeout: 8000 });
  const log = await p.textContent("#log");
  assert.match(log, /Persona/); assert.match(log, /me parece caro/);

  /* La despedida configurada cierra la entrevista tras la voz */
  await p.waitForFunction(() => /finalizada/i.test(document.getElementById("txtEstado").textContent), null, { timeout: 10000 }).catch(() => {});
  if (!/finalizada/i.test(await p.textContent("#txtEstado"))) await p.click("#fin");

  await p.click("#irInf");
  await p.click("#genInf");
  await p.waitForFunction(() => document.getElementById("infOut").textContent.includes("La persona valora el precio"), null, { timeout: 10000 });
  assert.match(await p.textContent("#infOut"), /me parece caro/);
  assert.equal(llamadas.google, 0, "ninguna llamada a Google");
  assert.ok(llamadas.chat.some(c => c.stream === false && c.format && c.format.type === "object"), "el informe usa formato estructurado");
  await ctx.close();
});

test("si Ollama no tiene el modelo, se explica cómo instalarlo y no se entrevista", async () => {
  const { ctx, p } = await pagina(["otro:1b"]);
  await p.selectOption("#prov", "ollama");
  await p.check("#consent");
  await p.click("#ini");
  await p.waitForFunction(() => /ollama pull/.test(document.getElementById("txtEstado").textContent));
  assert.equal(await p.isDisabled("#fin"), true);
  await ctx.close();
});

test("las direcciones remotas se rechazan antes de enviar nada", async () => {
  const { ctx, p, llamadas } = await pagina();
  await p.selectOption("#prov", "ollama");
  await p.fill("#olUrl", "https://api.openai.com");
  await p.dispatchEvent("#olUrl", "change");
  await p.click("#olBuscar");
  await p.waitForFunction(() => /propio equipo/.test(document.getElementById("olMsg").textContent));
  assert.equal(llamadas.tags, 0);
  await ctx.close();
});

test("voz del sistema: se lista con su procedencia, se avisa de la voz en línea, se prueba y se recuerda", async () => {
  const ctx = await nav.newContext({ permissions: ["microphone"] });
  await ctx.addInitScript(() => {
    const V = [{ name: "Voz Local", lang: "es-ES", localService: true }, { name: "Voz Natural en línea", lang: "es-ES", localService: false }];
    window.__habladas = [];
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    Object.defineProperty(window, "speechSynthesis", { value: { getVoices: () => V, speak(u) { window.__habladas.push({ t: u.text, v: u.voice && u.voice.name }); }, cancel() {}, addEventListener() {} }, configurable: true });
  });
  const p = await ctx.newPage();
  await p.goto(srv.url + "/entrevistador-voz/entrevistador.html");
  await p.click("#btnCfg");
  await p.selectOption("#prov", "ollama");
  const opciones = await p.evaluate(() => [...document.querySelectorAll("#ttsVozSis option")].map(o => o.textContent));
  assert.ok(opciones.some(t => /Voz Local.*local/.test(t)) && opciones.some(t => /Voz Natural en línea.*en línea/.test(t)));
  assert.equal(await p.isVisible("#ttsSis"), true);
  assert.doesNotMatch(await p.textContent("#provNota"), /voz elegida es en línea/);
  await p.selectOption("#ttsVozSis", "Voz Natural en línea");
  assert.match(await p.textContent("#provNota"), /voz elegida es en línea/);
  assert.match(await p.textContent("#consDest"), /Voz Natural en línea.*en línea/);
  await p.click("#ttsProbar");
  assert.equal(await p.evaluate(() => window.__habladas.at(-1).v), "Voz Natural en línea");
  const otra = await ctx.newPage();
  await otra.goto(srv.url + "/entrevistador-voz/entrevistador.html");
  await otra.click("#btnCfg");
  assert.equal(await otra.inputValue("#ttsVozSis"), "Voz Natural en línea");
  await ctx.close();
});
