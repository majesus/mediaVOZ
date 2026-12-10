# Seguridad

mediaVOZ se ejecuta en el navegador y no tiene servidor propio. Las claves API son de cada persona usuaria y no se almacenan (véase [privacidad.html](privacidad.html)).

## Notificar una vulnerabilidad

Abra un aviso privado en **Security → Report a vulnerability** del repositorio. No publique claves ni datos reales en incidencias públicas. Si sospecha que una clave se ha filtrado, revóquela de inmediato en Google AI Studio.

## Medidas aplicadas

- Token efímero de un solo uso para la conversación en directo; la clave no viaja en el WebSocket.
- Política de seguridad de contenidos (CSP) restrictiva: conexiones solo a `generativelanguage.googleapis.com`, sin scripts ni fuentes de terceros.
- Sin `innerHTML` con datos de la conversación; el texto del modelo se inserta con `textContent`.
- `credentials: omit` y `cache: no-store` en las llamadas a la API; `referrer: no-referrer`.
