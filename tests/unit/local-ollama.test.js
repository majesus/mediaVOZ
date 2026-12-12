const { test } = require("node:test");
const assert = require("node:assert/strict");
require("../../local-ollama.js");
const L = globalThis.Local;

const ndjson = lineas => new Response(new ReadableStream({
  start(c) { const e = new TextEncoder(); for (const l of lineas) c.enqueue(e.encode(JSON.stringify(l) + "\n")); c.close(); }
}), { status: 200 });
const chunk = t => ({ message: { role: "assistant", content: t }, done: false });
const fin = { done: true, prompt_eval_count: 12, eval_count: 7 };

test("ThinkFilter elimina el razonamiento aunque las etiquetas lleguen partidas", () => {
  const f = new L.ThinkFilter(); let s = "";
  for (const t of ["Hola <thi", "nk>razono ", "mucho</th", "ink> mundo", "."]) s += f.push(t);
  s += f.flush();
  assert.equal(s, "Hola  mundo.");
  const g = new L.ThinkFilter();
  assert.equal(g.push("a < b y c"), "a < b y c");
});

test("splitSentences separa frases en streaming y respeta abreviaturas", () => {
  let r = L.splitSentences("Hola, soy Ana. ¿Qué tal estás? Me gu", false);
  assert.deepEqual(r.sentences, ["Hola, soy Ana.", "¿Qué tal estás?"]);
  assert.equal(r.rest, "Me gu");
  r = L.splitSentences("El Dr. García dice", false);
  assert.deepEqual(r.sentences, []);
  r = L.splitSentences("Fin sin punto", true);
  assert.deepEqual(r.sentences, ["Fin sin punto"]);
  assert.equal(r.rest, "");
});

test("speakable limpia markdown y acotaciones", () => {
  assert.equal(L.speakable("**Hola** (sonríe) `mundo`  ## fin"), "Hola mundo fin");
});

test("buildMessages empieza siempre por la persona y recorta el historial", () => {
  const h = [];
  for (let i = 0; i < 10; i++) { h.push({ role: "user", content: "u" + i }); h.push({ role: "assistant", content: "a" + i }); }
  const m = L.buildMessages({ instructions: "SYS", history: h, turns: 2 });
  assert.equal(m[0].role, "system");
  assert.equal(m[1].role, "user");
  assert.equal(m.length, 5);
  const n = L.buildMessages({ instructions: "S", history: [{ role: "assistant", content: "x" }, { role: "user", content: "y" }], turns: 5 });
  assert.equal(n[1].content, "y");
});

test("urlLocal solo admite direcciones del propio equipo", () => {
  assert.equal(L.urlLocal("http://localhost:11434/"), "http://localhost:11434");
  assert.equal(L.urlLocal("http://127.0.0.1:8000/v1"), "http://127.0.0.1:8000/v1");
  for (const mala of ["https://api.openai.com", "http://192.168.1.5:11434", "http://localhost.evil.com", "javascript:alert(1)", "http://localhost:11434@evil.com", "http://[::1]:11434", ""])
    assert.throws(() => L.urlLocal(mala), /propio equipo/);
});

test("aJsonSchema convierte tipos de Gemini a JSON Schema", () => {
  const s = L.aJsonSchema({ type: "OBJECT", required: ["a"], properties: { a: { type: "ARRAY", items: { type: "STRING", enum: ["x", "y"] } } } });
  assert.deepEqual(s, { type: "object", required: ["a"], properties: { a: { type: "array", items: { type: "string", enum: ["x", "y"] } } } });
});

test("streamChat entrega tokens sin el razonamiento y devuelve el uso", async () => {
  let pedido;
  const fetchImpl = async (url, init) => { pedido = { url, cuerpo: JSON.parse(init.body) }; return ndjson([chunk("<think>pienso</think>Hola"), chunk(" mundo."), fin]); };
  const tokens = [];
  const uso = await L.streamChat({ url: "http://localhost:11434", model: "qwen3.5:9b", messages: [], think: false, onToken: t => tokens.push(t), fetchImpl });
  assert.equal(tokens.join(""), "Hola mundo.");
  assert.deepEqual(uso, { prompt_tokens: 12, completion_tokens: 7 });
  assert.equal(pedido.url, "http://localhost:11434/api/chat");
  assert.equal(pedido.cuerpo.think, false, "los modelos con razonamiento reciben think:false");
  assert.equal(pedido.cuerpo.stream, true);
});

