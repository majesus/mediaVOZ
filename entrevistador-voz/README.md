# Entrevistador de voz

Módulo independiente de Live Lab: una sola página (`entrevistador.html`) que se abre en el navegador, sin servidor ni dependencias. Cada persona pega su propia clave de Google AI Studio; la clave no se guarda ni se incluye en el código.

- **Configuración asistida:** se describe el negocio y Gemini propone los campos (los datos que faltan se marcan `[COMPLETAR]`).
- **Entrevista por voz** con protocolo editable; casos de partida y test de conceptos (yogur) con respuestas dudosas registradas.
- **Informe automático** en **Markdown y HTML** (diseño suizo clásico, imprimible a PDF) con citas verificadas contra la transcripción, y **CSV** de la transcripción.
- **Palabras clave en directo:** marcas de color con etiqueta de tema (PRE, CONF, CANT, PLAZ…) sobre lo que dice la persona; una petición por intervención con `gemini-3.8-flash` por defecto, modelo seleccionable e interruptor; se pausan ante un límite de uso.
- **Modelos de texto:** `gemini-3.8-flash` por defecto; ante 503 o 500 se prueban hasta dos alternativas. Ante un límite de uso (429) no se prueban otros modelos: se muestra el diagnóstico.
- **Cuota y errores:** un cierre por cuota (1011) no se reintenta y se muestra con la respuesta completa del proveedor.
- **Consentimiento:** hay que confirmar que la persona ha sido informada y consiente antes de iniciar; véase [../privacidad.html](../privacidad.html).

`proyecto-yogures-v2e.json` y `instrucciones-yogures-v2e.txt` contienen el proyecto del test de conceptos; `INFORME_V2E.md` e `INFORME_V2F.md`, los cambios y las pruebas. Datos ficticios; uso docente. Verificado con Google simulado; sin probar con clave real, Firefox ni Safari.

**Proveedor local (Ollama):** se selecciona «Ollama» en Configuración → Proveedor. El texto se ejecuta en el propio equipo; la voz usa el reconocimiento y la síntesis del navegador o servidores locales compatibles con OpenAI. Entrevista por turnos, sin interrupción. Configure `OLLAMA_ORIGINS` con el origen de la página. Con el reconocimiento de Chrome el audio lo procesa Google; para un modo íntegramente local use un STT local. Tras editar `local-ollama.js` o `cuota.js`, ejecute `node scripts/sincroniza.mjs`.

### Caso práctico en clase

Pensado para que un grupo de estudiantes resuelva un caso por voz junto con la IA, con un único ordenador y micrófono en el aula.

1. Abra **Configuración** y elija el caso de uso **Caso práctico en clase · resolución con el grupo**. Se ajustan solos la duración (45 minutos, ampliable a 90), la pausa que cierra un turno (1,2 s), la duración máxima de un turno (60 s) y se desactiva la pregunta «¿sigue ahí?», porque en clase el silencio suele ser deliberación.
2. Elija el **papel de la IA**: *colaborativo* (resuelve el caso con el grupo y aporta análisis propio), *socrático* (guía con preguntas y pistas graduales, sin dar la solución) o *experto* (explica la resolución y responde a las preguntas).
3. Pegue el **enunciado** en su campo o cárguelo como documento. En **Documentación de consulta** cargue los anexos: Markdown, texto, HTML, Word `.docx`, PowerPoint `.pptx`, CSV o PDF, hasta diez documentos, 60.000 caracteres útiles por documento y 90.000 en total. En este caso de uso la casilla de uso se marca sola al cargar y se mantiene entre sesiones. El PDF se convierte a texto con Gemini usando la clave de la pantalla principal; revise la vista previa antes de empezar.
4. Complete el **contexto docente** (asignatura, curso, conceptos que se trabajan) y, si lo desea, las preguntas guía, que funcionan como itinerario del método del caso.
5. Opcionalmente, permita la **búsqueda en Google** para información pública actual (solo con Gemini).

Durante la sesión, la IA conoce el material completo y, para cifras o citas concretas, usa la herramienta `consultar_documentacion`, que busca en la propia pestaña los pasajes pertinentes y le devuelve el texto literal con el nombre del documento. Si algo no figura en el material, lo dice («no consta en el material del caso») y la página anota la pregunta. El informe se redacta como acta docente: solución acordada para cada pregunta, pasos del análisis, aportaciones literales del grupo, alternativas evaluadas, errores conceptuales y dudas pendientes. Guardar ajustes (.json) conserva el enunciado y la configuración del caso, pero nunca los documentos cargados ni la clave.

Con **Ollama**, el material se incluye en el contexto del chat local y la ventana de contexto se amplía según su longitud (hasta 65.536 *tokens*), lo que exige más memoria; use un modelo de al menos 9.000 millones de parámetros.

### Base documental opcional (Gemini Live y Ollama)

1. Abra **Configuración → Documentación de consulta (opcional)**. El bloque está justo debajo de **Datos adicionales**, y se usa con cualquiera de los dos motores.
2. Cargue uno o varios archivos **Markdown (.md)**, de texto (.txt), **HTML (.html)**, **Word (.docx)**, **PowerPoint (.pptx)**, CSV o **PDF**. Compruebe la vista previa del texto extraído. Se admiten hasta diez documentos, 60.000 caracteres útiles por documento y 90.000 en total; los que superen el límite se rechazan, no se recortan. No se ejecuta el HTML ni se abren sus enlaces, imágenes o recursos. El PDF es el único formato que sale de la pestaña: se convierte a texto con Gemini.
3. Marque **Usar como base documental en la próxima entrevista** y compruebe el motor en el aviso antes de iniciar. El documento se usa solo para responder preguntas pertinentes; no cambia el protocolo del entrevistador. No hay búsqueda en Internet. Si falta un dato, el entrevistador recibe la instrucción de decir que no consta, en lugar de inventarlo.

