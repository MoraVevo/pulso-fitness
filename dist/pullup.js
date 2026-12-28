// Dominadas grabadas de frente o de espalda con el celular en el suelo. Primero nivela la
// imagen (camera-level.js) y después mide respecto a las manos, que no se mueven de la
// barra. De lado un brazo tapa la cara y al otro brazo, y el detector los confunde.
// Funciones puras: sin DOM.
import {
  deg, downsamplePoints, interpolateGaps, jointAngle, mean, median, medianFilter, round,
  segmentReps, smoothSeries, squarePixels, stdev, visible,
} from "./kinematics.js";
import { estimateTilt, levelPoint } from "./camera-level.js";

// En fracción de la estatura.
const ARM = 0.332; // hombro a muñeca
const FULL_RISE = 0.23; // de colgado a la barbilla en la barra
const CHIN_TO_HIP = [0.25, 0.45]; // fuera de este margen la cara se detectó mal
const DEFAULT_HEIGHT_CM = 170;

const known = (xs) => xs.filter((v) => v !== null && v !== undefined && Number.isFinite(v));
const mid = (xs) => (known(xs).length ? median(known(xs)) : null);
const clean = (xs, half = 1) => interpolateGaps(smoothSeries(medianFilter(xs), half), 6);
const quantile = (xs, q) => {
  const s = known(xs).sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.round((s.length - 1) * q))] : null;
};
const r1 = (v) => (v === null || !Number.isFinite(v) ? null : round(v));
const between = (v, [a, b]) => v !== null && v >= a && v <= b;
const gap = (a, b) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : null);
const center2 = (a, b) => (a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a || b || null);

const empty = (frames, times, fps) => ({
  kind: "pull", fps, durationS: times.length ? round(times.at(-1) - times[0], 2) : 0, side: "", reps: [],
  summary: { repCount: 0, avgRomDeg: 0, romConsistencyPct: null, avgEccentricMs: 0, avgConcentricMs: 0, tutMs: 0, meanConcentricVel: null, barDriftPct: null },
  barPath: { points: [] },
  quality: { visibilityPct: 0, framesAnalyzed: frames.length, framesTracked: frames.filter((f) => f.lm).length },
  scaleCmPerUnit: null,
});