test("streamChat no envía think a modelos sin razonamiento", async () => {
  let cuerpo;
  await L.streamChat({ url: "http://localhost:11434", model: "gemma3:12b", messages: [], think: false, onToken() {}, fetchImpl: async (u, i) => { cuerpo = JSON.parse(i.body); return ndjson([fin]); } });
  assert.equal("think" in cuerpo, false);
});

test("streamChat traduce los errores de Ollama", async () => {
  await assert.rejects(L.streamChat({ url: "http://localhost:11434", model: "m", messages: [], onToken() {}, fetchImpl: async () => new Response("model 'm' not found", { status: 404 }) }),
    e => e.status === 404 && /ollama pull/.test(e.message));
  await assert.rejects(L.streamChat({ url: "http://localhost:11434", model: "m", messages: [], onToken() {}, fetchImpl: async () => new Response("", { status: 403 }) }),
    /OLLAMA_ORIGINS/);
  await assert.rejects(L.streamChat({ url: "http://evil.example", model: "m", messages: [], onToken() {}, fetchImpl: async () => { throw new Error("no debe llamarse"); } }), /propio equipo/);
});

test("chatJson pide formato estructurado, quita el razonamiento y valida el JSON", async () => {
  let cuerpo;
  const ok = await L.chatJson({ url: "http://localhost:11434", model: "qwen3:14b", prompt: "p", schema: { type: "OBJECT", properties: { x: { type: "STRING" } } },
    fetchImpl: async (u, i) => { cuerpo = JSON.parse(i.body); return Response.json({ message: { content: '<think>…</think>```json\n{"x":"a"}\n```' } }); } });
  assert.deepEqual(ok.datos, { x: "a" });
  assert.equal(cuerpo.format.type, "object");
  assert.equal(cuerpo.stream, false);
  await assert.rejects(L.chatJson({ url: "http://localhost:11434", model: "m", prompt: "p", fetchImpl: async () => Response.json({ message: { content: "no es json" } }) }), /JSON válido/);
  await assert.rejects(L.chatJson({ url: "http://localhost:11434", model: "m", prompt: "p", fetchImpl: async () => { throw new TypeError("fetch failed"); } }), /No se pudo conectar con Ollama/);
});

test("listModels devuelve el catálogo o explica cómo resolver CORS", async () => {
  const lista = await L.listModels("http://localhost:11434", async () => Response.json({ models: [{ name: "qwen3.5:9b", size: 5 }, { nombre: "x" }] }));
  assert.deepEqual(lista, [{ name: "qwen3.5:9b", size: 5, herramientas: false, razona: false }]);
  /* Con el servidor escuchando pero bloqueado por CORS: la petición normal falla y la no-cors se resuelve. */
  const bloqueado = async (u, i) => { if (i && i.mode === "no-cors") return new Response(""); throw new TypeError("Failed to fetch"); };
  await assert.rejects(L.listModels("http://localhost:11435", bloqueado), m => /Ollama responde en http:\/\/localhost:11435/.test(m.message) && /OLLAMA_ORIGINS/.test(m.message));
  /* Sin nada escuchando: se indica el puerto y no se culpa a CORS. */
  await assert.rejects(L.listModels("http://localhost:11435", async () => { throw new TypeError("Failed to fetch"); }), m => /No hay respuesta en http:\/\/localhost:11435/.test(m.message) && /11434/.test(m.message) && !/OLLAMA_ORIGINS/.test(m.message));
  await assert.rejects(L.listModels("http://localhost:11434", async () => Response.json({ otra: 1 })), /no devolvió el catálogo/);
});

