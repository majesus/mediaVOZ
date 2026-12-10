import {test,before,after} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {servidor,lanza} from "./helpers.mjs";

let srv, nav;
before(async()=>{srv=await servidor();nav=await lanza();});
after(async()=>{await nav?.close();await srv?.cierra();});
const ENT="/entrevistador-voz/entrevistador.html";
const resultado=(resumen,citas=[])=>({candidates:[{content:{parts:[{text:JSON.stringify({resumen,citas,hallazgos:[],valoraciones:[],alertas:[],seguimiento:"",claves:[]})}]}}]});
async function simula(t,{fallaSegunda=false,sinConfirmar=false, texto}={}){
  const ctx=await nav.newContext({permissions:["microphone"],acceptDownloads:true});t.after(()=>ctx.close());
  const p=await ctx.newPage(), requests={tokens:0,texto:0}, errores=[];p.on("pageerror",e=>errores.push(e.message));
  await ctx.route("**/auth_tokens",r=>{requests.tokens++; return r.fulfill({json:{name:"auth_tokens/prueba"}});});
  await ctx.route("**/*:generateContent",async r=>{requests.texto++;const j=await (texto?.(r,requests.texto)||resultado("Resumen"));await r.fulfill({json:j}).catch(()=>{});});
  await ctx.addInitScript(({fallaSegunda,sinConfirmar})=>{
    if(sinConfirmar){const original=window.setTimeout;window.setTimeout=(f,ms,...a)=>original(f,ms===20000?250:ms,...a);}
    window.sockets=[];
    WebSocket=class{
      static OPEN=1;
      constructor(){this.readyState=0;this.idx=sockets.length;this.sent=[];sockets.push(this);setTimeout(()=>{if(this.readyState===0){this.readyState=1;this.onopen?.();}},15);}
      send(raw){const m=JSON.parse(raw);this.sent.push(m);if(!m.setup||sinConfirmar)return;
        setTimeout(()=>{if(fallaSegunda&&this.idx===1)this.falla();else this.recibe({setupComplete:{}});},15);}
      recibe(o){return this.onmessage?.({data:JSON.stringify(o)});}
      falla(){this.readyState=3;this.onclose?.({code:1006,reason:""});}
      close(){this.readyState=3;}
    };
  },{fallaSegunda,sinConfirmar});
  return {p,requests,errores};
}
async function arranca(p,espera=true){
  await p.fill("#clave","CLAVE_FICTICIA_AUDITORIA");await p.check("#consent");await p.click("#ini");
  if(espera) await p.waitForFunction(()=>/En directo/.test(document.querySelector("#txtEstado").textContent));
}
test("el informe congela la transcripción, comprueba citas y se invalida al empezar otra entrevista",async t=>{
  const {p,errores}=await simula(t,{texto:(_,n)=>resultado(n===1?"RESUMEN A":"RESUMEN B",["Sí, claro. Compro ocho al día","Sí, claro."])});
  await p.goto(srv.url+ENT);await p.click("#demo");await p.fill("#claveInf","CLAVE_FICTICIA_INFORME");await p.click("#genInf");
  await p.locator("#infOut blockquote.nolit, #infOut .nolit").waitFor();
  assert.match(await p.locator("#infOut blockquote").nth(1).textContent(),/turno 00:06/);
  await arranca(p);
  assert.equal(await p.locator("#descInf").isDisabled(),true);
  assert.doesNotMatch(await p.locator("#infOut").textContent(),/RESUMEN A/);
  await p.evaluate(()=>sockets[0].recibe({serverContent:{inputTranscription:{text:"TRANSCRIPCIÓN EXCLUSIVA B"}}}));
  await p.click("#fin");await p.click("#genInf");
  await p.waitForFunction(()=>/Informe generado/.test(document.querySelector("#msgInf").textContent));
  const [dl]=await Promise.all([p.waitForEvent("download"),p.click("#descInf")]);const md=await fs.readFile(await dl.path(),"utf8");
  assert.match(md,/RESUMEN B/);assert.match(md,/TRANSCRIPCIÓN EXCLUSIVA B/);assert.doesNotMatch(md,/RESUMEN A|ocho yogures/);
  assert.deepEqual(errores,[]);
});
test("una petición de informe pendiente no reaparece en una entrevista nueva",async t=>{
  let liberar,inicia;
  const pendiente=new Promise(r=>liberar=r), solicitada=new Promise(r=>inicia=r);
  const {p}=await simula(t,{texto:()=>{inicia();return pendiente;}});
  await p.goto(srv.url+ENT);await p.click("#demo");await p.fill("#claveInf","CLAVE_FICTICIA_INFORME");await p.click("#genInf");await solicitada;
  await arranca(p);liberar(resultado("RESULTADO ANTIGUO"));await p.click("#fin");
  assert.equal(await p.locator("#descInf").isDisabled(),true);
  assert.equal(await p.locator("#infOut").textContent(),"");
});
test("si se cierra el primer socket reanudado, el entrevistador vuelve a intentarlo",async t=>{
  const {p,requests,errores}=await simula(t,{fallaSegunda:true});
  await p.goto(srv.url+ENT);await arranca(p);
  await p.evaluate(()=>{sockets[0].recibe({sessionResumptionUpdate:{resumable:true,newHandle:"sesion"}});sockets[0].falla();});
  await p.waitForFunction(()=>sockets.length===3&&/En directo/.test(document.querySelector("#txtEstado").textContent),null,{timeout:15000});
  assert.equal(requests.tokens,3);
  assert.deepEqual(await p.evaluate(()=>sockets.slice(1).map(s=>s.sent.find(m=>m.setup).setup.sessionResumption.handle)),["sesion","sesion"]);
  await p.click("#fin");assert.deepEqual(errores,[]);
});
test("la falta de confirmación inicial termina la sesión y permite volver a empezar",async t=>{
  const {p}=await simula(t,{sinConfirmar:true});
  await p.goto(srv.url+ENT);await arranca(p,false);
  await p.waitForFunction(()=>/No se confirmó/.test(document.querySelector("#txtEstado").textContent));
  assert.equal(await p.locator("#ini").isDisabled(),false);
  assert.equal(await p.locator("#fin").isDisabled(),true);
});
test("las palabras clave usan la clave activa aunque el campo de configuración esté vacío",async t=>{
  const {p,requests}=await simula(t,{texto:r=>{assert.equal(r.request().headers()["x-goog-api-key"],"CLAVE_FICTICIA_AUDITORIA");return resultado("Claves");}});
  await p.goto(srv.url+ENT);await arranca(p);
  assert.equal(await p.inputValue("#clave"),"");
  await p.evaluate(()=>{sockets[0].recibe({serverContent:{inputTranscription:{text:"El precio me parece importante."}}});sockets[0].recibe({serverContent:{outputTranscription:{text:"¿Por qué?"},turnComplete:true}});});
  await p.waitForFunction(()=>document.querySelector("#kwEst").textContent==="Activo.");
  assert.equal(requests.texto,1);await p.click("#fin");
  assert.equal(await p.evaluate(()=>claveSes),"");
});
test("Live Lab borra el campo de la clave tras cerrar la sesión",async t=>{
  const {p}=await simula(t);await p.goto(srv.url+"/piloto-empresas.html");
  await p.evaluate(()=>document.querySelector("#key").value="CLAVE_FICTICIA_AUDITORIA");await p.click("#start");
  await p.waitForFunction(()=>/En directo/.test(document.querySelector("#connection").textContent));
  await p.click("#stop");await p.waitForFunction(()=>!document.querySelector("#start").disabled);
  assert.equal(await p.inputValue("#key"),"");
});
