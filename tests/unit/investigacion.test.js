const {test}=require("node:test");
const assert=require("node:assert/strict");
require("../../investigacion.js");
const I=globalThis.Investigacion;
function ficha(grabar=true){
  let t=Date.parse("2026-01-01T10:00:00Z");
  const ahora=()=>new Date(t);
  const r=I.ficha({id:"sesion-prueba",caso:"estudio",version:"v1",proveedor:"ollama",modelo:"prueba",voz:{tipo:"local"},transcripcion:{tipo:"http_local"},modo:"manual",grabar,configuracion:{}},ahora);
  return {r,ahora,avanza:ms=>{t+=ms;}};
}
function fabrica(){
  let rec;
  return {get rec(){return rec;},MediaRecorder:class{
    constructor(){rec=this;this.state="inactive";this.mimeType="audio/webm";}
    start(){this.state="recording";}
    stop(){this.state="inactive";this.onstop?.();}
    dato(s){this.ondataavailable({data:new Blob([s])});}
  }};
}
test("la ficha distingue tiempos, modo y motivo de cierre sin exportar el guion",async()=>{
  const {r,avanza}=ficha(false);
  avanza(100);r.inicio();avanza(100);r.evento("conexion_recuperada");avanza(300);r.termina("cerrada_manualmente");r.termina("otra");
  const j=JSON.parse(r.exporta());
  assert.equal(j.duracionMs,400);assert.equal(j.incidencias[0].msDesdePreparacion,200);
  assert.equal(j.estado,"cerrada_manualmente");assert.equal(j.audio.estado,"no_solicitado");
  assert.equal(j.modoTurno,"manual");
  assert.equal(await I.huella("abc"),"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});
test("sin consentimiento el módulo no abre una grabadora",()=>{
  const {r}=ficha(false);const env=fabrica();
  const g=I.grabador({stream:{},registro:r,env});
  assert.equal(env.rec,undefined);assert.equal(g.audio,null);
});
test("la grabación se exporta localmente y puede descartarse",async()=>{
  const {r,ahora,avanza}=ficha();r.inicio();avanza(100);const env=fabrica();
  const g=I.grabador({stream:{},registro:r,env,ahora});
  env.rec.dato("uno");env.rec.dato("dos");avanza(100);g.para();
  assert.equal(r.datos.audio.desfaseRespectoEntrevistaMs,100);
  assert.equal(r.datos.audio.estado,"listo");assert.equal(await g.audio.text(),"unodos");
  g.elimina();assert.equal(g.audio,null);assert.equal(r.datos.audio.bytes,0);
  assert.equal(r.datos.audio.estado,"descartado");
});
test("exceder el tope no produce un audio silenciosamente incompleto",()=>{
  const {r}=ficha();const env=fabrica();const g=I.grabador({stream:{},registro:r,env,tope:3});
  env.rec.dato("123");env.rec.dato("4");
  assert.equal(g.audio.size,3);assert.equal(r.datos.audio.estado,"parcial");
  assert.equal(r.datos.incidencias[0].tipo,"limite_audio_local");
});
