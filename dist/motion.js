// Movimiento de la interfaz. El CSS define las animaciones; aquí solo se decide
// cuándo se reproducen, porque cada render vuelve a crear la página.
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const EXIT_MS = 200;
const exits = new WeakMap();

// Cierra ya (el foco y los datos no esperan) y deja la ventana visible, inerte,
// solo mientras se desvanece. done() se ejecuta al terminar la salida.
export function dismissDialog(dialog, done) {
  if (exits.has(dialog)) return;
  if (dialog.open) dialog.close();
  if (reduced()) return done();
  dialog.classList.add("closing");
  dialog.inert = true;
  exits.set(dialog, setTimeout(() => {
    cancelDismiss(dialog);
    done();
  }, EXIT_MS));
}
export const isDismissing = (dialog) => exits.has(dialog);
// Se abre otra ventana antes de que termine la salida de la anterior.
export function cancelDismiss(dialog) {
  clearTimeout(exits.get(dialog));
  exits.delete(dialog);
  dialog.classList.remove("closing");
  dialog.inert = false;
}

// Una ventana que cambia de paso ajusta su alto en vez de saltar.
export function morphDialog(dialog, from) {
  if (reduced()) return;
  const to = dialog.getBoundingClientRect().height;
  if (Math.abs(to - from) > 4)
    dialog.animate(
      [{ height: `${from}px`, overflow: "hidden" }, { height: `${to}px`, overflow: "hidden" }],
      { duration: 280, easing: EASE },
    );
  for (const child of dialog.children)
    child.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
}

// Entrada de una página o pestaña: "up" al cambiar de sección, "left"/"right" entre pestañas.
export function enterPage(page, direction = "up") {
  if (page) page.dataset.enter = direction;
}

// La pestaña activa se desliza desde la anterior aunque el grupo se haya recreado.
const activeTabs = () =>
  [...document.querySelectorAll("#page .tabs")].map((group) => [
    group.getAttribute("aria-label"),
    group.querySelector(".tab.active"),
  ]).filter(([, tab]) => tab);
export function measureTabs() {
  return new Map(activeTabs().map(([label, tab]) => [label, { left: tab.offsetLeft, top: tab.offsetTop, width: tab.offsetWidth }]));
}
export function glideTabs(before) {
  if (reduced()) return;
  for (const [label, tab] of activeTabs()) {
    const old = before.get(label);
    if (!old || old.top !== tab.offsetTop || Math.abs(old.left - tab.offsetLeft) < 2) continue;
    tab.animate(
      [{ transform: `translateX(${old.left - tab.offsetLeft}px)`, width: `${old.width}px` }, { transform: "none", width: `${tab.offsetWidth}px` }],
      { duration: 320, easing: EASE, pseudoElement: "::before" },
    );
  }
}
