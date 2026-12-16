/* Proveedor local para el entrevistador: Ollama (texto) + reconocimiento y síntesis de voz.
   Ollama recibe y devuelve texto; la voz la aportan el STT y el TTS elegidos:
   - STT «webspeech»: reconocimiento del navegador. En Chrome el audio lo procesa Google; no es local.
   - STT «http»: servidor compatible con OpenAI (POST /audio/transcriptions) en este equipo, p. ej. faster-whisper-server. Local.
   - TTS «speechsynthesis»: voces del sistema operativo. Local.
   - TTS «http»: servidor compatible con OpenAI (POST /audio/speech) en este equipo, p. ej. Kokoro-FastAPI. Local.
   Solo se aceptan direcciones del propio equipo (localhost, 127.0.0.1).
   Uso: Local.configura({...}); Local.activo(); Local.motor({...}); Local.llamaTexto(prompt, schema, opc). */
(function(root){
"use strict";

const THINKING=/qwen3|deepseek-r1|gpt-oss|magistral|phi4-reasoning/i;

/* ───────── Utilidades puras (se prueban con Node) ───────── */

/* Quita bloques <think>…</think> de un flujo de texto, aunque las etiquetas lleguen partidas. */
class ThinkFilter{
  constructor(){ this.dentro=false; this.resto=""; }
  push(trozo){
    let t=this.resto+trozo, sal=""; this.resto="";
    for(;;){
      if(this.dentro){
        const c=t.indexOf("</think>");
        if(c<0){ this.resto=t.slice(-8); return sal; }
        t=t.slice(c+8); this.dentro=false;
      }else{
        const a=t.indexOf("<think>");
        if(a<0){
          const p=t.lastIndexOf("<");
          if(p>=0&&"<think>".startsWith(t.slice(p))){ this.resto=t.slice(p); t=t.slice(0,p); }
          return sal+t;
        }
        sal+=t.slice(0,a); t=t.slice(a+7); this.dentro=true;
      }
    }
  }
  flush(){ const r=this.dentro?"":this.resto; this.resto=""; return r; }
}

const ABREV=/\b(?:Sr|Sra|Dr|Dra|Prof|etc|p\.ej|pág|núm)\.$/i;
/* Separa frases completas de un búfer en streaming. «final» vacía el resto. */
function splitSentences(buffer,final){
  const frases=[]; let resto=String(buffer||"");
  // Una abreviatura no debe bloquear las frases completas que siguen.
  const limites=/[.!?…]+["»”)\]]*(?:\s+|$)/g;
  let desde=0;
  for(const m of resto.matchAll(limites)){
    const fin=m.index+m[0].length;
    if(!final&&fin===resto.length&&!/\s$/.test(m[0])) break;
    const f=resto.slice(desde,fin).trim();
    if(ABREV.test(f)) continue;
    if(f.length>=2) frases.push(f);
    desde=fin;
  }
  resto=resto.slice(desde);
  if(final){ if(resto.trim().length) frases.push(resto.trim()); resto=""; }
  return {sentences:frases,rest:resto};
}

/* Prepara el texto para la voz: sin markdown ni acotaciones. */
function speakable(texto){
  return String(texto||"").replace(/\*+|_{2,}|`+|#+\s*/g,"").replace(/\(\s*(?:sonríe|ríe|risas?|suspira|asiente|pausa(?: breve| larga)?|silencio|tono [^)]{1,40})\s*\)/gi,"").replace(/\s+/g," ").trim();
}

/* Mensajes para Ollama: instrucciones + las últimas intervenciones (siempre empezando por una de la persona). */
function buildMessages({instructions,history,turns}){
  let r=history.slice(-Math.max(2,(turns||12)*2));
  while(r.length&&r[0].role!=="user") r=r.slice(1);
  return [{role:"system",content:instructions},...r];
}

/* Solo direcciones del propio equipo: coherente con la CSP y con la promesa de que nada sale del equipo. */
function urlLocal(u){
  const t=String(u||"").trim().replace(/\/+$/,"");
  if(!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?(\/[A-Za-z0-9._~\/-]*)?$/.test(t))
    throw new Error("Solo se admiten direcciones del propio equipo (localhost o 127.0.0.1). Recibido: «"+t.slice(0,80)+"».");
  return t;
}

/* El esquema de las llamadas de texto usa tipos de Gemini (OBJECT, STRING…); Ollama espera JSON Schema. */
function aJsonSchema(s){
  if(Array.isArray(s)) return s.map(aJsonSchema);
  if(!s||typeof s!=="object") return s;
  const o={};
  for(const [k,v] of Object.entries(s)) o[k]=k==="type"&&typeof v==="string"?v.toLowerCase():aJsonSchema(v);
  return o;
}

/* Distingue «Ollama no está en marcha» de «Ollama responde pero el navegador bloquea esta página» (CORS o acceso a la red local):
   una petición no-cors se resuelve, aunque su respuesta sea opaca, si hay un servidor escuchando. */
async function mensajeConexion(url,fetchImpl){
  const base=urlLocal(url), origen=(root.location&&root.location.origin&&root.location.origin!=="null")?root.location.origin:"el origen de esta página";
  let escucha=false;
  try{ await (fetchImpl||root.fetch.bind(root))(base+"/api/tags",{mode:"no-cors",cache:"no-store",signal:AbortSignal.timeout(3000)}); escucha=true; }catch(e){}
  if(escucha) return "Ollama responde en "+base+", pero el navegador bloquea la petición de esta página. Autorice su origen: configure OLLAMA_ORIGINS="+origen+" y reinicie Ollama (el enlace «¿Cómo instalar y ejecutar Ollama?» muestra el comando para su sistema). Si Chrome solicita permiso para acceder a la red local, permítalo.";
  return "No hay respuesta en "+base+". Compruebe que Ollama está en marcha y que la dirección y el puerto son correctos (por defecto, 11434).";
}

function mensajeOllama(estado,detalle){
  const origen=(root.location&&root.location.origin&&root.location.origin!=="null")?root.location.origin:"el origen de esta página";
  const cors="Configure OLLAMA_ORIGINS="+origen+" y reinicie Ollama.";
  if(estado===403) return "Ollama respondió HTTP 403. "+cors;
  if(estado===404) return "Ollama no encuentra el modelo"+(detalle?": "+detalle:"")+". Instálelo con «ollama pull <modelo>».";
  return "Ollama respondió HTTP "+estado+(detalle?": "+detalle:"")+".";
}

/* Llama a /api/chat con streaming NDJSON. Devuelve el uso de tokens. */
async function streamChat({url,model,messages,options,think,signal,onToken,fetchImpl}){
  fetchImpl=fetchImpl||root.fetch.bind(root);
  const cuerpo={model,messages,stream:true,keep_alive:"30m",options};
  if(think!==undefined&&THINKING.test(model)) cuerpo.think=think;
  /* 120 s por turno, incluida la carga inicial del modelo: un Ollama bloqueado no deja la entrevista colgada. */
  const tope=typeof AbortSignal.timeout==="function"?AbortSignal.timeout(120000):undefined;
  const lim=signal&&tope&&typeof AbortSignal.any==="function"?AbortSignal.any([signal,tope]):(signal||tope);
  const r=await fetchImpl(urlLocal(url)+"/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(cuerpo),signal:lim});
  if(!r.ok){
    const d=await r.text().catch(()=>"");
    throw Object.assign(new Error(mensajeOllama(r.status,d.slice(0,120))),{status:r.status});
  }
  const lector=r.body.getReader(), dec=new TextDecoder(), filtro=new ThinkFilter();
  let pend="", completo=false, uso={prompt_tokens:0,completion_tokens:0};
  const linea=l=>{
    if(!l.trim()) return;
    let d; try{ d=JSON.parse(l); }catch(e){ return; }
    if(d.error) throw new Error(String(d.error).slice(0,160));
    const p=d.message&&d.message.content;
    if(p){ const limpio=filtro.push(p); if(limpio) onToken(limpio); }
    if(d.done===true){ completo=true; uso={prompt_tokens:d.prompt_eval_count||0,completion_tokens:d.eval_count||0}; }
  };
  for(;;){
    const {done,value}=await lector.read(); if(done) break;
    pend+=dec.decode(value,{stream:true});
    const ls=pend.split("\n"); pend=ls.pop(); ls.forEach(linea);
  }
  linea(pend+dec.decode());
  if(!completo) throw new Error("Ollama interrumpió la respuesta antes de confirmar el final del turno.");
  const rest=filtro.flush(); if(rest) onToken(rest);
  return uso;
}

/* Llamada de texto con respuesta JSON estructurada (informe, configuración asistida, palabras clave). */
async function chatJson({url,model,prompt,schema,think,signal,tiempo,fetchImpl}){
  fetchImpl=fetchImpl||root.fetch.bind(root);
  const cuerpo={model,stream:false,keep_alive:"30m",messages:[{role:"user",content:prompt}],options:{temperature:0.3}};
  if(schema) cuerpo.format=aJsonSchema(schema);
  if(THINKING.test(model)) cuerpo.think=think===undefined?false:think;
  const lim=typeof AbortSignal.timeout==="function"?AbortSignal.timeout(tiempo||120000):undefined;
  const sig=signal&&lim&&typeof AbortSignal.any==="function"?AbortSignal.any([signal,lim]):(signal||lim);
  let r;
  try{ r=await fetchImpl(urlLocal(url)+"/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(cuerpo),signal:sig}); }
  catch(e){
    if(e&&(e.name==="TimeoutError"||e.name==="AbortError")) throw Object.assign(new Error("Ollama no respondió a tiempo con el modelo «"+model+"»."),{timeout:true});
    throw new Error("No se pudo conectar con Ollama en "+url+". "+await mensajeConexion(url,fetchImpl));
  }
  if(!r.ok){ const d=await r.text().catch(()=>""); throw Object.assign(new Error(mensajeOllama(r.status,d.slice(0,120))),{status:r.status}); }
  const j=await r.json();
  const t=String((j.message&&j.message.content)||"").replace(/<think>[\s\S]*?<\/think>/g,"").trim();
  if(!t) throw new Error("Respuesta vacía del modelo.");
  try{ return {datos:JSON.parse(t.replace(/^```json\s*|```\s*$/g,"")),modelo:model}; }
  catch(e){ throw new Error("Ollama no devolvió JSON válido; pruebe con un modelo mayor."); }
}

async function listModels(url,fetchImpl,tiempo){
  fetchImpl=fetchImpl||root.fetch.bind(root);
  const base=urlLocal(url), ep=base+"/api/tags";
  let r;
  try{ r=await fetchImpl(ep,{signal:AbortSignal.timeout(tiempo||6000),cache:"no-store"}); }
  catch(e){
    if(e&&e.name==="TimeoutError") throw new Error("La consulta agotó el tiempo. Compruebe que Ollama está en marcha en "+base+".");
    throw new Error(await mensajeConexion(url,fetchImpl));
  }
  if(!r.ok) throw new Error(mensajeOllama(r.status,""));
  const d=await r.json().catch(()=>null);
  if(!d||!Array.isArray(d.models)) throw new Error("La dirección "+ep+" no devolvió el catálogo de Ollama.");
  /* Se excluyen los modelos solo de incrustaciones (bge-m3, nomic-embed-text…): no sirven para conversar. */
  const conversa=m=>!Array.isArray(m.capabilities)||m.capabilities.includes("completion");
  return d.models.filter(m=>m&&typeof m.name==="string"&&conversa(m)).map(m=>({name:m.name,size:m.size||0,herramientas:Array.isArray(m.capabilities)&&m.capabilities.includes("tools"),razona:Array.isArray(m.capabilities)&&m.capabilities.includes("thinking")}));
}

/* ───────── Configuración ───────── */
const cfg={proveedor:"google",url:"http://localhost:11434",modelo:"qwen3.5:9b",think:false,turnos:12,pausaMs:1400,
  stt:"webspeech",sttUrl:"http://localhost:8000/v1",sttModelo:"Systran/faster-whisper-small",
  tts:"speechsynthesis",ttsUrl:"http://localhost:8880/v1",ttsModelo:"kokoro",ttsVoz:"ef_dora",vozSis:""};
/* Voces del sistema en español. Las «en línea» (por ejemplo, las «Natural» de Edge o las de Google en Chrome) suenan mucho mejor que las
   locales, pero envían el texto que dice el asistente al proveedor de la voz; por eso se distinguen y la elección es explícita. */
function vocesSistema(W2){
  const S=(W2||root).speechSynthesis; if(!S||!S.getVoices) return [];
  return (S.getVoices()||[]).filter(v=>/^es([-_]|$)/i.test(v.lang||"")).map(v=>({name:v.name,lang:v.lang,local:!!v.localService,natural:/natural|neural/i.test(v.name)}))
    .sort((a,b)=>(b.natural-a.natural)||(/^es[-_]ES$/i.test(b.lang)-/^es[-_]ES$/i.test(a.lang))||a.name.localeCompare(b.name));
}
/* Elige la voz: la indicada por nombre si existe; si no, la local en español de España; si no, cualquiera en español. */
function elegirVoz(voces,nombre){
  if(nombre){ const e=voces.find(v=>v.name===nombre); if(e) return e; }
  const es=voces.filter(v=>/^es[-_]ES$/i.test(v.lang||""));
  return es.find(v=>v.local)||es[0]||voces.find(v=>v.local)||voces[0]||null;
}
function configura(o){ Object.assign(cfg,o||{}); return cfg; }
const activo=()=>cfg.proveedor==="ollama";

/* Sustituto de llamaTexto de Gemini: mismo contrato, {datos, modelo}. */
async function llamaTexto(prompt,schema,opc){
  opc=opc||{};
  return chatJson({url:cfg.url,model:cfg.modelo,prompt,schema,think:false,tiempo:opc.total||120000,fetchImpl:opc.fetchImpl,signal:opc.signal});
}

/* ───────── Motor de entrevista (navegador) ─────────
   Turnos por relevo, sin interrupción: la persona habla → se transcribe → Ollama responde en streaming → se sintetiza frase a frase →
   al terminar la voz se vuelve a escuchar. El reconocimiento se detiene mientras habla el asistente, de modo que no se transcribe a sí mismo.
   o: {instrucciones(), alUsuario(texto), alAsistente(trozo), alParcial(texto), alVoz(), alTurno(texto), alEstado(texto), alError(error), obtenStream(), opciones() (opciones de Ollama, p. ej. num_ctx), ventana, fetchImpl} */
function motor(o){
  const W=o.ventana||root, fetchImpl=o.fetchImpl||undefined;
  let vivo=false, abort=null, historial=[], voz=Promise.resolve(), pendientes=0, escuchando=false;
  let reconoc=null, temporizador=null, finales="", vad=null;
  const ciclo=new AbortController(), manual=o.modoTurno==="manual", hibrido=o.modoTurno==="hibrido", conBoton=manual||hibrido;
  let faseManual="espera";
  const fase=t=>{faseManual=t;if(conBoton&&o.alFaseManual)o.alFaseManual(t);};
  const audio=new Set();
  const M={get hablando(){ return pendientes>0; },get pensando(){ return !!abort; },cerrando:false};
  const estado=t=>{ if(o.alEstado) o.alEstado(t); };

  /* ── Síntesis ── */
  function falloVoz(e){
    if(!vivo) return;
    M.detiene();
    (o.alFalloVoz||o.alError)?.(e);
  }
  function vozNativa(texto){
    return new Promise(ok=>{
      const s=W.speechSynthesis; if(!s){ falloVoz(new Error("No hay síntesis de voz disponible. Elija otra voz o un servicio local.")); ok(); return; }
      const u=new W.SpeechSynthesisUtterance(texto); u.lang="es-ES";
      /* Se prefieren las voces instaladas en el equipo: las «online» envían el texto a un servicio en la nube. */
      const nat=s.getVoices()||[], el=elegirVoz(vocesSistema(W),cfg.vozSis); if(el){ u.voice=nat.find(x=>x.name===el.name)||null; if(el.lang) u.lang=el.lang; }
      u.onend=()=>ok(); u.onerror=()=>{ falloVoz(new Error("No se pudo reproducir la voz. Revise la salida de audio y la voz seleccionada.")); ok(); }; s.speak(u);
    });
  }
  async function vozHttp(texto){
    const signal=ciclo.signal, limite=AbortSignal.any([signal,AbortSignal.timeout(30000)]);
    const r=await (fetchImpl||W.fetch.bind(W))(urlLocal(cfg.ttsUrl)+"/audio/speech",{method:"POST",signal:limite,headers:{"Content-Type":"application/json"},
      body:JSON.stringify({model:cfg.ttsModelo,voice:cfg.ttsVoz,input:texto,response_format:"wav"})});
    if(!vivo) return;
    if(!r.ok) throw new Error("El servidor de síntesis respondió HTTP "+r.status+".");
    const buf=await r.arrayBuffer(); if(!vivo) return;
    const ctx=new W.AudioContext(), a={ctx,fuente:null,resuelve:null}; audio.add(a);
    try{
      const dec=await ctx.decodeAudioData(buf); if(!vivo) return;
      await new Promise(ok=>{ const s=a.fuente=ctx.createBufferSource(); a.resuelve=ok; s.buffer=dec; s.connect(ctx.destination); s.onended=ok; s.start(); });
    }finally{ if(audio.delete(a)) ctx.close().catch(()=>{}); }
  }
  function encola(frase){
    const t=speakable(frase); if(!t) return;
    pendientes++;
    voz=voz.then(async()=>{ if(!vivo) return; estado("El asistente habla…"); try{ if(cfg.tts==="http") await vozHttp(t); else await vozNativa(t); }catch(e){ falloVoz(e); } }).finally(()=>{ pendientes--; });
  }

  /* ── Reconocimiento ── */
  function detenEscucha(){
    escuchando=false; clearTimeout(temporizador); temporizador=null;
    if(reconoc){ const r=reconoc; reconoc=null; r.onend=r.onerror=r.onresult=null; try{ r.abort(); }catch(e){} }
    if(vad){ clearInterval(vad.h); try{ if(vad.rec){ vad.rec.onstop=null; if(vad.rec.state!=="inactive") vad.rec.stop(); } }catch(e){} try{ vad.ctx?.close().catch(()=>{}); }catch(e){} vad=null; }
    finales="";
  }
  function entrega(texto){
    detenEscucha();
    texto=String(texto||"").trim();
    if(!texto){ if(vivo) escucha(); return; }
    if(o.alUsuario) o.alUsuario(texto);
    void responde(texto);
  }
  function escuchaNavegador(){
    const SR=W.SpeechRecognition||W.webkitSpeechRecognition;
    if(!SR) throw new Error("Este navegador no incluye reconocimiento de voz. Use Chrome o Edge, o elija un servicio de transcripción local por HTTP.");
    const r=reconoc=new SR(); r.lang="es-ES"; r.continuous=true; r.interimResults=true;
    r.onresult=e=>{
      let parcial="";
      for(let i=e.resultIndex;i<e.results.length;i++){ const x=e.results[i]; if(x.isFinal) finales+=x[0].transcript+" "; else parcial+=x[0].transcript; }
      if(o.alParcial) o.alParcial((finales+parcial).trim());
      if(o.alVoz) o.alVoz();
      if(hibrido&&faseManual==="listo"&&(finales.trim()||parcial.trim())) fase("abierto");
      if(!manual&&faseManual!=="procesando"){
        clearTimeout(temporizador);
        if(finales.trim()&&!parcial) temporizador=setTimeout(()=>entrega(finales),cfg.pausaMs);
      }
    };
    r.onerror=e=>{
      if(e.error==="no-speech"||e.error==="aborted") return;
      falloVoz(new Error(["not-allowed","service-not-allowed"].includes(e.error)?"Permita el micrófono y el reconocimiento de voz en el navegador o elija transcripción local.":"Error del reconocimiento de voz: "+e.error));
    };
    r.onend=()=>{ if(vivo&&escuchando&&reconoc===r){
      if(conBoton&&faseManual==="procesando"){ if(!finales.trim()) o.alIncidencia?.("turno_sin_transcripcion"); entrega(finales); }
      else try{ r.start(); }catch(e){ falloVoz(e); }
    } };
    r.start(); if(manual) fase("abierto");
  }
  async function transcribeHttp(blob){
    const f=new W.FormData(); const tipo=blob.type.split(";")[0]; f.append("file",blob,"turno."+(tipo.includes("mp4")?"m4a":tipo.includes("ogg")?"ogg":"webm")); f.append("model",cfg.sttModelo); f.append("language","es"); f.append("response_format","json"); f.append("temperature","0");
    const r=await (fetchImpl||W.fetch.bind(W))(urlLocal(cfg.sttUrl)+"/audio/transcriptions",{method:"POST",body:f,signal:AbortSignal.any([ciclo.signal,AbortSignal.timeout(30000)])});
    if(!r.ok) throw new Error("El servidor de transcripción respondió HTTP "+r.status+".");
    return String((await r.json()).text||"").trim();
  }
  function grabaHttp(V,stream){
    V.trozos=[]; const rec=V.rec=new W.MediaRecorder(stream);
    rec.ondataavailable=e=>{if(e.data.size) V.trozos.push(e.data);};
    rec.onerror=()=>{if(vivo&&vad===V){
      o.alError?.(new Error("No se pudo grabar el turno del micrófono.")); detenEscucha(); escucha();
    }};
    rec.onstop=async()=>{
      if(!vivo||vad!==V) return;
      const b=new Blob(V.trozos,{type:rec.mimeType||"audio/webm"});
      try{
        const txt=b.size?await transcribeHttp(b):"";
        if(vivo&&vad===V){ if(!txt) o.alIncidencia?.("turno_sin_transcripcion"); entrega(txt); }
      }catch(e){ if(vivo&&vad===V){ o.alError?.(e); detenEscucha(); escucha(); } }
    };
    rec.start(1000);
  }
  async function escuchaHttp(){
    const stream=await o.obtenStream(); if(!vivo||!escuchando) return;
    if(manual){const V=vad={rec:null,h:0,trozos:[]};grabaHttp(V,stream);fase("abierto");return;}
    const ctx=new W.AudioContext(), an=ctx.createAnalyser(); an.fftSize=1024;
    ctx.createMediaStreamSource(stream).connect(an);
    const datos=new Float32Array(an.fftSize); const V={ctx,rec:null,h:0,ultima:0,trozos:[]}; vad=V;
    V.h=setInterval(()=>{
      an.getFloatTimeDomainData(datos); let q=0; for(const x of datos) q+=x*x; const rms=Math.sqrt(q/datos.length), t=Date.now();
      if(rms>0.02){ V.ultima=t; if(o.alVoz) o.alVoz();
        if(!V.rec) try{grabaHttp(V,stream);if(hibrido)fase("abierto");}catch(e){o.alError?.(e);detenEscucha();if(hibrido)fase("espera");}
      }
      else if(V.rec&&V.rec.state==="recording"&&t-V.ultima>cfg.pausaMs){ clearInterval(V.h); if(hibrido)fase("procesando"); V.rec.stop(); }
    },100);
  }
  function escucha(){
    if(!vivo) return;
    if(manual){ fase("listo"); estado("Pulse «Empezar a hablar» cuando esté listo."); return; }
    if(hibrido) fase("listo");
    comienzaEscucha();
  }
  function comienzaEscucha(){
    escuchando=true; estado("Escuchando…");
    const error=falloVoz;
    try{ if(cfg.stt==="http") void escuchaHttp().catch(error); else escuchaNavegador(); }
    catch(e){ error(e); }
  }
  M.abreTurno=()=>{if(!vivo||!manual||faseManual!=="listo")return;fase("espera");comienzaEscucha();};
  M.cierraTurno=()=>{
    if(!vivo||!conBoton||faseManual!=="abierto") return;
    clearTimeout(temporizador); temporizador=null;
    fase("procesando"); estado("Transcribiendo el turno…");
    try{
      if(vad?.rec?.state==="recording"){clearInterval(vad.h);vad.rec.stop();}
      else if(reconoc){
        reconoc.stop();
        // La API puede tardar en entregar el último resultado definitivo.
        if(faseManual==="procesando") temporizador=setTimeout(()=>{if(faseManual==="procesando"){o.alIncidencia?.("fin_reconocimiento_sin_confirmar");entrega(finales);}},3000);
      }else entrega("");
    }catch(e){o.alError?.(e);detenEscucha();escucha();}
  };

  /* ── Turno del asistente ── */
  async function responde(contenido){
    if(!vivo) return;
    detenEscucha(); fase("espera");
    historial.push({role:"user",content:contenido});
    const ac=abort=new AbortController(); estado("El asistente piensa…");
    let buf="", total="";
    try{
      await streamChat({url:cfg.url,model:cfg.modelo,think:cfg.think,signal:ac.signal,fetchImpl,options:o.opciones?o.opciones():undefined,
        messages:buildMessages({instructions:o.instrucciones(),history:historial,turns:cfg.turnos}),
        onToken:t=>{ total+=t; buf+=t; const r=splitSentences(buf,false); buf=r.rest; r.sentences.forEach(encola); if(o.alAsistente) o.alAsistente(t); }});
      splitSentences(buf,true).sentences.forEach(encola);
    }catch(e){
      abort=null;
      if(!vivo||(e&&e.name==="AbortError")) return;
      historial.pop();
      if(o.alError) o.alError(e,total);
      await voz; if(vivo) escucha(); return;
    }
    abort=null;
    if(total.trim()) historial.push({role:"assistant",content:total.trim()}); else historial.pop();
    await voz;
    if(!vivo) return;
    if(o.alTurno) o.alTurno(total);
    if(vivo&&!M.cerrando) escucha();
  }

  M.inicia=texto=>{ vivo=true; historial=[]; return responde(texto||"Inicia la entrevista."); };
  M.aviso=texto=>responde(texto);
  M.detiene=()=>{
    if(ciclo.signal.aborted) return;
    vivo=false; fase("espera"); ciclo.abort(); if(abort) abort.abort(); detenEscucha();
    for(const a of audio){ if(a.fuente) try{ a.fuente.stop(); }catch(e){} a.resuelve?.(); a.ctx.close().catch(()=>{}); }
    audio.clear();
    try{ W.speechSynthesis&&W.speechSynthesis.cancel(); }catch(e){}
  };
  M.historial=()=>historial.slice();
  return M;
}

root.Local={cfg,configura,activo,llamaTexto,motor,listModels,streamChat,chatJson,urlLocal,aJsonSchema,ThinkFilter,splitSentences,speakable,buildMessages,THINKING,vocesSistema,elegirVoz};
})(typeof window!=="undefined"?window:globalThis);