/* ───────── Motor con navegador simulado ───────── */
function ventanaFalsa({ dice = [] } = {}) {
  const v = { habladas: [], reconocedores: [] };
  v.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  v.speechSynthesis = { getVoices: () => [], speak(u) { v.habladas.push(u.text); setTimeout(() => u.onend && u.onend(), 5); }, cancel() { v.habladas.push("<cancel>"); } };
  v.SpeechRecognition = class {
    constructor() { v.reconocedores.push(this); }
    start() { this.activo = true; } abort() { this.activo = false; }
    dice(texto) { this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: texto }], { isFinal: true })] }); }
  };
  return v;
}
const espera = ms => new Promise(r => setTimeout(r, ms));

test("motor: turno completo (inicio, voz, relevo a la escucha, turno de la persona)", async () => {
  L.configura({ proveedor: "ollama", pausaMs: 20, turnos: 6 });
  const W = ventanaFalsa(); const eventos = []; const pedidos = [];
  let n = 0;
  const fetchImpl = async (u, i) => { pedidos.push(JSON.parse(i.body)); n++; return ndjson([chunk(n === 1 ? "Buenos días. Soy Ana." : "Gracias por contarlo."), fin]); };
  const m = L.motor({ ventana: W, fetchImpl, instrucciones: () => "SISTEMA",
    alUsuario: t => eventos.push("U:" + t), alAsistente: t => eventos.push("A:" + t), alTurno: () => eventos.push("turno"), alError: e => eventos.push("ERR:" + e.message) });
  await m.inicia("Comience.");
  assert.deepEqual(W.habladas.filter(x => !x.startsWith("<")), ["Buenos días.", "Soy Ana."]);
  assert.equal(W.reconocedores.length, 1, "al terminar de hablar se escucha");
  assert.equal(m.hablando, false);
  W.reconocedores[0].dice("Hola, quiero opinar");
  await espera(120);
  assert.ok(eventos.includes("U:Hola, quiero opinar"));
  assert.equal(W.reconocedores[0].activo, false, "se detiene el reconocimiento mientras responde");
  const h = m.historial();
  assert.deepEqual(h.map(x => x.role), ["user", "assistant", "user", "assistant"]);
  assert.equal(pedidos[1].messages[0].content, "SISTEMA");
  assert.equal(pedidos[1].messages.at(-1).content, "Hola, quiero opinar");
  assert.equal(W.reconocedores.length, 2, "tras el segundo turno se vuelve a escuchar");
  m.detiene();
  assert.ok(W.habladas.includes("<cancel>"));
});

test("motor: un error de Ollama se notifica, no deja huérfano el historial y se vuelve a escuchar", async () => {
  L.configura({ proveedor: "ollama", pausaMs: 20 });
  const W = ventanaFalsa(); const errores = [];
  const m = L.motor({ ventana: W, fetchImpl: async () => new Response("boom", { status: 500 }), instrucciones: () => "S", alError: e => errores.push(e.message) });
  await m.inicia("x");
  assert.equal(errores.length, 1);
  assert.deepEqual(m.historial(), []);
  assert.equal(W.reconocedores.length, 1);
  m.detiene();
});

test("motor: detener durante la respuesta cancela la petición y no escucha", async () => {
  L.configura({ proveedor: "ollama", pausaMs: 20 });
  const W = ventanaFalsa(); let senal;
  const fetchImpl = (u, i) => new Promise((_, no) => { senal = i.signal; senal.addEventListener("abort", () => no(Object.assign(new Error("abortado"), { name: "AbortError" }))); });
  const m = L.motor({ ventana: W, fetchImpl, instrucciones: () => "S" });
  const p = m.inicia("x"); await espera(20);
  assert.equal(m.pensando, true);
  m.detiene(); await p;
  assert.equal(W.reconocedores.length, 0);
});