export function analyzePullup(source, { aspect = 1, estaturaCm = null, leveled = false } = {}) {
  const frames = squarePixels(source, aspect);
  const center = { x: Math.min(1, aspect) / 2, y: Math.min(1, 1 / aspect) / 2 };
  const times = frames.map((f) => f.t);
  const step = times.length > 1 ? median(times.slice(1).map((t, i) => t - times[i])) : 1 / 15;
  const fps = round(1 / Math.max(0.001, step), 2);
  const span = (s) => Math.max(1, Math.round(s / step));
  const pair = (lm, i) => center2(...[lm?.[i], lm?.[i + 1]].map((p) => (visible(p) ? p : null)));

  // Tramo con las manos en la barra: por encima de los hombros y sin moverse.
  const hands = frames.map((f) => pair(f.lm, 15));
  const above = frames.map((f, i) => {
    const s = pair(f.lm, 11);
    return Boolean(hands[i] && s && hands[i].y < s.y);
  });
  if (above.filter(Boolean).length < 8) return empty(frames, times, fps);
  let grip = null;
  let reach = null;
  let held = above;
  for (let k = 0; k < 3; k++) {
    const at = (axis) => median(hands.filter((_, i) => held[i]).map((p) => p[axis]));
    grip = { x: at("x"), y: at("y") };
    reach = quantile(frames.map((f, i) => (held[i] ? gap(pair(f.lm, 11), grip) : null)), 0.9);
    const next = hands.map((p) => p !== null && gap(p, grip) < reach * 0.35);
    if (next.filter(Boolean).length < 8) return empty(frames, times, fps);
    held = next;
  }
  // Un instante sin ver las manos no es soltar la barra.
  const first = held.indexOf(true), last = held.lastIndexOf(true);
  const onBar = held.map((_, i) => i >= first && i <= last && held.slice(Math.max(0, i - span(0.5)), i + span(0.5) + 1).some(Boolean));

  const hanging = frames.filter((f, i) => onBar[i] && f.lm && (gap(pair(f.lm, 11), grip) ?? 0) > reach * 0.93);
  const onBarPoses = frames.filter((f, i) => onBar[i] && f.lm).map((f) => f.lm);
  const fit = estimateTilt(hanging.map((f) => f.lm), onBarPoses, center, leveled ? 0 : undefined);
  const tilt = fit?.tilt ?? 0;
  const flat = frames.map((f) =>
    f.lm ? f.lm.map((p) => (visible(p) ? { ...levelPoint(p, tilt, center), visibility: p.visibility } : null)) : null,
  );
  const fixed = (pick) => {
    const pts = flat.map((lm, i) => (lm && held[i] ? pick(lm) : null)).filter((p) => p && Number.isFinite(p.y));
    return pts.length ? { x: median(pts.map((p) => p.x)), y: median(pts.map((p) => p.y)) } : null;
  };
  const wrists = [15, 16].map((i) => fixed((lm) => lm[i]));
  // Los nudillos quedan a la altura de la barra; si no se ven, se parte de la muñeca.
  const knuckles = fixed((lm) => center2(center2(lm[17], lm[19]), center2(lm[18], lm[20])));
  const wrist = center2(...wrists);
  // Unidad: la estatura, a partir de varios segmentos o, si faltan, del brazo.
  const reachAt = (lm) => {
    const both = known([0, 1].map((k) => gap(lm?.[11 + k], wrists[k])));
    return both.length ? mean(both) : null;
  };
  const armHang = mid(hanging.map((f) => reachAt(flat[frames.indexOf(f)])));
  const unit = fit?.scale ?? armHang / ARM;
  const bar = knuckles && between((knuckles.y - wrist.y) / unit, [0, 0.08]) ? knuckles : { x: wrist.x, y: wrist.y + 0.04 * unit };
  const cm = estaturaCm || DEFAULT_HEIGHT_CM;
  // Posición de un punto respecto a la barra, en estaturas; y crece hacia arriba.
  const track = (pick, half = 1) => {
    const pts = flat.map((lm, i) => (lm && onBar[i] ? pick(lm) : null));
    const [xs, ys] = ["x", "y"].map((k) => clean(pts.map((p) => (p && Number.isFinite(p[k]) ? (p[k] - bar[k]) / unit : null)), half));
    return xs.map((x, i) => (x === null || ys[i] === null || !onBar[i] ? null : { x, y: ys[i] }));
  };
  const two = (i) => (lm) => center2(lm[i], lm[i + 1]);
  const shoulder = track(two(11));
  const hip = track(two(23));
  const knee = track(two(25));
  // La barbilla no es un punto del modelo: queda bajo la boca.
  const chin = track((lm) => {
    const m = two(9)(lm);
    return m ? { x: m.x, y: m.y - 0.026 * unit } : null;
  });

  const elbows = [11, 12].map((i) =>
    clean(flat.map((lm, f) => (lm && onBar[f] && lm[i] && lm[i + 2] && lm[i + 4] ? jointAngle(lm[i], lm[i + 2], lm[i + 4]) : null))),
  );
  const elbow = elbows[0].map((v, i) => (known([v, elbows[1][i]]).length ? mean(known([v, elbows[1][i]])) : null));

  // Extensión del brazo: distancia de cada hombro a su mano sobre el largo total. No
  // depende del codo, que al subir puede apuntar hacia la cámara.
  const dist = clean(flat.map((lm, i) => {
    const d = lm && onBar[i] ? reachAt(lm) : null;
    return d === null ? null : d / unit;
  })).map((d, i) => (onBar[i] ? d : null));
  const longest = quantile(dist, 0.92);
  if (!longest) return empty(frames, times, fps);
  const hangElbow = mid(elbow.filter((_, i) => dist[i] !== null && dist[i] > longest * 0.96));
  const arm = longest / Math.sin(((Math.min(180, Math.max(110, hangElbow ?? 175)) / 2) * Math.PI) / 180);
  const stretch = dist.map((d) => (d === null ? null : Math.min(1, d / arm)));
  const bend = stretch.map((s) => (s === null ? null : 2 * deg(Math.asin(s))));

  // Cuenta por lo que sube el cuerpo, que se ve bien por delante y por detrás. La señal
  // va como en los demás ejercicios: 180 es colgado y baja al subir. Quien suelta la barra
  // tras la última subida también la completó.
  const lowest = [shoulder, hip].map((xs) => quantile(xs.map((p) => p?.y ?? null), 0.05));
  const signal = shoulder.map((p, i) => {
    const rises = known([p && p.y - lowest[0], hip[i] && hip[i].y - lowest[1]]);
    return rises.length ? 180 - Math.min(150, Math.max(0, (mean(rises) / FULL_RISE) * 120)) : null;
  });
  const low = signal.map((v) => v !== null && v > 165);
  const released = signal.findLastIndex((v) => v !== null) + 1;
  const segments = segmentReps([...signal.slice(0, released), ((signal[released - 1] ?? 0) + 180) / 2, 180]).map((s) => ({
    start: s.start, top: s.bottom, end: Math.min(released - 1, s.end), dropped: s.end >= released,
  }));

  const slice = (xs, a, b) => xs.slice(Math.max(0, a), Math.max(0, b + 1));
  const range = (xs) => (known(xs).length > 2 ? quantile(xs, 0.95) - quantile(xs, 0.05) : null);
  // Arriba la barra tapa la cara: la barbilla se sitúa colgado y luego sigue a la cadera.
  const chinOffset = mid(chin.map((p, i) => (p && hip[i] && low[i] ? p.y - hip[i].y : null)));
  const chinY = hip.map((h) => (h && between(chinOffset, CHIN_TO_HIP) ? h.y + chinOffset : null));
  // De frente, un muslo que se adelanta se ve más corto.
  const thigh = hip.map((h, i) => (h && knee[i] ? Math.hypot(h.x - knee[i].x, h.y - knee[i].y) : null));
  const thighLong = quantile(thigh, 0.95);
  const hipFlex = thigh.map((v) => (v === null ? null : deg(Math.acos(Math.min(1, v / thighLong)))));
  // Hombro izquierdo contra derecho, respecto a colgado: así no cuenta un celular torcido.
  const slant = clean(flat.map((lm, i) => {
    if (!lm || !onBar[i] || !lm[11] || !lm[12]) return null;
    return deg(Math.atan2(lm[11].y - lm[12].y, Math.abs(lm[11].x - lm[12].x)));
  }), 2);
  const level = mid(slant.filter((_, i) => low[i]));
  const ms = (a, b) => Math.max(0, Math.round((times[b] - times[a]) * 1000));
  // Colgado antes de tirar: el brazo más estirado entre la repetición anterior y esta.
  const extension = (seg, k) => {
    const from = k ? segments[k - 1].top : 0;
    const idx = [];
    for (let i = from; i <= seg.top; i++) if (stretch[i] !== null) idx.push(i);
    if (!idx.length) return null;
    const best = Math.max(...idx.map((i) => stretch[i]));
    const at = idx.filter((i) => stretch[i] >= best - 0.02);
    const seen = mid(at.map((i) => elbow[i]));
    const byReach = 2 * deg(Math.asin(best));
    return seen === null ? byReach : Math.min(seen, byReach + 15);
  };

  const reps = segments.map((seg, k) => {
    const window = [seg.start - span(0.3), seg.end];
    const top = [seg.top - span(0.2), seg.top + span(0.2)];
    const highest = Math.max(...known(slice(chinY, seg.top - span(0.3), seg.top + span(0.3))), -9);
    const seconds = Math.max(step, times[seg.top] - times[seg.start]);
    const rise = shoulder[seg.top] && shoulder[seg.start] ? shoulder[seg.top].y - shoulder[seg.start].y : null;
    const [closed, open] = [bend[seg.top], Math.max(...known(slice(bend, seg.start - span(0.5), seg.top)))];
    let still = seg.top;
    while (still < seg.end && signal[still] !== null && signal[still] < signal[seg.top] + 6) still++;
    return {
      romDeg: round(Math.max(0, open - closed)),
      minDeg: round(closed),
      maxDeg: round(open),
      eccentricMs: seg.dropped ? 0 : ms(seg.top, seg.end),
      concentricMs: ms(seg.start, seg.top),
      pauseMs: seg.dropped ? 0 : ms(seg.top, Math.max(seg.top, still - 1)),
      concentricVel: rise > 0 ? round((rise * (estaturaCm || 1)) / seconds, estaturaCm ? 2 : 3) : null,
      pull: {
        chinCm: highest > -9 ? r1(highest * cm) : null,
        hangDeg: r1(extension(seg, k)),
        swingCm: r1((range(slice(hip.map((p) => p?.x ?? null), ...window)) ?? NaN) * cm),
        unevenDeg: level === null ? null : r1(Math.abs((mid(slice(slant, ...top)) ?? NaN) - level)),
        kickDeg: r1(range(slice(hipFlex, ...window)) ?? NaN),
      },
    };
  });

  const roms = reps.map((r) => r.romDeg);
  const ecc = reps.map((r) => r.eccentricMs).filter(Boolean);
  const vels = known(reps.map((r) => r.concentricVel));
  const path = (segments.length ? slice(shoulder, segments[0].start, segments.at(-1).end) : []).map((p) => (p ? { x: p.x, y: -p.y } : null));
  const seen = path.filter(Boolean);
  const reachOf = (k) => Math.max(...seen.map((p) => p[k])) - Math.min(...seen.map((p) => p[k]));
  const used = frames.filter((_, i) => onBar[i]);
  const vis = used.map((f) => (f.lm ? mean([11, 12, 15, 16, 23, 24].map((i) => f.lm[i]?.visibility ?? 0)) : 0));
  // Ancho aparente de hombros y caderas frente al torso: de lado casi desaparece.
  const spread = mid(
    flat.map((lm, i) => {
      if (!lm || !onBar[i] || ![11, 12, 23, 24].every((j) => lm[j])) return null;
      return (Math.abs(lm[11].x - lm[12].x) + Math.abs(lm[23].x - lm[24].x)) / 2 / (0.288 * unit);
    }),
  );

  return {
    kind: "pull",
    side: "",
    fps,
    durationS: round(times.at(-1) - times[0], 2),
    tiltDeg: tilt,
    reps,
    summary: {
      repCount: reps.length,
      avgRomDeg: reps.length ? round(mean(roms)) : 0,
      romConsistencyPct: roms.length > 1 ? Math.min(100, Math.max(0, round(100 * (1 - stdev(roms) / mean(roms))))) : null,
      avgEccentricMs: ecc.length ? Math.round(mean(ecc)) : 0,
      avgConcentricMs: reps.length ? Math.round(mean(reps.map((r) => r.concentricMs))) : 0,
      tutMs: reps.reduce((n, r) => n + r.eccentricMs + r.concentricMs, 0),
      meanConcentricVel: vels.length ? round(mean(vels), estaturaCm ? 2 : 3) : null,
      barDriftPct: seen.length > 4 && reachOf("y") > 0 ? Math.min(1000, round((100 * reachOf("x")) / reachOf("y"))) : null,
    },
    barPath: { points: downsamplePoints(path).map((p) => [round(p.x, 4), round(p.y, 4)]) },
    quality: { visibilityPct: round(mean(vis) * 100), framesAnalyzed: used.length, framesTracked: vis.filter((v) => v > 0).length },
    shoulderSpread: spread === null ? null : round(spread, 2),
    scaleCmPerUnit: estaturaCm || null,
  };
}
