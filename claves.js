/* Palabras clave en tiempo real: marcador con etiqueta (estilo Anotador Banco TAM).
   Uso: const C=Claves.crea({obtenClave,obtenModelo,obtenContexto,alCambiar}); nodo=C.nodo(texto,id); C.activo=true|false. */
(function(root){
"use strict";
const CSS=".kw{color:#14110F;padding:3px 0;border-radius:8px;-webkit-box-decoration-break:clone;box-decoration-break:clone;padding-left:5px;padding-right:5px;font-weight:400}"+
".kw{background:#FFEA00}"+
".kw-bd{display:inline-block;font:500 10px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;padding:2px 4px;margin:0 6px 0 2px;vertical-align:super;color:#14110F;letter-spacing:.02em;border-radius:4px;text-transform:uppercase}"+
".kw-ctl{display:inline-flex;align-items:center;gap:8px;font-size:.78rem;margin:0 0 .5rem}.kw-ctl input{width:16px;height:16px}.kw-ctl small{opacity:.7}.kw-ctl small.err{opacity:1;color:#b00020;font-weight:600}.kw-ctl small button{margin-left:6px;padding:2px 8px;font-size:11px}";
const COD={PRE:["Precio","#FFE066"],CONF:["Confianza","#8FD3FF"],CANT:["Cantidad","#FFB38A"],PROD:["Producto","#B7F55C"],PLAZ:["Plazo o tiempo","#C9B6FF"],MARC:["Marca","#FF9EC4"],CALI:["Calidad","#7EE6C8"],NEC:["Necesidad","#FFC857"],OBJ:["Objeción o duda","#FF8A80"],EMO:["Emoción","#E3A8FF"],DISP:["Disponibilidad","#9FB8FF"],PAGO:["Pago o financiación","#E6D3A3"],USO:["Uso o contexto","#A5E8A0"],OTRO:["Otro","#D9D9D9"]};
const SCHEMA={type:"OBJECT",required:["claves"],properties:{claves:{type:"ARRAY",items:{type:"OBJECT",required:["frase","codigo","tipo"],properties:{frase:{type:"STRING"},codigo:{type:"STRING",enum:Object.keys(COD)},tipo:{type:"STRING",enum:["foco","dato"]}}}}}};
function crea(o){
  const I=root.InformeSwiss;
  if(!document.getElementById("kw-css")){const s=document.createElement("style");s.id="kw-css";s.textContent=CSS;document.head.appendChild(s)}
  const cache=new Map(), timers=new Map(), enCurso=new Set();
  let ciclo=new AbortController();
  const M={activo:true,error:"",cache,modelo:"gemini-3.8-flash"};
  const lim=t=>String(t).toLowerCase();
  function valida(texto,lista){
    const L=lim(texto),vistos=[],out=[];
    for(const c of lista||[]){
      const f=String(c.frase||"").trim(); if(!f||f.length>60) continue;
      const i=L.indexOf(lim(f)); if(i<0) continue;
      const s=i,e=i+f.length; if(vistos.some(v=>s<v[1]&&e>v[0])) continue;
      vistos.push([s,e]);
      out.push({s,e,tipo:c.tipo==="dato"?"dato":"foco",codigo:COD[String(c.codigo||"").toUpperCase()]?String(c.codigo).toUpperCase():"OTRO"});
    }
    return out.sort((a,b)=>a.s-b.s).slice(0,3);
  }
  const fallos=new Map();
  const conTope=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(Object.assign(new Error("Tiempo de espera agotado ("+Math.round(ms/1000)+" s)."),{timeout:true})),ms))]);
  const est=(m,err)=>{ M.estado=m; if(o.alEstado) o.alEstado(m,!!err); };
  function refresca(){
    if(enCurso.size) return est("Analizando"+(enCurso.size>1?" ("+enCurso.size+")":"")+"…");
    if(M.error) return est(M.error,true);
    est("Activo.");
  }
  async function analiza(texto,signal){
    const clave=o.obtenClave(), local=!!(globalThis.Local&&globalThis.Local.activo&&globalThis.Local.activo()); if((!clave&&!local)||!I) return;
    const prompt="Marcas palabras clave en tiempo real de lo que dice una persona durante una conversación, para que quien entrevista sepa en qué centrarse.\n\n"+
     "MOTIVO DE LA EXPERIENCIA:\n"+o.obtenContexto()+"\n\n"+
     "Devuelve entre 0 y 3 expresiones de 1 a 4 palabras, copiadas LITERALMENTE del texto, que sean clave para ese motivo. No marques relleno, saludos ni palabras genéricas; si nada es relevante, devuelve una lista vacía. "+
     "tipo «foco»: tema, motivación, objeción o emoción que conviene profundizar. tipo «dato»: cifra, nombre, plazo, importe o decisión concreta. "+
     "«codigo»: elige el que mejor encaje de esta lista: "+Object.entries(COD).map(([k,v])=>k+" ("+v[0]+")").join(", ")+".\n\nTEXTO DE LA PERSONA:\n"+texto;
    /* Tiempo de espera: 20 s por intento y 45 s en total (la serie 3 con razonamiento bajo); si el modelo elegido no responde, llamaTexto prueba otros. */
    const r=await conTope(I.llamaTexto(M.modelo,clave,prompt,SCHEMA,{porPeticion:20000,total:45000,pensar:true,auxiliar:true,signal}),52000);
    return valida(texto,r.datos&&r.datos.claves);
  }
  const ESPERAS=[4000,12000,25000];
  /* Cola en serie con separación mínima: nunca hay dos peticiones a la vez, de modo que una ráfaga de turnos no agota el límite por minuto
     y un turno lento no bloquea a los demás (cada uno tiene su propio tope de tiempo). */
  /* Separación de 3 s: con los límites por minuto del nivel gratuito, una ráfaga de turnos no debe agotar la cuota del modelo de texto. */
  let cola=Promise.resolve(), ultimo=0; const GAP=3000;
  const pausa=ms=>new Promise(r=>setTimeout(r,ms));
  function ejecuta(texto,id){
    if(cache.has(texto)||enCurso.has(texto)) return;
    enCurso.add(texto); refresca();
    const signal=ciclo.signal;
    cola=cola.then(async()=>{ const d=GAP-(Date.now()-ultimo); if(d>0) await pausa(d); if(signal.aborted||!M.activo){ if(!signal.aborted){ enCurso.delete(texto); refresca(); } return; } ultimo=Date.now(); return corre(texto,id,signal); }).catch(()=>{});
  }
  async function corre(texto,id,signal){
    try{
      const resultado=await analiza(texto,signal); if(signal.aborted) return;
      cache.set(texto,resultado||[]); fallos.delete(texto); M.error="";
      if(o.alCambiar) o.alCambiar();
    }catch(e){
      if(signal.aborted) return;
      /* Cuota (429): sin reintentos automáticos; las palabras clave se pausan el tiempo que indique Google y se reanudan solas en el siguiente turno. */
      if(e.cuota||e.status===429){
        const C=globalThis.Cuota, ms=(C&&C.enPausa())||60000, dia=e.diag&&e.diag.tipo==="cuota-dia";
        M.bloqueo=Date.now()+(dia?1800000:ms);
        M.error=dia?"Cupo diario del modelo de palabras clave agotado: se pausan 30 min (la conversación sigue). Elija otro modelo en el desplegable.":"Límite por minuto de Gemini: palabras clave en pausa "+Math.ceil(ms/1000)+" s (la conversación sigue).";
        return;
      }
      const n=(fallos.get(texto)||0)+1; fallos.set(texto,n);
      if(n<=ESPERAS.length){
        const w=ESPERAS[n-1]; M.error="Palabras clave: "+(e.message||"error")+" Reintento "+n+"/"+ESPERAS.length+" en "+Math.round(w/1000)+" s.";
        const h=setTimeout(()=>{ timers.delete(id); ejecuta(texto,id); },w); timers.set(id,{texto,h});
      }else M.error="Palabras clave: no se pudo analizar tras "+ESPERAS.length+" reintentos ("+(e.message||"error")+").";
    }finally{ if(!signal.aborted){ enCurso.delete(texto); refresca(); } }
  }
  function pide(texto,id){
    if(!M.activo||texto.trim().length<12||cache.has(texto)||enCurso.has(texto)) return;
    if(!o.obtenClave()&&!(globalThis.Local&&globalThis.Local.activo&&globalThis.Local.activo())){ est("Sin clave de Gemini: introdúzcala para marcar palabras clave."); return; }
    if(Date.now()<(M.bloqueo||0)||(globalThis.Cuota&&globalThis.Cuota.enPausa())||(fallos.get(texto)||0)>ESPERAS.length) return;
    const previo=timers.get(id); if(previo&&previo.texto===texto) return;
    if(previo) clearTimeout(previo.h);
    const d=300+(M.escalon!=null?M.escalon++*500:0);timers.set(id,{texto,h:setTimeout(()=>{ timers.delete(id); ejecuta(texto,id); },d)});
  }
  /* Reintento manual: borra fallos y bloqueos y vuelve a analizar lo pendiente. */
  M.reintenta=()=>{ fallos.clear(); M.bloqueo=0; if(globalThis.Cuota) globalThis.Cuota.levanta(); M.error=""; timers.forEach(x=>clearTimeout(x.h)); timers.clear(); refresca(); if(o.alCambiar) o.alCambiar(); };
  M.nodo=(texto,id,cerrada)=>{
    const t=String(texto), f=document.createElement("span"), ms=M.activo?cache.get(t):null;
    if(M.activo&&!ms&&cerrada!==false) pide(t,id);
    if(!ms||!ms.length){ f.append(t); return f; }
    let p=0;
    for(const m of ms){
      if(m.s>p) f.append(t.slice(p,m.s));
      const k=document.createElement("mark"); k.className="kw kw-"+m.tipo; k.style.backgroundColor=COD[m.codigo][1]; k.textContent=t.slice(m.s,m.e); f.append(k);
      const b=document.createElement("sup"); b.className="kw-bd kw-"+m.tipo; b.style.backgroundColor=COD[m.codigo][1]; b.textContent=m.codigo+(m.tipo==="foco"?" ?":""); b.title=COD[m.codigo][0]+(m.tipo==="foco"?" · tema que conviene profundizar":" · dato concreto"); f.append(b);
      p=m.e;
    }
    if(p<t.length) f.append(t.slice(p));
    return f;
  };
  /* Forzar la anotación: descarta lo anotado y analiza de nuevo todas las intervenciones, escalonadas para no saturar la cuota. */
  M.reanota=()=>{ M.reintenta(); cache.clear(); M.escalon=0; M.activo=true; if(o.alCambiar) o.alCambiar(); };
  M.reinicia=(conserva=false)=>{ciclo.abort();ciclo=new AbortController();cola=Promise.resolve();fallos.clear();if(!conserva)cache.clear();timers.forEach(x=>clearTimeout(x.h));timers.clear();enCurso.clear();M.error="";est("");};
  return M;
}
root.Claves={crea};
})(typeof window!=="undefined"?window:globalThis);
