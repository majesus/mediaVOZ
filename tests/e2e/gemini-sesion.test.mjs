/* Pruebas de caracterización: una sesión completa de Gemini Live simulada en cada pantalla.
   Fijan el contrato de conexión (token, setup, transcripciones, herramientas, cierre) para poder refactorizar el núcleo común. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { servidor, lanza } from "./helpers.mjs";

let srv, nav;
before(async () => { srv = await servidor(); nav = await lanza(); });
after(async () => { await nav.close(); await srv.cierra(); });

/* Servidor Gemini simulado: responde al setup, y el test inyecta mensajes del servidor con window.__servidor(obj). */
async function gemini(ctx) {
  const peticiones = { tokens: [], url: [] };
  await ctx.route("**/auth_tokens", r => { peticiones.tokens.push(JSON.parse(r.request().postData() || "{}")); r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ name: "auth_tokens/prueba" }) }); });
  await ctx.addInitScript(() => {
    window.__enviados = []; window.__ws = [];
    window.WebSocket = class {
      static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
      constructor(url) { this.url = url; this.readyState = 0; window.__ws.push(this); setTimeout(() => { this.readyState = 1; this.onopen && this.onopen(); }, 20); }
      send(t) {
        const m = JSON.parse(t); window.__enviados.push(m);
        if (m.setup) setTimeout(() => this.__recibe({ setupComplete: {} }), 20);
      }
      __recibe(obj) { this.onmessage && this.onmessage({ data: JSON.stringify(obj) }); }
      close() { this.readyState = 3; }
    };
    window.__servidor = obj => window.__ws.at(-1).__recibe(obj);
  });
  return peticiones;
}
const setupDe = p => p.evaluate(() => window.__enviados.find(m => m.setup).setup);

