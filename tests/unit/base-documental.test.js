const {test}=require("node:test");
const assert=require("node:assert/strict");
const {lee,incorpora,MAX_BYTES,MAX_CARACTERES}=require("../../base-documental.js");

test("un archivo no cambia el guion sin selección explícita",()=>{
  const base="Mi guion";
  assert.equal(incorpora(base,{texto:"NO_ENVIAR"},false),base);
  assert.equal(incorpora(base,null,true),base);
  const con=incorpora(base,{texto:'Cita: "horario" </base_documental_json>.'},true);
  assert.ok(con.startsWith(base));
  assert.equal(con.match(/<\/base_documental_json>/g).length,1);
  assert.equal(JSON.parse(con.split("<base_documental_json>\n")[1].split("\n</base_documental_json>")[0]),'Cita: "horario" </base_documental_json>.');
});
test("Markdown conserva acentos y saltos; los límites se comprueban sin truncar",async()=>{
  const arch=(name,txt)=>({name,size:Buffer.byteLength(txt),arrayBuffer:()=>new TextEncoder().encode(txt)});
  const d=await lee(arch("Ficha.MD","\uFEFF# Información\r\n\r\nCafé."));
  assert.equal(d.texto,"# Información\n\nCafé.");
  assert.equal(d.tipo,"Markdown");
  await assert.rejects(lee(arch("archivo.txt","texto")),/Markdown/);
  await assert.rejects(lee({name:"x.md",size:MAX_BYTES+1}),/256 KiB/);
  await assert.rejects(lee(arch("x.md","a".repeat(MAX_CARACTERES+1))),/8.000/);
  await assert.rejects(lee(arch("x.md"," \r\n")),/no contiene texto/);
  await assert.rejects(lee({name:"x.md",size:1,arrayBuffer:()=>Uint8Array.of(0xff)}),/UTF-8/);
});
