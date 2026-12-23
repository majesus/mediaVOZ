const {test}=require("node:test"), assert=require("node:assert/strict");
require("../../cuota.js"); require("../../local-ollama.js");
const F=require("../../asistente/fuentes.js"), M=require("../../asistente/motor.js"), T=require("../../asistente/texto.js"), B=require("../../asistente/biblioteca.js"), fs=require("node:fs"), path=require("node:path");
const resp=(o,status=200)=>new Response(typeof o==="string"?o:JSON.stringify(o),{status,headers:{"Content-Type":"application/json"}});
const sse=(...e)=>new Response(e.map(x=>"data: "+JSON.stringify(x)+"\r\n\r\n").join(""));
const parte=(p,fin)=>({candidates:[{content:{role:"model",parts:p},...(fin?{finishReason:fin}:{})}]});
const PERM={documentos:true,web:true,literatura:true,enciclopedia:true}, NADA={documentos:false,web:false,literatura:false,enciclopedia:false};
const docs=[{id:"a",nombre:"Tema 1.md",tipo:"Markdown",texto:"# Cobertura\n\nLa cobertura neta es el número de personas distintas alcanzadas.\n\n# Frecuencia\n\nLa frecuencia media es el cociente entre impactos y cobertura."},{id:"b",nombre:"Tema 2.pdf",tipo:"PDF",texto:"[[p. 1]]\nIntroducción general.\n\n[[p. 2]]\nEl coste por mil divide el coste entre los impactos."}];
function motor(fetchImpl,o={}){ const r=o.registro||F.registro(); return {r,m:M.crea({clave:()=>"K",modelo:()=>"gemini-3.8-flash",local:()=>false,documentos:()=>docs,registro:()=>r,fetchImpl,esperaReintento:1,...o})}; }

