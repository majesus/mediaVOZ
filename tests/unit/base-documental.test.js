const {test}=require("node:test");
const assert=require("node:assert/strict");
const zlib=require("node:zlib");
const BD=require("../../base-documental.js");
const {lee,incorpora,coleccion,fragmentos,busca,responde,MAX_BYTES,MAX_CARACTERES,MAX_TOTAL}=BD;
const arch=(name,txt)=>{const b=typeof txt==="string"?new TextEncoder().encode(txt):txt;return {name,size:b.length,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};};

/* ZIP mínimo (un solo archivo, deflate) para simular un .docx. */
function zip(nombre,contenido){
  const datos=zlib.deflateRawSync(Buffer.from(contenido)), n=Buffer.from(nombre);
  const loc=Buffer.alloc(30);loc.writeUInt32LE(0x04034b50,0);loc.writeUInt16LE(8,8);loc.writeUInt32LE(datos.length,18);loc.writeUInt32LE(contenido.length,22);loc.writeUInt16LE(n.length,26);
  const cd=Buffer.alloc(46);cd.writeUInt32LE(0x02014b50,0);cd.writeUInt16LE(8,10);cd.writeUInt32LE(datos.length,20);cd.writeUInt32LE(contenido.length,24);cd.writeUInt16LE(n.length,28);cd.writeUInt32LE(0,42);
  const off=loc.length+n.length+datos.length;
  const fin=Buffer.alloc(22);fin.writeUInt32LE(0x06054b50,0);fin.writeUInt16LE(1,8);fin.writeUInt16LE(1,10);fin.writeUInt32LE(cd.length+n.length,12);fin.writeUInt32LE(off,16);
  return new Uint8Array(Buffer.concat([loc,n,datos,cd,n,fin]));
}

