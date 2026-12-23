/* Fuentes externas y registro de citas del asistente.
   Registro: cada pasaje, artículo, página o entrada recibe un identificador estable (D1, A1, W1, E1) que el modelo debe citar;
   así, toda cita de una respuesta se puede abrir y contrastar con el texto que la respalda.
   Uso: const R=Fuentes.registro(); await Fuentes.literatura(consulta,{desde,hasta,n}); Fuentes.apa(obra); Fuentes.bibtex(lista) */
(function(root){
"use strict";
const LETRA={documento:"D",academica:"A",web:"W",enciclopedia:"E"};
const ETIQUETA={documento:"Material propio",academica:"Literatura científica",web:"Internet",enciclopedia:"Enciclopedia"};
const doiDe=t=>{const m=/10\.\d{4,9}\/[^\s"<>]+/i.exec(String(t||""));return m?m[0].replace(/[.,;]+$/,"").toLowerCase():"";};
const urlSegura=u=>{try{const x=new URL(u);return x.protocol==="https:"||x.protocol==="http:"?x.href:"";}catch{return "";}};

function registro(previas){
  const fuentes=new Map(), claves=new Map(), cuenta={D:0,A:0,W:0,E:0};
  const claveDe=f=>f.tipo==="documento"?"D|"+f.doc+"|"+f.texto:f.tipo==="academica"&&f.doi?"A|"+f.doi:f.tipo+"|"+(f.url||f.titulo)+(f.tipo==="web"?"|"+(f.consulta||""):"");
  const R={
    anota(f){
      const k=claveDe(f), ya=claves.get(k); if(ya)return fuentes.get(ya);
      const l=LETRA[f.tipo], id=l+(++cuenta[l]), x={...f,id}; fuentes.set(id,x); claves.set(k,id); return x;
    },
    get:id=>fuentes.get(String(id).toUpperCase()),
    lista:()=>[...fuentes.values()],
    exporta:()=>[...fuentes.values()]
  };
  for(const f of Array.isArray(previas)?previas:[]){
    const m=/^([DAWE])(\d{1,6})$/.exec(f?.id||""); if(!m||LETRA[f.tipo]!==m[1])continue;
    fuentes.set(f.id,f); claves.set(claveDe(f),f.id); cuenta[m[1]]=Math.max(cuenta[m[1]],Number(m[2]));
  }
  return R;
}

/* ── Peticiones JSON a servicios públicos, sin credenciales ni datos de la persona. ── */
async function json(url,{fetchImpl,signal,tiempo=15000}={}){
  const f=fetchImpl||root.fetch.bind(root), t=AbortSignal.timeout(tiempo);
  let r;
  try{ r=await f(url,{credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:signal?AbortSignal.any([signal,t]):t}); }
  catch(e){ if(signal?.aborted)throw e; throw Error(new URL(url).hostname+(e?.name==="TimeoutError"?" no respondió a tiempo.":" no está accesible.")); }
  if(!r.ok)throw Object.assign(Error(new URL(url).hostname+" respondió HTTP "+r.status+"."),{status:r.status});
  return r.json();
}
/* Crossref admite una petición por segundo y una simultánea a clientes anónimos: se ponen en cola y se reintenta una vez ante un 429. */
let turno=Promise.resolve(), ultima=0;
const espera=ms=>new Promise(r=>setTimeout(r,ms));
function crossref(ruta,op={}){
  const pide=async()=>{ op.signal?.throwIfAborted(); await espera(Math.max(0,(op.separacion??1100)-(Date.now()-ultima))); try{ return await json("https://api.crossref.org/works"+ruta,op); }finally{ ultima=Date.now(); } };
  const r=turno.then(()=>pide().catch(async e=>{ if(e.status!==429)throw e; await espera(op.separacion??2000); return pide(); }));
  turno=r.catch(()=>{}); return r;
}
/* OpenAlex entrega el resumen como índice invertido {palabra:[posiciones]}. */
function resumenDe(inv){
  if(!inv||typeof inv!=="object")return "";
  const p=[]; for(const [w,ps] of Object.entries(inv))for(const i of ps)if(i<3000)p[i]=w;
  return p.filter(Boolean).join(" ");
}
const sinEtiquetas=t=>String(t||"").replace(/<[^>]+>/g,"").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/\s+/g," ").trim();
const autoresCrossref=l=>(l||[]).map(a=>a.family?{apellidos:a.family,nombre:a.given||""}:{apellidos:a.name||"",nombre:""}).filter(a=>a.apellidos);
function obraCrossref(m){
  const act=(m["updated-by"]||[]).map(u=>u.type);
  return {tipo:"academica",titulo:sinEtiquetas(m.title?.[0]),autores:autoresCrossref(m.author),autoresFiables:true,
    anio:m.issued?.["date-parts"]?.[0]?.[0]||null,revista:sinEtiquetas(m["container-title"]?.[0]),volumen:m.volume||"",numero:m.issue||"",paginas:m.page||"",
    editorial:m.publisher||"",clase:m.type||"",doi:doiDe(m.DOI),url:"https://doi.org/"+doiDe(m.DOI),texto:sinEtiquetas(m.abstract),
    retractada:act.includes("retraction")||act.includes("withdrawal"),corregida:act.includes("correction"),origen:"Crossref"};
}
function obraOpenAlex(w){
  const doi=doiDe(w.doi), l=w.primary_location||{};
  return {tipo:"academica",titulo:sinEtiquetas(w.display_name||w.title),
    /* OpenAlex no separa nombre y apellidos: se conserva el nombre completo y Crossref lo precisa después. */
    autores:(w.authorships||[]).map(a=>({completo:a.author?.display_name||a.raw_author_name||""})).filter(a=>a.completo),autoresFiables:false,
    anio:w.publication_year||null,revista:l.source?.display_name||"",volumen:w.biblio?.volume||"",numero:w.biblio?.issue||"",
    paginas:w.biblio?.first_page?w.biblio.first_page+(w.biblio.last_page&&w.biblio.last_page!==w.biblio.first_page?"-"+w.biblio.last_page:""):"",
    editorial:"",clase:w.type||"",doi,url:doi?"https://doi.org/"+doi:urlSegura(l.landing_page_url)||urlSegura(w.id),
    texto:resumenDe(w.abstract_inverted_index),citas:w.cited_by_count??null,abierto:urlSegura(w.open_access?.oa_url),retractada:!!w.is_retracted,origen:"OpenAlex"};
}
const CAMPOS_OA="id,doi,display_name,publication_year,authorships,primary_location,biblio,cited_by_count,open_access,abstract_inverted_index,is_retracted,type";
const anioValido=a=>Number.isInteger(Number(a))&&Number(a)>1500&&Number(a)<2200?Number(a):null;

/* Búsqueda de literatura: OpenAlex y, si no está disponible, Crossref. Los metadatos se completan con Crossref por DOI. */
async function literatura(consulta,{desde,hasta,n=6,clave,fetchImpl,signal}={}){
  consulta=String(consulta||"").trim().slice(0,300); if(!consulta)throw Error("Falta la consulta.");
  n=Math.min(12,Math.max(1,Number(n)||6)); desde=anioValido(desde); hasta=anioValido(hasta);
  let obras, aviso="";
  try{
    const filtro=[desde&&"from_publication_date:"+desde+"-01-01",hasta&&"to_publication_date:"+hasta+"-12-31"].filter(Boolean).join(",");
    const q=new URLSearchParams({search:consulta,"per-page":String(n),select:CAMPOS_OA}); if(filtro)q.set("filter",filtro); if(clave)q.set("api_key",clave);
    obras=((await json("https://api.openalex.org/works?"+q,{fetchImpl,signal})).results||[]).map(obraOpenAlex);
    await completa(obras,{fetchImpl,signal}).catch(e=>{ if(signal?.aborted)throw e; aviso="No se pudieron contrastar los metadatos con Crossref; revise los apellidos antes de citar."; });
  }catch(e){
    if(signal?.aborted)throw e;
    const filtro=[desde&&"from-pub-date:"+desde,hasta&&"until-pub-date:"+hasta].filter(Boolean).join(",");
    const q=new URLSearchParams({"query.bibliographic":consulta,rows:String(n)}); if(filtro)q.set("filter",filtro);
    obras=((await crossref("?"+q,{fetchImpl,signal})).message?.items||[]).map(obraCrossref);
    aviso="OpenAlex no está disponible; resultados de Crossref, sin recuento de citas y con pocos resúmenes.";
  }
  return {obras:obras.filter(o=>o.titulo),aviso};
}
async function completa(obras,{fetchImpl,signal}={}){
  const con=obras.filter(o=>o.doi&&!/[,\s]/.test(o.doi)); if(!con.length)return;
  const q=new URLSearchParams({filter:con.map(o=>"doi:"+o.doi).join(","),rows:String(con.length)});
  const m=new Map(((await crossref("?"+q,{fetchImpl,signal})).message?.items||[]).map(x=>{const o=obraCrossref(x);return [o.doi,o];}));
  for(const o of con){ const c=m.get(o.doi); if(!c)continue;
    if(c.autores.length){o.autores=c.autores;o.autoresFiables=true;}
    for(const k of ["anio","revista","volumen","numero","paginas","editorial"])if(c[k])o[k]=c[k];
    o.retractada=o.retractada||c.retractada; o.corregida=c.corregida; o.clase=c.clase||o.clase; if(!o.texto)o.texto=c.texto;
  }
}
/* Comprueba que un DOI existe y devuelve sus datos registrados, con retractaciones y correcciones. */
async function compruebaDoi(doi,op={}){
  const d=doiDe(doi); if(!d)return {existe:false,motivo:"El texto no contiene un DOI con formato válido."};
  try{ return {existe:true,obra:obraCrossref((await crossref("/"+encodeURIComponent(d),op)).message)}; }
  catch(e){ if(e.status===404)return {existe:false,motivo:"El DOI «"+d+"» no consta en Crossref. Puede ser erróneo o estar registrado en otra agencia (por ejemplo, DataCite)."}; throw e; }
}
async function enciclopedia(consulta,{idioma="es",n=3,fetchImpl,signal}={}){
  consulta=String(consulta||"").trim().slice(0,200); if(!consulta)throw Error("Falta la consulta."); idioma=idioma==="en"?"en":"es";
  const q=new URLSearchParams({action:"query",format:"json",formatversion:"2",origin:"*",generator:"search",gsrsearch:consulta,gsrlimit:String(n),prop:"extracts|info",exintro:"1",explaintext:"1",exlimit:"max",inprop:"url"});
  const p=(await json("https://"+idioma+".wikipedia.org/w/api.php?"+q,{fetchImpl,signal})).query?.pages||[];
  return p.sort((a,b)=>a.index-b.index).filter(x=>x.extract).map(x=>({tipo:"enciclopedia",titulo:x.title,url:urlSegura(x.fullurl),texto:x.extract.slice(0,2500),origen:"Wikipedia ("+idioma+")"}));
}

/* ── Referencias ── */
const iniciales=n=>String(n||"").split(/[\s.]+/).filter(Boolean).map(p=>p.split("-").filter(Boolean).map(x=>x[0].toUpperCase()+".").join("-")).join(" ");
const nombreApa=a=>a.completo?a.completo:a.nombre?a.apellidos+", "+iniciales(a.nombre):a.apellidos;
function autoresApa(l){
  const a=(l||[]).map(nombreApa); if(!a.length)return "";
  if(a.length===1)return a[0]; if(a.length<=20)return a.slice(0,-1).join(", ")+", & "+a.at(-1);
  return a.slice(0,19).join(", ")+", … "+a.at(-1);
}
const punto=t=>/[.?!]$/.test(t)?t:t+".";
/* Devuelve segmentos {t,i} (i = cursiva) para componer la referencia en pantalla, Markdown o HTML. */
function apa(f){
  const s=[], t=(x,i)=>{ if(x)s.push({t:x,...(i?{i:true}:{})}); };
  if(f.tipo==="academica"){
    const a=autoresApa(f.autores), anio="("+(f.anio||"s. f.")+")."; const libro=/book|monograph/.test(f.clase)&&!/chapter/.test(f.clase);
    if(a){ t(punto(a)+" "+anio+" "); t(punto(f.titulo),libro||!f.revista); } else { t(punto(f.titulo)+" "+anio,libro); }
    if(f.revista&&!libro){ t(" "); t(f.revista+(f.volumen?", "+f.volumen:""),true); t((f.numero?"("+f.numero+")":"")+(f.paginas?", "+f.paginas.replace(/-/g,"–"):"")+"."); }
    else if(f.editorial)t(" "+punto(f.editorial));
    if(f.url)t(" "+f.url); if(f.retractada)t(" [ARTÍCULO RETRACTADO]");
  }else if(f.tipo==="documento"){ t(f.documento,true); t((f.pagina?", p. "+f.pagina:"")+(f.seccion?", «"+f.seccion+"»":"")+". Material aportado en este espacio."); }
  else{ t(punto(f.titulo),true); t(" "+(f.origen||"Internet")+". Consultado el "+new Date(f.fecha||Date.now()).toLocaleDateString("es-ES",{day:"numeric",month:"long",year:"numeric"})+". "+(f.url||"")); }
  return s;
}
const apaTexto=f=>apa(f).map(x=>x.t).join("");
const apaMd=f=>apa(f).map(x=>x.i?"*"+x.t.trim()+"*"+(/\s$/.test(x.t)?" ":""):x.t).join("");
const citaBreve=f=>{ const a=(f.autores||[]).map(x=>x.apellidos||x.completo), n=a.length; return (n?n===1?a[0]:n===2?a[0]+" y "+a[1]:a[0]+" et al.":f.titulo)+" ("+(f.anio||"s. f.")+")"; };
function bibtex(l){
  const e=t=>String(t||"").replace(/[{}\\]/g,"").replace(/([&%$#_])/g,"\\$1"), usadas=new Set();
  return l.filter(f=>f.tipo==="academica").map(f=>{
    let base=((f.autores?.[0]?.apellidos||f.autores?.[0]?.completo?.split(" ").at(-1)||"anon")+(f.anio||"")).normalize("NFD").replace(/[^A-Za-z0-9]/g,"").toLowerCase(), k=base, i=0;
    while(usadas.has(k))k=base+"abcdefghijklmnopqrstuvwxyz"[i++]; usadas.add(k);
    const campos=[["title","{"+e(f.titulo)+"}"],["author",(f.autores||[]).map(a=>a.completo?e(a.completo):e(a.apellidos)+(a.nombre?", "+e(a.nombre):"")).join(" and ")],["year",f.anio],["journal",e(f.revista)],["volume",e(f.volumen)],["number",e(f.numero)],["pages",e(f.paginas).replace(/-/g,"--")],["publisher",e(f.editorial)],["doi",f.doi],["url",f.url]].filter(([,v])=>v);
    return "@"+(f.revista?"article":/book/.test(f.clase)?"book":"misc")+"{"+k+",\n"+campos.map(([c,v])=>"  "+c+" = {"+v+"}").join(",\n")+"\n}";
  }).join("\n\n")+"\n";
}
const api={registro,literatura,completa,compruebaDoi,enciclopedia,apa,apaTexto,apaMd,citaBreve,bibtex,doiDe,urlSegura,resumenDe,LETRA,ETIQUETA};
if(typeof module!=="undefined"&&module.exports)module.exports=api; else root.Fuentes=api;
})(typeof window!=="undefined"?window:globalThis);
