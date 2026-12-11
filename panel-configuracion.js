/* Un único controlador: escritorio lateral no modal; en móvil, el panel cubre
   la pantalla y el diálogo nativo mantiene el foco en los ajustes. */
(function (root) {
  "use strict";
  function conecta({ panel, boton, antesDeAbrir = () => true }) {
    const cerrar = panel.querySelector(".config-close");
    const movil = root.matchMedia("(max-width: 600px)");
    const estado = abierto => boton.setAttribute("aria-expanded", String(abierto));

    function abre() {
      if (panel.open) return true;
      if (antesDeAbrir() === false) return false;
      panel.scrollTop = 0;
      if (movil.matches) panel.showModal();
      else panel.show();
      panel.scrollTop = 0;
      estado(true);
      cerrar.focus({ preventScroll: true });
      return true;
    }
    function cierra() {
      if (!panel.open) return;
      panel.close();
      estado(false);
      if (!boton.disabled) boton.focus({ preventScroll: true });
    }

    boton.setAttribute("aria-controls", panel.id);
    boton.setAttribute("aria-haspopup", "dialog");
    estado(false);
    boton.addEventListener("click", () => panel.open ? cierra() : abre());
    cerrar.addEventListener("click", cierra);
    panel.addEventListener("cancel", e => { e.preventDefault(); cierra(); });
    // Los diálogos no modales no emiten cancel. No capturar Escape de la ayuda de Ollama.
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && panel.open && !e.defaultPrevented &&
          !document.querySelector("dialog:modal") &&
          (panel.contains(document.activeElement) || document.activeElement === boton)) {
        e.preventDefault();
        cierra();
      }
    });
    panel.addEventListener("close", () => estado(panel.open));
    return { abre, cierra };
  }
  root.PanelConfiguracion = Object.freeze({ conecta });
})(globalThis);
