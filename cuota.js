/* Diagnóstico de cuota y de errores de Gemini, compartido por Live Lab y el entrevistador de voz.
   - Clasifica cierres de WebSocket (Live API) y respuestas HTTP (texto y tokens efímeros).
   - Un cierre por cuota (p. ej. 1011 «You exceeded your current quota») NO se reintenta: reconectar consume más cuota.
   - Mantiene una pausa global para las llamadas auxiliares (palabras clave) cuando Google responde 429.
   - Muestra el diagnóstico con el texto íntegro del proveedor, sin innerHTML.
   Uso: Cuota.cierre(code, reason, ctx) · Cuota.http(status, texto, ctx) · Cuota.muestra(elemento, diag)
        Cuota.pausa(ms, motivo) · Cuota.enPausa() → ms restantes · Cuota.esperaDe(texto) → ms sugeridos por Google */
(function(root){
"use strict";
const RE_CUOTA=/quota|resource[_ ]?exhausted|rate.?limit|limit exceeded|too many requests/i; /* «deadline exceeded» es un tiempo agotado, no cuota */
const RE_DIA=/per.?day|perday|daily|\bRPD\b|requests per day/i;
const RE_CLAVE=/api.?key|permission|unauthori[sz]ed|forbidden|PERMISSION_DENIED|UNAUTHENTICATED/i;
const RE_MODELO=/not found|is not supported|unsupported model|model.*(?:not|unavailable)|NOT_FOUND/i;
const LIMITES="https://aistudio.google.com/usage";
const DOC="https://ai.google.dev/gemini-api/docs/rate-limits";

/* Espera sugerida por Google: «retryDelay": "37s"» o «Please retry in 37.2s». */
function esperaDe(texto){
  const t=String(texto||"");
  const m=t.match(/retry(?:Delay)?"?\s*[:=]?\s*"?(\d+(?:\.\d+)?)\s*s/i)||t.match(/retry in (\d+(?:\.\d+)?)\s*s/i);
  return m?Math.ceil(parseFloat(m[1])*1000):null;
}
const seg=ms=>ms>=60000?Math.round(ms/60000)+" min":Math.max(1,Math.round(ms/1000))+" s";

function base(tipo,ctx,detalle,codigo){
  const d={tipo,cuota:tipo==="cuota"||tipo==="cuota-dia",reintentable:false,espera:null,titulo:"",consejo:"",detalle:String(detalle||"").trim(),codigo:codigo||"",modelo:(ctx&&ctx.modelo)||"",fase:(ctx&&ctx.fase)||""};
  const modelo=d.modelo?"«"+d.modelo+"»":"el modelo";
  if(tipo==="cuota-dia"){
    d.titulo="Cupo diario de Gemini agotado para "+modelo+".";
    d.consejo="No se reintenta para no consumir más cuota. Elija otro modelo en Configuración, espere al reinicio diario (medianoche, hora del Pacífico) o active la facturación del proyecto en Google AI Studio.";
  }else if(tipo==="cuota"){
    d.espera=esperaDe(d.detalle)||60000;
    d.titulo="Límite de uso de Gemini alcanzado para "+modelo+".";
    d.consejo="No se reintenta automáticamente para no agravar el límite. Espere "+seg(d.espera)+" "+(/asistente/.test(d.fase)?"antes de volver a preguntar":"antes de volver a iniciar, desactive las palabras clave en directo durante la sesión")+" o elija otro modelo. Si el aviso persiste, revise el panel de uso de AI Studio: el límite diario puede estar agotado.";
  }else if(tipo==="clave"){
    d.titulo="Google ha rechazado la clave API.";
    d.consejo="Compruebe que la clave está bien copiada, que pertenece a un proyecto con la Generative Language API habilitada y que sus restricciones permiten este uso.";
  }else if(tipo==="modelo"){
    d.titulo="El modelo "+modelo+" no está disponible para esta clave.";
    d.consejo="Elija otro modelo en Configuración. La disponibilidad de los modelos de vista previa depende de la cuenta y de la región.";
  }else if(tipo==="red"){
    d.reintentable=true;
    d.titulo="Conexión interrumpida.";
    d.consejo="Suele deberse a la red o a un corte transitorio del proveedor. Se intentará recuperar la sesión.";
  }else if(tipo==="proveedor"){
    d.reintentable=true;
    d.titulo="Error transitorio del proveedor.";
    d.consejo="Google ha cerrado la sesión por una incidencia interna. Se intentará recuperar la sesión con espera progresiva.";
  }else if(tipo==="datos"){
    d.titulo="Google ha rechazado algún dato o ajuste de la sesión.";
    d.consejo="Revise el modelo y los ajustes avanzados de Configuración; algunos parámetros no son compatibles con todos los modelos.";
  }else{
    d.titulo="La conexión con Gemini se ha cerrado.";
    d.consejo="Si se repite, cambie de modelo o espere unos minutos.";
  }
  return d;
}

/* Cierre del WebSocket de la Live API. */
function cierre(code,reason,ctx){
  code=Number(code)||0; const r=String(reason||"");
  let tipo;
  if(RE_CUOTA.test(r)) tipo=RE_DIA.test(r)?"cuota-dia":"cuota";
  else if(RE_CLAVE.test(r)) tipo="clave";
  else if(RE_MODELO.test(r)) tipo="modelo";
  else if(code===1007) tipo="datos";
  else if(code===1008) tipo=r?"otro":"clave";
  else if(code===1006||code===1001) tipo="red";
  else if(code===1011||code===1013||code===1012) tipo="proveedor";
  else tipo="otro";
  return base(tipo,ctx,r,"WebSocket "+(code||"desconocido"));
}

/* Respuesta HTTP de la API (texto o token efímero). */
function http(status,texto,ctx){
  const t=String(texto||""); let tipo;
  if(status===429||RE_CUOTA.test(t)) tipo=RE_DIA.test(t)?"cuota-dia":"cuota";
  else if(status===401||status===403||(status===400&&RE_CLAVE.test(t))) tipo="clave";
  else if(status===404) tipo="modelo";
  else if(status>=500) tipo="proveedor";
  else tipo="otro";
  return base(tipo,ctx,t,"HTTP "+status);
}

/* Pausa global de llamadas auxiliares (palabras clave) tras un 429. */
let pausaHasta=0, pausaMotivo="";
function pausa(ms,motivo){ const h=Date.now()+Math.max(0,ms||0); if(h>pausaHasta){pausaHasta=h;pausaMotivo=motivo||""} }
const enPausa=()=>Math.max(0,pausaHasta-Date.now());
const motivoPausa=()=>enPausa()?pausaMotivo:"";
function levanta(){pausaHasta=0;pausaMotivo=""}

/* Texto plano del diagnóstico (registro, consola, TXT). */
function texto(d){
  return d.titulo+" "+d.consejo+(d.detalle||d.codigo?" Detalle: "+[d.codigo,d.modelo&&("modelo "+d.modelo),d.fase,d.detalle].filter(Boolean).join(" · ")+".":"");
}

/* Panel de diagnóstico: título, consejo, enlace a límites y respuesta íntegra del proveedor en un desplegable copiable. */
function muestra(el,d){
  if(!el) return;
  el.textContent="";
  el.classList.add("diag"); el.dataset.tipo=d.tipo;
  const t=document.createElement("strong"); t.textContent=d.titulo;
  const c=document.createElement("span"); c.textContent=" "+d.consejo+" ";
  el.append(t,c);
  if(d.cuota){ const a=document.createElement("a"); a.href=LIMITES; a.target="_blank"; a.rel="noopener noreferrer"; a.textContent="Ver uso en AI Studio"; const b=document.createElement("a"); b.href=DOC; b.target="_blank"; b.rel="noopener noreferrer"; b.textContent="Límites de la API"; el.append(a," · ",b); }
  if(d.detalle||d.codigo){
    const det=document.createElement("details"), s=document.createElement("summary"), pre=document.createElement("pre"), cp=document.createElement("button");
    s.textContent="Respuesta completa del proveedor";
    pre.textContent=[d.codigo&&("Código: "+d.codigo),d.modelo&&("Modelo: "+d.modelo),d.fase&&("Fase: "+d.fase),"Hora: "+new Date().toLocaleString("es-ES"),"Mensaje: "+(d.detalle||"(sin mensaje)")].filter(Boolean).join("\n");
    cp.type="button"; cp.className="quiet"; cp.textContent="Copiar diagnóstico";
    cp.onclick=()=>{ try{ navigator.clipboard.writeText(pre.textContent); cp.textContent="Copiado"; setTimeout(()=>cp.textContent="Copiar diagnóstico",1500);}catch(e){} };
    det.append(s,pre,cp); el.append(det);
  }
}

/* Estilo mínimo del panel, válido para ambas páginas. */
if(typeof document!=="undefined"&&!document.getElementById("diag-css")){
  const st=document.createElement("style"); st.id="diag-css";
  st.textContent=".diag{display:block;border-left:3px solid #c91820;padding:10px 12px;margin:12px 0;background:rgba(201,24,32,.05);line-height:1.5;text-align:left}"+
   ".diag strong{display:block;margin-bottom:2px}.diag a{color:inherit;text-decoration:underline}"+
   ".diag details{margin-top:8px}.diag summary{cursor:pointer;font-size:.9em}"+
   ".diag pre{white-space:pre-wrap;word-break:break-word;font:12px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;margin:8px 0;padding:8px;background:rgba(0,0,0,.04)}"+
   ".diag button{font-size:12px;padding:2px 0}";
  (document.head||document.documentElement).appendChild(st);
}

root.Cuota={cierre,http,esperaDe,pausa,enPausa,motivoPausa,levanta,texto,muestra,RE_CUOTA,RE_DIA};
})(typeof window!=="undefined"?window:globalThis);
