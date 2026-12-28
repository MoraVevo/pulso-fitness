// Peso muerto visto de lado: rumano (la barra no toca el suelo) y desde el suelo.
// Al arrancar, el disco tapa las piernas y la pose inventa rodillas y tobillos; por
// eso aquí solo se usan hombros y cadera en movimiento, las piernas con la persona de
// pie, el contorno de la espalda de back-curve.js y la posición de la barra que da
// plate-tracker.js. Funciones puras: sin DOM.
import {
  medianFilter,
  smoothSeries,
  interpolateGaps,
  segmentReps,
  squarePixels,
  shoulderSpread,
  downsamplePoints,
  visible,
  median,
  mean,
  round,
  deg,
  stdev,
} from "./kinematics.js";
import { backCurve } from "./back-curve.js";
import { makeClip, MAX_CLIPS } from "./motion-clip.js";

// Radio de un disco olímpico estándar. Con discos más pequeños, los centímetros
// salen algo mayores de lo real.
const PLATE_RADIUS_CM = 22.5;

const clean = (xs, half = 1) => interpolateGaps(smoothSeries(medianFilter(xs), half), 6);
const known = (xs) => xs.filter((v) => v !== null && v !== undefined);
const mid = (xs) => (known(xs).length ? median(known(xs)) : null);
const r1 = (v) => (v === null || !Number.isFinite(v) ? null : round(v));

// Espinilla y muslo que unen un tobillo fijo con la cadera, con la rodilla por delante.
// Sustituye a la rodilla de la pose, que el disco tapa. x hacia delante, y hacia arriba.
function legAngles(x, y, shin, thigh) {
  const reach = Math.min(Math.hypot(x, y), (shin + thigh) * 0.9995);
  if (reach < Math.abs(shin - thigh) + 1e-6) return null;
  const line = Math.atan2(x, y);
  const [hx, hy] = [reach * Math.sin(line), reach * Math.cos(line)];
  const a = line + Math.acos(Math.min(1, (shin ** 2 + reach ** 2 - thigh ** 2) / (2 * shin * reach)));
  // Con la pierna casi estirada, unos centímetros de error en la altura de la cadera la
  // enderezan del todo y echan la espinilla hacia atrás, algo que no ocurre con el pie
  // plano y la barra delante. Ahí se confía solo en cuánto retrocede la cadera.
  if (a < 0) return { shin: 0, thigh: deg(Math.asin(Math.min(1, Math.max(-1, -x / thigh)))) };
  const [kx, ky] = [shin * Math.sin(a), shin * Math.cos(a)];
  return { shin: deg(a), thigh: deg(Math.atan2(kx - hx, hy - ky)) };
}

