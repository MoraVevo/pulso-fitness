// Persona simulada haciendo dominadas y cámara de celular apoyada en el suelo. Produce
// landmarks con la respuesta conocida, para comprobar las medidas. Metros; X hacia donde
// mira la persona, Y arriba, Z hacia la cámara.
const rad = (d) => (d * Math.PI) / 180;
export function simulate({
  height = 1.75, limbs = [1, 1, 1, 1], barY = 2.3, reps = 4, chinOver = 0.05, hangElbow = 172, swing = 0.04, kick = 5,
  up = 1, down = 1.6, knees = 60, dist = 3, camY = 0.08, aim = 0, focal = 0.83, view = "front", yaw = 0, uneven = 0, aspect = 9 / 16, noise = 0, seed = 1,
  jumpOff = true, fps = 15, grip = 0.23, drop = false,
} = {}) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  const [a, t, th, sh] = [0.332, 0.288, 0.245, 0.246].map((v, i) => v * limbs[i] * height);
  const wristY = barY - 0.05 * height;
  // Mentón a esta altura sobre el hombro.
  const chinAbove = 0.06 * height;
  const side = 0.115 * height; // medio ancho de hombros
  const hangD = Math.sqrt((a * Math.sin(rad(hangElbow / 2))) ** 2 - (grip - side) ** 2);
  const topY = barY + chinOver - chinAbove; // hombro arriba
  const pose = (k, phase, hands = true) => {
    const lean = 0.09 * height * k;
    const low = wristY - hangD;
    const S = [-lean + swing * Math.sin(phase) * 0.5, low + (topY - low) * k];
    const H = [S[0] + lean * 0.9 + swing * Math.sin(phase), S[1] - t];
    const hipA = rad(5 + kick * Math.max(0, Math.sin(phase)));
    const K = [H[0] + th * Math.sin(hipA), H[1] - th * Math.cos(hipA)];
    const shinA = hipA - rad(knees);
    const A = [K[0] + sh * Math.sin(shinA), K[1] - sh * Math.cos(shinA)];
    const W = hands ? [0, wristY] : [S[0] + 0.05, S[1] - a * 0.95];
    const across = hands ? grip : side;
    const d = Math.min(a * 0.9999, Math.hypot(W[0] - S[0], W[1] - S[1], across - side));
    const bend = Math.sqrt(Math.max(0, (a / 2) ** 2 - (d / 2) ** 2));
    // El codo se abre hacia fuera, perpendicular a la línea hombro–mano.
    const [ny, nz] = [-(across - side), W[1] - S[1]].map((v) => v / (Math.hypot(across - side, W[1] - S[1]) || 1));
    const E = [(S[0] + W[0]) / 2, (S[1] + W[1]) / 2 + bend * ny, (side + across) / 2 + bend * Math.abs(nz)];
    const lift = Math.tan(rad(uneven)) * side * k;
    const chin = [S[0] + 0.07, S[1] + chinAbove];
    const pts = {};
    const both = (i, p, half) => ((pts[i] = [p[0], p[1], half]), (pts[i + 1] = [p[0], p[1], -half]));
    both(11, S, side); pts[11][1] += lift; pts[12][1] -= lift; both(13, E, E[2]); both(15, W, across); both(17, [W[0], W[1] + 0.05 * height], across); both(19, [W[0], W[1] + 0.05 * height], across); both(21, [W[0], W[1] + 0.04], across);
    both(23, H, 0.06 * height); both(25, K, 0.06 * height); both(27, A, 0.06 * height); both(29, [A[0] - 0.04, A[1] - 0.04], 0.06 * height); both(31, [A[0] + 0.12, A[1] - 0.06], 0.06 * height);
    pts[0] = [chin[0] + 0.03, chin[1] + 0.075, 0]; both(9, [chin[0], chin[1] + 0.045], 0.02);
    for (const i of [1, 2, 3, 4, 5, 6, 7, 8]) pts[i] = [chin[0] - 0.02, chin[1] + 0.12, 0];
    return pts;
  };
  const midY = (barY + (wristY - a - t - th - sh * Math.cos(rad(knees)))) / 2;
  const pitch = Math.atan2(midY - camY, dist) + rad(aim);
  const turn = rad({ side: 0, front: -90, back: 90 }[view] + yaw);
  const project = ([x, y, z]) => {
    const [X, Z] = [x * Math.cos(turn) + z * Math.sin(turn), -x * Math.sin(turn) + z * Math.cos(turn)];
    const [dy, dz] = [y - camY, dist - Z];
    const depth = dz * Math.cos(pitch) + dy * Math.sin(pitch), h = -dz * Math.sin(pitch) + dy * Math.cos(pitch);
    return { x: (aspect / 2 + (focal * X) / depth + rnd() * noise) / aspect, y: 0.5 - (focal * h) / depth + rnd() * noise, visibility: 0.95 };
  };
  const frames = [];
  const push = (k, phase, hands, dy = 0) => {
    const p = pose(k, phase, hands);
    const lm = Array.from({ length: 33 }, (_, i) => project([p[i][0], p[i][1] + dy, p[i][2]]));
    frames.push({ t: frames.length / fps, lm });
  };
  const hold = (sec, ...args) => { for (let i = 0; i < sec * fps; i++) push(...args); };
  hold(0.8, 0, 0, false, -0.35);
  hold(1, 0, 0, true);
  for (let r = 0; r < reps; r++) {
    const [u, d] = [up * fps, down * fps];
    for (let i = 1; i <= u; i++) push((1 - Math.cos((Math.PI * i) / u)) / 2, (Math.PI * i) / u, true);
    if (drop && r === reps - 1) break;
    for (let i = 1; i <= d; i++) push((1 + Math.cos((Math.PI * i) / d)) / 2, Math.PI + (Math.PI * i) / d, true);
    hold(0.4, 0, 0, true);
  }
  if (jumpOff) hold(0.8, 0, 0, false, -0.35);
  return { frames, pitch: (pitch * 180) / Math.PI };
}
