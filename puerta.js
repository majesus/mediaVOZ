/* Puerta de ruido (noise gate adaptativa) para el micrófono: PCM 16 bits, 16 kHz, mono.
   Solo deja pasar el audio cuando hay voz por encima del ruido de fondo; el resto se sustituye por silencio digital,
   de modo que el detector de fin de turno de Gemini ve silencio real y no espera indefinidamente.
   - suelo de ruido adaptativo (baja rápido, sube despacio) y umbral = máx(umbralMin, suelo × 2,5);
   - apertura con 90 ms de voz (180 ms mientras habla el asistente, para no reinterpretar su propio eco);
   - cierre tras `hang` ms sin voz; audio previo (240 ms) para no perder la primera sílaba;
   - turno máximo: si la puerta lleva abierta más de `maxTurno` ms se considera ruido continuo, se absorbe en el suelo y se cierra. */
(function(root){
"use strict";
/* Umbrales mínimos de voz (RMS, escala 0-1). Se mantienen bajos a propósito: con la cancelación de ruido del navegador, un micrófono
   de portátil entrega la voz normal en torno a 0,01-0,03; el umbral real se adapta además al ruido de fondo (suelo × 2,5). */
const NIVEL={quiet:0.005,normal:0.008,loud:0.020};
function crea(o){
  o=o||{};
  const M={ultimo:0,umbral:0,floor:0.004,abierta:false,cuenta:0,hasta:0,desde:0,previo:[],bloqueada:false,calma:0,forzados:0,
    umbralMin:NIVEL[o.nivel]||NIVEL.normal,hang:o.hang||500,maxTurno:o.maxTurno||40000,pre:8};
  const rms=b=>{const v=new Int16Array(b);let q=0;for(let i=0;i<v.length;i++){const d=v[i]/32768;q+=d*d}return Math.sqrt(q/Math.max(1,v.length))};
  const sil=b=>new ArrayBuffer(b.byteLength);
  M.reinicia=()=>Object.assign(M,{abierta:false,cuenta:0,hasta:0,desde:0,previo:[],bloqueada:false,calma:0});
  M.proceso=(buf,agente)=>{
    const t=performance.now(),r=rms(buf),d=buf.byteLength/32,thr=Math.max(M.umbralMin,M.floor*2.5)*(agente?1.5:1),voz=r>thr;
    M.ultimo=r; M.umbral=thr;
    if(!M.abierta){
      if(!agente) M.floor=r<M.floor?M.floor*0.8+r*0.2:M.floor*0.995+r*0.005;
      if(M.bloqueada){ if(voz) M.calma=0; else{ M.calma+=d; if(M.calma>=500){M.bloqueada=false;M.calma=0} } return [sil(buf)]; }
      M.previo.push(buf); while(M.previo.length>M.pre) M.previo.shift();
      M.cuenta=voz?M.cuenta+d:0;
      if(M.cuenta>=(agente?180:90)){ M.abierta=true; M.desde=t; M.hasta=t+M.hang; M.cuenta=0; const out=M.previo; M.previo=[]; return out; }
      return [sil(buf)];
    }
    if(voz) M.hasta=t+M.hang;
    if(t-M.desde>M.maxTurno){ M.abierta=false; M.bloqueada=true; M.calma=0; M.floor=Math.max(M.floor,r*0.9); M.previo=[]; M.forzados++; if(o.alForzar) o.alForzar(); return [sil(buf)]; }
    if(t>M.hasta){ M.abierta=false; M.previo=[]; return [sil(buf)]; }
    return [buf];
  };
  return M;
}
/* Guardia anti-eco y de interrupción: mientras suena el asistente, el micrófono solo se envía si la persona habla de verdad por encima
   (≥180 ms sobre el umbral de la sensibilidad elegida); si no, se envía silencio. Así el eco de los altavoces no interrumpe al asistente.
   Al abrirse, entrega también los últimos 240 ms para no perder el comienzo de la frase. Misma lógica en Live Lab y en el entrevistador. */
const UMBRAL_INTERRUPCION={high:0.018,medium:0.035,low:0.055};
const nivelDe=b=>{const v=new Int16Array(b);let q=0;for(let i=0;i<v.length;i++){const d=v[i]/32768;q+=d*d}return Math.sqrt(q/Math.max(1,v.length))};
function guardia(o){
  o=o||{};
  const G={interrumpe:o.interrumpe!==false,umbral:UMBRAL_INTERRUPCION[o.sensibilidad]||UMBRAL_INTERRUPCION.medium,abierta:false,voz:0,pendiente:[],ultimaReproduccion:-Infinity};
  G.proceso=(buffer,reproduciendo,ahora)=>{
    const t=ahora===undefined?performance.now():ahora;
    if(reproduciendo) G.ultimaReproduccion=t;
    const guardado=reproduciendo||t-G.ultimaReproduccion<180;
    if(!guardado){
      /* Si la persona empezó a responder mientras sonaba el final del asistente, se entrega ese comienzo en lugar de descartarlo. */
      const retenido=!G.abierta&&G.pendiente.some(b=>nivelDe(b)>=G.umbral*0.5)?G.pendiente:[];
      G.pendiente=[];G.voz=0;G.abierta=false;return [...retenido,buffer];
    }
    if(!G.interrumpe) return [new ArrayBuffer(buffer.byteLength)];
    if(G.abierta) return [buffer];
    const r=nivelDe(buffer),dur=buffer.byteLength/32;
    G.voz=r>=G.umbral?G.voz+dur:0;
    G.pendiente.push(buffer);
    while(G.pendiente.length>Math.ceil(240/dur)) G.pendiente.shift();
    if(G.voz>=180){G.abierta=true;const p=G.pendiente;G.pendiente=[];return p}
    return [new ArrayBuffer(buffer.byteLength)];
  };
  return G;
}
root.Puerta={crea,guardia,NIVEL,UMBRAL_INTERRUPCION};
})(typeof window!=="undefined"?window:globalThis);