// plates: un punto { x, y, r } o null por fotograma, con el lado mayor del video = 1.
// Cada fotograma puede traer back, el contorno que da backProfile().
export function analyzeDeadlift(source, plates, { aspect = 1 } = {}) {
  const frames = squarePixels(source, aspect);
  const times = frames.map((f) => f.t);
  const step = times.length > 1 ? median(times.slice(1).map((t, i) => t - times[i])) : 1 / 15;
  const span = (s) => Math.max(1, Math.round(s / step));
  const pair = (a, axis) =>
    frames.map((f) => {
      const pts = [f.lm?.[a], f.lm?.[a + 1]].filter(visible);
      return pts.length ? mean(pts.map((p) => p[axis])) : null;
    });

  const [shX, shY, hipX, hipY] = [pair(11, "x"), pair(11, "y"), pair(23, "x"), pair(23, "y")];
  const track = plates && plates.some(Boolean) ? plates : null;
  // Antes y después de que haya barra (por ejemplo, al tapar la cámara para detener la
  // grabación) la pose puede inventar posturas que falsearían la escala de la serie.
  const from = track ? track.findIndex(Boolean) - span(0.3) : 0;
  const to = track ? track.findLastIndex(Boolean) + span(0.3) : frames.length;
  const torso = clean(
    shX.map((x, i) =>
      x === null || hipX[i] === null || hipY[i] <= shY[i] || i < from || i > to
        ? null
        : deg(Math.atan2(Math.abs(x - hipX[i]), hipY[i] - shY[i])),
    ),
    2,
  );
  const hip = clean(hipY);
  const shoulder = clean(shY);

  const axis = (k) => (track ? clean(track.map((p) => (p ? p[k] : null))) : frames.map(() => null));
  const [barX, barY, barR] = [axis("x"), axis("y"), axis("r")];

  // Referencias con la persona de pie, cuando las piernas se ven.
  const standing = frames.map((_, i) => torso[i] !== null && torso[i] < 15);
  const atRest = (xs) => mid(xs.filter((_, i) => standing[i]));
  const standHip = atRest(hipY);
  const standKnee = atRest(pair(25, "y"));
  const standAnkle = atRest(pair(27, "y"));
  const thigh = standHip !== null && standKnee !== null ? standKnee - standHip : null;
  // Hacia dónde mira: de talón a punta del pie.
  const [heelX, toeX] = [atRest(pair(29, "x")), atRest(pair(31, "x"))];
  const facing = heelX !== null && toeX !== null && toeX < heelX ? -1 : 1;

  const back = frames.map((f, i) => {
    if (!f.back) return null;
    // El disco se toma del fotograma más próximo en que se vio: su borde tapa la espalda.
    let near = null;
    for (let k = 0; k <= 5 && !near; k++) near = track?.[i - k] ?? track?.[i + k] ?? null;
    return backCurve(f.back, near);
  });
  const legs = (() => {
    const [ankleX, restX] = [atRest(pair(27, "x")), atRest(hipX)];
    const shin = standAnkle !== null && standKnee !== null ? standAnkle - standKnee : null;
    if (!(thigh > 0.02) || !(shin > 0.02) || ankleX === null || restX === null) return frames.map(() => null);
    const across = clean(hipX);
    // De pie, la cadera queda sobre el tobillo: se corrige la inclinación de la cámara.
    return hip.map((y, i) =>
      y === null || across[i] === null ? null : legAngles(facing * (across[i] - restX), standAnkle - y, shin, thigh),
    );
  })();

  // Distancia horizontal de la barra al eje de la cámara, positiva hacia delante. Se
  // divide por el radio aparente porque el disco se ve más pequeño cuanto más lejos.
  const center = Math.min(1, aspect) / 2;
  const ahead = barX.map((x, i) =>
    x === null || !barR[i] ? null : (facing * (x - center) * PLATE_RADIUS_CM) / barR[i],
  );
  const slice = (xs, a, b) => xs.slice(Math.max(0, a), Math.max(0, b + 1));

  // Altura del suelo: donde el disco pasa más de medio segundo quieto y su borde llega
  // al menos a los tobillos. En un rumano grabado ya de pie puede no existir.
  const low = Math.max(...known(barY), 0);
  const resting = barY.filter((y, i) => y !== null && y > low - barR[i] * 0.08).length;
  const lowR = mid(barR.filter((_, i) => barY[i] !== null && barY[i] > low - barR[i] * 0.08));
  const floorY =
    track && resting >= span(0.5) && (standAnkle === null || low + lowR >= standAnkle) ? low : null;

  // Una flexión del torso y su vuelta arriba. Se anteponen valores de pie para que
  // cuente la primera levantada cuando el video empieza ya agachado.
  const upright = torso.map((v) => (v === null ? null : 180 - v));
  const top = known(upright).sort((a, b) => a - b).at(-1 - Math.floor(known(upright).length * 0.05)) ?? 180;
  const PAD = 3;
  const segment = (xs) =>
    segmentReps([...Array(PAD).fill(top), ...xs]).map((s) => ({
      start: Math.max(0, s.start - PAD),
      bottom: Math.max(0, s.bottom - PAD),
      end: s.end - PAD,
    }));
  const cycles = segment(upright).map((seg) => {
      if (!track) return { ...seg, type: "hang" };
      let lowest = -1;
      for (let i = seg.start; i <= seg.end; i++)
        if (barY[i] !== null && (lowest < 0 || barY[i] > barY[lowest])) lowest = i;
      if (lowest < 0 || barY[seg.end] === null) return { ...seg, type: "hang", blind: true };
      const r = barR[lowest];
      // Agacharse sin que la barra suba es colocarse o dejarla, no una repetición.
      if (barY[lowest] - barY[seg.end] < r * 0.5) return { ...seg, type: "none" };
      if (floorY === null || barY[lowest] < floorY - r * 0.2) return { ...seg, type: "hang" };
      // Despegue: último instante en que el disco sigue a su altura de reposo. Se mide
      // en cada levantada porque cambia si el disco se apoya más cerca o más lejos.
      const rest = mid(slice(barY, seg.start, seg.end).filter((y) => y !== null && y > barY[lowest] - r * 0.2));
      let liftoff = lowest;
      for (let i = lowest; i <= seg.end; i++) if (barY[i] !== null && barY[i] > rest - r * 0.08) liftoff = i;
      return { ...seg, type: "floor", liftoff };
    });

  const floors = cycles.filter((c) => c.type === "floor");
  // Agacharse hasta el suelo es más profundo que un rumano corto y lo haría parecer
  // insignificante: las repeticiones en el aire se buscan sin esos tramos.
  const aside = cycles.filter((c) => c.type === "floor" || c.type === "none");
  const hangs = aside.length
    ? segment(upright.map((v, i) => (aside.some((c) => i >= c.start && i < c.end) ? null : v)))
    : cycles;
  const variant = hangs.length && hangs.length >= floors.length ? "rdl" : "floor";
  hangs.forEach((c) => (c.type = "hang"));
  const main = variant === "rdl" ? hangs : floors;

  const lockoutTorso = (seg) => mid(slice(torso, seg.end, seg.end + span(0.5)));
  const ofThigh = (d) => (thigh > 0.02 && d !== null ? (100 * d) / thigh : null);
  const minus = (a, b) => (a === null || b === null || a === undefined || b === undefined ? null : a - b);

  // Curva típica de la espalda en un tramo, con el torso ya inclinado: de pie, los brazos
  // y el disco forman parte del contorno.
  const backIn = (a, b, tilt = 40) => {
    const seen = known(slice(back.map((v, i) => (torso[i] > tilt ? v : null)), a, b));
    return seen.length >= 3 ? median(seen) : null;
  };

  // Arranque desde el suelo: de aquí salen las causas de que la barra golpee la espinilla.
  const pullFrom = (seg) => {
    const at = seg.liftoff;
    const setupHip = mid(slice(hip, at - span(1.5), at - span(0.3)));
    const setupShoulder = mid(slice(shoulder, at - span(1.5), at - span(0.3)));
    const before = known(slice(ahead, Math.max(at - span(2.5), seg.start), at - span(0.2)));
    const hipRise = minus(setupHip, hip[at]);
    const shoulderRise = minus(setupShoulder, shoulder[at]);
    return {
      hipStartPct: r1(ofThigh(minus(standKnee, setupHip))),
      hipsFirstPct: r1(ofThigh(minus(hipRise, shoulderRise))),
      rollCm: before.length && ahead[at] !== null ? r1(Math.max(0, Math.max(...before) - ahead[at])) : null,
      pathCm: r1(minus(ahead[at], mid(slice(ahead, seg.end, seg.end + span(0.5))))),
      lockoutDeg: r1(lockoutTorso(seg)),
      backDeg: r1(backIn(at - span(1), at + span(0.5))),
      // Cuánto se redondea al cargar el peso, frente a la colocación.
      backRoundDeg: r1(minus(backIn(at, at + span(0.5)), backIn(at - span(1), at - 1))),
    };
  };
  const hingeOf = (seg) => ({
    torsoDeg: r1(torso[seg.bottom]),
    hipDropPct: r1(ofThigh(minus(mid(slice(hip, seg.bottom - 1, seg.bottom + 1)), standHip))),
    barForwardCm: r1(
      minus(mid(slice(ahead, seg.bottom - 1, seg.bottom + 1)), mid(slice(ahead, seg.start - span(0.3), seg.start))),
    ),
    lockoutDeg: r1(lockoutTorso(seg)),
    // Solo cerca del fondo: al bajar y al subir, el disco cruza por delante de la espalda
    // y deforma la silueta.
    backDeg: r1(backIn(seg.start, seg.end, torso[seg.bottom] * 0.92)),
  });

  const ms = (a, b) => Math.max(0, Math.round((times[b] - times[a]) * 1000));
  const reps = main.map((seg) => {
    const from = seg.type === "floor" ? seg.liftoff : seg.bottom;
    const upTorso = Math.min(...known(slice(torso, seg.end, seg.end + span(0.5))), torso[seg.end]);
    const downTorso = torso[seg.bottom];
    let riseEnd = from;
    while (riseEnd < seg.end && torso[riseEnd] > downTorso - (downTorso - upTorso) * 0.08) riseEnd++;
    const seconds = Math.max(step, times[seg.end] - times[from]);
    const rise = minus(barY[from], barY[seg.end]);
    const scale = barR[from] && barR[seg.end] ? (barR[from] + barR[seg.end]) / 2 : null;
    return {
      romDeg: round(downTorso - upTorso),
      minDeg: round(upTorso),
      maxDeg: round(downTorso),
      // Desde el suelo no hay bajada medible antes de tirar.
      eccentricMs: seg.type === "floor" ? 0 : ms(seg.start, seg.bottom),
      concentricMs: ms(from, seg.end),
      pauseMs: seg.type === "floor" ? 0 : ms(seg.bottom, Math.max(seg.bottom, riseEnd - 1)),
      concentricVel: rise > 0 && scale ? round(((rise / scale) * PLATE_RADIUS_CM) / seconds, 2) : null,
      hinge: seg.type === "floor" ? pullFrom(seg) : hingeOf(seg),
    };
  });

  // Movimiento de cada repetición para el modelo 3D.
  const clipOf = (seg, type, rep) => {
    const from = seg.type === "floor" ? Math.max(0, seg.liftoff - span(1.3)) : seg.start;
    const low = seg.type === "floor" ? seg.liftoff : seg.bottom;
    const measure = barY[low] !== null && barY[seg.end] !== null ? barY : torso;
    const [bottom, top] = [measure[low], measure[seg.end]];
    // La espalda se toma como un valor por tramo: fotograma a fotograma es ruidosa.
    const curve = type === "pull" || seg.type === "floor" ? pullFrom(seg).backDeg : hingeOf(seg).backDeg;
    const end = mid(slice(ahead, seg.end, seg.end + span(0.5)));
    return makeClip({
      type, rep, times, from, to: seg.end,
      series: {
        shin: legs.map((l) => l?.shin ?? null),
        thigh: legs.map((l) => l?.thigh ?? null),
        torso,
        back: torso.map((v) => (curve === null || v === null ? null : curve * Math.min(1, v / 45))),
        bar: ahead.map((v) => minus(v, end)),
        depth: measure.map((v) => (v === null ? null : Math.min(100, Math.max(0, (100 * (v - top)) / (bottom - top))))),
      },
    });
  };
  const clips = [
    ...(variant === "rdl" ? floors.slice(0, 1).map((s) => clipOf(s, "pull", 1)) : []),
    ...main.slice(0, MAX_CLIPS - 1).map((s, i) => clipOf(s, "rep", i + 1)),
  ].filter(Boolean);

  const roms = reps.map((r) => r.romDeg);
  const vels = known(reps.map((r) => r.concentricVel));
  const ecc = reps.map((r) => r.eccentricMs).filter(Boolean);
  const path = main.length
    ? frames
        .map((_, i) => (barX[i] === null || barY[i] === null ? null : { x: barX[i], y: barY[i] }))
        .slice(main[0].type === "floor" ? main[0].liftoff : main[0].start, main.at(-1).end + 1)
    : [];
  const seen = path.filter(Boolean);
  const range = (k) => Math.max(...seen.map((p) => p[k])) - Math.min(...seen.map((p) => p[k]));
  const vis = frames.map((f) => (f.lm ? mean([11, 12, 23, 24].map((i) => f.lm[i]?.visibility ?? 0)) : 0));
  // Un análisis no debe bajar de calidad por lo que ocurre después de dejar la barra.
  const last = cycles.length ? Math.min(frames.length, cycles.at(-1).end + span(1)) : frames.length;

  return {
    kind: "hinge",
    variant,
    plateSeen: Boolean(track),
    fps: round(1 / step, 2),
    durationS: times.length ? round(times.at(-1) - times[0], 2) : 0,
    side: facing > 0 ? "derecho" : "izquierdo",
    reps,
    pulls: variant === "rdl" ? floors.map((s) => ({ atS: round(times[s.liftoff]), ...pullFrom(s) })) : [],
    summary: {
      repCount: reps.length,
      avgRomDeg: reps.length ? round(mean(roms)) : 0,
      romConsistencyPct:
        roms.length > 1 ? Math.min(100, Math.max(0, round(100 * (1 - stdev(roms) / mean(roms))))) : null,
      avgEccentricMs: ecc.length ? Math.round(mean(ecc)) : 0,
      avgConcentricMs: reps.length ? Math.round(mean(reps.map((r) => r.concentricMs))) : 0,
      tutMs: reps.reduce((n, r) => n + r.eccentricMs + r.concentricMs, 0),
      meanConcentricVel: vels.length ? round(mean(vels), 2) : null,
      barDriftPct: seen.length > 4 && range("y") > 0 ? Math.min(1000, round((100 * range("x")) / range("y"))) : null,
    },
    barPath: { points: downsamplePoints(path).map((p) => [round(p.x, 4), round(p.y, 4)]) },
    quality: {
      visibilityPct: last ? round(mean(vis.slice(0, last)) * 100) : 0,
      framesAnalyzed: frames.length,
      framesTracked: vis.filter((v) => v > 0).length,
    },
    facing,
    clips,
    scaleCmPerUnit: track ? 1 : null,
    shoulderSpread: shoulderSpread(frames, main),
  };
}
