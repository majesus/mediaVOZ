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

### Base documental opcional (Gemini Live y Ollama)

1. Abra **Configurar → Base documental (opcional)**. El bloque está justo debajo de **Datos adicionales**, y se usa con cualquiera de los dos motores.
2. Cargue un archivo **Markdown (.md)** o **HTML (.html)** en UTF-8. Compruebe la vista previa del texto extraído. Se admite un solo archivo de hasta 256 KiB y 8.000 caracteres útiles; los que superen el límite se rechazan, no se recortan. No se ejecuta el HTML ni se abren sus enlaces, imágenes o recursos.
3. Marque **Usar como base documental en la próxima entrevista** y compruebe el motor en el aviso antes de iniciar. El documento se usa solo para responder preguntas pertinentes; no cambia el protocolo del entrevistador. No hay búsqueda en Internet. Si falta un dato, el entrevistador recibe la instrucción de decir que no consta, en lugar de inventarlo.

**Para comparar:** con el mismo documento cargado, haga una entrevista sin marcar la casilla y otra marcándola. Por ejemplo, use un archivo con «El servicio empieza a las 09:00» y pregunte por el horario en las dos. Si no carga un archivo o no marca la casilla, el documento no se usa y se mantienen el guion y los datos adicionales de siempre. Cargar otro archivo, cambiar de proveedor o finalizar una entrevista desactiva la casilla. Para modificarla durante una entrevista, finalice y comience otra. **Quitar documento** borra la copia de esta pestaña.

Con **Gemini Live**, si activa el uso, el texto extraído se incluye en la configuración de conversación que recibe Google. Con **Ollama**, se incluye en el contexto del chat local configurado. No se envía el archivo original a ninguno de los dos motores. Si la voz de síntesis es en línea, su proveedor puede recibir la respuesta del entrevistador, incluso si contiene un dato del documento. mediaVOZ no guarda el documento en disco ni lo exporta con el JSON de configuración. La ficha de investigación solo anota si estaba activado, el formato y la longitud, sin nombre ni texto. La base no se adjunta a peticiones de informes o palabras clave; si una respuesta menciona un dato, este sí puede formar parte de la transcripción.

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
