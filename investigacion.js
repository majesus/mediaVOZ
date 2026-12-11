/* Registro de investigación en memoria: no persiste ni transmite datos. */
(function(root){
"use strict";
const LIMITE=64*1024*1024;
function ficha({id,caso,version,proveedor,modelo,voz,transcripcion,modo,grabar,configuracion}, ahora=()=>new Date()){
  const creada=ahora();
  const datos={esquema:"mediaVOZ.ficha/1",id,caso,
    guion:{version:version||null,sha256:null},ordenAsignado:null,
    motores:{proveedor,conversacion:modelo,voz,transcripcion,informe:null},
    modoTurno:modo,configuracion,creada:creada.toISOString(),inicio:null,fin:null,duracionMs:null,estado:"preparando",
    audio:{solicitado:!!grabar,consentimientoEspecifico:!!grabar,canal:"micrófono",inicio:null,fin:null,desfaseRespectoEntrevistaMs:null,estado:grabar?"pendiente":"no_solicitado",tipo:null,bytes:0},
    incidencias:[],fragmentosOmitidosPorRed:0};
  const ms=()=>Math.max(0,ahora().getTime()-creada.getTime());
  return {
    datos,
    inicio(){if(datos.estado!=="preparando") return; datos.inicio=ahora().toISOString(); datos.estado="en_curso";},
    evento(tipo,detalle){datos.incidencias.push({msDesdePreparacion:ms(),tipo,...(detalle?{detalle}:{})});},
    termina(estado){
      if(datos.fin) return;
      const t=ahora();datos.fin=t.toISOString();datos.estado=estado;
      datos.duracionMs=datos.inicio?Math.max(0,t.getTime()-Date.parse(datos.inicio)):null;
    },
    exporta(){return JSON.stringify(datos,null,2)+"\n";}
  };
}
async function huella(guion){
  const c=root.crypto;
  if(!c?.subtle) return null;
  try{const b=await c.subtle.digest("SHA-256",new TextEncoder().encode(guion));return Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,"0")).join("");}
  catch{return null;}
}
function grabador({stream,registro,env=root,tope=LIMITE,ahora=()=>new Date(),alActualizar=()=>{}}){
  const a=registro.datos.audio;
  let rec, partes=[], n=0, blob=null, detenido=false, desechado=false, parcial=false, deteniendo=false, topeFin;
  const notifica=()=>alActualizar(a,blob);
  const cierra=()=>{
    if(desechado||detenido) return; clearTimeout(topeFin); detenido=true; a.fin=ahora().toISOString();
    a.tipo=rec?.mimeType||partes[0]?.type||null;
    blob=n?new Blob(partes,{type:a.tipo||"application/octet-stream"}):null; a.bytes=blob?.size||0;
    partes=[]; a.estado=blob?(parcial?"parcial":"listo"):"sin_audio";
    notifica();
  };
  function para(){
    if(!rec||detenido||deteniendo) return;
    deteniendo=true;
    if(!desechado){a.estado="cerrando";notifica();}
    topeFin=setTimeout(()=>{if(!desechado){parcial=true;registro.evento("audio_sin_confirmacion_de_cierre");cierra();}},2500);
    if(rec.state!=="inactive")try{rec.stop();}catch{parcial=true;cierra();}
  }
  try{
    if(!a.solicitado) throw Error("No se solicitó la grabación.");
    if(typeof env.MediaRecorder!=="function") throw Error("Este navegador no permite grabación local.");
    rec=new env.MediaRecorder(stream);
    rec.ondataavailable=({data})=>{
      if(desechado||detenido||!data?.size) return;
      if(n+data.size>tope){
        if(!parcial) registro.evento("limite_audio_local","Grabación detenida por el límite de memoria.");
        parcial=true; para();return;
      }
      partes.push(data); n+=data.size;
    };
    rec.onstop=cierra;
    rec.onerror=()=>{parcial=true;registro.evento("error_audio_local","La grabación no terminó correctamente.");para();};
    rec.start(1000);a.inicio=ahora().toISOString();
    if(registro.datos.inicio) a.desfaseRespectoEntrevistaMs=Date.parse(a.inicio)-Date.parse(registro.datos.inicio);
    a.estado="grabando";
  }catch(e){a.estado="no_disponible"; registro.evento("audio_local_no_disponible",e.message);}
  notifica();
  return {para, elimina(){
    desechado=true;para();clearTimeout(topeFin);partes=[];blob=null;a.bytes=0;a.estado="descartado";
    a.fin??=ahora().toISOString();registro.evento("audio_local_descartado");notifica();
  }, get audio(){return blob;}};
}
root.Investigacion={ficha,huella,grabador};
})(typeof window!=="undefined"?window:globalThis);