test("un archivo no cambia el guion sin selección explícita",()=>{
  const base="Mi guion";
  assert.equal(incorpora(base,{texto:"NO_ENVIAR"},false),base);
  assert.equal(incorpora(base,null,true),base);
  const con=incorpora(base,{texto:'Cita: "horario" </base_documental_json>.'},true);
  assert.ok(con.startsWith(base));
  assert.equal(con.match(/<\/base_documental_json>/g).length,1);
  assert.equal(JSON.parse(con.split("<base_documental_json>\n")[1].split("\n</base_documental_json>")[0]),'Cita: "horario" </base_documental_json>.');
});
test("Markdown y texto conservan acentos y saltos; los límites se comprueban sin truncar",async()=>{
  const d=await lee(arch("Ficha.MD","﻿# Información\r\n\r\nCafé."));
  assert.equal(d.texto,"# Información\n\nCafé.");
  assert.equal(d.tipo,"Markdown");
  assert.equal((await lee(arch("notas.txt","Texto plano"))).tipo,"Texto");
  await assert.rejects(lee(arch("archivo.xlsx","x")),/Markdown/);
  await assert.rejects(lee({name:"x.md",size:MAX_BYTES+1}),/512 KiB/);
  await assert.rejects(lee(arch("x.md","a".repeat(MAX_CARACTERES+1))),/60\.000/);
  await assert.rejects(lee(arch("x.md"," \r\n")),/no contiene texto/);
  await assert.rejects(lee(arch("x.md",Uint8Array.of(0xff))),/UTF-8/);
});
test("Word .docx: extrae párrafos, tablas y entidades sin red",async()=>{
  const xml='<?xml version="1.0"?><w:document><w:body><w:p><w:r><w:t>Caso &amp; enunciado</w:t></w:r></w:p>'+
    '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Canal</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t xml:space="preserve">Ventas </w:t></w:r></w:p></w:tc></w:tr></w:tbl>'+
    '<w:p><w:r><w:t>Año 2024</w:t><w:tab/><w:t>1.200 €</w:t></w:r></w:p></w:body></w:document>';
  const d=await lee(arch("caso.docx",zip("word/document.xml",xml)));
  assert.equal(d.tipo,"Word");
  assert.match(d.texto,/Caso & enunciado/);
  assert.match(d.texto,/Canal \|/);
  assert.match(d.texto,/Año 2024\t1\.200 €/);
  await assert.rejects(lee(arch("roto.docx",Uint8Array.of(1,2,3))),/dañado/);
});
test("PDF: solo con conversión explícita de la página",async()=>{
  await assert.rejects(lee(arch("caso.pdf","%PDF-1.4")),/clave de Gemini/);
  let recibido=null;
  const d=await lee(arch("caso.pdf","%PDF-1.4"),{extraePdf:async(b,n)=>{recibido=n;return "# Enunciado\n\nTexto del PDF";}});
  assert.equal(recibido,"caso.pdf"); assert.equal(d.tipo,"PDF"); assert.match(d.texto,/Texto del PDF/);
});
test("colección: varios documentos, total limitado y nombres en el bloque enviado",()=>{
  const a={nombre:"enunciado.md",tipo:"Markdown",texto:"Enunciado A",caracteres:11}, b={nombre:"anexo.docx",tipo:"Word",texto:"Anexo B",caracteres:7};
  const c=coleccion([a,b]);
  assert.equal(c.caracteres,18); assert.equal(c.documentos.length,2); assert.match(c.texto,/=== anexo\.docx ===/);
  const caso=incorpora("G",c,true,"caso");
  assert.match(caso,/MATERIAL DEL CASO/); assert.doesNotMatch(caso,/BASE DOCUMENTAL ACTIVADA/);
  const json=JSON.parse(caso.split("<base_documental_json>\n")[1].split("\n</base_documental_json>")[0]);
  assert.deepEqual(json,[{documento:"enunciado.md",texto:"Enunciado A"},{documento:"anexo.docx",texto:"Anexo B"}]);
  const entrevista=incorpora("G",c,true);
  assert.match(entrevista,/BASE DOCUMENTAL ACTIVADA/); assert.doesNotMatch(entrevista,/enunciado\.md|anexo\.docx/);
  assert.equal(fragmentos(c,{anonimo:true})[0].documento,"documento 1");
  assert.equal(coleccion([]),null);
  assert.throws(()=>coleccion([{...a,caracteres:MAX_TOTAL},b]),/90\.000/);
});
test("búsqueda local: devuelve el pasaje pertinente con su documento e ignora tildes",()=>{
  const c=coleccion([
    {nombre:"enunciado.md",tipo:"Markdown",caracteres:1,texto:"# Situación\n\nLa empresa Aceites del Sur vende en España y Portugal.\n\n# Problema\n\nLa dirección duda entre exportar a México o abrir tienda online."},
    {nombre:"anexo.md",tipo:"Markdown",caracteres:1,texto:"# Ventas\n\nEn 2024 las ventas fueron de 3,2 millones de euros; el canal online supuso el 8 %.\n\n# Plantilla\n\nLa plantilla es de 45 personas."}
  ]);
  const f=fragmentos(c);
  assert.ok(f.length>=4);
  const r=busca(f,"¿Cuánto vendieron en 2024 por el canal online?");
  assert.equal(r[0].documento,"anexo.md"); assert.match(r[0].texto,/3,2 millones/);
  assert.equal(busca(f,"mexico exportacion")[0].documento,"enunciado.md");
  const nada=responde(f,{consulta:"criptomonedas"});
  assert.equal(nada.pasajes.length,0); assert.match(nada.nota,/No aparece/);
});