test("entrevistador: token, setup, transcripciones y cierre", async () => {
  const ctx = await nav.newContext({ permissions: ["microphone"] }); const p = await ctx.newPage();
  const g = await gemini(ctx); const errores = []; p.on("pageerror", e => errores.push(e.message));
  await p.goto(srv.url + "/entrevistador-voz/entrevistador.html");
  await p.fill("#clave", "AIzaPRUEBA"); await p.check("#consent"); await p.click("#ini");
  await p.waitForFunction(() => /En directo/.test(document.getElementById("txtEstado").textContent));

  assert.equal(g.tokens.length, 1);
  assert.equal(g.tokens[0].uses, 1, "token de un solo uso");
  const url = await p.evaluate(() => window.__ws[0].url);
  assert.match(url, /^wss:\/\/generativelanguage\.googleapis\.com\/ws\/.*BidiGenerateContentConstrained\?access_token=/);
  assert.doesNotMatch(url, /AIzaPRUEBA/, "la clave no viaja en el WebSocket");
  const s = await setupDe(p);
  assert.equal(s.model, "models/gemini-3.8-live");
  assert.deepEqual(s.generationConfig.responseModalities, ["AUDIO"]);
  assert.equal(s.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Kore");
  assert.match(s.systemInstruction.parts[0].text, /ROL:|Eres/);
  assert.ok(s.inputAudioTranscription && s.outputAudioTranscription);
  assert.equal(s.realtimeInputConfig.automaticActivityDetection.endOfSpeechSensitivity, "END_SENSITIVITY_HIGH");
  assert.equal(await p.inputValue("#clave"), "", "la clave se borra del formulario al conectar");

  await p.evaluate(() => { window.__servidor({ serverContent: { outputTranscription: { text: "Buenos días, soy la entrevistadora." } } }); window.__servidor({ serverContent: { turnComplete: true } }); window.__servidor({ serverContent: { inputTranscription: { text: "Hola, me parece caro" } } }); });
  await p.waitForFunction(() => /me parece caro/.test(document.getElementById("log").textContent));
  const log = await p.textContent("#log");
  assert.match(log, /Asistente/); assert.match(log, /Persona/);
  await p.click("#fin");
  await p.waitForFunction(() => /finalizada/i.test(document.getElementById("txtEstado").textContent));
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("Live Lab: token, setup con herramientas, apertura, transcripciones, herramienta y cierre", async () => {
  const ctx = await nav.newContext({ permissions: ["microphone"] }); const p = await ctx.newPage();
  const g = await gemini(ctx); const errores = []; p.on("pageerror", e => errores.push(e.message));
  await p.goto(srv.url + "/piloto-empresas.html");
  await p.evaluate(() => { document.getElementById("key").value = "AIzaPRUEBA"; });
  await p.click("#start");
  await p.waitForFunction(() => /En directo/.test(document.getElementById("connection").textContent));

  assert.equal(g.tokens.length, 1);
  assert.equal(g.tokens[0].uses, 1);
  const url = await p.evaluate(() => window.__ws[0].url);
  assert.doesNotMatch(url, /AIzaPRUEBA/);
  const s = await setupDe(p);
  assert.match(s.model, /^models\/gemini-/);
  assert.deepEqual(s.generationConfig.responseModalities, ["AUDIO"]);
  assert.ok(s.systemInstruction.parts[0].text.length > 100);
  assert.ok(s.tools.some(t => (t.functionDeclarations || []).some(f => f.name === "consultar_datos")), "declara las herramientas del caso");
  assert.ok(s.tools.flatMap(t => t.functionDeclarations || []).every(f => f.behavior === "BLOCKING"), "con gemini-3.8-live las herramientas esperan su resultado");
  assert.ok(s.sessionResumption, "reanudación de sesión habilitada");
  assert.ok(s.contextWindowCompression);
  const apertura = await p.evaluate(() => window.__enviados.filter(m => m.realtimeInput && m.realtimeInput.text));
  assert.equal(apertura.length, 1, "mensaje de apertura enviado una vez");

  await p.evaluate(() => {
    window.__servidor({ serverContent: { outputTranscription: { text: "Hola, soy Nora." } } });
    window.__servidor({ serverContent: { turnComplete: true } });
    window.__servidor({ serverContent: { inputTranscription: { text: "Quiero unos auriculares" } } });
    window.__servidor({ toolCall: { functionCalls: [{ id: "f1", name: "consultar_datos", args: { clave: "productos" } }] } });
  });
  await p.waitForFunction(() => window.__enviados.some(m => m.toolResponse));
  const resp = await p.evaluate(() => window.__enviados.find(m => m.toolResponse).toolResponse.functionResponses[0]);
  assert.equal(resp.id, "f1"); assert.equal(resp.name, "consultar_datos");
  const log = await p.textContent("#log");
  assert.match(log, /Hola, soy Nora/); assert.match(log, /Quiero unos auriculares/);
  await p.click("#stop");
  await p.waitForFunction(() => /Sesión cerrada|En espera/.test(document.getElementById("connection").textContent));
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("ambas pantallas ofrecen los mismos modelos y voces (núcleo común)", async () => {
  const ctx = await nav.newContext(); const p = await ctx.newPage();
  const leer = () => p.evaluate(() => ({
    modelos: [...document.getElementById(document.getElementById("modelo") ? "modelo" : "model").options].map(o => o.value),
    voces: [...document.getElementById(document.getElementById("voz") ? "voz" : "voice").options].map(o => o.value)
  }));
  await p.goto(srv.url + "/piloto-empresas.html"); const live = await leer();
  await p.goto(srv.url + "/entrevistador-voz/entrevistador.html"); const ent = await leer();
  assert.deepEqual(live.modelos, ent.modelos);
  assert.deepEqual(live.voces, ent.voces);
  assert.ok(live.modelos.length >= 5);
  await ctx.close();
});

test("Live Lab silencia el dispositivo, reanuda y libera el micrófono al finalizar",async()=>{
  const ctx=await nav.newContext({permissions:["microphone"]});
  try{
    await gemini(ctx);
    await ctx.addInitScript(()=>{
      const media=navigator.mediaDevices, get=media.getUserMedia.bind(media);
      media.getUserMedia=async opts=>{
        const stream=await get(opts);
        window.pista=stream.getAudioTracks()[0];
        return stream;
      };
    });
    const p=await ctx.newPage();
    await p.goto(srv.url+"/piloto-empresas.html");
    await p.evaluate(()=>document.getElementById("key").value="AIzaPRUEBA");
    await p.click("#start");
    await p.click("#pause");
    assert.equal(await p.evaluate(()=>pista.enabled),false);
    await p.click("#pause");
    assert.equal(await p.evaluate(()=>pista.enabled),true);
    await p.click("#stop");
    assert.equal(await p.evaluate(()=>pista.readyState),"ended");
    await p.evaluate(()=>__servidor({setupComplete:{}}));
    assert.equal(await p.isDisabled("#pause"),true);
    assert.match(await p.textContent("#connection"),/Finalizando|En espera/);
  }finally{await ctx.close()}
});
