/* Espacios de trabajo: materiales, indicaciones y conversación de una asignatura, un proyecto o un cliente.
   Por defecto viven solo en la memoria de la pestaña. Si la persona activa «Conservar en este equipo», se guardan en IndexedDB
   de este navegador. La clave de Gemini no forma parte del espacio y nunca se guarda ni se exporta. */
(function(root){
"use strict";
const ESQUEMA="mediaVOZ.espacio/1", BD="mediavoz-asistente", ALMACEN="espacios";
const LIM={documentos:60,caracteresDoc:3e6,caracteresTotal:12e6,importacion:40*1024*1024};
const SERVICIOS=["dudas","socratico","examen","sintesis","consultoria","literatura"], PERMISOS=["documentos","web","literatura","enciclopedia"];
const nuevoId=()=>root.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2,10);
const txt=(v,n)=>typeof v==="string"?v.slice(0,n):"";
const permisosDe=(p,base)=>Object.fromEntries(PERMISOS.map(k=>[k,typeof p?.[k]==="boolean"?p[k]:!!base?.[k]]));
const nuevo=(nombre,o={})=>({id:nuevoId(),nombre:txt(nombre,80).trim()||"Espacio sin nombre",servicio:SERVICIOS.includes(o.servicio)?o.servicio:"dudas",contexto:txt(o.contexto,6000),permisos:permisosDe(o.permisos,{documentos:true}),documentos:[],turnos:[],fuentes:[],guardar:false,modificado:Date.now()});
function agrega(e,doc){
  const t=String(doc.texto||""); if(!t.trim())throw Error("«"+doc.nombre+"» no contiene texto.");
  if(t.length>LIM.caracteresDoc)throw Error("«"+doc.nombre+"» supera "+(LIM.caracteresDoc/1e6)+" millones de caracteres. Divídalo.");
  const otros=e.documentos.filter(d=>d.nombre!==doc.nombre);
  if(otros.length>=LIM.documentos)throw Error("Un espacio admite hasta "+LIM.documentos+" documentos.");
  if(otros.reduce((s,d)=>s+d.texto.length,0)+t.length>LIM.caracteresTotal)throw Error("El espacio supera su capacidad total. Quite documentos o cree otro espacio.");
  const d={id:nuevoId(),nombre:txt(doc.nombre,160)||"Documento",tipo:txt(doc.tipo,30)||"Texto",texto:t}; e.documentos=[...otros,d]; e.modificado=Date.now(); return d;
}
/* Archivo para compartir materiales: no incluye la conversación. */
const exporta=e=>JSON.stringify({esquema:ESQUEMA,nombre:e.nombre,servicio:e.servicio,contexto:e.contexto,permisos:e.permisos,documentos:e.documentos.map(({nombre,tipo,texto})=>({nombre,tipo,texto}))},null,1);
function importa(texto){
  if(texto.length>LIM.importacion)throw Error("El archivo es demasiado grande."); let j; try{ j=JSON.parse(texto); }catch{ throw Error("El archivo no es un espacio de mediaVOZ."); }
  if(j?.esquema!==ESQUEMA||!Array.isArray(j.documentos))throw Error("El archivo no es un espacio de mediaVOZ.");
  const e=nuevo(j.nombre,j); for(const d of j.documentos)if(typeof d?.nombre==="string"&&typeof d.texto==="string")agrega(e,d); return e;
}
/* ── IndexedDB ── */
let abierta=null;
const abre=()=>abierta??=new Promise((ok,no)=>{ const r=root.indexedDB.open(BD,1); r.onupgradeneeded=()=>r.result.createObjectStore(ALMACEN,{keyPath:"id"}); r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); r.onblocked=()=>no(Error("bloqueada")); }).catch(e=>{ abierta=null; throw e; });
async function op(modo,f){ const db=await abre(); return new Promise((ok,no)=>{ const tx=db.transaction(ALMACEN,modo), r=f(tx.objectStore(ALMACEN)); tx.oncomplete=()=>ok(r?.result); tx.onerror=tx.onabort=()=>no(tx.error||Error("No se pudo escribir en este navegador.")); }); }
const guarda=e=>op("readwrite",s=>s.put(JSON.parse(JSON.stringify(e))));
const borra=id=>op("readwrite",s=>s.delete(id));
async function guardados(){ try{ return ((await op("readonly",s=>s.getAll()))||[]).filter(e=>e?.id&&Array.isArray(e.documentos)&&Array.isArray(e.turnos)).sort((a,b)=>b.modificado-a.modificado); }catch{ return []; } }
const api={nuevo,agrega,exporta,importa,guarda,borra,guardados,permisosDe,LIM,ESQUEMA};
if(typeof module!=="undefined"&&module.exports)module.exports=api; else root.Biblioteca=api;
})(typeof window!=="undefined"?window:globalThis);
