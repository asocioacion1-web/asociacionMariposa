(function () {
  const PASOS = [0.85, 1, 1.2, 1.4, 1.6, 1.8];
  const CLAVE = "modalZoom";
  let indice = PASOS.indexOf(1);

  try {
    const guardado = PASOS.indexOf(parseFloat(localStorage.getItem(CLAVE)));
    if (guardado >= 0) indice = guardado;
  } catch (e) {}

  const CSS = `
    :root { --mz: 1; }

    dialog:not(.visor-foto) {
      zoom: var(--mz);
      max-width: calc(95vw / var(--mz)) !important;
      max-height: calc(92dvh / var(--mz)) !important;
    }

    .modal-dialog {
      zoom: var(--mz);
      max-width: min(var(--bs-modal-width, 500px), calc(95vw / var(--mz)));
    }

    .modal-contenido {
      zoom: var(--mz);
      max-width: calc((100vw - 32px) / var(--mz));
      max-height: calc(90dvh / var(--mz)) !important;
    }

    .mz-barra {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 6px;
      margin: 0 0 8px;
      font: 600 12px/1 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      color: #5b6b7b;
    }

    .modal-foto > .mz-barra { padding: 12px 16px 0; margin: 0; }

    .modal-header .mz-barra { margin: 0 .5rem 0 auto; }
    .modal-header .btn-close { margin-left: 0 !important; }

    .mz-barra .mz-pct { min-width: 38px; text-align: right; }

    .mz-barra .mz-btn {
      all: unset;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 28px;
      border-radius: 50px;
      background: #12578f;
      color: #fff;
      font: 700 13px/1 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      cursor: pointer;
      user-select: none;
      -webkit-user-select: none;
    }

    .mz-barra .mz-btn:hover,
    .mz-barra .mz-btn:focus-visible { background: #0c3b66; transform: none; box-shadow: none; }
    .mz-barra .mz-btn:focus-visible { outline: 3px solid #ffc94d; outline-offset: 2px; }
    .mz-barra .mz-btn:active { transform: none; }
    .mz-barra .mz-btn[aria-disabled="true"] { opacity: .35; cursor: default; background: #12578f; }
  `;

  const estilo = document.createElement("style");
  estilo.id = "mz-estilos";
  estilo.textContent = CSS;
  (document.head || document.documentElement).appendChild(estilo);

  function aplicar() {
    const escala = PASOS[indice];
    document.documentElement.style.setProperty("--mz", escala);
    try { localStorage.setItem(CLAVE, escala); } catch (e) {}

    document.querySelectorAll(".mz-pct").forEach((el) => { el.textContent = Math.round(escala * 100) + "%"; });
    document.querySelectorAll('.mz-btn[data-mz="menos"]').forEach((b) => b.setAttribute("aria-disabled", indice === 0));
    document.querySelectorAll('.mz-btn[data-mz="mas"]').forEach((b) => b.setAttribute("aria-disabled", indice === PASOS.length - 1));
  }

  function crearBarra() {
    const barra = document.createElement("div");
    barra.className = "mz-barra";
    barra.innerHTML =
      '<span class="mz-pct" aria-live="polite"></span>' +
      '<button type="button" class="mz-btn" data-mz="menos" aria-label="Achicar ventana" title="Achicar">A\u2212</button>' +
      '<button type="button" class="mz-btn" data-mz="mas" aria-label="Agrandar ventana" title="Agrandar">A+</button>';
    return barra;
  }

  function agregarBarra(modal) {
    if (modal.querySelector(".mz-barra")) return;

    const cabecera = modal.querySelector(".modal-header");
    const barra = crearBarra();

    if (cabecera) {
      const cierre = cabecera.querySelector(":scope > .btn-close");
      cabecera.insertBefore(barra, cierre);
    } else {
      modal.prepend(barra);
    }
  }

  function escanear() {
    document
      .querySelectorAll("dialog:not(.visor-foto), .modal-content, .modal-contenido")
      .forEach(agregarBarra);
    aplicar();
  }

  document.addEventListener("click", (e) => {
    const boton = e.target.closest(".mz-btn");
    if (!boton) return;
    e.preventDefault();

    if (boton.dataset.mz === "mas" && indice < PASOS.length - 1) indice++;
    if (boton.dataset.mz === "menos" && indice > 0) indice--;
    aplicar();
  });

  let pendiente = false;
  function programar() {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; escanear(); });
  }

  function iniciar() {
    escanear();
    new MutationObserver(programar).observe(document.body, { childList: true, subtree: true });
  }

  aplicar();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();