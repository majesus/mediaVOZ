/* Interfaz del asistente: espacios, materiales, conversación escrita y por voz, fuentes y exportación. */
(function(){
"use strict";
const $=id=>document.getElementById(id), T=TextoAsistente, M=MotorAsistente, B=Biblioteca, F=Fuentes, S=M.SERVICIOS;
let espacios=[], e=null, registro=F.registro(), curso=null, voz=null, imagenes=[], leyendo=0, sugerencias=null, lectura=null;
const local=()=>$("prov").value==="ollama", clave=()=>$("clave").value.trim();
const motor=M.crea({clave,modelo:()=>$("mTexto").value,local,documentos:()=>e?.documentos||[],registro:()=>registro,claveOpenAlex:()=>$("oaClave").value.trim(),alSugerencias:h=>{ sugerencias=h; }});

/* ── Configuración: se comparte con las demás pantallas; las claves nunca se guardan. ── */
for(const m of M.MODELOS)$("mTexto").add(new Option(m,m)); for(const m of GeminiLive.MODELOS)$("mVoz").add(new Option(m.id,m.id)); for(const v of GeminiLive.VOCES)$("voz").add(new Option(v,v));
{ const a=GeminiLive.ajustes.lee(), pon=(id,v)=>{ if(v&&[...$(id).options].some(x=>x.value===v))$(id).value=v; }; pon("mVoz",a.modelo||GeminiLive.MODELO_INICIAL); pon("voz",a.voz); pon("prov",a.proveedor); $("olUrl").value=a.local?.url||Local.cfg.url; $("olModelo").value=a.local?.modelo||Local.cfg.modelo; }
const panel=PanelConfiguracion.conecta({panel:$("config"),boton:$("btnCfg")}); PanelConfiguracion.avisaOllamaMovil($("prov"));
function aplicaProveedor(guarda){
  Local.configura({proveedor:$("prov").value,url:$("olUrl").value.trim(),modelo:$("olModelo").value.trim()}); $("cfgGoogle").hidden=local(); $("cfgOllama").hidden=!local(); $("hablar").hidden=local();
  if(guarda){ const a=GeminiLive.ajustes.lee(); GeminiLive.ajustes.guarda({proveedor:$("prov").value,local:{...(a.local||{}),url:$("olUrl").value.trim(),modelo:$("olModelo").value.trim()}}); } pintaPermisos();
}
for(const id of ["prov","olUrl","olModelo"])$(id).addEventListener("change",()=>aplicaProveedor(true));
$("mVoz").onchange=()=>GeminiLive.ajustes.guarda({modelo:$("mVoz").value}); $("voz").onchange=()=>GeminiLive.ajustes.guarda({voz:$("voz").value});
$("clave").addEventListener("input",()=>{ if(!e.turnos.length)pintaLog(); });

/* ── Espacios ── */
for(const [k,s] of Object.entries(S))$("servicio").add(new Option(s.n,k));
let temporizador=0;
function guarda(){
  if(!e)return; e.modificado=Date.now(); clearTimeout(temporizador); if(!e.guardar)return; const x=e;
  temporizador=setTimeout(()=>{ const u=new Set(x.turnos.flatMap(t=>t.fuentes||[])); if(x===e)x.fuentes=registro.exporta().filter(f=>u.has(f.id));
    B.guarda({...x,turnos:x.turnos.map(({imagenes,sugerencias,...t})=>t)}).catch(()=>{ x.guardar=false; if(x===e){ $("espGuarda").checked=false; error("Este navegador no ha permitido guardar el espacio. Descargue la conversación antes de cerrar."); } }); },400);
}
function ocupado(){ return !!curso||!!voz||leyendo>0; }
function entra(x){
  if(e&&e!==x){ const u=new Set(e.turnos.flatMap(t=>t.fuentes||[])); e.fuentes=registro.exporta().filter(f=>u.has(f.id)); }
  e=x; registro=F.registro(x.fuentes); if(!espacios.includes(x))espacios.unshift(x); error(""); quitaImagenes(); pintaEspacio(); pintaLog();
}
function pintaEspacio(){
  $("espacios").replaceChildren(...espacios.map(x=>new Option(x.nombre,x.id))); $("espacios").value=e.id; $("servicio").value=e.servicio; $("servicioDesc").textContent=S[e.servicio].d;
  $("espNombre").value=e.nombre; $("espContexto").value=e.contexto; $("espGuarda").checked=e.guardar; $("titulo").textContent=e.nombre; $("subtitulo").textContent=S[e.servicio].n;
  $("guardaNota").textContent=e.guardar?"Materiales y conversación guardados en este navegador.":"Desactivado: todo se pierde al cerrar la pestaña.";
  $("matN").textContent=e.documentos.length?"("+e.documentos.length+")":""; $("latAbre").textContent="Materiales y fuentes"+(e.documentos.length?" ("+e.documentos.length+")":"");
  $("matLista").replaceChildren(...e.documentos.map(d=>{ const li=document.createElement("li"), b=document.createElement("b"), s=document.createElement("small"), q=document.createElement("button"); b.textContent=d.nombre; const pg=[...d.texto.matchAll(/\[\[p\. (\d+)\]\]/g)].at(-1)?.[1];
    s.textContent=d.tipo+" · "+(pg?pg+(d.tipo==="PowerPoint"?" diapositivas":" páginas"):d.texto.length.toLocaleString("es-ES")+" caracteres"); q.type="button"; q.className="plano"; q.textContent="Quitar"; q.setAttribute("aria-label","Quitar "+d.nombre); q.disabled=ocupado();
    q.onclick=()=>{ e.documentos=e.documentos.filter(x=>x!==d); guarda(); pintaEspacio(); if(!e.turnos.length)pintaLog(); }; li.append(b,q,s); return li; }));
  bloquea(); pintaPermisos();
}
function pintaPermisos(){
  if(!e)return; for(const c of document.querySelectorAll("[data-permiso]")){ c.checked=e.permisos[c.dataset.permiso]; if(c.dataset.permiso==="web")c.disabled=local()||!!voz; else c.disabled=!!voz; }
  $("permisosNota").textContent=local()?"Internet requiere Gemini.":voz?"Termine la conversación por voz para cambiar las fuentes.":"";
  $("destino").textContent=local()?"El texto se procesa en este equipo.":"La consulta y los pasajes pertinentes se envían a Google.";
}
function bloquea(){ const o=ocupado(); for(const id of ["espacios","espNuevo","espImporta","espExporta","espBorra","servicio","matSube","pegaOk","cNueva"])$(id).disabled=o; $("prov").disabled=o; $("enviar").hidden=!!curso; $("parar").hidden=!curso; $("hablar").disabled=!!curso||!!voz; $("foto").disabled=!!voz; for(const b of $("matLista").querySelectorAll("button"))b.disabled=o; for(const b of document.querySelectorAll(".sugerencias button"))b.disabled=o; }
$("espacios").onchange=()=>entra(espacios.find(x=>x.id===$("espacios").value));
$("espNuevo").onclick=()=>{ entra(B.nuevo("Espacio "+(espacios.length+1))); $("espNombre").closest("details").open=true; $("espNombre").select(); };
$("espImporta").onclick=()=>$("espArchivo").click();
$("espArchivo").onchange=async()=>{ const a=$("espArchivo").files[0]; $("espArchivo").value=""; if(!a)return; try{ if(a.size>B.LIM.importacion)throw Error("El archivo es demasiado grande."); entra(B.importa(await a.text())); }catch(x){ error(x.message); } };
$("espExporta").onclick=()=>descarga(nombreArchivo()+".json",B.exporta(e),"application/json");
$("espBorra").onclick=async()=>{ if(!confirm("Se eliminarán los materiales y la conversación de «"+e.nombre+"». ¿Continuar?"))return; clearTimeout(temporizador); const x=e; await B.borra(x.id).catch(()=>{}); espacios=espacios.filter(y=>y!==x); e=null; entra(espacios[0]||B.nuevo("Mi espacio")); };
$("espNombre").onchange=()=>{ e.nombre=$("espNombre").value.trim()||"Espacio sin nombre"; guarda(); pintaEspacio(); }; $("espContexto").onchange=()=>{ e.contexto=$("espContexto").value; guarda(); };
$("servicio").onchange=()=>{ e.servicio=$("servicio").value; e.permisos={...S[e.servicio].permisos}; guarda(); pintaEspacio(); if(!e.turnos.length)pintaLog(); };
for(const c of document.querySelectorAll("[data-permiso]"))c.onchange=()=>{ e.permisos[c.dataset.permiso]=c.checked; guarda(); };
$("espGuarda").onchange=async()=>{ e.guardar=$("espGuarda").checked; if(e.guardar){ navigator.storage?.persist?.().catch(()=>{}); guarda(); } else { clearTimeout(temporizador); await B.borra(e.id).catch(()=>{}); } pintaEspacio(); };

/* ── Materiales ── */
async function anade(archivos){
  if(!archivos.length||ocupado())return; const destino=e, errores=[]; leyendo++; bloquea(); const dice=t=>{ $("matEstado").textContent=t; };
  for(const a of archivos){
    dice("Leyendo «"+a.name+"»…");
    const extraePdf=async bytes=>{ const copia=bytes.slice(); try{ return await LectorPdf.extrae(bytes,(i,n)=>dice("Leyendo «"+a.name+"»: página "+i+" de "+n)); }
      catch(x){ if(!x.escaneado)throw x; if(local()||!clave())throw Error(x.message+" Para transcribirlo, introduzca su clave de Gemini y vuelva a cargarlo.");
        if(copia.length>14*1048576)throw Error(x.message+" Supera los 14 MiB que admite la transcripción."); if(!confirm("«"+a.name+"» parece escaneado. ¿Enviarlo a Google para transcribirlo con su clave?"))throw Error(x.message);
        dice("Transcribiendo «"+a.name+"» con Gemini. Puede tardar unos minutos."); let s=""; for(let i=0;i<copia.length;i+=8190)s+=btoa(String.fromCharCode(...copia.subarray(i,i+8190))); return motor.transcribePdf(s); } };
    try{ const d=await BaseDocumental.lee(a,{extraePdf,maxBytes:60*1048576,maxCaracteres:B.LIM.caracteresDoc}); B.agrega(destino,d); }catch(x){ errores.push("«"+a.name+"»: "+x.message.replace("«"+a.name+"» ","")); }
  }
  leyendo--; dice(errores.join(" ")); guarda(); pintaEspacio(); if(!e.turnos.length)pintaLog();
}
$("matSube").onclick=()=>$("matArchivo").click(); $("matArchivo").onchange=()=>{ const l=[...$("matArchivo").files]; $("matArchivo").value=""; void anade(l); };
for(const n of ["dragenter","dragover"])document.addEventListener(n,x=>{ if([...x.dataTransfer?.types||[]].includes("Files")){ x.preventDefault(); $("suelta").classList.add("sobre"); } });
document.addEventListener("dragleave",x=>{ if(!x.relatedTarget)$("suelta").classList.remove("sobre"); });
document.addEventListener("drop",x=>{ if(!x.dataTransfer?.files.length)return; x.preventDefault(); $("suelta").classList.remove("sobre"); void anade([...x.dataTransfer.files]); });
$("pegaOk").onclick=()=>{ try{ if(!$("pegaTexto").value.trim())throw Error("Escriba o pegue el texto."); B.agrega(e,{nombre:$("pegaNombre").value.trim()||"Texto pegado "+(e.documentos.length+1),tipo:"Texto",texto:$("pegaTexto").value.trim()}); $("pegaNombre").value=$("pegaTexto").value=""; $("pegar").open=false; $("matEstado").textContent=""; guarda(); pintaEspacio(); if(!e.turnos.length)pintaLog(); }catch(x){ $("matEstado").textContent=x.message; } };

/* ── Conversación ── */
const el=(t,c,x)=>{ const n=document.createElement(t); if(c)n.className=c; if(x!==undefined)n.textContent=x; return n; };
const boton=(x,c,f)=>{ const b=el("button",c,x); b.type="button"; b.onclick=f; return b; };
function error(t,diag){ const x=$("error"); x.className=""; delete x.dataset.tipo; if(diag)Cuota.muestra(x,diag); else x.textContent=t||""; }
function pintaLog(){
  const log=$("log"); log.replaceChildren(); $("cMd").disabled=$("cHtml").disabled=!e.turnos.length; $("cBib").disabled=!T.usadas(e.turnos,registro.get).some(f=>f.tipo==="academica");
  if(!e.turnos.length){
    const v=el("div","vacio"), s=S[e.servicio], n=e.documentos.length; v.append(el("h2","",s.n));
    v.append(el("p","",s.d+" "+(n?"Este espacio contiene "+(n===1?"un documento":n+" documentos")+".":"Añada sus materiales o cargue el espacio de ejemplo.")));
    if(!local()&&!clave())v.append(boton("Introducir la clave de Gemini","",()=>{ panel.abre(); $("clave").focus(); })," ");
    if(!n)v.append(boton("Cargar el ejemplo","sec",()=>cargaPublicado("ejemplo")));
    const g=el("div","sugerencias"); for(const x of s.ej)g.append(boton(x,"",()=>{ $("pregunta").value=x; ajusta(); $("pregunta").focus(); })); v.append(g); log.append(v); bloquea(); return;
  }
  for(const t of e.turnos)log.append(t.nodo=pintaTurno(t)); alFinal(true); bloquea();
}
function alFinal(forzar){ const l=$("log"); if(forzar||l.scrollHeight-l.scrollTop-l.clientHeight<160)l.scrollTop=l.scrollHeight; }
function pintaTurno(t){
  const a=el("article","turno "+t.rol);
  if(t.rol==="persona"){ a.setAttribute("aria-label","Su consulta"); if(t.voz)a.append(el("span","por-voz","Por voz")); a.append(t.texto.trim()); for(const i of t.imagenes||[]){ const m=el("img"); m.src="data:"+i.mime+";base64,"+i.datos; m.alt="Imagen adjunta"; a.append(m); } return a; }
  a.setAttribute("aria-label","Respuesta"); const activo=curso?.turno===t;
  if(t.pasos?.length||activo){ const d=el("details","pasos"), ul=el("ul"); d.open=activo; d.append(el("summary",activo&&!t.texto?"pensando":"",activo&&!t.texto?(t.pasos.at(-1)?.texto||"Preparando la respuesta"):"Consultas realizadas ("+t.pasos.length+")"),ul); for(const p of t.pasos)ul.append(el("li",p.estado==="fallo"?"fallo":"",p.texto+(p.detalle?" · "+p.detalle:p.estado==="en curso"?"…":""))); a.append(d); }
  const c=el("div","cuerpo"); if(t.voz)c.append(el("span","por-voz","Por voz")); c.append(T.dom(T.analiza(t.texto),{fuente:registro.get,abre:abreFuente})); a.append(c);
  if(activo)return a;
  const av=[]; if(t.parcial)av.push(t.detenida?"Respuesta detenida antes de terminar.":"La respuesta quedó cortada por su longitud. Pida que continúe.");
  if(t.inexistentes?.length)av.push("Cita fuentes que no existen: "+t.inexistentes.join(", ")+". No utilice esas afirmaciones sin comprobarlas.");
  for(const l of t.noLiterales||[])av.push("El texto «"+(l.cita.length>110?l.cita.slice(0,110)+"…":l.cita)+"» no coincide literalmente con "+l.ids.join(", ")+".");
  if(av.length){ const w=el("div","alerta"); w.append(...av.map(x=>el("p","",x))); a.append(w); }
  const fs=(t.fuentes||[]).map(registro.get).filter(Boolean);
  if(fs.length){ const s=el("section","fuentes"), ul=el("ul"); s.append(el("strong","",t.voz?"Fuentes consultadas":"Fuentes citadas"),ul); for(const f of fs){ const li=el("li"), d=el("span"); li.append(T.dom([{e:"cita",ids:[f.id]}],{fuente:registro.get,abre:abreFuente})); for(const x of F.apa(f)){ d.append(x.i?el("em","",x.t):x.t); } li.append(d); ul.append(li); } a.append(s); }
  if(t.sugerencias){ const i=el("iframe","sug-google"); i.setAttribute("sandbox","allow-popups allow-popups-to-escape-sandbox"); i.title="Sugerencias de búsqueda de Google"; i.srcdoc='<base target="_blank">'+t.sugerencias; a.append(i); }
  if(t.texto.trim()){ const f=el("div","fila acc"); f.append(boton("Copiar","plano",async x=>{ const b=x.currentTarget; try{ await navigator.clipboard.writeText(T.exportaMd({titulo:e.nombre,servicio:S[e.servicio].n,turnos:[t],fuente:registro.get}).split("\n## Respuesta\n")[1].trim()); b.textContent="Copiado"; }catch{ b.textContent="No se pudo copiar"; } setTimeout(()=>b.textContent="Copiar",1600); }));
    if("speechSynthesis" in window&&!t.voz)f.append(boton(lectura===t?"Detener lectura":"Escuchar","plano",()=>lee(t))); a.append(f); }
  return a;
}
function repinta(t){ if(!t.nodo?.isConnected)return; const n=pintaTurno(t); t.nodo.replaceWith(n); t.nodo=n; alFinal(); }
/* Lectura con una voz instalada en el sistema: el texto no sale del equipo. */
function lee(t){
  const s=speechSynthesis, antes=lectura; s.cancel(); lectura=null; if(antes)repinta(antes); if(antes===t)return;
  const vs=Local.vocesSistema(), v=Local.elegirVoz(vs.filter(x=>x.local)), nat=v&&s.getVoices().find(x=>x.name===v.name); if(!nat){ error("Este dispositivo no tiene instalada una voz en español."); return; }
  lectura=t; repinta(t); const partes=T.hablado(t.texto).match(/[^.!?\n]+[.!?]*\s*/g)||[]; let k=0;
  const sigue=()=>{ if(lectura!==t)return; if(k>=partes.length){ lectura=null; repinta(t); return; } const u=new SpeechSynthesisUtterance(partes[k++]); u.voice=nat; u.lang=nat.lang; u.onend=sigue; u.onerror=()=>{ if(lectura===t){ lectura=null; repinta(t); } }; s.speak(u); }; sigue();
}
let fotograma=0; const luego=t=>{ if(!fotograma)fotograma=requestAnimationFrame(()=>{ fotograma=0; repinta(t); }); };
async function pregunta(texto){
  texto=texto.trim(); if(voz){ if(!texto)return; if(!voz.escribe(texto)){ error("La conexión de voz aún no está lista."); return; } turnoVoz("persona",texto,true); $("pregunta").value=""; ajusta(); return; }
  if(curso||leyendo||(!texto&&!imagenes.length))return; if(!local()&&!clave()){ panel.abre(); $("clave").focus(); return; }
  error(""); const mio=e, historial=e.turnos.map(({rol,texto})=>({rol,texto})), im=imagenes, p={rol:"persona",texto:texto||"Analice la imagen adjunta.",hora:Date.now(),...(im.length?{imagenes:im}:{})}, t={rol:"asistente",texto:"",pasos:[],fuentes:[],hora:Date.now()};
  const ac=new AbortController(); curso={turno:t,ac}; sugerencias=null; $("pregunta").value=""; imagenes=[]; pintaImagenes(); ajusta(); e.turnos.push(p,t); pintaLog(); alFinal(true);
  let falla=null;
  try{
    const r=await motor.responde({servicio:e.servicio,contexto:e.contexto,espacio:e.nombre,permisos:e.permisos,historial,pregunta:p.texto,imagenes:im,profundo:$("profundo").value==="si",signal:ac.signal,alTexto:x=>{ t.texto=x; luego(t); },alPaso:x=>{ if(!t.pasos.includes(x))t.pasos.push(x); luego(t); }});
    const c=r.comprobacion; Object.assign(t,{texto:r.texto,modelo:r.modelo,parcial:r.parcial,fuentes:c.ids,inexistentes:c.inexistentes,noLiterales:c.literales.filter(x=>!x.literal),...(sugerencias?{sugerencias}:{})});
  }catch(x){ falla=x; if(ac.signal.aborted){ t.parcial=t.detenida=true; if(t.texto.trim()){ const c=motor.compruebaCitas(t.texto); t.fuentes=c.ids; t.inexistentes=c.inexistentes; } } }
  curso=null; for(const x of t.pasos)if(x.estado==="en curso")x.estado="hecho";
  if(falla&&(!ac.signal.aborted||!t.texto.trim())){ mio.turnos=mio.turnos.filter(x=>x!==p&&x!==t); $("pregunta").value=texto; imagenes=im; pintaImagenes(); ajusta(); if(!ac.signal.aborted)error(falla.message||"No se pudo obtener la respuesta.",falla.diag); }
  else $("anuncio").textContent="Respuesta completada.";
  guarda(); const l=$("log"), y=l.scrollTop, abajo=l.scrollHeight-y-l.clientHeight<160; pintaLog(); if(!abajo)l.scrollTop=y; pintaEspacio();
}
$("caja").onsubmit=x=>{ x.preventDefault(); void pregunta($("pregunta").value); }; $("parar").onclick=()=>curso?.ac.abort();
$("pregunta").addEventListener("keydown",x=>{ if(x.key==="Enter"&&!x.shiftKey&&!x.isComposing&&matchMedia("(hover:hover) and (pointer:fine)").matches){ x.preventDefault(); $("caja").requestSubmit(); } });
function ajusta(){ const p=$("pregunta"); p.style.height="auto"; p.style.height=p.scrollHeight+"px"; } $("pregunta").addEventListener("input",ajusta);

/* ── Imágenes: se reducen a 1600 px antes de enviarlas; no se guardan con el espacio. ── */
function quitaImagenes(){ imagenes=[]; pintaImagenes(); }
function pintaImagenes(){ $("adjuntos").hidden=!imagenes.length; $("adjuntos").replaceChildren(...imagenes.map(i=>{ const f=el("figure"), m=el("img"); m.src="data:"+i.mime+";base64,"+i.datos; m.alt="Imagen adjunta"; f.append(m,boton("Quitar","plano",()=>{ imagenes=imagenes.filter(x=>x!==i); pintaImagenes(); })); return f; })); }
$("foto").onclick=()=>$("fotoArchivo").click();
$("fotoArchivo").onchange=async()=>{ const l=[...$("fotoArchivo").files]; $("fotoArchivo").value=""; for(const a of l.slice(0,4-imagenes.length))try{ const b=await createImageBitmap(a), k=Math.min(1,1600/Math.max(b.width,b.height)), c=el("canvas"); c.width=Math.round(b.width*k); c.height=Math.round(b.height*k); const g=c.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,c.width,c.height); g.drawImage(b,0,0,c.width,c.height); imagenes.push({mime:"image/jpeg",datos:c.toDataURL("image/jpeg",.88).split(",")[1]}); }catch{ error("No se pudo leer la imagen «"+a.name+"»."); } pintaImagenes(); };

/* ── Fuente ── */
function abreFuente(id){
  const f=registro.get(id); if(!f)return; $("fTipo").textContent=f.id+" · "+F.ETIQUETA[f.tipo]+(f.pagina?" · p. "+f.pagina:"")+(f.citas!=null?" · "+f.citas.toLocaleString("es-ES")+" citas recibidas":""); $("fTitulo").textContent=f.titulo; $("fRef").replaceChildren(...F.apa(f).map(x=>x.i?el("em","",x.t):x.t));
  if(f.tipo==="academica"&&!f.autoresFiables)$("fRef").append(el("strong",""," Autoría sin contrastar con Crossref: revise los apellidos."));
  $("fTexto").textContent=(f.tipo==="documento"?f.texto?.replace(/^#{1,6}\s+/gm,""):f.texto)||(f.tipo==="academica"?"No hay resumen disponible en los registros públicos.":"La búsqueda no devolvió un fragmento para esta fuente."); for(const [i,u] of [["fAbre",f.tipo==="documento"?"":F.urlSegura(f.url)],["fLibre",F.urlSegura(f.abierto)]]){ $(i).hidden=!u; if(u)$(i).href=u; else $(i).removeAttribute("href"); }
  $("fCopia").onclick=async()=>{ try{ await navigator.clipboard.writeText(F.apaTexto(f)); $("fCopia").textContent="Copiada"; }catch{ $("fCopia").textContent="No se pudo copiar"; } setTimeout(()=>$("fCopia").textContent="Copiar referencia",1600); };
  $("fuente").showModal(); $("fTexto").scrollTop=0;
}
$("fCierra").onclick=()=>$("fuente").close(); $("fuente").addEventListener("click",x=>{ if(x.target===$("fuente")){ const r=$("fuente").getBoundingClientRect(); if(x.clientY<r.top||x.clientY>r.bottom||x.clientX<r.left||x.clientX>r.right)$("fuente").close(); } });

/* ── Voz ── */
const ondas=Ondas.crea($("ondas")); let nuevoTurno=true;
function turnoVoz(rol,texto,cierra){
  const u=e.turnos.at(-1); if(u&&u.voz&&u.rol===rol&&!nuevoTurno&&!(rol==="persona"&&cierra)){ u.texto+=texto; repinta(u); return u; }
  if(!texto.trim()&&rol==="persona")return null; nuevoTurno=false; const t={rol,texto,voz:true,hora:Date.now(),...(rol==="asistente"?{pasos:[],fuentes:[]}:{})};
  if(!e.turnos.length)$("log").replaceChildren(); e.turnos.push(t); $("log").append(t.nodo=pintaTurno(t)); alFinal(true); return t;
}
$("hablar").onclick=()=>{
  if(voz||curso||leyendo)return; if(!clave()){ panel.abre(); $("clave").focus(); return; } error(""); if(lectura)lee(lectura); nuevoTurno=true; $("vozMudo").setAttribute("aria-pressed","false"); $("vozMudo").textContent="Silenciar micrófono";
  const resumen=()=>motor.recorta(e.turnos,10,8000).map(t=>(t.rol==="persona"?"Persona: ":"Asistente: ")+t.texto.trim()).join("\n");
  const v=voz=VozAsistente.crea({clave:clave(),modelo:$("mVoz").value,voz:$("voz").value,ondas,resumen,herramientas:motor.herramientas(e.permisos),instrucciones:motor.instrucciones({servicio:e.servicio,contexto:e.contexto,espacio:e.nombre,permisos:e.permisos,voz:true}),
    alEstado:t=>{ if($("vozEstado").textContent!==t)$("vozEstado").textContent=t; }, alTexto:(rol,t)=>turnoVoz(rol,t), alTurno:()=>{ nuevoTurno=true; guarda(); },
    atiende:async(ll,signal)=>{
      let t=e.turnos.at(-1); if(!t||t.rol!=="asistente"||!t.voz||nuevoTurno){ nuevoTurno=true; t=turnoVoz("asistente",""); } const urls=e.turnos.filter(x=>x.rol==="persona").flatMap(x=>x.texto.match(/https?:\/\/[^\s<>"«»)\]]+/g)||[]);
      sugerencias=null; const r=await motor.atiende(ll,{signal,urls,permisos:e.permisos,alPaso:p=>{ if(!t.pasos.includes(p))t.pasos.push(p); repinta(t); }});
      const ids=[...JSON.stringify(r).matchAll(/"id":"([DAWE]\d+)"/g)].map(m=>m[1]).filter(registro.get); t.fuentes=[...new Set([...t.fuentes,...ids])]; if(sugerencias)t.sugerencias=sugerencias; repinta(t); return r; },
    alFin:(m,diag)=>{ if(voz!==v)return; voz=null; $("bandaVoz").hidden=true; e.turnos=e.turnos.filter(t=>t.texto.trim()||t.fuentes?.length); guarda(); pintaEspacio(); pintaLog(); if(diag)error("",diag); else if(m&&m!=="Conversación por voz finalizada.")error(m); }});
  $("bandaVoz").hidden=false; pintaEspacio(); void v.inicia();
};
$("vozFin").onclick=()=>voz?.detiene(); $("vozMudo").onclick=()=>{ const s=$("vozMudo").getAttribute("aria-pressed")!=="true"; $("vozMudo").setAttribute("aria-pressed",String(s)); $("vozMudo").textContent=s?"Activar micrófono":"Silenciar micrófono"; voz?.silencia(s); };
addEventListener("pagehide",()=>{ voz?.detiene(); curso?.ac.abort(); window.speechSynthesis?.cancel(); });

/* ── Exportación ── */
function descarga(n,t,tipo){ const u=URL.createObjectURL(new Blob([t],{type:tipo+";charset=utf-8"})), a=el("a"); a.href=u; a.download=n; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),2000); }
const nombreArchivo=()=>(e.nombre.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"espacio")+"-"+new Date().toISOString().slice(0,10);
const datos=()=>({titulo:e.nombre,servicio:S[e.servicio].n,turnos:e.turnos.filter(t=>t.texto.trim()),fuente:registro.get});
$("cMd").onclick=()=>descarga(nombreArchivo()+".md",T.exportaMd(datos()),"text/markdown"); $("cHtml").onclick=()=>descarga(nombreArchivo()+".html",T.exportaHtml(datos()),"text/html"); $("cBib").onclick=()=>descarga(nombreArchivo()+".bib",F.bibtex(T.usadas(e.turnos,registro.get)),"text/plain");
$("cNueva").onclick=()=>{ if(e.turnos.length&&!confirm("Se borrará la conversación actual. Los materiales se conservan. ¿Continuar?"))return; e.turnos=[]; e.fuentes=[]; registro=F.registro(); error(""); guarda(); pintaLog(); };
$("menu").addEventListener("click",x=>{ if(x.target.closest("button"))$("menu").open=false; }); document.addEventListener("click",x=>{ if(!$("menu").contains(x.target))$("menu").open=false; });

/* ── Panel lateral en móvil ── */
const lateral=v=>{ $("lateral").classList.toggle("abierto",v); document.querySelector("main").inert=v; (v?$("latCierra"):$("latAbre")).focus(); };
$("latAbre").onclick=()=>lateral(true); $("latCierra").onclick=()=>lateral(false); document.addEventListener("keydown",x=>{ if(x.key!=="Escape"||document.querySelector("dialog:modal"))return; if($("menu").open){ $("menu").open=false; $("menu").firstElementChild.focus(); } else if($("lateral").classList.contains("abierto"))lateral(false); });
matchMedia("(max-width:900px)").addEventListener("change",()=>{ $("lateral").classList.remove("abierto"); document.querySelector("main").inert=false; });

/* ── Espacios publicados junto a la aplicación (carpeta espacios/): asistente.html?espacio=nombre ── */
async function cargaPublicado(n){
  if(!/^[a-z0-9-]{1,60}$/.test(n)){ error("El nombre del espacio no es válido."); return false; }
  try{ const r=await fetch("../espacios/"+n+".json",{cache:"no-cache"}); if(!r.ok)throw Error("No existe el espacio publicado «"+n+"»."); const x=B.importa(await r.text()), vacio=e&&!e.turnos.length&&!e.documentos.length&&!e.guardar?e:null; if(vacio)espacios=espacios.filter(y=>y!==vacio); entra(x); return true; }
  catch(x){ error(x instanceof TypeError?"No se pudo cargar el espacio. Abra la aplicación desde la web o con un servidor local.":x.message); return false; }
}
(async()=>{ e=B.nuevo("Mi espacio"); espacios=[e]; aplicaProveedor(false); entra(e); const g=await B.guardados(); if(g.length&&!e.turnos.length&&!e.documentos.length){ espacios=[...g]; e=null; entra(g[0]); }
  const p=new URLSearchParams(location.search).get("espacio"); if(p)await cargaPublicado(p); document.documentElement.dataset.listo="si"; })();
})();