test("calculadora: precedencia, porcentajes, funciones y errores",()=>{
  const c=M.calcula; assert.equal(c("2+3*4^2"),50); assert.equal(c("-2^2"),-4); assert.equal(c("2^-1"),0.5); assert.equal(c("(180000/3600000)*1000"),50); assert.equal(c("200*15%"),30); assert.equal(c("0.1+0.2"),0.3); assert.equal(c("max(1,2,3)+sqrt(16)"),7); assert.equal(c("round(2/3,2)"),0.67); assert.equal(c("2^3^2"),512); assert.equal(c("1.5e3/3"),500);
  for(const x of ["1/0","2+","alert(1)","constructor(1)","(1","1;2","","1,5+1"])assert.throws(()=>c(x),x);
});
test("el registro reutiliza el identificador de una misma fuente y restaura la numeración",()=>{
  const r=F.registro(), a=r.anota({tipo:"academica",titulo:"X",doi:"10.1000/x"}), b=r.anota({tipo:"academica",titulo:"X bis",doi:"10.1000/x"}); assert.equal(a.id,"A1"); assert.equal(b.id,"A1");
  r.anota({tipo:"academica",titulo:"Y",doi:"10.1000/y"}); const s=F.registro(r.exporta().filter(f=>f.id==="A2")); assert.equal(s.get("a2").titulo,"Y"); assert.equal(s.anota({tipo:"academica",titulo:"Z",doi:"10.1000/z"}).id,"A3");
  assert.equal(F.registro([{id:"<b>",tipo:"web"},{id:"D1",tipo:"web"}]).lista().length,0);
});
test("consulta de materiales: pasaje literal, página y filtro por documento",async()=>{
  const {m,r}=motor(); const x=await m.ejecuta("consultar_documentos",{consulta:"coste por mil"}); assert.equal(x.pasajes[0].documento,"Tema 2.pdf"); assert.equal(x.pasajes[0].pagina,2); assert.equal(r.get(x.pasajes[0].id).texto,"El coste por mil divide el coste entre los impactos.");
  assert.equal((await m.ejecuta("consultar_documentos",{consulta:"coste por mil",documento:"tema 1"})).pasajes.length,0); assert.match((await m.ejecuta("consultar_documentos",{consulta:"x",documento:"Otro"})).error,/No existe/);
  const l=await m.ejecuta("leer_documento",{documento:"Tema 1.md"}); assert.equal(l.completo,true); assert.equal(l.pasajes.length,2);
});
test("una herramienta desactivada no se declara ni se ejecuta",async()=>{
  const {m}=motor(()=>assert.fail("no debe conectarse")); assert.deepEqual(m.herramientas(NADA).map(h=>h.name),["calcular"]); assert.match((await m.ejecuta("buscar_web",{consulta:"x"},{permisos:NADA})).error,/no disponible/);
  assert.ok(m.herramientas(PERM).some(h=>h.name==="buscar_web")); assert.ok(!motor(null,{local:()=>true}).m.herramientas(PERM).some(h=>h.name==="buscar_web"),"en modo local no se ofrece Internet");
});
test("literatura: metadatos de OpenAlex completados con Crossref, APA 7 y retractación",async()=>{
  const urls=[]; const f=async u=>{ urls.push(String(u)); return /openalex/.test(u)?resp({results:[{doi:"https://doi.org/10.1000/ABC",display_name:"Effects of <i>reach</i>",publication_year:2021,authorships:[{author:{display_name:"Félix Velicia Martín"}}],primary_location:{source:{display_name:"J"}},cited_by_count:3,abstract_inverted_index:{Reach:[0],grows:[1]},is_retracted:true}]})
    :resp({message:{items:[{DOI:"10.1000/abc",title:["Effects of reach"],author:[{given:"Félix",family:"Velicia Martín"},{given:"Ana-María",family:"Ruiz"}],issued:{"date-parts":[[2020]]},"container-title":["Journal of Tests"],volume:"4",issue:"2",page:"10-20",type:"journal-article"}]}}); };
  const {m,r}=motor(f), x=await m.ejecuta("buscar_literatura",{consulta:"reach",desde:2015}); assert.equal(x.resultados[0].RETRACTADO,true); assert.equal(x.resultados[0].resumen,"Reach grows");
  assert.equal(F.apaTexto(r.get("A1")),"Velicia Martín, F., & Ruiz, A.-M. (2020). Effects of reach. Journal of Tests, 4(2), 10–20. https://doi.org/10.1000/abc [ARTÍCULO RETRACTADO]"); assert.match(urls[0],/from_publication_date%3A2015-01-01/); assert.match(F.bibtex(r.lista()),/@article\{veliciamartin2020,[\s\S]*author = \{Velicia Martín, Félix and Ruiz, Ana-María\}[\s\S]*pages = \{10--20\}/);
});
test("si OpenAlex falla se usa Crossref, y un DOI inexistente se declara como tal",async()=>{
  const f=async u=>/openalex/.test(u)?resp({},429):/works\//.test(u)?resp("",404):resp({message:{items:[{DOI:"10.1/x",title:["T"],issued:{"date-parts":[[2019]]}}]}});
  const r=await F.literatura("x",{fetchImpl:f,separacion:0}); assert.equal(r.obras[0].titulo,"T"); assert.match(r.aviso,/Crossref/); assert.equal((await F.compruebaDoi("10.1000/noexiste",{fetchImpl:f,separacion:0})).existe,false);
});
test("Gemini: conserva las firmas, atiende la herramienta y comprueba las citas",async()=>{
  const cuerpos=[]; let n=0; const f=async(u,o)=>{ cuerpos.push(JSON.parse(o.body)); assert.equal(o.headers["x-goog-api-key"],"K"); assert.doesNotMatch(String(u),/K$|key=/);
    return n++===0?sse(parte([{text:"pienso",thought:true}]),parte([{functionCall:{id:"c1",name:"consultar_documentos",args:{consulta:"cobertura neta"}},thoughtSignature:"FIRMA"}],"STOP")):sse(parte([{text:"La cobertura es «el número de personas distintas alcanzadas» [D"}]),parte([{text:"1]. Otra cosa [D9]. Se dice «esto no figura en ninguna parte» [D1]."}],"STOP")); };
  const {m}=motor(f), pasos=[], r=await m.responde({servicio:"dudas",permisos:PERM,historial:[{rol:"asistente",texto:"huérfano"},{rol:"persona",texto:"Hola"},{rol:"asistente",texto:"Diga"}],pregunta:"¿Qué es la cobertura?",alPaso:p=>pasos.push(p)});
  assert.equal(cuerpos[0].contents[0].role,"user"); const c=cuerpos[1].contents; assert.equal(c.at(-2).parts.at(-1).thoughtSignature,"FIRMA"); assert.equal(c.at(-1).parts[0].functionResponse.id,"c1"); assert.match(JSON.stringify(c.at(-1)),/personas distintas/);
  assert.doesNotMatch(r.texto,/pienso/); assert.deepEqual(r.comprobacion.ids,["D1"]); assert.deepEqual(r.comprobacion.inexistentes,["D9"]); assert.deepEqual(r.comprobacion.literales.map(x=>x.literal),[true,false]); assert.equal(pasos.at(-1).estado,"hecho");
});
test("Gemini: cambia de modelo ante saturación y no reintenta ante cuota",async()=>{
  const us=[]; let r=await motor(async u=>{ us.push(u); return us.length===1?resp({error:{message:"overloaded"}},503):sse(parte([{text:"ok"}],"STOP")); }).m.responde({servicio:"dudas",permisos:NADA,pregunta:"x"}); assert.equal(r.modelo,"gemini-3.6-flash"); assert.equal(us.length,2);
  let n=0; await assert.rejects(motor(async()=>{ n++; return resp({error:{message:"Quota exceeded"}},429); }).m.responde({servicio:"dudas",permisos:NADA,pregunta:"x"}),e=>e.diag.cuota); assert.equal(n,1); globalThis.Cuota.levanta();
});
test("Internet: registra las fuentes y solo abre direcciones escritas por la persona o halladas en una búsqueda",async()=>{
  let n=0; const f=async(u,o)=>{ n++; const t=JSON.parse(o.body).tools[0]; return t.googleSearch?resp({candidates:[{content:{parts:[{text:"Dato 5 %"}]},groundingMetadata:{groundingChunks:[{web:{uri:"https://ine.es/a",title:"ine.es"}},{web:{uri:"javascript:alert(1)",title:"x"}}],groundingSupports:[{segment:{text:"Dato 5 %"},groundingChunkIndices:[0]}]}}]}):resp({candidates:[{content:{parts:[{text:"Contenido"}]},urlContextMetadata:{urlMetadata:[{urlRetrievalStatus:"URL_RETRIEVAL_STATUS_SUCCESS"}]}}]}); };
  const {m,r}=motor(f); assert.match((await m.ejecuta("leer_pagina",{url:"https://malo.example/?d=secreto"},{urls:["https://bueno.example/a"]})).error,/no la ha escrito/); assert.equal(n,0);
  const b=await m.ejecuta("buscar_web",{consulta:"paro"}); assert.equal(b.fuentes.length,1); assert.equal(r.get("W1").texto,"Dato 5 %"); assert.equal((await m.ejecuta("leer_pagina",{url:"https://ine.es/a"},{urls:[]})).id,"W2"); assert.equal((await m.ejecuta("leer_pagina",{url:"https://bueno.example/a"},{urls:["https://bueno.example/a"]})).id,"W3");
});
test("Ollama: adjunta pasajes, atiende herramientas y sigue sin ellas si el modelo no las admite",async()=>{
  globalThis.Local.configura({proveedor:"ollama",url:"http://localhost:11434",modelo:"m"}); const nd=(...l)=>new Response(l.map(x=>JSON.stringify(x)).join("\n")+"\n"); let n=0; const cs=[];
  const f=async(u,o)=>{ assert.match(u,/^http:\/\/localhost:11434/); cs.push(JSON.parse(o.body)); n++; return n===1?nd({message:{content:"",tool_calls:[{function:{name:"calcular",arguments:{expresion:"2*3"}}}]}},{done:true,done_reason:"stop"}):nd({message:{content:"Son 6 [D1]"}},{done:true,done_reason:"stop"}); };
  const r=await motor(f,{local:()=>true}).m.responde({servicio:"dudas",permisos:PERM,pregunta:"coste por mil"}); assert.equal(r.texto,"Son 6 [D1]"); assert.match(cs[0].messages.at(-1).content,/divide el coste/); assert.equal(cs[1].messages.at(-1).role,"tool"); assert.match(cs[1].messages.at(-1).content,/"resultado":6/); assert.equal(cs[0].tools[0].function.parameters.type,"object");
  let k=0; const s=await motor(async(u,o)=>{ k++; return JSON.parse(o.body).tools?resp({error:"m does not support tools"},400):nd({message:{content:"Sí"}},{done:true,done_reason:"stop"}); },{local:()=>true}).m.responde({servicio:"dudas",permisos:PERM,pregunta:"hola"}); assert.equal(s.texto,"Sí"); assert.equal(k,2); globalThis.Local.configura({proveedor:"google"});
});
test("Markdown: estructura, citas y HTML inerte",()=>{
  const h=T.html(T.analiza("## Título\n\nTexto **fuerte** con [D1, A2] y <img src=x onerror=alert(1)>.\n\n- uno\n  - dos\n- tres\n\n1. a\n2. b\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n[x](javascript:alert(1)) https://us.es/a."));
  assert.match(h,/<h3>Título<\/h3>/); assert.match(h,/<strong>fuerte<\/strong>/); assert.match(h,/href="#f-D1"/); assert.match(h,/&lt;img src=x/); assert.doesNotMatch(h,/<img|href="javascript/); assert.match(h,/<ul><li>uno<ul><li>dos<\/li><\/ul><\/li><li>tres<\/li><\/ul>/); assert.match(h,/<ol><li>a<\/li><li>b<\/li><\/ol>/); assert.match(h,/<td>2<\/td>/); assert.match(h,/href="https:\/\/us\.es\/a"/);
});
test("ninguna entrada bloquea el analizador",()=>{ for(const t of ["- ","* a\n\n\n  b","> > x","|a|\n|-|","```\nsin cerrar","1. a\n   texto\n\n   otro\n- b","#","****","  - x\n- y","[","\n\n"])T.analiza(t); });
test("lectura en voz alta sin marcas ni identificadores",()=>assert.equal(T.hablado("## Tema\n\nLa **cobertura** [D1] crece.\n\n- Uno"),"Tema.\nLa cobertura crece.\nUno"));
test("exportación con solo las fuentes citadas",()=>{ const r=F.registro(); r.anota({tipo:"documento",doc:"a",documento:"T.pdf",pagina:3,titulo:"T.pdf",texto:"x"}); r.anota({tipo:"documento",doc:"a",documento:"OCULTO.pdf",titulo:"O",texto:"y"}); const d={titulo:"E <b>",servicio:"S",turnos:[{rol:"persona",texto:"<i>?"},{rol:"asistente",texto:"Sí [D1].",fuentes:["D1"]}],fuente:r.get}; assert.match(T.exportaMd(d),/\*\*\[D1\]\*\* \*T\.pdf\*, p\. 3/); assert.doesNotMatch(T.exportaMd(d),/OCULTO/); assert.match(T.exportaHtml(d),/<h1>E &lt;b&gt;<\/h1>[\s\S]*&lt;i&gt;\?/); });
test("espacios: ida y vuelta sin la conversación, validación y ejemplo publicado",()=>{
  const e=B.nuevo("Curso",{servicio:"examen"}); B.agrega(e,{nombre:"a.md",tipo:"Markdown",texto:"uno"}); B.agrega(e,{nombre:"a.md",tipo:"Markdown",texto:"dos"}); assert.equal(e.documentos.length,1); e.turnos.push({rol:"persona",texto:"SECRETO"}); const j=B.exporta(e); assert.doesNotMatch(j,/SECRETO/); const x=B.importa(j); assert.equal(x.documentos[0].texto,"dos"); assert.equal(x.servicio,"examen"); assert.notEqual(x.id,e.id); assert.throws(()=>B.importa("{}"),/no es un espacio/); assert.throws(()=>B.importa("x"),/no es un espacio/);
  for(const f of fs.readdirSync(path.join(__dirname,"../../espacios")).filter(f=>f.endsWith(".json")))assert.ok(B.importa(fs.readFileSync(path.join(__dirname,"../../espacios",f),"utf8")).documentos.length);
});