**Para comparar:** con el mismo documento cargado, haga una entrevista sin marcar la casilla y otra marcándola. Por ejemplo, use un archivo con «El servicio empieza a las 09:00» y pregunte por el horario en las dos. Si no carga un archivo o no marca la casilla, el documento no se usa y se mantienen el guion y los datos adicionales de siempre. En una entrevista, cargar otro archivo, cambiar de proveedor o finalizar desactiva la casilla; en el caso práctico en clase se mantiene marcada. Para modificarla durante una sesión, finalice y comience otra. **Quitar** retira un documento y **Quitar documentos** borra todas las copias de esta pestaña.

Con **Gemini Live**, si activa el uso, el texto extraído se incluye en la configuración de conversación que recibe Google. Con **Ollama**, se incluye en el contexto del chat local configurado. No se envía el archivo original a ninguno de los dos motores, salvo el PDF, que se envía a Gemini una sola vez para convertirlo a texto. Con Gemini, la IA dispone además de la herramienta `consultar_documentacion`, que busca pasajes en la propia pestaña; en una entrevista los pasajes se identifican como «documento 1, 2…», sin el nombre del archivo. Si la voz de síntesis es en línea, su proveedor puede recibir la respuesta del entrevistador, incluso si contiene un dato del documento. mediaVOZ no guarda el documento en disco ni lo exporta con el JSON de configuración. La ficha de investigación solo anota si estaba activado, el formato, el número de documentos y la longitud, sin nombres ni texto. La base no se adjunta a peticiones de informes o palabras clave; si una respuesta menciona un dato, este sí puede formar parte de la transcripción.

### Informes y cierre de la sesión

Cada informe se genera sobre una copia de la transcripción en ese momento; si la entrevista sigue en curso, la descarga indica que el corte es parcial. Al iniciar otra entrevista se invalida el informe anterior. Una cita comprobada debe coincidir con un solo turno de la persona y muestra su marca de tiempo; eso no sustituye la revisión del audio. La conversación sigue siendo transitoria: descargue lo que necesite antes de iniciar otra.

Si el flujo de Ollama se corta antes del final, el texto recibido se marca como parcial y no se conserva como turno completo en el historial del modelo. Finalizar cancela también el audio HTTP pendiente o en reproducción.

### Configuración en móvil

**Configuración** abre el mismo panel lateral que Live Lab. En un teléfono, los ajustes ocupan la pantalla, se desplazan sin mover la entrevista y el botón **Cerrar** sigue visible. El panel conserva los ajustes al cerrarse. En ordenador es un panel lateral no modal.

La carcasa se mantiene en `panel-configuracion.css` y `panel-configuracion.js`. Si se modifica uno de esos archivos, ejecute `node scripts/sincroniza.mjs` para actualizar la copia del entrevistador y conservar su uso como HTML independiente.

### Opciones de investigación

- **Grabación del micrófono:** desactivada por defecto. Active la casilla de consentimiento específico antes de iniciar. El archivo (WebM, Ogg o M4A según el navegador) recoge la señal captada por el navegador, anterior a la transcripción; no incluye una pista independiente de la voz del asistente. Se conserva solo en memoria de la pestaña (límite de 64 MiB), no se envía al proveedor y se descarga al cerrar la entrevista. No sustituye a la autorización de los datos enviados en directo. Descárguelo antes de recargar o de empezar otra entrevista; no hay recuperación de una pestaña cerrada. Custodie los archivos conforme al protocolo de su estudio.
- **Entrega manual:** seleccione el modo manual antes de iniciar. Pulse «Empezar a hablar» y, cuando quiera entregar el turno, «He terminado de hablar». Pasar unos segundos en silencio no entrega el turno. Se desactivan los avisos automáticos de silencio en ese modo. Con Ollama y un servidor STT por HTTP se graba un turno completo para transcribirlo; el reconocimiento del navegador puede emitir segmentos internos, que no se entregan al modelo antes de pulsar. Con Gemini se usan los eventos de actividad explícitos.
- **Automática con botón (híbrida):** hable sin abrir el turno manualmente. Una pausa lo entrega o, si pulsa «He terminado de hablar», se entrega antes. Puede haber un breve tiempo de transcripción y generación después de pulsar. En Gemini la detección la hace el navegador y marca los límites de turno en el protocolo Live; en Ollama conserva la detección de su transcriptor. En este modo por turnos, espere a que la IA acabe de hablar; no permite interrumpirla ni usa avisos automáticos de silencio prolongado. El modo automático puro no cambia y sigue seleccionado por defecto.
- **Ficha JSON:** identifica la entrevista sin usar el nombre de la persona. Incluye versión de guion escrita por quien entrevista, huella del texto exacto de instrucciones si el navegador puede calcularla, orden asignado, configuración, motores, marcas de tiempo, tipo de cierre, incidencias detectadas y estado de la grabación. No incluye claves, respuestas ni el contenido del guion. «Completada por despedida» indica detección del cierre del protocolo, no una revisión humana de completitud. Una ausencia de incidencias no prueba que no falten palabras.
- **Revisión:** al finalizar, «Preparar revisión» copia el texto a un editor local. La revisión se descarga aparte; no modifica el TXT/CSV originales ni se envía al generador de informes. Usar auriculares ayuda a evitar eco en la pista del micrófono.
