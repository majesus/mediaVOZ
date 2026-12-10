/* Núcleo común de conexión con Gemini Live, compartido por Live Lab y el entrevistador.
   Aquí vive lo que no depende de la pantalla: modelos y voces disponibles, token efímero, dirección del WebSocket
   y la política ante un cierre (reintentar o terminar, con diagnóstico). Cada pantalla aporta solo su interfaz.
   Uso: GeminiLive.token({clave,modelo,nuevaSesionMs,expiraMs}) · GeminiLive.urlWs(token) · GeminiLive.politicaCierre(evento,estado) */
(function(root){
"use strict";

/* Orden de presentación en los desplegables. Cada pantalla conserva su modelo por defecto. */
const MODELOS=[
  {id:"gemini-4-live",nota:"Gemini 4 Live"},
  {id:"gemini-3.8-live",nota:"Gemini 3.8 Live"},
  {id:"gemini-3.8-live-extended-thinking",nota:"Gemini 3.8 Live · razonamiento ampliado"},
  {id:"gemini-3.1-flash-live-preview",nota:"Gemini 3.1 Flash Live (vista previa)"},
  {id:"gemini-2.5-flash-native-audio-preview-12-2025",nota:"Gemini 2.5 Flash · audio nativo (anterior)"}
];
const VOCES=["Kore","Charon","Aoede","Puck","Zephyr"];
const ESPERAS=[1500,4000,9000];          /* reintentos transitorios: 3 intentos con espera progresiva */
const ESTABLE_MS=120000;                 /* tras 2 minutos conectado, el contador de reintentos se reinicia */

const ENDPOINT_TOKEN="https://generativelanguage.googleapis.com/v1beta/auth_tokens";
const ENDPOINT_WS="wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=";
const iso=ms=>new Date(ms).toISOString();

/* Token efímero de un solo uso: la clave solo se usa aquí; la conversación viaja con el token. */
async function token({clave,modelo,nuevaSesionMs,expiraMs,fetchImpl}){
  const f=fetchImpl||root.fetch.bind(root), ahora=Date.now();
  const r=await f(ENDPOINT_TOKEN,{method:"POST",credentials:"omit",cache:"no-store",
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

root.GeminiLive={MODELOS,VOCES,ESPERAS,token,urlWs,politicaCierre};
})(typeof window!=="undefined"?window:globalThis);
