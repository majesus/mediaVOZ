/* Conversación por voz del asistente con Gemini Live. Reutiliza el núcleo común (gemini-live.js), la puerta de ruido y las ondas,
   y atiende las mismas herramientas que la conversación escrita.
   Uso: const v=VozAsistente.crea({...}); await v.inicia(); v.escribe(texto); v.silencia(true); v.detiene(); */
(function(root){
"use strict";
const WORKLET=`registerProcessor('cap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Int16Array(480);this.n=0}process(i){const c=i[0]?.[0];if(c)for(const x of c){this.b[this.n++]=Math.max(-32768,Math.min(32767,x*32768));if(this.n===480){this.port.postMessage(this.b.buffer,[this.b.buffer]);this.b=new Int16Array(480);this.n=0}}return true}})`;
const b64=buf=>{let s="";const u=new Uint8Array(buf);for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s);};
const LIMITE_MS=30*60000;
/* o: {clave, modelo, voz, instrucciones, herramientas:[], atiende(llamadas,signal), resumen(), alEstado(texto,modo), alTexto(rol,texto), alTurno(), alFin(mensaje,diag), ondas} */
function crea(o){
  let ws=null, viva=false, lista=false, mic=null, entrada=null, salida=null, anIn=null, anOut=null, nodo=null, siguiente=0, raf=0, handle=null, reintentos=0, ultimoOk=0, consultas=0, silencio=false, turnoModelo=false, plazo=0, espera=0, tope=0, primera=true, pendientes=null, corte=new AbortController();
  const fuentes=new Set(), puerta=Puerta.crea({nivel:"normal",maxTurno:60000,hang:500}), guardia=Puerta.guardia({interrumpe:true,sensibilidad:"medium"});
  const envia=m=>{ if(ws?.readyState===1)ws.send(JSON.stringify(m)); };
  const calla=()=>{ for(const s of fuentes)try{s.stop();}catch{} fuentes.clear(); siguiente=0; };
  const sonando=()=>fuentes.size>0;
  function suena(datos){
    const bin=atob(datos), n=bin.length>>1; if(!n)return; const buf=salida.createBuffer(1,n,24000), c=buf.getChannelData(0);
    for(let i=0;i<n;i++){ let v=bin.charCodeAt(2*i)|(bin.charCodeAt(2*i+1)<<8); if(v>=32768)v-=65536; c[i]=v/32768; }
    const s=salida.createBufferSource(); s.buffer=buf; s.connect(anOut); fuentes.add(s); s.onended=()=>fuentes.delete(s); const t=Math.max(salida.currentTime+.03,siguiente); siguiente=t+buf.duration; s.start(t);
  }
  function pinta(){
    if(!viva)return; const a=sonando(), v=puerta.abierta&&!silencio;
    o.ondas?.pinta(a?anOut:anIn,a?"agente":v?"voz":"silencio");
    if(lista)o.alEstado(consultas?"Consultando las fuentes…":a?"El asistente está hablando.":silencio?"Micrófono silenciado.":v?"Le escucho.":"Puede hablar.",a?"agente":"escucha");
    raf=requestAnimationFrame(pinta);
  }
  const setup=()=>({setup:{model:"models/"+o.modelo,generationConfig:{responseModalities:["AUDIO"],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:o.voz}}}},
    systemInstruction:{parts:[{text:o.instrucciones}]},inputAudioTranscription:{},outputAudioTranscription:{},
    realtimeInputConfig:{activityHandling:"START_OF_ACTIVITY_INTERRUPTS",automaticActivityDetection:{disabled:false,endOfSpeechSensitivity:"END_SENSITIVITY_HIGH",prefixPaddingMs:120,silenceDurationMs:1000}},
    ...(o.herramientas.length?{tools:[{functionDeclarations:GeminiLive.conComportamiento(o.herramientas,o.modelo)}]}:{}),contextWindowCompression:{slidingWindow:{}},sessionResumption:handle?{handle}:{}}});
  async function conecta(){
    lista=false; const tk=await GeminiLive.token({clave:o.clave,modelo:o.modelo,nuevaSesionMs:90000,expiraMs:LIMITE_MS+120000,signal:AbortSignal.any([corte.signal,AbortSignal.timeout(20000)])}); if(!viva)return;
    const mio=ws=new WebSocket(GeminiLive.urlWs(tk)), dec=new TextDecoder(); mio.binaryType="arraybuffer";
    clearTimeout(plazo); plazo=setTimeout(()=>{ if(ws===mio&&!lista)fin("No se confirmó la conexión de voz a tiempo."); },20000);
    mio.onopen=()=>mio.send(JSON.stringify(setup()));
    mio.onmessage=ev=>{ if(ws!==mio||!viva)return; try{ recibe(JSON.parse(typeof ev.data==="string"?ev.data:dec.decode(ev.data)),mio); }catch(e){ fin("No se pudo procesar la respuesta de voz."); } };
    mio.onclose=ev=>{
      if(ws!==mio||!viva)return; lista=false; ws=null; calla(); puerta.reinicia(); turnoModelo=false;
      const p=GeminiLive.politicaCierre(ev,{modelo:o.modelo,listo:!primera,reintentos,ultimoOk,permiteReintento:!primera}); reintentos=p.reintentos; ultimoOk=0;
      if(p.accion==="terminar")return fin("La conversación por voz se ha cerrado.",p.diag);
      o.alEstado("Se ha cortado la conexión. Reconectando…","espera"); clearTimeout(espera); espera=setTimeout(()=>{ if(viva)conecta().catch(e=>fin(e.message,e.diag)); },p.espera);
    };
  }
  function recibe(m,mio){
    if(m.error)return fin("Error del proveedor de voz.",Cuota.http(Number(m.error.code)||0,m.error.message||"",{modelo:o.modelo,fase:"conversación por voz"}));
    if(m.setupComplete){
      clearTimeout(plazo); lista=true; ultimoOk=Date.now();
      if(primera){ primera=false; tope=setTimeout(()=>fin("Se alcanzó el límite de 30 minutos. Puede iniciar otra conversación; el contexto se conserva."),LIMITE_MS);
        envia({realtimeInput:{text:o.resumen()?"[Aviso del sistema] La persona pasa a hablar por voz. Saluda en una frase breve, sin presentarte de nuevo, y pregunta cómo continuar.\nConversación previa:\n"+o.resumen():"[Aviso del sistema] Comienza la conversación: preséntate en una frase, di en qué puedes ayudar en este espacio y espera."}}); }
      else envia({realtimeInput:{text:"[Aviso del sistema] La conexión se ha recuperado tras un corte técnico. Continúa donde estabais, sin saludar.\n"+(pendientes?"Resultado de la consulta que quedó a medias:\n"+JSON.stringify(pendientes).slice(0,6000)+"\n":"")+"Últimos turnos:\n"+o.resumen()}});
      pendientes=null; return;
    }
    const r=m.sessionResumptionUpdate; if(r?.resumable&&r.newHandle)handle=r.newHandle;
    if(m.toolCall?.functionCalls)void consulta(m.toolCall.functionCalls,mio);
    const c=m.serverContent; if(!c)return;
    if(c.interrupted){ calla(); turnoModelo=false; o.alTurno(); }
    if(c.inputTranscription?.text)o.alTexto("persona",c.inputTranscription.text.replace(/<noise>|<ctrl\d+>/gi,""));
    if(c.outputTranscription?.text)o.alTexto("asistente",c.outputTranscription.text.replace(/<ctrl\d+>/gi,""));
    if(!c.interrupted)for(const p of c.modelTurn?.parts||[])if(p.inlineData?.mimeType?.startsWith("audio/pcm"))suena(p.inlineData.data);
    if(c.modelTurn)turnoModelo=true; if(c.turnComplete){ turnoModelo=false; o.alTurno(); }
  }
  async function consulta(llamadas,mio){
    consultas++;
    try{
      const partes=await o.atiende(llamadas,corte.signal); if(!viva)return; const functionResponses=partes.map(p=>p.functionResponse);
      if(ws===mio&&mio.readyState===1)envia({toolResponse:{functionResponses}}); else pendientes=functionResponses;
    }catch(e){ if(viva)fin(e.message||"Ha fallado una consulta.",e.diag); }
    finally{ consultas--; }
  }
  function fin(mensaje,diag){
    if(!viva)return; viva=lista=false; corte.abort(); for(const t of [plazo,espera,tope])clearTimeout(t); cancelAnimationFrame(raf); calla();
    if(nodo)nodo.port.onmessage=null; mic?.getTracks().forEach(t=>t.stop()); entrada?.close().catch(()=>{}); salida?.close().catch(()=>{}); const w=ws; ws=null; try{w?.close();}catch{}
    o.ondas?.reposo(); o.alFin(mensaje||"",diag);
  }
  async function inicia(){
    viva=true; o.alEstado("Preparando el micrófono…","espera");
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw Error("Este navegador no permite usar el micrófono en esta página. Ábrala con HTTPS o desde localhost.");
      salida=new AudioContext({sampleRate:24000}); entrada=new AudioContext({sampleRate:16000}); await Promise.all([salida.resume(),entrada.resume()]);
      const m=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}}); if(!viva){ m.getTracks().forEach(t=>t.stop()); return; } mic=m;
      anOut=salida.createAnalyser(); anOut.fftSize=256; anOut.connect(salida.destination); anIn=entrada.createAnalyser(); anIn.fftSize=256; const f=entrada.createMediaStreamSource(mic); f.connect(anIn);
      await entrada.audioWorklet.addModule("data:application/javascript;base64,"+btoa(WORKLET)); if(!viva)return; nodo=new AudioWorkletNode(entrada,"cap"); f.connect(nodo);
      nodo.port.onmessage=e=>{
        /* Durante una consulta no se envía audio: el modelo espera el resultado y Google cierra la sesión (1007) si llega voz. */
        if(!lista||silencio||consultas||ws?.bufferedAmount>64000)return; const p=puerta.proceso(e.data,sonando()); if(turnoModelo&&!puerta.abierta)return;
        for(const x of p)for(const y of guardia.proceso(x,sonando()))envia({realtimeInput:{audio:{mimeType:"audio/pcm;rate=16000",data:b64(y)}}});
      };
      raf=requestAnimationFrame(pinta); o.alEstado("Conectando…","espera"); await conecta();
    }catch(e){ fin(e.name==="NotAllowedError"?"Permita el acceso al micrófono para conversar por voz.":e.name==="NotFoundError"?"No se ha encontrado ningún micrófono.":e.message,e.diag); }
  }
  return {inicia,detiene:()=>fin("Conversación por voz finalizada."),escribe:t=>{ if(!lista)return false; calla(); envia({realtimeInput:{text:t}}); return true; },silencia:v=>{ silencio=v; if(v)envia({realtimeInput:{audioStreamEnd:true}}); },get activa(){ return viva; },get lista(){ return lista; }};
}
root.VozAsistente={crea};
})(window);
