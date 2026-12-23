<div align="center">

# mediaVOZ

**Asistente académico y profesional que consulta documentos, Internet y literatura científica con citas comprobables, y entrevistas por voz con informe contrastable. Se ejecuta en el navegador, sin servidor propio, con la clave personal de Google AI Studio de cada usuario.**

[Presentación del producto](index.html) · [Asistente](asistente/asistente.html) · [Entrevistador de voz](entrevistador-voz/entrevistador.html) · [Live Lab](piloto-empresas.html) · [Privacidad y RGPD](privacidad.html) · [Seguridad](SECURITY.md)

Seminario *Inteligencia artificial en los negocios* · Universidad de Sevilla

![HTML](https://img.shields.io/badge/HTML%20%2B%20JS-sin%20instalación-171717)
![Gemini Live API](https://img.shields.io/badge/Gemini-Live%20API-c91820)
![Datos](https://img.shields.io/badge/datos-ficticios-555)
![Licencia](https://img.shields.io/badge/uso-docente-555)

</div>

---

## Garantías de privacidad y seguridad

> **mediaVOZ tiene fines docentes.** No dispone de servidor propio y **no almacena en un servidor la clave API, las conversaciones, las transcripciones ni las entrevistas**.
>
> - La clave permanece únicamente en la memoria de la pestaña mientras se utiliza y se elimina al finalizar la sesión o, en el asistente, al cerrar la pestaña. No se escribe en ningún archivo, *cookie* ni almacenamiento del navegador.
> - La conversación existe solo en la pestaña abierta: si se cierra o se recarga, desaparece, salvo que en el asistente se active «Conservar en este equipo». Solo queda una copia persistente si la persona usuaria la descarga. El entrevistador permite autorizar por separado una grabación temporal del micrófono, que se queda en la pestaña.
> - En Live Lab, lo único que se guarda, en el propio navegador, son las **operaciones ficticias** de las demostraciones (por ejemplo, la reserva de unos auriculares inventados o una cita en una clínica imaginaria), con el fin de mostrarlas en una tabla y exportarlas a CSV. Se eliminan con **Vaciar base**.
> - Todas las empresas, productos, pedidos y agendas son **ficticios**.

Conviene tener presente que la voz (y la imagen de la cámara, si se activa) se transmite a Google para que el modelo la procese. El apartado [Precauciones](#precauciones) detalla las implicaciones.

---

## Asistente académico y profesional

Abra `asistente/asistente.html`, introduzca su clave de Gemini (o elija Ollama), añada sus documentos y pregunte por escrito o de viva voz.

| Servicio | Para qué sirve |
|---|---|
| Resolución de dudas de clase | Explica conceptos a partir de los materiales del curso y cita la página |
| Tutoría socrática | Guía el razonamiento con preguntas, sin dar la solución de entrada |
| Preparación de exámenes | Genera cuestionarios y casos con respuestas justificadas en el material |
| Síntesis y análisis de documentos | Resume, compara y extrae datos de informes, normas o lecturas |
| Consulta profesional | Analiza un caso o encargo, separa hechos y supuestos, y recomienda |
| Revisión de literatura | Localiza artículos reales, verifica DOI y entrega referencias APA 7 y BibTeX |

**Fuentes.** Cada espacio decide cuáles se consultan: materiales propios (`D`), Internet mediante la búsqueda de Google (`W`), literatura en OpenAlex y Crossref (`A`) y Wikipedia (`E`). Cada identificador de la respuesta abre el pasaje o el resumen original. La aplicación avisa cuando una respuesta cita una fuente inexistente, cuando un texto entrecomillado no figura literalmente en la fuente y cuando un artículo está retractado. Las operaciones aritméticas se calculan con una herramienta, no las estima el modelo.

**Documentos.** PDF, Word, PowerPoint, Markdown, texto, CSV y HTML: hasta 60 por espacio y 3 millones de caracteres por documento. Se leen en el navegador; un PDF escaneado puede transcribirse con Gemini, previa confirmación.

**Espacios para una asignatura.** Con **Compartir** se descarga un archivo con los materiales, las indicaciones y el servicio, sin la conversación. El alumnado lo carga con **Importar**. Si publica el archivo como `espacios/nombre.json`, el enlace directo es `asistente/asistente.html?espacio=nombre`. Lo publicado en esa carpeta es público: no incluya materiales sin derechos de difusión ni datos personales. Hay un [espacio de ejemplo](asistente/asistente.html?espacio=ejemplo) con datos ficticios.

**Límites.** Sin clave propia, OpenAlex admite pocas búsquedas al día; si se agotan, se usa Crossref. La búsqueda de Internet y la voz requieren Gemini. La búsqueda de Google puede tener coste según el plan de la clave. La lectura de PDF exige abrir la aplicación desde la web o con un servidor local, no con doble clic.

---

## Live Lab: nueve experiencias

| # | Sector | Experiencia | Qué demuestra |
|---|---|---|---|
| 01 | Comercio y retail | **NOVA Store** · Nora | De la consulta a la reserva; incidencias de pedidos |
| 02 | Gaming | **Ecos de Arkania** · Lyra | Un personaje que da pistas y valida un enigma |
| 03 | Almacén y logística | **Vision Desk** · Vega | Dar de alta mercancía enseñando la etiqueta a la cámara |
| 04 | Salud | **Clínica Horizonte** · Alba | Agenda de citas sin dobles reservas |
| 05 | Finanzas | **Atlas Capital Lab** · Alex | Escenarios de ahorro calculados, no inventados |
| 06 | Educación | **Mentor Business School** · Clara | Tutoría oral con rúbrica |
| 07 | Traducción | **Bridge Live** | Voz a voz en otro idioma |
| 08 | Transcripción | **Minute Studio** | Actas en modo literal o editado |
| 09 | Información actual | **Radar Live** · Marina | Búsqueda en Google con fuentes |

---

## Novedades

- **Caso práctico en clase (entrevistador de voz).** El caso de uso *Caso práctico en clase · resolución con el grupo* permite que el profesorado pegue el enunciado y cargue el material (Markdown, texto, HTML, Word `.docx` o PDF; hasta diez documentos y 90.000 caracteres). La IA estudia el material antes de empezar, cita de qué documento procede cada dato, distingue hechos, inferencias y supuestos, y resuelve el caso con el grupo en uno de tres papeles: colaborativo, socrático o experto. Durante la sesión consulta la documentación con una herramienta de búsqueda local (`consultar_documentacion`), sin enviar los archivos originales. El informe se convierte en un acta docente: solución acordada, pasos del análisis, aportaciones literales de los estudiantes y dudas pendientes. Véase [la guía del entrevistador](entrevistador-voz/README.md#caso-práctico-en-clase).
- **Entrevistador al nivel de Live Lab.** El entrevistador recibe ahora las mismas reglas de conversación por voz que Live Lab (frases breves sin listas, respuesta primero a lo preguntado, tratamiento del ruido y de los fragmentos ininteligibles, continuidad de voz y trato), la primera intervención se envía como aviso del sistema y no como si la hubiera dicho la persona, y la detección de voz de Google usa la misma sensibilidad que Live Lab cuando el filtro de ruido está activo.
- **Informe de la conversación en `.md` y `.html`**, con diseño suizo clásico (tipografía IBM Plex Sans, un único acento rojo, modo oscuro automático e impresión a PDF). En Live Lab, el botón **Informe (.md / .html)**, situado junto a *Descargar TXT*, abre un cuadro para elegir el modelo de texto y generarlo. Si ya terminó la sesión, vuelva a introducir su clave de Gemini en Configuración. El informe incluye resumen, hallazgos, citas contrastadas con la transcripción, datos y decisiones, alertas, líneas de seguimiento y la transcripción íntegra como anexo.
- **Palabras clave en directo.** Durante la intervención de la persona se resaltan con color las expresiones vinculadas al motivo de la experiencia (PRE precio, CONF confianza, CANT cantidad, PLAZ plazo, entre otras). Se realiza una petición de texto por intervención finalizada, con el modelo elegido en el desplegable. En Gemini usa la clave de la sesión para una petición adicional de texto; puede desactivarse antes de iniciar la entrevista.
- **Proveedor local (Ollama).** En **Configuración → Proveedor** del entrevistador es posible seleccionar *Ollama*: el modelo de texto, el informe y las palabras clave se ejecutan en el propio equipo, sin clave ni cuota de Google. La voz la aportan el reconocimiento y la síntesis del navegador, o servidores locales compatibles con OpenAI (`/audio/transcriptions` y `/audio/speech`). La entrevista se desarrolla por turnos, sin posibilidad de interrupción. Requiere `OLLAMA_ORIGINS` con el origen de la página (por ejemplo `http://localhost:8000`) y solo admite direcciones `localhost` y `127.0.0.1`. Con el reconocimiento de voz de Chrome, el audio lo procesa Google; para un funcionamiento íntegramente local debe emplearse un servidor de transcripción local. **GPT-Live de OpenAI** aún no se ofrece, porque su documentación exige que un servidor propio cree las sesiones y no admite la clave en el navegador. Un botón de ayuda abre una ventana emergente con la instalación de Ollama paso a paso para cada sistema operativo.
- **Robustez de la sesión.** El entrevistador comparte con Live Lab la guardia anti-eco (mientras habla el asistente solo se envía una voz fuerte y sostenida, de modo que el eco de los altavoces no lo interrumpe), envía el audio en fragmentos de 30 ms y intenta reanudar la sesión cuando dispone de un identificador de reanudación. Si una conexión no confirma la sesión, se cierra al vencer el plazo; si fracasa la recuperación, se conserva la transcripción parcial en la pestaña. Con altavoces, el eco sigue siendo el principal riesgo: se recomiendan auriculares.
- **Ondas e indicador de voz.** Ambas pantallas muestran las ondas de la presentación con el nivel real del audio: negras con acento rojo cuando la voz de la persona llega al asistente, grises cuando el micrófono capta señal que no se envía, y rojas cuando habla el asistente. Si en nueve segundos no se detecta voz, se indica cómo corregirlo. La configuración de Live Lab se abre como panel lateral, igual que en el entrevistador.
- **Gestión de cuota.** Un cierre por cuota (código 1011 «You exceeded your current quota» o HTTP 429) no se reintenta: se informa de la causa, el modelo, la hora y la respuesta íntegra de Google, con un enlace al consumo en AI Studio. Los cierres transitorios se reintentan hasta tres veces con espera progresiva. Tras un 429, las palabras clave en directo se suspenden sin interrumpir la conversación.
- **Privacidad.** El entrevistador exige confirmar el consentimiento informado antes de comenzar (véase [privacidad.html](privacidad.html)). Las páginas aplican una política de seguridad de contenidos restrictiva.
- **Modelos.** Durante la fase de prueba del prototipo, ambas pantallas utilizan como modelo conversacional inicial `gemini-3.8-live`, el que la documentación de Google (consultada el 17 de diciembre de 2026) señala como predeterminado de la Live API. Los modelos `gemini-3.1-flash-live-preview` y `gemini-2.5-flash-native-audio-preview-12-2025` figuran como anteriores, con retirada prevista desde el 17 de noviembre de 2026 y sustituto `gemini-3.8-live`; se mantienen en el desplegable por si la clave aún los admite. Con `gemini-3.8-live` las herramientas se declaran bloqueantes, para que el asistente espere el resultado antes de hablar. La elección de la persona se conserva entre pantallas. Google recomienda ahora, como actualización para producción, `gemini-live-1` (estable desde diciembre de 2026, mismo WebSocket, precios de lista de 0,75 $ por millón de *tokens* de texto de entrada, 3 $ de audio de entrada y 12 $ de audio de salida); está en el desplegable, pero aún no se ha probado con esta aplicación, por lo que el modelo inicial sigue siendo `gemini-3.8-live`. `gemini-live-duplex-1` no se ofrece: usa otra API (Live Interactions), está optimizado para inglés y no encaja con el esquema por turnos de estas pantallas. Los modelos de texto auxiliares ensayan como máximo dos alternativas ante errores 503 o 500.
- **Entrevistador de voz** (`entrevistador-voz/`): módulo independiente con configuración asistida, protocolo de entrevista con criterios explícitos, informe en `.md` y `.html`, exportación a CSV y palabras clave.

---

## Puesta en marcha

### 1 · Obtención de la clave gratuita de Google AI Studio

1. Acceda a **[aistudio.google.com](https://aistudio.google.com)** con una cuenta de Google (persona mayor de 18 años y país admitido).
2. Acepte las condiciones de uso.
3. Abra **Get API key** y pulse **Create API key**. Si se solicita, cree un proyecto nuevo de Google Cloud; no se requiere tarjeta.
4. Copie la clave, que comienza por `AIza…`.

Mientras el proyecto **no tenga la facturación activada**, el uso se enmarca en el **nivel gratuito (*free tier*)** y no puede generar cargos. Como contrapartida, existen límites de uso por minuto y por día que varían según el modelo y pueden consultarse en AI Studio, en el apartado de límites de uso. Si una sesión falla por cuota, se recomienda esperar un minuto o cambiar de modelo.

### 2 · Descarga de la aplicación

```bash
git clone https://github.com/majesus/mediaVOZ.git
```

Como alternativa, puede emplearse **Code → Download ZIP** y descomprimir el archivo. Todos los ficheros de la carpeta raíz (`.html`, `.css` y `.js`) deben permanecer juntos.

### 3 · Apertura

Abra `piloto-empresas.html` en **Chrome** o **Edge**. Si el navegador no permite usar el micrófono desde un archivo local, sirva la carpeta con el siguiente comando:

```bash
cd mediaVOZ
python -m http.server 8000
```

y acceda a **http://localhost:8000/piloto-empresas.html**.

### Alternativa: uso directo en la web

Si el repositorio tiene activado **GitHub Pages** (Settings → Pages → *Deploy from a branch* → `main` / raíz), la presentación se encuentra en **https://majesus.github.io/mediaVOZ/**, Live Lab en `/piloto-empresas.html` y el entrevistador en `/entrevistador-voz/entrevistador.html`, sin necesidad de descargar nada. El servicio funciona mediante HTTPS, por lo que el acceso al micrófono no presenta restricciones. Cada persona introduce su propia clave en Configuración; la web no incluye ninguna.

### 4 · Configuración y uso

Abra **Configuración ⚙**, introduzca la clave, elija un caso, pulse **Iniciar experiencia** y conceda el permiso de micrófono. Cada panel propone frases de ejemplo para la prueba.

---

## Precauciones

**Gestión de la clave**

- Debe tratarse como una contraseña: no se comparte, no se pega en chats, foros ni capturas de pantalla y **nunca se sube a GitHub**.
- No debe escribirse dentro de los archivos de la aplicación, pues no es necesario.
- En Google Cloud es posible **restringirla** para que solo funcione con la *Generative Language API*.
- Ante la sospecha de filtración, debe **eliminarse** en AI Studio y crearse otra. Al concluir el curso, puede borrarse.
- No conviene activar la facturación si solo se pretende practicar.

**Contenido de las conversaciones**

- En el nivel gratuito, Google puede emplear el contenido enviado para mejorar sus productos, y este puede ser revisado por personas. Por ello, **no deben comunicarse datos personales, clínicos, financieros ni confidenciales**; han de utilizarse los datos ficticios de cada caso.
- La cámara de Vision Desk solo envía imágenes mientras está activada y debe mostrar únicamente una etiqueta u objeto de prueba, nunca personas ni documentos reales.
- La búsqueda web puede consumir cuota adicional.

**Interpretación de los resultados**

- Las respuestas del modelo pueden ser erróneas. Ninguna operación realizada en la aplicación constituye una compra, una cita, un diagnóstico ni una recomendación financiera reales.

---

## Cómo está construida

```
mediaVOZ/
├── index.html             Página de presentación del producto
├── asistente/             Asistente académico y profesional
│   ├── motor.js           Servicios, herramientas, bucle de Gemini y Ollama, comprobación de citas
│   ├── fuentes.js         Registro de fuentes, OpenAlex, Crossref, Wikipedia, APA 7 y BibTeX
│   ├── biblioteca.js      Espacios de trabajo: importación, exportación e IndexedDB
│   ├── texto.js, pdf.js, voz.js   Presentación y exportación, lectura de PDF y conversación por voz
│   └── asistente.html, .css, .js  Interfaz
├── espacios/              Espacios publicados (materiales de ejemplo)
├── vendor/pdfjs/          pdf.js (Mozilla, Apache-2.0), incluido sin modificaciones
├── base-documental.js     Extracción de texto y búsqueda de pasajes
├── privacidad.html        Privacidad y protección de datos (RGPD)
├── SECURITY.md            Política de seguridad y medidas aplicadas
├── tests/                 Pruebas unitarias (node:test) y de navegador (Playwright)
├── cuota.js               Diagnóstico de cuota y errores de Gemini
├── gemini-live.js        Núcleo común de Gemini Live: modelos, voces, token efímero, política de cierre y ajustes compartidos (Live Lab y entrevistador)
├── ondas.js               Ondas de audio comunes (las de la presentación) para Live Lab y el entrevistador
├── puerta.js              Puerta de ruido adaptativa del micrófono (umbrales bajos y suelo de ruido adaptativo)
├── local-ollama.js        Proveedor local: Ollama, STT y TTS (copia embebida en el entrevistador)
├── scripts/sincroniza.mjs Mantiene las copias embebidas; las pruebas fallan si se desincronizan
├── piloto-empresas.html   Interfaz
├── piloto-empresas.css    Estilo
├── piloto-casos.js        Casos, datos ficticios, funciones y base de operaciones
├── piloto-empresas.js     Sesión de voz con la Gemini Live API
├── informe-swiss.js       Informe en Markdown y HTML (diseño suizo) y llamada a Gemini de texto
├── informe-live.js        Botón y cuadro del informe en Live Lab
├── claves.js              Palabras clave en directo (marcador y etiqueta)
├── claves-live.js         Integración de las palabras clave en Live Lab
├── entrevistador-voz/     Entrevistador de voz (una sola página) y su documentación
├── PROMPT_LIVE_LAB.md     Prompt maestro para reconstruirla con un asistente de código
└── README.md
```

- **Conexión segura desde el navegador.** La clave solo se emplea para solicitar a Google un *token efímero* de un solo uso; la conversación viaja con ese token.
- **Datos blindados.** El asistente nunca recibe colecciones completas: un pedido solo se consulta por su código exacto, las claves consultables están en una lista blanca, cada persona solo ve sus citas y las respuestas grandes se bloquean.
- **Sin dobles reservas.** Las operaciones se guardan en IndexedDB dentro de una transacción con índice único: abre dos pestañas, reserva el mismo hueco en ambas y verás que solo una lo consigue.
- **Modelos.** Conversación: `gemini-3.8-live` (inicial), `gemini-live-1` (estable; recomendado por Google; sin probar aún aquí), `gemini-3.8-live-extended-thinking` (más razonamiento; solo herramientas asíncronas), `gemini-4-live` (vista previa), `gemini-3.1-flash-live-preview` y `gemini-2.5-flash-native-audio-preview-12-2025` (anteriores). Especializados: `gemini-3.5-live-translate-preview` y `gemini-3.5-transcribe-live`. La disponibilidad depende de la clave utilizada.
- **Palabras clave e informes.** Por defecto `gemini-3.8-flash` con razonamiento bajo; alternativas `gemini-3.5-flash-lite` y `gemini-3.6-flash`. Las peticiones se procesan en cola, con tiempo máximo por intento y modelos de respaldo.

---

## Resolución de problemas

| Síntoma | Aspectos que verificar |
|---|---|
| «No se pudo obtener token temporal» | Clave copiada incorrectamente, cuota agotada o modelo no disponible para la cuenta |
| No se oye audio o no se capta la voz | Permiso de micrófono del navegador; utilizar `localhost` en lugar de abrir el archivo directamente |
| «HTTP 503» o «HTTP 429» al generar texto | Modelo saturado o cupo diario agotado: la página ensaya otros modelos; si todos fallan, debe esperarse o activarse la facturación |
| La sesión se corta | Límite de nueve minutos por demostración, red inestable o cuota. Si Google cierra con el código 1011 y el mensaje «You exceeded your current quota», la aplicación **no reconecta** (hacerlo consumiría más cuota) y muestra un diagnóstico copiable con la respuesta completa del proveedor. Un cierre 1011 sin mensaje de cuota se reintenta hasta tres veces con espera progresiva |
| Palabras clave suspendidas | Tras un 429 se suspenden durante el tiempo que indica Google, y la conversación continúa. Puede elegirse otro modelo de texto o desactivarlas para ahorrar cuota |
| El asistente responde a ruidos ambientales | Configuración → Interrupciones → *Con filtro* y sensibilidad *Baja* |

---

## Pruebas automatizadas

```bash
npm ci
npm run test:unit              # lógica pura: cuota, puerta de ruido, silencio, informe
npx playwright install chromium
npm run test:e2e               # navegador con Google simulado: cuota 1011, consentimiento, CSP, móvil
```

Las pruebas de navegador simulan el WebSocket y el punto de acceso de tokens de Google, por lo que no requieren clave ni consumen cuota. Se ejecutan en cada *pull request* mediante GitHub Actions. Si se dispone de otro navegador instalado, puede indicarse con `CHROME_PATH=/ruta/al/chrome`.

---

## Estado del prototipo

| Área | Estado |
|---|---|
| Asistente | Verificado con servicios simulados; OpenAlex y Crossref, también con consultas reales. Pendiente con una clave real de Gemini y con Wikipedia en directo |
| Flujo de entrevista e informe | Funcional; verificado con pruebas automatizadas contra un servicio de Google simulado |
| Gestión de cuota | Probada con cierres simulados; pendiente de contrastar con cuotas reales |
| Navegadores | Probado en Chrome; pendiente Firefox y Safari |
| Validación con usuarios | Pendiente: pilotos con entrevistados reales |
| Uso institucional | Pendiente: servidor propio que emita tokens efímeros, sin claves en el cliente |

---

## Documentación

[Live API · capacidades](https://ai.google.dev/gemini-api/docs/live-guide) · [Herramientas y funciones](https://ai.google.dev/gemini-api/docs/live-tools) · [Tokens efímeros](https://ai.google.dev/gemini-api/docs/ephemeral-tokens) · [Límites de uso](https://ai.google.dev/gemini-api/docs/rate-limits) · [Condiciones de la API](https://ai.google.dev/gemini-api/terms)

---

<div align="center">

Prototipo · Datos y empresas ficticios en las demostraciones · Antes de realizar entrevistas con personas reales, debe leerse la [política de privacidad](privacidad.html)

</div>

Las [opciones de investigación del entrevistador](entrevistador-voz/README.md#opciones-de-investigación) incluyen grabación opcional del micrófono, turno manual y ficha de sesión.

El entrevistador permite cargar una [base documental](entrevistador-voz/README.md#base-documental-opcional-gemini-live-y-ollama) para Gemini Live u Ollama. El archivo queda desactivado hasta que se marca su uso para la próxima entrevista.
