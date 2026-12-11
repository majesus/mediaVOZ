const {test}=require("node:test");
const assert=require("node:assert/strict");
require("../../turno-hibrido.js");
const H=globalThis.TurnoHibrido;
const pcm=n=>new Int16Array(480).fill(n).buffer;
const silencio=pcm(100), voz=pcm(520);
function ejemplo(p={}){const eventos=[];const t=H.crea({pausaMs:300,alAbrir:()=>eventos.push("inicio"),alAudio:()=>eventos.push("pcm"),alCerrar:m=>eventos.push(m),...p});return {t,eventos};}
test("el híbrido no abre con ruido o un golpe aislado; conserva el comienzo de voz",()=>{
  const {t,eventos}=ejemplo();
  for(let i=0;i<30;i++) t.procesa(silencio); t.procesa(voz);t.procesa(silencio);
  assert.deepEqual(eventos,[]); t.procesa(voz);t.procesa(voz);
  assert.equal(eventos[0],"inicio");assert.ok(eventos.length>3);assert.equal(t.abierto,true);
});
test("el híbrido cierra tras el silencio configurado o por botón, nunca dos veces",()=>{
  const {t,eventos}=ejemplo();
  t.procesa(voz);t.procesa(voz);
  for(let i=0;i<9;i++)t.procesa(silencio);
  assert.equal(t.abierto,true);
  t.procesa(silencio);assert.equal(eventos.at(-1),"pausa");assert.equal(t.cierra(),false);
  t.procesa(voz);t.procesa(voz);assert.equal(t.cierra(),true);
  assert.equal(eventos.at(-1),"boton");assert.equal(t.cierra(),false);
  assert.deepEqual(eventos.filter(e=>e!=="pcm"),["inicio","pausa","inicio","boton"]);
});
test("reiniciar por caída de red descarta la actividad abierta sin emitir un final tardío",()=>{
  const {t,eventos}=ejemplo(); t.procesa(voz);t.procesa(voz);t.reinicia();
  assert.equal(t.cierra(),false);
  for(let i=0;i<20;i++)t.procesa(silencio);
  assert.deepEqual(eventos.filter(e=>e!=="pcm"),["inicio"]);
  t.procesa(voz);t.procesa(voz);assert.deepEqual(eventos.filter(e=>e!=="pcm"),["inicio","inicio"]);
});
