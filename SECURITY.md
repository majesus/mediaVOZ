# Seguridad

mediaVOZ se ejecuta en el navegador y no tiene servidor propio. Las claves API son de cada persona usuaria y no se almacenan (véase [privacidad.html](privacidad.html)).

## Notificar una vulnerabilidad

Abra un aviso privado en **Security → Report a vulnerability** del repositorio. No publique claves ni datos reales en incidencias públicas. Si sospecha que una clave se ha filtrado, revóquela de inmediato en Google AI Studio.

## Medidas aplicadas

- Token efímero de un solo uso para la conversación en directo; la clave no viaja en el WebSocket.
- Política de seguridad de contenidos (CSP) restrictiva: conexiones solo a `generativelanguage.googleapis.com` y a `localhost`; el asistente añade `api.openalex.org`, `api.crossref.org` y Wikipedia. Sin scripts ni fuentes de terceros.
- El contenido de documentos y páginas se trata como datos: el asistente no dispone de herramientas que escriban, envíen o borren, y solo abre direcciones escritas por la persona o devueltas por una búsqueda, para impedir que un texto malicioso extraiga información mediante una URL.
- Las sugerencias de búsqueda de Google se muestran en un `iframe` aislado, sin scripts.
- Los archivos comprimidos (`.docx`, `.pptx`) tienen un límite de descompresión. pdf.js (6.5.438, Apache-2.0) está incluido en `vendor/pdfjs` y se ejecuta sin evaluación dinámica de código.
- El CSV exportado neutraliza las celdas que una hoja de cálculo interpretaría como fórmula.
- Sin `innerHTML` con datos de la conversación; el texto del modelo se inserta con `textContent`.
- `credentials: omit` y `cache: no-store` en las llamadas a la API; `referrer: no-referrer`.
