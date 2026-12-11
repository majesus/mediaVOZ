import {before,after,test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {servidor,lanza} from "./helpers.mjs";
let srv,b;
before(async()=>{srv=await servidor();b=await lanza();});
after(async()=>{await b?.close();await srv?.cierra();});
const marca="DATO_DOCUMENTAL_271";
const invisible="TEXTO_OCULTO_272";
async function abrir(t){
  const c=await b.newContext({permissions:["microphone"],acceptDownloads:true});t.after(()=>c.close());
  await c.addInitScript(()=>{
    window.sockets=[];
    window.WebSocket=class{
      static OPEN=1;
      constructor(){sockets.push(this);this.readyState=0;this.bufferedAmount=0;this.sent=[];setTimeout(()=>{if(this.readyState===0){this.readyState=1;this.onopen?.();}},15);}
      send(raw){const j=JSON.parse(raw);this.sent.push(j);if(j.setup)setTimeout(()=>this.onmessage?.({data:JSON.stringify({setupComplete:{}})}),15);}
      close(){this.readyState=3;}
    };
    window.SpeechSynthesisUtterance=class{constructor(t){this.text=t;}};
    Object.defineProperty(window,"speechSynthesis",{value:{getVoices:()=>[],speak(u){setTimeout(()=>u.onend?.(),5);},cancel(){}},configurable:true});
  });
  const peticiones=[];let recursos=0;
  await c.route("https://doc-prueba.invalid/**",r=>{recursos++;return r.abort();});
  await c.route("**/auth_tokens",r=>{peticiones.push(r.request().postData()||"");return r.fulfill({json:{name:"auth_tokens/prueba"}});});
  await c.route("**/*:generateContent",r=>{peticiones.push(r.request().postData()||"");return r.fulfill({json:{candidates:[{content:{parts:[{text:'{"claves":[]}' }]}}]}});});
  await c.route("http://127.0.0.1:11434/api/tags",r=>r.fulfill({json:{models:[{name:"qwen3.5:9b"}]}}));
  await c.route("http://127.0.0.1:8001/v1/audio/transcriptions",r=>r.fulfill({json:{text:"¿Qué horario tiene el servicio?"}}));
  const mensajes=[];
  await c.route("http://127.0.0.1:11434/api/chat",r=>{
    mensajes.push(r.request().postDataJSON().messages);
    return r.fulfill({contentType:"application/x-ndjson",body:JSON.stringify({message:{content:"Una respuesta de prueba."},done:false})+"\n"+JSON.stringify({done:true})+"\n"});
  });
  const p=await c.newPage();p.setDefaultTimeout(8000);await p.goto(srv.url+"/entrevistador-voz/entrevistador.html");
  return {p,mensajes,peticiones,recursos:()=>recursos};
}
const config=async p=>{
  const cerrar=p.locator("#config .config-close");
  await (await cerrar.isVisible()?cerrar:p.locator("#btnCfg")).click();
};
const espera=async(p,re)=>p.waitForFunction(s=>new RegExp(s).test(document.querySelector("#resultadoBase").textContent),re);
const texto=async p=>p.evaluate(()=>sockets.at(-1).sent.find(x=>x.setup).setup.systemInstruction.parts[0].text);
const empieza=async(p,gemini=true)=>{
  if(gemini)await p.fill("#clave","CLAVE_SOLO_PRUEBA");
  await p.check("#consent");await p.click("#ini");
  if(gemini)await p.waitForFunction(()=>/En directo/.test(document.querySelector("#txtEstado").textContent));
};
async function sube(p,name,txt){await p.locator("#archivoBase").setInputFiles({name,mimeType:name.endsWith(".html")?"text/html":"text/markdown",buffer:Buffer.from(txt)});}
test("Gemini: sin archivo o sin activar no envía base; HTML activado es solo texto y no se guarda en la ficha",async t=>{
  const {p,peticiones,recursos}=await abrir(t);
  await config(p);
  assert.ok(await p.locator("#usarBase").isDisabled());
  await config(p);await empieza(p);
  const normal=await texto(p); assert.doesNotMatch(normal,/BASE DOCUMENTAL ACTIVADA/);
  await p.click("#fin");
  await config(p);
  await sube(p,"ficha-confidencial.html",`<!doctype html><html><head><link href="https://doc-prueba.invalid/css" rel="stylesheet"></head><body><h1>Horario</h1><p>${marca} 09:00.</p><img src="https://doc-prueba.invalid/img" onerror="window.docEjecutado=1"><iframe src="https://doc-prueba.invalid/frame"></iframe><script>window.docEjecutado=1</script><div hidden>${invisible}</div><a href="https://doc-prueba.invalid/secret">Etiqueta de enlace</a></body></html>`);
  await espera(p,"cargado, no se usará");
  assert.equal(await p.locator("#usarBase").isChecked(),false);
  assert.equal(await p.evaluate(()=>window.docEjecutado),undefined);
  assert.match(await p.locator("#textoBase").textContent(),new RegExp(marca));
  assert.doesNotMatch(await p.locator("#textoBase").textContent(),/TEXTO_OCULTO|doc-prueba|docEjecutado/);
  await config(p);await empieza(p); assert.equal(await texto(p),normal);await p.click("#fin");
  await config(p); await p.check("#usarBase");
  const [guardar]=await Promise.all([p.waitForEvent("download"),p.click("#gcfg")]);
  assert.doesNotMatch(await fs.readFile(await guardar.path(),"utf8"),/DATO_DOCUMENTAL|ficha-confidencial|usarBase/);
  await config(p);await empieza(p);
  const enviado=await texto(p);assert.match(enviado,/DATO_DOCUMENTAL_271/);
  assert.doesNotMatch(enviado,/TEXTO_OCULTO|doc-prueba|docEjecutado|ficha-confidencial/);
  assert.ok(await p.locator("#usarBase").isDisabled());
  await p.click("#fin");await p.click("#archivoEstudio summary");
  const [f]=await Promise.all([p.waitForEvent("download"),p.click("#descFicha")]);
  const raw=await fs.readFile(await f.path(),"utf8");assert.doesNotMatch(raw,/DATO_DOCUMENTAL|ficha-confidencial/);
  const meta=JSON.parse(raw).configuracion.baseDocumental;assert.equal(meta.activada,true);assert.equal(meta.formato,"HTML");
  assert.equal(await p.locator("#usarBase").isChecked(),false);
  assert.doesNotMatch(peticiones.join("\n"),/DATO_DOCUMENTAL/);
  assert.equal(recursos(),0);
});
test("Ollama: solo el chat local recibe el Markdown si se marca; cambiar de proveedor o quitar desactiva",async t=>{
  const {p,mensajes,peticiones}=await abrir(t);
  await config(p);await p.selectOption("#prov","ollama");await p.fill("#olUrl","http://127.0.0.1:11434");
  await p.selectOption("#sttTipo","http");await p.fill("#sttUrl","http://127.0.0.1:8001/v1");
  await sube(p,"horario.md","# Horario\n"+marca);await espera(p,"cargado, no se usará");
  await config(p);await empieza(p,false);
  await p.waitForFunction(()=>document.querySelector("#log").textContent.includes("Una respuesta de prueba"));
  assert.equal(mensajes.length,1);assert.doesNotMatch(mensajes[0][0].content,/DATO_DOCUMENTAL|BASE DOCUMENTAL ACTIVADA/);
  await p.click("#fin");await config(p);await p.check("#usarBase");await p.selectOption("#prov","google");
  assert.equal(await p.locator("#usarBase").isChecked(),false);
  await p.selectOption("#prov","ollama");await p.check("#usarBase");await config(p);await empieza(p,false);
  await p.waitForFunction(()=>document.querySelector("#log").textContent.includes("Una respuesta de prueba"));
  assert.equal(mensajes.length,2);assert.equal(mensajes[1][0].role,"system");
  assert.match(mensajes[1][0].content,/DATO_DOCUMENTAL_271/);assert.doesNotMatch(JSON.stringify(mensajes[1].slice(1)),/DATO_DOCUMENTAL/);
  assert.equal(peticiones.length,0);
  await p.click("#fin");await config(p);await p.click("#quitarBase");
  assert.ok(await p.locator("#usarBase").isDisabled());assert.equal(await p.locator("#textoBase").textContent(),"");
});
