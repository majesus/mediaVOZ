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