test("listModels descarta los modelos solo de incrustaciones y marca herramientas y razonamiento", async () => {
  const lista = await L.listModels("http://localhost:11434", async () => Response.json({ models: [
    { name: "bge-m3:latest", size: 1, capabilities: ["embedding"] },
    { name: "qwen3:14b", size: 9, capabilities: ["completion", "tools", "thinking"] },
    { name: "gemma3:12b", size: 8, capabilities: ["completion", "vision"] },
    { name: "antiguo:1b", size: 2 }] }));
  assert.deepEqual(lista.map(m => m.name), ["qwen3:14b", "gemma3:12b", "antiguo:1b"]);
  assert.equal(lista[0].herramientas, true); assert.equal(lista[0].razona, true); assert.equal(lista[1].herramientas, false);
});

test("vocesSistema y elegirVoz: prefiere la local en es-ES, respeta la elegida y señala las naturales en línea", () => {
  const voces = [
    { name: "Microsoft Helena - Spanish (Spain)", lang: "es-ES", localService: true },
    { name: "Microsoft Sonia Online (Natural) - Spanish (Spain)", lang: "es-ES", localService: false },
    { name: "Microsoft Alex - English (US)", lang: "en-US", localService: true },
    { name: "Google español de Estados Unidos", lang: "es-US", localService: false }];
  const lista = L.vocesSistema({ speechSynthesis: { getVoices: () => voces } });
  assert.equal(lista.length, 3, "solo voces en español");
  assert.equal(lista[0].name, "Microsoft Sonia Online (Natural) - Spanish (Spain)");
  assert.equal(lista[0].natural, true); assert.equal(lista[0].local, false);
  assert.equal(L.elegirVoz(lista, "").name, "Microsoft Helena - Spanish (Spain)");
  assert.equal(L.elegirVoz(lista, "Microsoft Sonia Online (Natural) - Spanish (Spain)").local, false);
  assert.equal(L.elegirVoz(lista, "no existe").name, "Microsoft Helena - Spanish (Spain)");
  assert.equal(L.elegirVoz([], ""), null);
});

test("una respuesta sin done no se da por completa ni se guarda como turno", async () => {
  L.configura({ proveedor: "ollama", tts: "speechsynthesis", stt: "webspeech" });
  const W=ventanaFalsa(), errores=[]; let turnos=0;
  const m=L.motor({ventana:W,instrucciones:()=>"",fetchImpl:async()=>ndjson([chunk("Solo la primera parte.")]),
    alError:(e,parcial)=>errores.push([e.message,parcial]),alTurno:()=>turnos++});
  await m.inicia("Comience.");
  assert.equal(turnos,0);
  assert.deepEqual(m.historial(),[]);
  assert.match(errores[0][0],/interrumpió la respuesta/);
  assert.equal(errores[0][1],"Solo la primera parte.");
  assert.equal(W.reconocedores.length,1);
  m.detiene();
});

test("finalizar cancela la síntesis HTTP antes de que suene una respuesta tardía", async () => {
  L.configura({proveedor:"ollama",tts:"http",ttsUrl:"http://localhost:9000",modelo:"prueba"});
  let resuelve,signal; let empieza;
  const enviada=new Promise(r=>empieza=r);
  const W={AudioContext:class {constructor(){assert.fail("no debe reproducir audio de una sesión cerrada");}}};
  const m=L.motor({ventana:W,instrucciones:()=>"",fetchImpl:async(u,i)=>{
    if(!u.endsWith("/audio/speech")) return ndjson([chunk("Hola. "),fin]);
    signal=i.signal; return new Promise(r=>{resuelve=r;empieza();});
  }});
  const turno=m.inicia("Comience."); await enviada; m.detiene();
  assert.equal(signal.aborted,true);
  resuelve(new Response(new Uint8Array([0])));
  await turno;
});

