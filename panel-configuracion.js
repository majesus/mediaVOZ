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
  // Use device signals, not viewport width (a narrow desktop window can run Ollama).
  function dispositivoMovil(n = root.navigator) {
    return n.userAgentData?.mobile === true ||
      /Android|iPhone|iPad|iPod/i.test(n.userAgent ?? "") ||
      /Android|iOS|iPadOS/i.test(n.userAgentData?.platform ?? "") ||
      (n.platform === "MacIntel" && n.maxTouchPoints > 1);
  }

  function avisaOllamaMovil(selector) {
    if (!dispositivoMovil()) return;
    let anterior = selector.value, continuar = false, aviso;
    function abrir() {
      if (!aviso) {
        aviso = document.createElement("dialog");
        aviso.className = "aviso-ollama-movil";
        aviso.setAttribute("aria-labelledby", "avisoOllamaTitulo");
        aviso.setAttribute("aria-describedby", "avisoOllamaTexto");
        aviso.innerHTML = '<p class="aviso-etiqueta">Proveedor local</p>' +
          '<h2 id="avisoOllamaTitulo">Ollama en móvil o tableta</h2>' +
          '<p id="avisoOllamaTexto">En mediaVOZ, Ollama y Whisper local necesitan un servidor en el mismo dispositivo. La dirección local de tu móvil no llega a tu ordenador, ni siquiera si están en la misma red wifi.</p>' +
          '<p>Usa Gemini Live en el móvil, o abre mediaVOZ en el ordenador donde tienes Ollama.</p>' +
          '<div class="aviso-acciones"><button type="button" class="aviso-volver">Volver a la configuración</button>' +
          '<button type="button" class="aviso-seguir">Ya tengo el servidor en este dispositivo</button></div>';
        document.body.append(aviso);
        const volver = aviso.querySelector(".aviso-volver");
        volver.addEventListener("click", () => aviso.close());
        aviso.querySelector(".aviso-seguir").addEventListener("click", () => {
          continuar = true;
          aviso.close();
          try {
            selector.value = "ollama";
            selector.dispatchEvent(new Event("change", { bubbles: true }));
          } finally {
            continuar = false;
          }
        });
        aviso.addEventListener("close", () => selector.focus({ preventScroll: true }));
      }
      if (!aviso.open) aviso.showModal();
      aviso.querySelector(".aviso-volver").focus({ preventScroll: true });
    }
    selector.addEventListener("change", e => {
      if (selector.value === "ollama" && !continuar) {
        e.stopImmediatePropagation();
        selector.value = anterior;
        abrir();
      }
    }, { capture: true });
    // Listen after the app's own change handlers. Live Lab resets its selector to
    // Google when showing the separate action that opens the interviewer.
    selector.addEventListener("change", () => { anterior = selector.value; });
  }

  root.PanelConfiguracion = Object.freeze({ conecta, avisaOllamaMovil });
})(globalThis);
