/* Ondas de audio compartidas por Live Lab y el entrevistador: la misma barra de ondas de la página de presentación,
   animada con el nivel real del micrófono o del asistente.
   Uso: const o = Ondas.crea(elemento); o.pinta(analizador, modo); o.reposo();
   Modos: "voz" (la persona habla y su voz llega al asistente), "silencio" (hay señal pero no se envía: gris),
   "agente" (habla el asistente: acento rojo), "reposo" (barras mínimas). */
(function(root){
"use strict";
const CSS=".ondas{display:flex;align-items:center;justify-content:center;gap:5px;height:72px;overflow:hidden;margin:.7rem 0 .2rem}"
 +".ondas b{flex:0 0 5px;width:5px;height:6px;border-radius:2px;background:var(--ondas-tinta,#171717);transition:height 90ms linear,background-color .18s}"
 +".ondas b:nth-child(3n){background:var(--ondas-acento,#c91820)}"
 +".ondas[data-modo=agente] b{background:var(--ondas-acento,#c91820)}"
 +".ondas[data-modo=silencio] b,.ondas[data-modo=silencio] b:nth-child(3n){background:#b9b9b9}"
 +"@media(max-width:560px){.ondas{gap:3px}.ondas b{flex-basis:4px;width:4px}}"
 +"@media(prefers-reduced-motion:reduce){.ondas b{transition:none}}";
let estilo=false;
function inyecta(){
  if(estilo||typeof document==="undefined") return; estilo=true;
  const s=document.createElement("style"); s.setAttribute("data-ondas",""); s.textContent=CSS; document.head.appendChild(s);
}
const MIN=6, MAX=64;

/* Altura (px) de cada barra a partir de un espectro 0-255: simétrica, con los graves en el centro. */
function alturas(espectro,n,previas){
  const out=new Array(n), c=(n-1)/2;
  for(let i=0;i<n;i++){
    /* Los dos primeros compartimentos del espectro (hasta ~125 Hz) apenas llevan voz: se empieza en el tercero. */
    const j=2+Math.floor(Math.abs(i-c)/Math.max(1,c)*Math.min(40,espectro.length-3));
    const v=Math.min(1,Math.pow((espectro[j]||0)/255,0.7)*1.5);
    const objetivo=MIN+v*(MAX-MIN);
    out[i]=previas?Math.max(objetivo,previas[i]*0.84):objetivo;
  }
  return out;
}

function crea(el,o){
  inyecta();
  const n=(o&&o.barras)||39;
  el.classList.add("ondas"); el.textContent=""; el.setAttribute("aria-hidden","true"); el.dataset.modo="reposo";
  const barras=[]; for(let i=0;i<n;i++){ const b=document.createElement("b"); el.appendChild(b); barras.push(b); }
  let previas=new Array(n).fill(MIN), datos=null;
  const aplica=h=>{ previas=h; for(let i=0;i<n;i++) barras[i].style.height=h[i].toFixed(1)+"px"; };
  return {
    barras,
    pinta(analizador,modo){
      el.dataset.modo=modo||"voz";
      if(!analizador){ aplica(new Array(n).fill(MIN)); return; }
      if(!datos||datos.length!==analizador.frequencyBinCount) datos=new Uint8Array(analizador.frequencyBinCount);
      analizador.getByteFrequencyData(datos);
      aplica(alturas(datos,n,previas));
    },
    reposo(){ el.dataset.modo="reposo"; aplica(new Array(n).fill(MIN)); }
  };
}
root.Ondas={crea,alturas,MIN,MAX};
})(typeof window!=="undefined"?window:globalThis);