test("finalizar detiene una fuente de síntesis HTTP que ya está reproduciéndose", async () => {
  L.configura({proveedor:"ollama",tts:"http",ttsUrl:"http://localhost:9000",modelo:"prueba"});
  let empieza,detenidas=0,cerrados=0;
  const sonando=new Promise(r=>empieza=r);
  const W={AudioContext:class{
    async decodeAudioData(){return {};}
    createBufferSource(){return {connect(){},start(){empieza();},stop(){detenidas++;}};}
    async close(){cerrados++;}
  }};
  const m=L.motor({ventana:W,instrucciones:()=>"",fetchImpl:async(u)=>u.endsWith("/audio/speech")
    ? new Response(new Uint8Array([0])) : ndjson([chunk("Hola. "),fin])});
  const turno=m.inicia("Comience."); await sonando; m.detiene(); await turno;
  assert.equal(detenidas,1); assert.equal(cerrados,1);
});

test("Ollama manual no entrega al modelo hasta pulsar el botón, aunque haya terminado el reconocimiento de un segmento", async () => {
  L.configura({ stt:"webspeech", tts:"speechsynthesis", pausaMs:15 });
  const W=ventanaFalsa(); W.SpeechRecognition.prototype.stop=function(){this.onend?.();};
  const fases=[], recibidos=[]; let peticiones=0;
  const m=L.motor({modoTurno:"manual",ventana:W,alFaseManual:f=>fases.push(f),alUsuario:t=>recibidos.push(t),instrucciones:()=>"",
    fetchImpl:async()=>{peticiones++;return ndjson([chunk("De acuerdo."),fin]);}});
  await m.inicia("Comience.");
  assert.equal(W.reconocedores.length,0); assert.equal(fases.at(-1),"listo");
  m.abreTurno(); const r=W.reconocedores[0];r.dice("Esta es");r.onend();await espera(50);r.dice("mi respuesta.");
  await espera(60);assert.equal(peticiones,1);assert.deepEqual(recibidos,[]);
  m.cierraTurno();await espera(70);assert.equal(peticiones,2);
  assert.deepEqual(recibidos,["Esta es mi respuesta."]);assert.equal(fases.at(-1),"listo");
  m.detiene();
});

test("Ollama HTTP manual graba desde el inicio y solo transcribe al cerrar", async () => {
  L.configura({ stt:"http", sttUrl:"http://localhost:9001",tts:"speechsynthesis" });
  const W=ventanaFalsa();W.FormData=FormData;
  let rec,stt=0,chat=0;const estados=[],recibidos=[];
  W.MediaRecorder=class{
    constructor(){rec=this;this.mimeType="audio/mp4";this.state="inactive";}
    start(){this.state="recording";}
    stop(){this.state="inactive";this.ondataavailable({data:new Blob(["voz"])});this.onstop();}
  };
  const m=L.motor({modoTurno:"manual",ventana:W,obtenStream:async()=>({}),alFaseManual:f=>estados.push(f),alUsuario:t=>recibidos.push(t),instrucciones:()=>"",
    fetchImpl:async(url,init)=>{if(url.endsWith("/audio/transcriptions")){stt++;assert.equal(init.body.get("file").name,"turno.m4a");return Response.json({text:"Texto del turno."});}chat++;return ndjson([chunk("De acuerdo."),fin]);}});
  await m.inicia("Comience.");m.abreTurno();await espera(15);
  assert.equal(estados.at(-1),"abierto");assert.equal(rec.state,"recording");assert.equal(stt,0);
  m.cierraTurno();await espera(35);assert.equal(stt,1);assert.equal(chat,2);assert.deepEqual(recibidos,["Texto del turno."]);m.detiene();
});

test("Ollama híbrido con STT del navegador: conserva la pausa automática y el botón se adelanta", async () => {
  L.configura({ stt:"webspeech",tts:"speechsynthesis",pausaMs:120 });
  const W=ventanaFalsa();
  W.SpeechRecognition.prototype.stop=function(){this.onend?.();};
  let chat=0; const frases=[], estados=[];
  const m=L.motor({modoTurno:"hibrido",ventana:W,alFaseManual:f=>estados.push(f),alUsuario:t=>frases.push(t),instrucciones:()=>"",
    fetchImpl:async()=>{chat++;return ndjson([chunk("De acuerdo."),fin]);}});
  await m.inicia("Comience.");assert.equal(estados.at(-1),"listo");
  W.reconocedores.at(-1).dice("La primera por pausa.");assert.equal(estados.at(-1),"abierto");
  await espera(160);assert.equal(chat,2);assert.equal(estados.at(-1),"listo");
  W.reconocedores.at(-1).dice("La segunda por botón.");m.cierraTurno();m.cierraTurno();
  assert.equal(chat,3,"el botón entrega antes de esperar el temporizador");
  await espera(160);
  assert.deepEqual(frases,["La primera por pausa.","La segunda por botón."]);assert.equal(chat,3);
  m.detiene();
});

