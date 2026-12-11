import {before,after,test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {servidor,lanza} from "./helpers.mjs";
let srv,b;
before(async()=>{srv=await servidor();b=await lanza();});
after(async()=>{await b?.close();await srv?.cierra();});

async function abre(t){
  const c=await b.newContext({permissions:["microphone"],acceptDownloads:true});t.after(()=>c.close());
  await c.route("**/auth_tokens",r=>r.fulfill({json:{name:"auth_tokens/prueba"}}));
  await c.route("**/*:generateContent",r=>r.fulfill({json:{candidates:[{content:{parts:[{text:'{"claves":[]}' }]}}]}}));
  await c.addInitScript(()=>{
    window.sockets=[];
    window.WebSocket=class{
      static OPEN=1;
      constructor(){sockets.push(this);this.readyState=0;this.bufferedAmount=0;this.sent=[];setTimeout(()=>{if(this.readyState===0){this.readyState=1;this.onopen?.();}},15);}
      send(raw){const j=JSON.parse(raw);this.sent.push(j);if(j.setup)setTimeout(()=>this.recibe({setupComplete:{}}),15);}
      recibe(j){this.onmessage?.({data:JSON.stringify(j)});}
      close(){this.readyState=3;}
    };
  });
  const p=await c.newPage();await p.goto(srv.url+"/entrevistador-voz/entrevistador.html");
  await p.click("#ajustesEstudio summary");return p;
}
async function arranca(p){
  await p.fill("#clave","CLAVE_SOLO_PRUEBA");await p.check("#consent");await p.click("#ini");
  await p.waitForFunction(()=>/En directo/.test(document.querySelector("#txtEstado").textContent));
}
async function descarga(p,id,formato="utf8"){
  const [d]=await Promise.all([p.waitForEvent("download"),p.click(id)]);
  return {nombre:d.suggestedFilename(),contenido:await fs.readFile(await d.path(),formato)};
}
test("Gemini: grabación local, fin de turno manual, incidencias y revisión separada",async t=>{
  const p=await abre(t),errores=[];p.on("pageerror",e=>errores.push(e.message));
  await p.selectOption("#modoTurno","manual");await p.fill("#versionGuion","guion-v2");await p.check("#consentAudio");await arranca(p);
  assert.equal(await p.locator("#consentAudio").isDisabled(),true);
  const s=await p.evaluate(()=>sockets[0].sent.find(x=>x.setup).setup);
  assert.equal(s.realtimeInputConfig.automaticActivityDetection.disabled,true);
  await p.evaluate(()=>sockets[0].recibe({serverContent:{turnComplete:true}}));
  assert.equal(await p.locator("#turnoManual").isEnabled(),true);
  assert.deepEqual(await p.evaluate(()=>sockets[0].sent.filter(x=>x.realtimeInput?.audio)),[]);
  await p.click("#turnoManual");
  await p.waitForFunction(()=>sockets[0].sent.some(x=>x.realtimeInput?.audio));
  await p.evaluate(()=>{sockets[0].bufferedAmount=70000;});
  await p.waitForFunction(()=>registro.datos.fragmentosOmitidosPorRed>0);
  assert.equal(await p.evaluate(()=>sockets[0].sent.filter(x=>x.realtimeInput?.activityEnd).length),0);
  await p.evaluate(()=>{sockets[0].bufferedAmount=0;});
  await p.click("#turnoManual");
  const tipos=await p.evaluate(()=>sockets[0].sent.flatMap(x=>x.realtimeInput?Object.keys(x.realtimeInput):[]));
  assert.equal(tipos.filter(x=>x==="activityStart").length,1);assert.equal(tipos.at(-1),"activityEnd");
  await p.evaluate(()=>sockets[0].recibe({serverContent:{inputTranscription:{text:"Probando mi respuesta."}}}));
  await p.click("#fin");
  await p.locator("#archivoEstudio summary").click();
  await p.waitForFunction(()=>!document.querySelector("#descAudioLocal").disabled);
  const ficha=await descarga(p,"#descFicha"); const j=JSON.parse(ficha.contenido);
  assert.equal(j.guion.version,"guion-v2");assert.match(j.guion.sha256,/^[a-f0-9]{64}$/);
  assert.equal(j.estado,"cerrada_manualmente");assert.equal(j.audio.estado,"listo");assert.ok(j.audio.bytes>0);
  assert.equal(j.modoTurno,"manual");assert.ok(j.fragmentosOmitidosPorRed>0);
  assert.ok(j.incidencias.some(e=>e.tipo==="audio_omitido_por_red"));
  assert.doesNotMatch(ficha.contenido,/CLAVE_SOLO_PRUEBA|Probando mi respuesta/);
  const audio=await descarga(p,"#descAudioLocal",null);
  assert.equal(audio.contenido.length,j.audio.bytes);assert.ok(audio.nombre.includes(j.id));
  await p.click("#editaRevision");await p.fill("#revisionTexto","Revisión independiente.");
  const rev=await descarga(p,"#descRevision"),orig=await descarga(p,"#desc");
  assert.match(rev.contenido,/Revisión independiente/);assert.doesNotMatch(orig.contenido,/Revisión independiente/);
  assert.match(orig.contenido,/Probando mi respuesta/);assert.ok(orig.nombre.includes(j.id));
  await p.click("#descartaAudio");assert.equal(await p.locator("#descAudioLocal").isDisabled(),true);
  assert.equal(await p.locator("#consentAudio").isChecked(),false);
  assert.deepEqual(errores,[]);
});
test("la opción predeterminada no graba un fichero de micrófono",async t=>{
  const p=await abre(t);assert.equal(await p.locator("#consentAudio").isChecked(),false);
  await arranca(p);await p.click("#fin");await p.locator("#archivoEstudio summary").click();
  const j=JSON.parse((await descarga(p,"#descFicha")).contenido);
  assert.equal(j.modoTurno,"auto");assert.equal(j.audio.estado,"no_solicitado");
  assert.equal(await p.locator("#descAudioLocal").isDisabled(),true);
});
test("entrevistador Ollama con transcripción HTTP: entrega manual, sin Google, con archivo local",async t=>{
  const c=await b.newContext({permissions:["microphone"],acceptDownloads:true});t.after(()=>c.close());
  let chat=0,stt=0,google=0;
  await c.route("https://generativelanguage.googleapis.com/**",r=>{google++; return r.abort();});
  await c.route("http://127.0.0.1:11434/api/tags",r=>r.fulfill({json:{models:[{name:"qwen3.5:9b"}]}}));
  await c.route("http://127.0.0.1:11434/api/chat",r=>{
    chat++;return r.fulfill({contentType:"application/x-ndjson",body:JSON.stringify({message:{content:chat===1?"Buenas tardes.":"Gracias por su respuesta."},done:false})+"\n"+JSON.stringify({done:true})+"\n"});
  });
  await c.route("http://127.0.0.1:8001/v1/audio/transcriptions",r=>{stt++;return r.fulfill({json:{text:"Esta es una respuesta transcrita en local."}});});
  await c.addInitScript(()=>{
    window.SpeechSynthesisUtterance=class{constructor(t){this.text=t;}};
    Object.defineProperty(window,"speechSynthesis",{value:{getVoices:()=>[],speak(u){setTimeout(()=>u.onend?.(),5);},cancel(){}},configurable:true});
  });
  const p=await c.newPage();await p.goto(srv.url+"/entrevistador-voz/entrevistador.html");
  await p.click("#btnCfg");await p.selectOption("#prov","ollama");await p.fill("#olUrl","http://127.0.0.1:11434");
  await p.selectOption("#sttTipo","http");await p.fill("#sttUrl","http://127.0.0.1:8001/v1");
  await p.click("#ajustesEstudio summary");await p.selectOption("#modoTurno","manual");
  await p.check("#consent");await p.check("#consentAudio");await p.click("#ini");
  await p.waitForFunction(()=>!document.querySelector("#turnoManual").disabled);
  await p.click("#turnoManual");
  await p.waitForFunction(()=>/terminado/.test(document.querySelector("#turnoManual").textContent));
  assert.equal(stt,0);assert.equal(chat,1);
  // Dar tiempo a que el micrófono falso produzca muestras para el turno.
  await p.waitForTimeout(250);await p.click("#turnoManual");
  await p.waitForFunction(()=>document.querySelector("#log").textContent.includes("Gracias por su respuesta"));
  assert.equal(stt,1);assert.equal(chat,2);assert.equal(google,0);
  await p.click("#fin");await p.locator("#archivoEstudio summary").click();
  await p.waitForFunction(()=>!document.querySelector("#descFicha").disabled);
  const j=JSON.parse((await descarga(p,"#descFicha")).contenido);
  assert.equal(j.motores.proveedor,"ollama");assert.equal(j.motores.transcripcion.tipo,"http_local");
  assert.equal(j.audio.estado,"listo");assert.ok(j.audio.bytes>0);
});

test("Gemini híbrido entrega un turno por pausa y el siguiente por botón",async t=>{
  const p=await abre(t),errores=[];p.on("pageerror",e=>errores.push(e.message));
  await p.selectOption("#modoTurno","hibrido");await arranca(p);
  assert.equal(await p.locator("#turnoManual").isDisabled(),true);
  assert.equal(await p.locator("#turnoManual").textContent(),"He terminado de hablar");
  await p.evaluate(()=>{
    // Controlar los cuadros PCM, evitando mezclar el micrófono falso con la secuencia de esta prueba.
    const handler=nodo.port.onmessage;nodo.port.onmessage=null;
    window.cuadros=(n,v)=>{for(let k=0;k<n;k++)handler({data:new Int16Array(480).fill(v).buffer});};
    sockets[0].recibe({serverContent:{turnComplete:true}});
    cuadros(30,0);
  });
  assert.equal(await p.evaluate(()=>sockets[0].sent.some(x=>x.realtimeInput?.activityStart)),false);
  await p.evaluate(()=>{cuadros(4,520);cuadros(80,0);});
  assert.equal(await p.evaluate(()=>sockets[0].sent.filter(x=>x.realtimeInput?.activityEnd).length),1);
  assert.equal(await p.locator("#turnoManual").isDisabled(),true);
  await p.evaluate(()=>{sockets[0].recibe({serverContent:{turnComplete:true}});cuadros(4,520);});
  assert.equal(await p.locator("#turnoManual").isEnabled(),true);
  await p.click("#turnoManual");
  await p.evaluate(()=>cuadros(80,0));
  const testigo=await p.evaluate(()=>({fin:sockets[0].sent.filter(x=>x.realtimeInput?.activityEnd).length,
    inicio:sockets[0].sent.filter(x=>x.realtimeInput?.activityStart).length,
    aad:sockets[0].sent.find(x=>x.setup).setup.realtimeInputConfig.automaticActivityDetection.disabled}));
  assert.deepEqual(testigo,{fin:2,inicio:2,aad:true});assert.deepEqual(errores,[]);
  await p.click("#fin");
});
