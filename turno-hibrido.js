/* Fronteras de turno explícitas para Gemini Live en el modo híbrido.
   Analiza PCM mono de 16 kHz. Solo envía audio después de abrir la actividad;
   conserva 180 ms de prefijo y permite cerrarla por silencio o por botón. */
(function(root){
"use strict";
const piso={quiet:.006,normal:.008,loud:.012};
function crea({pausaMs=900,maxTurnoMs=40000,entorno="normal",alAbrir,alAudio,alCerrar}){
  const minimo=piso[entorno]??piso.normal;
  const pausa=Math.max(150,Number(pausaMs)||900),maxTurno=Math.max(pausa,Number(maxTurnoMs)||40000);
  let prefijo=[],prevMs=0,abierto=false,vozMs=0,callado=0,transcurrido=0,ruido=minimo/4;
  function reinicia(){
    prefijo=[];prevMs=0;abierto=false;vozMs=callado=transcurrido=0;
  }
  function cierra(motivo="boton"){
    if(!abierto)return false;
    reinicia();alCerrar(motivo);return true;
  }
  function procesa(buffer){
    const v=new Int16Array(buffer);if(!v.length)return;
    const ms=v.length/16;
    let q=0;for(const x of v){const y=x/32768;q+=y*y;}
    const nivel=Math.sqrt(q/v.length),limite=Math.max(minimo,ruido*2.7),voz=nivel>(abierto?limite*.8:limite);
    if(!abierto){
      if(!voz) ruido=.96*ruido+.04*nivel;
      prefijo.push({buffer,ms});prevMs+=ms;
      while(prevMs-prefijo[0].ms>=180) prevMs-=prefijo.shift().ms;
      vozMs=voz?vozMs+ms:0;
      if(vozMs<60)return;
      if(alAbrir()===false){reinicia();return;}
      abierto=true;transcurrido=prevMs;
      for(const p of prefijo)alAudio(p.buffer);
      prefijo=[];prevMs=0;return;
    }
    alAudio(buffer);transcurrido+=ms;callado=voz?0:callado+ms;
    if(callado>=pausa)cierra("pausa");
    else if(transcurrido>=maxTurno)cierra("limite");
  }
  return {procesa,cierra,reinicia,get abierto(){return abierto;}};
}
root.TurnoHibrido={crea};
})(typeof window!=="undefined"?window:globalThis);
