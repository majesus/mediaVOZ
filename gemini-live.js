/* Núcleo común de conexión con Gemini Live, compartido por Live Lab y el entrevistador.
   Aquí vive lo que no depende de la pantalla: modelos y voces disponibles, token efímero, dirección del WebSocket
   y la política ante un cierre (reintentar o terminar, con diagnóstico). Cada pantalla aporta solo su interfaz.
   Uso: GeminiLive.token({clave,modelo,nuevaSesionMs,expiraMs}) · GeminiLive.urlWs(token) · GeminiLive.politicaCierre(evento,estado) */
(function(root){
"use strict";

/* Modelos de conversación. Contrastado con la documentación de Google (ai.google.dev y aistudio.google.com/docs, 17-12-2026):
   gemini-live-1 (estable desde diciembre de 2026) es «la actualización recomendada para producción» desde gemini-4-live, gemini-3.8-live y
   gemini-3.8-live-extended-thinking, y funciona en el mismo WebSocket BidiGenerateContent; no se ha probado aún con esta aplicación, de modo que
   gemini-3.8-live sigue siendo el modelo inicial, el de la configuración ya verificada. gemini-4-live sigue disponible sin fecha de retirada.
   gemini-3.1-flash-live-preview y gemini-2.5-flash-native-audio-preview-12-2025 figuran como anteriores, con retirada prevista desde el 17-11-2026.
   gemini-live-duplex-1 no se ofrece: usa otra API (Live Interactions, sesiones con store:false y WebRTC o WebSocket propio) y está optimizado para inglés. */
const MODELO_INICIAL="gemini-3.8-live";
const MODELOS=[
  {id:"gemini-3.8-live",nota:"Gemini 3.8 Live (modelo inicial; configuración verificada)"},
  {id:"gemini-live-1",nota:"Gemini Live 1 (estable; recomendado por Google; sin probar aún aquí)"},
  {id:"gemini-3.8-live-extended-thinking",nota:"Gemini 3.8 Live · razonamiento ampliado"},
  {id:"gemini-4-live",nota:"Gemini 4 Live (vista previa)"},
  {id:"gemini-3.1-flash-live-preview",nota:"Gemini 3.1 Flash Live (anterior; retirada prevista)"},
  {id:"gemini-2.5-flash-native-audio-preview-12-2025",nota:"Gemini 2.5 Flash · audio nativo (anterior; retirada prevista)"}
];
/* Con gemini-3.8-live las herramientas son asíncronas por defecto: el modelo sigue hablando mientras se ejecutan. Las de estas pantallas
   (reservas, consultas, documentación) necesitan que el modelo espere el resultado, así que se declaran BLOQUEANTES (compatible según Google).
   gemini-3.8-live-extended-thinking solo admite el modo asíncrono y los modelos anteriores ya esperan: ahí no se toca. Para gemini-live-1 la
   documentación no precisa el campo, de modo que no se envía (un campo no admitido cerraría la sesión). */
const bloqueante=modelo=>modelo==="gemini-3.8-live";
const conComportamiento=(declaraciones,modelo)=>bloqueante(modelo)?declaraciones.map(d=>({...d,behavior:"BLOCKING"})):declaraciones;
const VOCES=["Kore","Charon","Aoede","Puck","Zephyr"];
const ESPERAS=[1500,4000,9000];          /* reintentos transitorios: 3 intentos con espera progresiva */
const ESTABLE_MS=120000;                 /* tras 2 minutos conectado, el contador de reintentos se reinicia */

const ENDPOINT_TOKEN="https://generativelanguage.googleapis.com/v1beta/auth_tokens";
const ENDPOINT_WS="wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=";
const iso=ms=>new Date(ms).toISOString();

/* Token efímero de un solo uso: la clave solo se usa aquí; la conversación viaja con el token. */
async function token({clave,modelo,nuevaSesionMs,expiraMs,fetchImpl,signal}){
  const f=fetchImpl||root.fetch.bind(root), ahora=Date.now();
  const r=await f(ENDPOINT_TOKEN,{method:"POST",credentials:"omit",cache:"no-store",signal,
    headers:{"Content-Type":"application/json","x-goog-api-key":clave},
    body:JSON.stringify({uses:1,newSessionExpireTime:iso(ahora+(nuevaSesionMs||90000)),expireTime:iso(ahora+(expiraMs||12*60000))})});
  if(!r.ok){
    let t=""; try{ t=(await r.json())?.error?.message||""; }catch(e){}
    const d=root.Cuota.http(r.status,t,{modelo,fase:"solicitud del token temporal"});
    throw Object.assign(new Error(root.Cuota.texto(d)),{diag:d});
  }
  const j=await r.json();
  if(!j.name) throw new Error("Token temporal vacío");
  return j.name;
}

const urlWs=tk=>ENDPOINT_WS+encodeURIComponent(tk);

/* Política ante un cierre del WebSocket.
   evento: {code,reason}. estado: {modelo, listo, reintentos, ultimoOk, permiteReintento}.
   Devuelve {accion:"reintentar"|"terminar", espera, reintentos, diag}. Un cierre por cuota, clave o modelo nunca se reintenta:
   reconectar consume más cuota y no lo resuelve. */
function politicaCierre(evento,estado){
  const C=root.Cuota, e=estado||{};
  const diag=C.cierre(evento.code,evento.reason,{modelo:e.modelo,fase:e.listo?"durante la conversación":"al abrir la conexión"});
  let n=e.reintentos||0;
  if(e.ultimoOk&&Date.now()-e.ultimoOk>ESTABLE_MS) n=0;
  if(e.permiteReintento&&diag.reintentable&&n<ESPERAS.length)
    return {accion:"reintentar",espera:ESPERAS[n],reintentos:n+1,diag};
  if(diag.reintentable) diag.consejo="Se agotaron los reintentos automáticos. Vuelva a iniciar la sesión; si se repite, cambie de modelo en Configuración o espere unos minutos.";
  if(diag.cuota) C.pausa(diag.tipo==="cuota-dia"?1800000:(diag.espera||60000),diag.titulo);
  return {accion:"terminar",espera:0,reintentos:n,diag};
}

/* Ajustes compartidos entre pantallas (misma página de origen): modelo, voz y proveedor. Nunca claves ni conversaciones.
   Se guardan en el navegador de la persona; si el almacenamiento no está disponible, todo sigue funcionando sin recordar. */
const CLAVE_AJUSTES="mediaVOZ.ajustes.v1";
const PROVEEDORES=["google","ollama"];
function valida(o){
  const r={}; if(!o||typeof o!=="object") return r;
  if(typeof o.modelo==="string"&&/^[A-Za-z0-9][\w.:-]{0,79}$/.test(o.modelo)) r.modelo=o.modelo;
  if(typeof o.voz==="string"&&VOCES.includes(o.voz)) r.voz=o.voz;
  if(typeof o.proveedor==="string"&&PROVEEDORES.includes(o.proveedor)) r.proveedor=o.proveedor;
  if(o.local&&typeof o.local==="object"){
    const l={}; for(const k of ["url","modelo","stt","sttUrl","sttModelo","tts","ttsUrl","ttsModelo","ttsVoz","vozSis"]) if(typeof o.local[k]==="string"&&o.local[k].length<=200) l[k]=o.local[k];
    r.local=l;
  }
  return r;
}
const almacen=()=>{ try{ return root.localStorage||null; }catch(e){ return null; } };
const ajustes={
  lee(){ const a=almacen(); if(!a) return {}; try{ return valida(JSON.parse(a.getItem(CLAVE_AJUSTES)||"{}")); }catch(e){ return {}; } },
  guarda(parcial){
    const a=almacen(); if(!a) return false;
    try{ const nuevo=valida(Object.assign({},ajustes.lee(),parcial)); a.setItem(CLAVE_AJUSTES,JSON.stringify(nuevo)); return true; }catch(e){ return false; }
  },
  borra(){ const a=almacen(); if(a) try{ a.removeItem(CLAVE_AJUSTES); }catch(e){} },
  CLAVE:CLAVE_AJUSTES
};

root.GeminiLive={MODELOS,MODELO_INICIAL,bloqueante,conComportamiento,VOCES,ESPERAS,token,urlWs,politicaCierre,ajustes};
})(typeof window!=="undefined"?window:globalThis);
