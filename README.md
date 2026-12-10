<div align="center">

# mediaVOZ · Live Lab

**Entrevistas y asistentes de voz con IA, con informe verificable contra la transcripción. Se ejecuta en el navegador, sin servidor, con tu propia clave de Google AI Studio.**

[Presentación del producto](index.html) · [Entrevistador de voz](entrevistador-voz/entrevistador.html) · [Live Lab](piloto-empresas.html) · [Privacidad y RGPD](privacidad.html) · [Seguridad](SECURITY.md)

Seminario *Inteligencia artificial en los negocios* · Universidad de Sevilla

![HTML](https://img.shields.io/badge/HTML%20%2B%20JS-sin%20dependencias-171717)
![Gemini Live API](https://img.shields.io/badge/Gemini-Live%20API-c91820)
![Datos](https://img.shields.io/badge/datos-ficticios-555)
![Licencia](https://img.shields.io/badge/uso-docente-555)

</div>

---

## Tranquilidad ante todo

> **Live Lab es un simulador docente.** No tiene servidor propio y **no guarda tu clave API, ni tus conversaciones, ni transcripciones, ni entrevistas**.
>
> - Tu clave vive solo en la memoria de la pestaña mientras la usas y se borra al finalizar la sesión. No se escribe en ningún archivo, cookie ni almacenamiento del navegador.
> - La conversación solo existe en la pestaña abierta. Si cierras o recargas, desaparece. Solo se conserva si tú pulsas **Descargar TXT**.
> - Lo único que se guarda, en tu propio navegador, son las **operaciones ficticias** de las demos (una reserva de auriculares inventados, una cita en una clínica inventada…), para que puedas verlas en una tabla y exportarlas a CSV. Se borran con **Vaciar base**.
> - Todas las empresas, productos, pedidos y agendas son **inventados**.

Lo que sí debes saber: tu voz (y la imagen de la cámara, si la activas) se envía a Google para que el modelo la procese. Lee el apartado [Precauciones](#precauciones).

---

## Qué incluye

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

- **Informe de la conversación en `.md` y `.html`** (diseño suizo clásico: IBM Plex Sans, un solo acento rojo, modo oscuro automático, imprimible a PDF). En Live Lab, el botón **Informe (.md / .html)** junto a *Descargar TXT* abre un cuadro para elegir el modelo de texto y generarlo; incluye resumen, hallazgos, citas comprobadas contra la transcripción, datos y decisiones, alertas, seguimiento y la transcripción como anexo.
- **Palabras clave en directo.** Mientras habla la persona, se marcan con color las expresiones relacionadas con el motivo de la experiencia (PRE precio, CONF confianza, CANT cantidad, PLAZ plazo…). Una petición de texto por intervención terminada, con `gemini-2.5-flash-lite` por defecto (desplegable para cambiarlo) y con un interruptor para desactivarlas.
- **Proveedor local (Ollama).** En **Configuración → Proveedor** del entrevistador puede elegir *Ollama*: el modelo de texto, el informe y las palabras clave se ejecutan en su equipo, sin clave ni cuota de Google. La voz la aportan el reconocimiento y la síntesis del navegador, o servidores locales compatibles con OpenAI (`/audio/transcriptions` y `/audio/speech`). Es una entrevista por turnos, sin interrupción. Requiere `OLLAMA_ORIGINS` con el origen de la página (por ejemplo `http://localhost:8000`) y solo admite direcciones `localhost` y `127.0.0.1`. Con el reconocimiento de voz de Chrome el audio lo procesa Google: para un modo íntegramente local use un servidor STT local. **GPT-Live de OpenAI** no se ofrece todavía: su documentación exige que un servidor propio cree las sesiones y no admite la clave en el navegador.
- **Gestión de cuota.** Un cierre por cuota (código 1011 «You exceeded your current quota» o HTTP 429) no se reintenta: se muestra la causa, el modelo, la hora y la respuesta íntegra de Google, con enlace al uso en AI Studio. Los cierres transitorios se reintentan hasta tres veces con espera progresiva. Las palabras clave en directo se pausan tras un 429 sin interrumpir la conversación.
- **Privacidad.** El entrevistador exige confirmar el consentimiento informado antes de iniciar; véase [privacidad.html](privacidad.html). Las páginas aplican una política de seguridad de contenidos restrictiva.
- **Modelos.** Ambas pantallas arrancan con `gemini-2.5-flash-native-audio-preview-12-2025`, el de menor coste entre los que Google tarifa (mismo precio de audio que `gemini-3.1-flash-live-preview` y menor en texto), mientras se prueba el prototipo; la elección de la persona se recuerda entre pantallas. Con Ollama, un botón abre una ayuda emergente con la instalación paso a paso por sistema operativo. Los modelos de texto auxiliares: los modelos de texto auxiliares prueban como máximo dos alternativas ante 503 o 500.
- **Entrevistador de voz** (`entrevistador-voz/`): módulo independiente con configuración asistida, protocolo con criterio, informe en `.md` y `.html`, CSV y palabras clave.

---

## Puesta en marcha en tres minutos

### 1 · Consigue tu clave gratuita de Google AI Studio

1. Entra en **[aistudio.google.com](https://aistudio.google.com)** con tu cuenta de Google (mayor de 18 años y país admitido).
2. Acepta las condiciones de uso.
3. Abre **Get API key** → **Create API key**. Si te lo pide, crea un proyecto nuevo de Google Cloud: no hace falta tarjeta.
4. Copia la clave. Empieza por `AIza…`.

Mientras el proyecto **no tenga facturación activada**, trabajas en el **nivel gratuito (free tier)**: no se te puede cobrar nada. A cambio, hay límites de uso por minuto y por día que varían según el modelo; consúltalos en AI Studio, en el apartado de límites de uso. Si una sesión falla por cuota, espera un minuto o cambia de modelo.

### 2 · Descarga la aplicación

```bash
git clone https://github.com/majesus/mediaVOZ.git
```

O bien **Code → Download ZIP** y descomprímelo. Mantén todos los archivos de la carpeta raíz (`.html`, `.css` y `.js`) juntos.

### 3 · Ábrela

Abre `piloto-empresas.html` en **Chrome** o **Edge**. Si el navegador no deja usar el micrófono desde un archivo local, sirve la carpeta así:

```bash
cd mediaVOZ
python -m http.server 8000
```

y entra en **http://localhost:8000/piloto-empresas.html**.

### Alternativa: usarla directamente en la web

Si el repositorio tiene activado **GitHub Pages** (Settings → Pages → *Deploy from a branch* → `main` / raíz), la presentación está en **https://majesus.github.io/mediaVOZ/**, Live Lab en `/piloto-empresas.html` y el entrevistador en `/entrevistador-voz/entrevistador.html`; no hay que descargar nada. Funciona por HTTPS, de modo que el micrófono no da problemas. Cada persona pega su propia clave en Configuración; la web no incluye ninguna.

### 4 · Configura y habla

**Configuración ⚙** → pega tu clave → elige un caso → **Iniciar experiencia** → concede el micrófono. Cada panel propone frases para probar.

---

## Precauciones

**Con tu clave**

- Trátala como una contraseña: no la compartas, no la pegues en chats, foros ni capturas de pantalla, y **nunca la subas a GitHub**.
- No la escribas dentro de los archivos de la aplicación: no hace falta.
- En Google Cloud puedes **restringirla** para que solo funcione con la *Generative Language API*.
- Si sospechas que se ha filtrado, **elimínala** en AI Studio y crea otra. Al terminar el curso, puedes borrarla.
- No actives la facturación si solo quieres practicar.

**Con lo que dices**

- En el nivel gratuito, Google puede usar el contenido que envías para mejorar sus productos, y puede ser revisado por personas. Por eso: **no digas datos personales, clínicos, financieros ni confidenciales**. Usa los datos inventados de cada caso.
- La cámara de Vision Desk solo envía imágenes mientras está activada: enseña una etiqueta o un objeto de prueba, nunca personas ni documentos reales.
- La búsqueda web puede consumir cuota adicional.

**Con los resultados**

- Las respuestas pueden equivocarse. Nada de lo que ocurre aquí es una compra, cita, diagnóstico ni recomendación financiera real.

---

## Cómo está construida

```
mediaVOZ/
├── index.html             Página de presentación del producto
├── privacidad.html        Privacidad y protección de datos (RGPD)
├── SECURITY.md            Política de seguridad y medidas aplicadas
├── tests/                 Pruebas unitarias (node:test) y de navegador (Playwright)
├── cuota.js               Diagnóstico de cuota y errores de Gemini
├── gemini-live.js        Núcleo común de Gemini Live: modelos, voces, token efímero, política de cierre y ajustes compartidos (Live Lab y entrevistador)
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

- **Conexión segura desde el navegador.** La clave solo se usa para pedir a Google un *token efímero* de un solo uso; la conversación viaja con ese token.
- **Datos blindados.** El asistente nunca recibe colecciones completas: un pedido solo se consulta por su código exacto, las claves consultables están en una lista blanca, cada persona solo ve sus citas y las respuestas grandes se bloquean.
- **Sin dobles reservas.** Las operaciones se guardan en IndexedDB dentro de una transacción con índice único: abre dos pestañas, reserva el mismo hueco en ambas y verás que solo una lo consigue.
- **Modelos.** Conversación: `gemini-4-live`, `gemini-3.8-live`, `gemini-3.8-live-extended-thinking`, `gemini-3.1-flash-live-preview`, `gemini-2.5-flash-native-audio-preview-12-2025`. Especializados: `gemini-3.5-live-translate-preview` y `gemini-3.5-transcribe-live`. La disponibilidad depende de tu clave.
- **Palabras clave e informes.** Por defecto `gemini-3.8-flash` con razonamiento bajo; alternativas `gemini-3.5-flash-lite` y `gemini-3.6-flash`. Las peticiones se procesan en cola, con tiempo máximo por intento y modelos de respaldo.

---

## Si algo no funciona

| Síntoma | Qué revisar |
|---|---|
| «No se pudo obtener token temporal» | Clave mal copiada, cuota agotada o modelo no disponible para tu cuenta |
| No se oye nada / no te escucha | Permiso de micrófono del navegador; usa `localhost` en lugar de abrir el archivo |
| «HTTP 503» o «HTTP 429» al generar texto | Modelo saturado o cupo diario agotado: la página prueba otros modelos; si todos fallan, espera o activa la facturación |
| La sesión se corta | Límite de nueve minutos por demostración, red inestable o cuota. Si Google cierra con el código 1011 y el mensaje «You exceeded your current quota», la aplicación **no reconecta** (reconectar consumiría más cuota) y muestra un diagnóstico con la respuesta completa del proveedor, copiable. Un cierre 1011 sin mensaje de cuota se reintenta hasta tres veces con espera progresiva |
| Palabras clave en pausa | Tras un 429 se pausan el tiempo que indica Google; la conversación continúa. Elija otro modelo de texto o desactívelas para ahorrar cuota |
| Responde a ruidos | Configuración → Interrupciones → *Con filtro* y sensibilidad *Baja* |

---

## Pruebas automatizadas

```bash
npm ci
npm run test:unit              # lógica pura: cuota, puerta de ruido, silencio, informe
npx playwright install chromium
npm run test:e2e               # navegador con Google simulado: cuota 1011, consentimiento, CSP, móvil
```

Las pruebas de navegador simulan el WebSocket y el endpoint de tokens de Google, de modo que no necesitan clave ni consumen cuota. Se ejecutan en cada PR mediante GitHub Actions. Con otro navegador instalado, use `CHROME_PATH=/ruta/al/chrome`.

---

## Estado del prototipo

| Área | Estado |
|---|---|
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

Prototipo · Datos y empresas ficticios en las demostraciones · Para entrevistas con personas reales, lea antes la [política de privacidad](privacidad.html)

</div>