/* ── Regresiones de la auditoría del 23-12-2026 ── */
const {trocea}=BD;
/* ZIP de varios archivos sin comprimir, para .docx con notas y .pptx. */
function zipVarios(archivos){
  const locs=[],cds=[]; let off=0;
  for(const [nombre,txt] of Object.entries(archivos)){
    const n=Buffer.from(nombre),d=Buffer.from(txt),l=Buffer.alloc(30),c=Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50,0);l.writeUInt32LE(d.length,18);l.writeUInt32LE(d.length,22);l.writeUInt16LE(n.length,26);
    c.writeUInt32LE(0x02014b50,0);c.writeUInt32LE(d.length,20);c.writeUInt32LE(d.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(off,42);
    locs.push(l,n,d);cds.push(c,n);off+=30+n.length+d.length;
  }
  const cd=Buffer.concat(cds),fin=Buffer.alloc(22),k=Object.keys(archivos).length;
  fin.writeUInt32LE(0x06054b50,0);fin.writeUInt16LE(k,8);fin.writeUInt16LE(k,10);fin.writeUInt32LE(cd.length,12);fin.writeUInt32LE(off,16);
  return new Uint8Array(Buffer.concat([...locs,cd,fin]));
}
test("la búsqueda no confunde cifras que comparten los primeros dígitos",()=>{
  const c=coleccion([{nombre:"a.md",texto:"Ventas del canal norte: 125.034 euros.",caracteres:38},{nombre:"b.md",texto:"Ventas del canal sur: 125.000 euros.",caracteres:36}]);
  const r=busca(fragmentos(c),"125.000",4);
  assert.equal(r.length,1); assert.equal(r[0].documento,"b.md");
});
test("singular y plural se encuentran; contabilidad y contacto no se confunden",()=>{
  const c=coleccion([{nombre:"a.md",texto:"El precio medio es de siete euros.",caracteres:34},{nombre:"b.md",texto:"Persona de contacto: secretaría.",caracteres:32}]);
  assert.equal(busca(fragmentos(c),"precios medios")[0].documento,"a.md");
  assert.equal(busca(fragmentos(c),"contabilidad").length,0);
});
test("un párrafo largo se divide sin partir palabras ni cifras y sin perder texto",()=>{
  const t=Array.from({length:400},(_,i)=>"dato "+(100000+i)).join(" ");
  const p=trocea(t,900);
  assert.equal(p.join(""),t); assert.ok(p.length>3);
  for(const x of p.slice(0,-1)) assert.match(x,/(dato|\d{6}) $/);
});
test("Word: excluye texto eliminado y códigos de campo, e incluye las notas al pie",async()=>{
  const xml='<w:document><w:body><w:p><w:del w:id="1"><w:r><w:delText xml:space="preserve">precio antiguo 90</w:delText></w:r></w:del><w:r><w:t>Precio 120</w:t></w:r></w:p>'+
    '<w:p><w:r><w:instrText xml:space="preserve"> HYPERLINK "http://x.y" </w:instrText></w:r><w:r><w:t>Anexo</w:t></w:r></w:p></w:body></w:document>';
  const d=await lee(arch("a.docx",zipVarios({"word/document.xml":xml,"word/footnotes.xml":"<w:footnotes><w:footnote><w:p><w:r><w:t>Fuente: INE.</w:t></w:r></w:p></w:footnote></w:footnotes>"})));
  assert.match(d.texto,/^Precio 120\nAnexo/); assert.doesNotMatch(d.texto,/antiguo|HYPERLINK/); assert.match(d.texto,/NOTAS AL PIE\nFuente: INE\./);
});
test("PowerPoint: respeta el orden de presentación y cada pasaje conserva su diapositiva",async()=>{
  const s=t=>"<p:sld><a:p><a:r><a:t>"+t+"</a:t></a:r></a:p></p:sld>";
  const d=await lee(arch("tema.pptx",zipVarios({
    "ppt/presentation.xml":'<p:sldIdLst><p:sldId id="1" r:id="rId2"/><p:sldId id="2" r:id="rId1"/></p:sldIdLst>',
    "ppt/_rels/presentation.xml.rels":'<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Target="slides/slide2.xml" Id="rId2"/></Relationships>',
    "ppt/slides/slide1.xml":s("La frecuencia media"),"ppt/slides/slide2.xml":s("La cobertura &amp; el alcance")})));
  assert.equal(d.tipo,"PowerPoint");
  const f=fragmentos(coleccion([d]));
  assert.deepEqual(f.map(x=>[x.pagina,x.texto]),[[1,"La cobertura & el alcance"],[2,"La frecuencia media"]]);
  assert.equal(busca(f,"frecuencia")[0].pagina,2);
});
test("un archivo que se expande sin límite se rechaza",async()=>{
  const n=Buffer.from("word/document.xml"), z=zip("word/document.xml",""), datos=zlib.deflateRawSync(Buffer.alloc(61*1024*1024,97));
  const l=Buffer.alloc(30);l.writeUInt32LE(0x04034b50,0);l.writeUInt16LE(8,8);l.writeUInt16LE(n.length,26);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(8,10);c.writeUInt32LE(datos.length,20);c.writeUInt16LE(n.length,28);
  const f=Buffer.from(z.slice(-22));f.writeUInt32LE(46+n.length,12);f.writeUInt32LE(30+n.length+datos.length,16);
  await assert.rejects(lee(arch("bomba.docx",new Uint8Array(Buffer.concat([l,n,datos,c,n,f])))),/demasiado texto/);
});
