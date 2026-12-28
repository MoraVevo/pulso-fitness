// Pantalla para enderezar el video: cuatro esquinas que se arrastran sobre algo
// rectangular del fondo. La cuenta está en straighten.js.
import { straightening, cssMatrix, DEFAULT_CORNERS } from "./straighten.js";

const NAMES = ["superior izquierda", "superior derecha", "inferior derecha", "inferior izquierda"];
const KEY_STEP = 0.004;
const LENS = 108;
const ZOOM = 3;
const HELP = "Pon las esquinas sobre algo rectangular de la pared del fondo: una puerta, una ventana o un espejo.";
const ERRORS = {
  small: "Muy pequeño para medir bien. Busca algo más grande.",
  shape: "Así no parece un rectángulo. Revisa las esquinas.",
  side: "Sale muy de lado. Usa algo de la pared del fondo.",
};

const markup = `<div class="level-stage" hidden><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon/><path/></svg>
  ${NAMES.map((n) => `<button type="button" class="level-corner" aria-label="Esquina ${n}. Muévela con las flechas."></button>`).join("")}
  <canvas class="level-lens" width="${LENS * 2}" height="${LENS * 2}" hidden aria-hidden="true"></canvas></div>`;
const controls = `<p class="level-tip" role="status" hidden></p><div class="level-actions"><button type="button" class="btn level-open">Enderezar</button><button type="button" class="btn level-clear" hidden>Quitar</button></div>`;

// box: contenedor del recorte; preview: donde está el video. onChange recibe las esquinas,
// o null sin corrección, y si se puede analizar así.
export function mountStraighten(box, preview, video, onChange) {
  video.insertAdjacentHTML("afterend", `<div class="level-grid" hidden></div>`);
  preview.insertAdjacentHTML("beforeend", markup);
  box.insertAdjacentHTML("beforeend", controls);
  const $ = (s) => box.querySelector(s);
  const [stage, polygon, lines, lens, grid, tip, open, clear] =
    [".level-stage", "polygon", ".level-stage path", ".level-lens", ".level-grid", ".level-tip", ".level-open", ".level-clear"].map($);
  const buttons = [...box.querySelectorAll(".level-corner")];
  let corners = structuredClone(DEFAULT_CORNERS);
  let touched = false;
  let editing = false;

  const aspect = () => video.videoWidth / video.videoHeight;
  // Zona que ocupa la imagen dentro del elemento, que puede dejar franjas.
  const area = () => {
    const [w, h] = [video.offsetWidth, video.offsetHeight];
    const k = Math.min(w / video.videoWidth, h / video.videoHeight);
    const [iw, ih] = [video.videoWidth * k, video.videoHeight * k];
    return { x: (w - iw) / 2, y: (h - ih) / 2, w: iw, h: ih };
  };

  const render = () => {
    if (!video.videoWidth) return;
    const a = area();
    const place = { left: `${video.offsetLeft + a.x}px`, top: `${video.offsetTop + a.y}px`, width: `${a.w}px`, height: `${a.h}px` };
    Object.assign(stage.style, place);
    Object.assign(grid.style, place);
    const fix = touched ? straightening(corners, aspect()) : {};
    const ready = touched && !fix.error;
    stage.hidden = !editing;
    grid.hidden = editing || !ready;
    box.classList.toggle("leveling", editing);
    stage.classList.toggle("wrong", Boolean(fix.error));
    // Fuera de la edición, el video se ve ya enderezado.
    video.style.transformOrigin = `${a.x}px ${a.y}px`;
    video.style.transform = !editing && ready ? cssMatrix(fix.matrix, a.w, a.h) : "";
    tip.hidden = !editing && !fix.error;
    tip.textContent = ERRORS[fix.error] ?? HELP;
    open.textContent = editing ? "Listo" : ready ? "Cambiar esquinas" : "Enderezar";
    clear.hidden = !touched;
    const p = corners.map((c) => c.map((v) => v * 100));
    polygon.setAttribute("points", p.map((c) => c.join(",")).join(" "));
    const half = (i, j) => `${(p[i][0] + p[j][0]) / 2} ${(p[i][1] + p[j][1]) / 2}`;
    lines.setAttribute("d", `M${half(0, 1)}L${half(3, 2)}M${half(0, 3)}L${half(1, 2)}`);
    buttons.forEach((b, i) => Object.assign(b.style, { left: `${p[i][0]}%`, top: `${p[i][1]}%` }));
    onChange(ready ? structuredClone(corners) : null, !fix.error);
  };

  // El dedo tapa la esquina: la lupa la enseña ampliada en el lado contrario.
  const magnify = ([x, y]) => {
    const a = area();
    const ctx = lens.getContext("2d");
    const span = (LENS / ZOOM) * (video.videoWidth / a.w);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, lens.width, lens.height);
    ctx.drawImage(video, x * video.videoWidth - span / 2, y * video.videoHeight - span / 2, span, span, 0, 0, lens.width, lens.height);
    const c = lens.width / 2;
    ctx.strokeStyle = "#8fc9a3";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const [a, b] of [[c - 60, c - 14], [c + 14, c + 60]]) {
      ctx.moveTo(a, c);
      ctx.lineTo(b, c);
      ctx.moveTo(c, a);
      ctx.lineTo(c, b);
    }
    ctx.stroke();
    lens.hidden = false;
    lens.classList.toggle("right", x < 0.5);
  };
  const move = (i, x, y) => {
    corners[i] = [x, y].map((v) => Math.min(1, Math.max(0, v)));
    touched = true;
    render();
  };

  buttons.forEach((button, i) => {
    button.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      button.focus();
      button.setPointerCapture(e.pointerId);
      const box = stage.getBoundingClientRect();
      // Se conserva la distancia al dedo para que la esquina no salte al tocarla.
      const grab = [e.clientX - box.left - corners[i][0] * box.width, e.clientY - box.top - corners[i][1] * box.height];
      const drag = (m) => {
        move(i, (m.clientX - box.left - grab[0]) / box.width, (m.clientY - box.top - grab[1]) / box.height);
        magnify(corners[i]);
      };
      const drop = () => {
        button.removeEventListener("pointermove", drag);
        button.removeEventListener("pointerup", drop);
        button.removeEventListener("pointercancel", drop);
        lens.hidden = true;
      };
      magnify(corners[i]);
      button.addEventListener("pointermove", drag);
      button.addEventListener("pointerup", drop);
      button.addEventListener("pointercancel", drop);
    });
    button.addEventListener("keydown", (e) => {
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!by) return;
      e.preventDefault();
      const k = e.shiftKey ? 5 : 1;
      move(i, corners[i][0] + by[0] * KEY_STEP * k, corners[i][1] + by[1] * KEY_STEP * k);
    });
  });
  open.addEventListener("click", () => {
    editing = !editing;
    video.pause();
    render();
  });
  clear.addEventListener("click", () => {
    corners = structuredClone(DEFAULT_CORNERS);
    touched = false;
    editing = false;
    render();
    open.focus();
  });
  const watch = new ResizeObserver(render);
  watch.observe(preview);
  video.addEventListener("loadedmetadata", render);
  return () => watch.disconnect();
}