test("Ollama híbrido con STT HTTP: el botón detiene la grabación antes del silencio", async () => {
  L.configura({ stt:"http",sttUrl:"http://localhost:9001",tts:"speechsynthesis",pausaMs:1000 });
  const W=ventanaFalsa(); W.FormData=FormData;
  let stt=0;const estados=[],recibidos=[];
  W.AudioContext=class{
    createAnalyser(){return {getFloatTimeDomainData:a=>a.fill(.03)};}
    createMediaStreamSource(){return {connect(){}};}
    async close(){}
  };
  W.MediaRecorder=class{
    constructor(){this.mimeType="audio/webm";this.state="inactive";}
    start(){this.state="recording";}
    stop(){this.state="inactive";this.ondataavailable({data:new Blob(["voz"])});this.onstop();}
  };
  const m=L.motor({modoTurno:"hibrido",ventana:W,obtenStream:async()=>({}),alFaseManual:f=>estados.push(f),alUsuario:t=>recibidos.push(t),instrucciones:()=>"",
    fetchImpl:async(u)=>{if(u.endsWith("/audio/transcriptions")){stt++;return Response.json({text:"Prueba."});}return ndjson([chunk("De acuerdo."),fin]);}});
  await m.inicia("Comience.");await espera(140);
  assert.equal(estados.at(-1),"abierto");assert.equal(stt,0);
  m.cierraTurno();m.cierraTurno();await espera(25);
  assert.equal(stt,1);assert.deepEqual(recibidos,["Prueba."]);m.detiene();
});

test("una abreviatura no retrasa la primera frase ni se pronuncia aislada al terminar",()=>{
  const texto="La Dra. García pregunta. ¿Me oye? Falta";
  assert.deepEqual(L.splitSentences(texto,false),{sentences:["La Dra. García pregunta.","¿Me oye?"],rest:"Falta"});
  assert.deepEqual(L.splitSentences(texto,true).sentences,["La Dra. García pregunta.","¿Me oye?","Falta"]);
});

test("el permiso denegado termina la escucha sin reiniciar el reconocedor",async()=>{
  L.configura({stt:"browser",tts:"browser"});
  const W=ventanaFalsa(), errores=[];
  const m=L.motor({ventana:W, instrucciones:()=>"S", fetchImpl:async()=>ndjson([chunk("Hola."),fin]), alFalloVoz:e=>errores.push(e.message)});
  await m.inicia();
  const r=W.reconocedores[0], finAnterior=r.onend;
  r.onerror({error:"not-allowed"});
  finAnterior();
  assert.equal(r.activo,false);
  assert.match(errores[0],/micrófono/);
});

test("un fallo de síntesis impide declarar completado un turno inaudible",async()=>{
  const W=ventanaFalsa(), errores=[];
  W.speechSynthesis.speak=u=>u.onerror();
  let turnos=0;
  const m=L.motor({ventana:W, instrucciones:()=>"S", fetchImpl:async()=>ndjson([chunk("Adiós."),fin]), alFalloVoz:e=>errores.push(e.message),alTurno:()=>turnos++});
  await m.inicia();
  assert.equal(turnos,0);
  assert.equal(W.reconocedores.length,0);
  assert.match(errores[0],/voz/);
});

test("la síntesis conserva precios y condiciones entre paréntesis",()=>{
  assert.equal(L.speakable("Cuesta 3,20 € (pack de 4). (pausa breve) ¿Le interesa?"),"Cuesta 3,20 € (pack de 4). ¿Le interesa?");
});
