import test from "node:test";
import assert from "node:assert/strict";
import {
  RAW_TO_METERS,
  armJoints,
  armSide,
  armWeights,
  BULGARIAN_INSTEP,
  BULGARIAN_SUPPORT,
  calfLegWeights,
  calfMuscleOffset,
  CALF_FOREFOOT,
  CALF_STEP_HEIGHT,
  curlFlexionAt,
  elbowFlexionAxis,
  flexionFromLandmarks,
  headWeights,
  HIP_THRUST_BACK_CONTACT,
  HIP_THRUST_BENCH_EDGE,
  HIP_THRUST_GRIP_WIDTH,
  HIP_THRUST_PAD_RADIUS,
  MAX_ELBOW_FLEXION,
  PULLUP_BAR,
  PULLUP_GRIP_WIDTH,
  pullupFingerOffset,
  rowBackMuscle,
  rowBackOffset,
  rowBackWeights,
  shrugShoulderWeights,
  shrugTrapOffset,
  rowMuscleTint,
  squatLegWeights,
  squatQuadAttachmentOffset,
} from "../dist/body-rig.js";

test("elevación de talones: parciales de abajo con antepiés fijos y rodillas estables", () => {
  const motion = EXERCISE_MOTIONS.calf;
  const [ballY, ballZ] = CALF_FOREFOOT;
  for (const side of ["right", "left"]) {
    const [, ankleY, ankleZ] = legJoints(side).ankle.map((value) => value * RAW_TO_METERS);
    const dy = ballY - ankleY;
    const dz = ballZ - ankleZ;
    for (let t = 0; t < motion.cycle; t += 0.1) {
      const { calf, legs } = motion.pose(t);
      const { ankle, kneeFlexion, toes } = legs[side];
      const [, rise, advance] = calf.translation;
      assert.equal(kneeFlexion, 0);
      assert.ok(ankle >= -34 * Math.PI / 180 && ankle <= -8 * Math.PI / 180);
      assert.ok(ankle + toes < 0 && Math.abs(toes) < 5 * Math.PI / 180);
      assert.ok(Math.abs(rise + ankleY + dy * Math.cos(ankle) - dz * Math.sin(ankle) - CALF_STEP_HEIGHT) < 1e-9);
      assert.ok(Math.abs(advance + ankleZ + dy * Math.sin(ankle) + dz * Math.cos(ankle) - ballZ) < 1e-9);
    }
  }
  assert.ok(Math.abs(motion.pose(0).legs.right.ankle + 34 * Math.PI / 180) < 1e-9);
  assert.ok(Math.abs(motion.pose(1.5).legs.right.ankle + 8 * Math.PI / 180) < 1e-9);
  assert.ok(motion.pose(0).calf.contraction < 0);
  assert.ok(motion.pose(1.5).calf.contraction > 0);
  assert.deepEqual(motion.pose(motion.cycle), motion.pose(0));
});

test("el tendón de Aquiles conserva sus anclajes y el relieve aparece en el vientre muscular", () => {
  const joints = legJoints("right");
  const tendon = "Right calcaneal tendon";
  assert.deepEqual(calfLegWeights([-780, 290, -450], joints, tendon), { shin: 0, foot: 1 });
  assert.deepEqual(calfLegWeights([-780, 2300, -400], joints, tendon), { shin: 1, foot: 0 });
  const gastrocnemius = "Medial head of right gastrocnemius";
  assert.ok(calfMuscleOffset(gastrocnemius, "right", -0.07, 0.33, -0.05)[2] < -0.014);
  const lowerBelly = calfMuscleOffset(gastrocnemius, "right", -0.07, 0.22, -0.05);
  assert.ok(lowerBelly[1] > 0.020);
  assert.equal(calfMuscleOffset(tendon, "right", -0.07, 0.22, -0.05)[1], lowerBelly[1]);
  assert.deepEqual(calfMuscleOffset(tendon, "right", -0.07, 0.03, -0.05), [0, 0, 0]);
  assert.equal(Math.hypot(...calfMuscleOffset(gastrocnemius, "right", -0.07, 0.50, -0.05)), 0);
});

test("el remo muestra un cambio visible en los flexores del codo y el trapecio ascendente", () => {
  const row = EXERCISE_MOTIONS.row;
  const phases = [0, 1.3, 3].map((time) => row.pose(time));
  for (const name of ["Long head of right biceps brachii", "Short head of right biceps brachii",
    "Right brachioradialis", "Ascending part of right trapezius"]) {
    assert.match(name, row.secondary);
    const [rest, pull, release] = phases.map((pose) => rowMuscleTint(name, pose.right, pose.backContraction));
    assert.ok(pull - rest > 0.5, name);
    assert.ok(release < pull && release >= rest, name);
    assert.ok(pull < phases[1].right.activation, name);
  }
});

test("armSide reconoce músculos del brazo y descarta los de la pierna", () => {
  assert.equal(armSide("Long head of right biceps brachii"), "right");
  assert.equal(armSide("Left brachioradialis"), "left");
  assert.equal(armSide("Long head of right biceps femoris"), null);
  assert.equal(armSide("Right extensor digitorum longus"), null);
  assert.equal(armSide("Right extensor digitorum"), "right");
  assert.equal(armSide("Right rectus abdominis"), null);
});

test("armSide usa la posición cuando el nombre trae el lado cruzado", () => {
  // En el modelo, "Left flexor pollicis brevis" está en la mano derecha (X negativa).
  assert.equal(armSide("Left flexor pollicis brevis", -2800), "right");
  assert.equal(armSide("Right flexor pollicis brevis", 2800), "left");
});

const total = (w) => Object.values(w).reduce((a, b) => a + b, 0);
const strongest = (w) => Object.entries(w).sort((a, b) => b[1] - a[1])[0][0];

test("armWeights suma 1 y asigna cada zona a su hueso", () => {
  const j = armJoints("right");
  const check = (point, bone) => {
    const w = armWeights(point, j);
    assert.ok(Math.abs(total(w) - 1) < 1e-9);
    assert.equal(strongest(w), bone);
  };
  check([-1500, 14600, -80], "torso"); // sobre el hombro
  check([-1680, 13650, -80], "shoulder"); // en la articulación: hueso intermedio
  check([-1950, 12400, -100], "upper"); // mitad del brazo
  check([-2350, 10000, 150], "fore"); // mitad del antebrazo
  check([-2600, 8100, 600], "hand");
});

test("los pesos de la izquierda son el espejo de la derecha", () => {
  const r = armWeights([-2170, 11150, -100], armJoints("right"));
  const l = armWeights([2170, 11150, -100], armJoints("left"));
  for (const bone of Object.keys(r)) assert.ok(Math.abs(r[bone] - l[bone]) < 1e-9);
});

test("la flexión del codo lleva el antebrazo hacia adelante en ambos lados", () => {
  for (const side of ["right", "left"]) {
    const k = elbowFlexionAxis(armJoints(side));
    // k × abajo debe apuntar al frente (+Z).
    const forwardZ = k[0] * -1 - k[1] * 0;
    assert.ok(forwardZ > 0.9, side);
  }
});

test("flexionFromLandmarks: brazo recto da 0 y doblado a 90° da ~90° menos la flexión de reposo", () => {
  const j = armJoints("right");
  const straight = flexionFromLandmarks({ x: 0, y: 0, z: 0 }, { x: 0, y: 0.3, z: 0 }, { x: 0, y: 0.55, z: 0 }, j);
  assert.equal(straight, 0);
  const bent = flexionFromLandmarks({ x: 0, y: 0, z: 0 }, { x: 0, y: 0.3, z: 0 }, { x: 0, y: 0.3, z: -0.25 }, j);
  assert.ok(bent > 1.0 && bent < Math.PI / 2);
  assert.equal(flexionFromLandmarks(null, {}, {}, j), null);
});

test("curlFlexionAt sube, sostiene y baja dentro del rango", () => {
  assert.equal(curlFlexionAt(0), 0);
  assert.equal(curlFlexionAt(1.4), MAX_ELBOW_FLEXION);
  assert.ok(curlFlexionAt(2.5) > 0 && curlFlexionAt(2.5) < MAX_ELBOW_FLEXION);
  assert.equal(curlFlexionAt(3.5), 0);
});

import {
  legJoints,
  legSide,
  legWeights,
  benchLegPose,
  isGirdleMuscle,
  girdleWeights,
  benchDepthAt,
  benchArmPose,
  BENCH_ELBOW_BOTTOM,
  EXERCISE_MOTIONS,
} from "../dist/body-rig.js";

test("pectoral, dorsal y redondo mayor se rigen como músculos del tronco al brazo", () => {
  assert.ok(isGirdleMuscle("Sternocostal part of right pectoralis major"));
  assert.ok(isGirdleMuscle("Right latissimus dorsi"));
  assert.ok(!isGirdleMuscle("Right pectoralis minor"));
  assert.equal(armSide("Sternocostal part of right pectoralis major", -900), "right");
});

test("girdleWeights: el esternón queda en el tronco y la inserción sigue al brazo", () => {
  const j = armJoints("right");
  const pec = "Sternocostal part of right pectoralis major";
  assert.equal(girdleWeights([-100, 13000, 900], j, pec).torso, 1);
  const insertion = girdleWeights([-1900, 12900, 100], j, pec);
  assert.ok(insertion.upper + insertion.shoulder > 0.9);
  assert.equal(girdleWeights([-1700, 10000, -600], j, "Right latissimus dorsi").torso, 1); // dorsal bajo
});

test("la pared lateral del dorsal no sigue al brazo (no se abre ni atraviesa los oblicuos)", () => {
  const j = armJoints("right");
  const lats = "Right latissimus dorsi";
  // Costado del tórax bajo la axila: con la zona del pectoral seguiría al brazo.
  const wall = [-1780, 12350, -400];
  assert.ok(girdleWeights(wall, j, lats).torso > 0.95);
  assert.ok(girdleWeights(wall, j, "Right pectoralis major").torso < 0.7);
  // Junto a la inserción en el húmero lo sigue, pero con soltura: sobre todo
  // con el hueso intermedio del hombro, no rígido con el húmero.
  const insertion = girdleWeights([-1800, 13100, -250], j, lats);
  assert.ok(insertion.torso < 0.3);
  assert.ok(insertion.upper < 0.5);
  assert.ok(insertion.shoulder > insertion.upper);
});

test("legSide y legWeights: muslo, pierna y pie con su hueso", () => {
  assert.equal(legSide("Right vastus lateralis"), "right");
  assert.equal(legSide("Left gastrocnemius", 1000), "left");
  assert.equal(legSide("Right biceps brachii"), null);
  assert.equal(legSide("Oblique head of right adductor pollicis"), null);
  assert.equal(armSide("Right extensor digitorum longus"), null);
  const j = legJoints("right");
  assert.equal(strongest(legWeights([-850, 9800, 0], j)), "torso");
  assert.equal(strongest(legWeights([-820, 6800, 50], j)), "thigh");
  assert.equal(strongest(legWeights([-780, 2700, -200], j)), "shin");
  assert.equal(strongest(legWeights([-800, 150, 800], j)), "foot");
  assert.ok(Math.abs(total(legWeights([-760, 4650, -40], j)) - 1) < 1e-9);
});

test("piernas en la banca: la pierna queda vertical para apoyar el pie plano", () => {
  const legs = benchLegPose();
  assert.ok(Math.abs(legs.extension + legs.kneeFlexion - Math.PI / 2) < 1e-9);
  assert.ok(legs.abduction > 0.2, "los pies quedan a los lados de la banca");
});

test("press con mancuernas: arriba brazos al techo y extendidos, abajo abiertos con codo a ~90°", () => {
  assert.equal(benchDepthAt(0.2), 0);
  assert.equal(benchDepthAt(2.3), 1);
  const top = benchArmPose("right", 0);
  assert.ok(top.upperDir[2] > 0.95);
  assert.equal(top.flexion, 0);
  const bottom = benchArmPose("right", 1);
  assert.ok(bottom.upperDir[0] < -0.8, "el brazo derecho se abre hacia X negativa");
  assert.equal(bottom.flexion, BENCH_ELBOW_BOTTOM);
  const left = benchArmPose("left", 1);
  assert.ok(Math.abs(left.upperDir[0] + bottom.upperDir[0]) < 1e-9);
  assert.ok(bottom.activation > top.activation);
});

test("press con mancuernas: el tinte de la cabeza larga del tríceps es más tenue en ambos brazos", () => {
  const motion = EXERCISE_MOTIONS.dbBench;
  for (const time of [0, 1.2, 2.3, 3, motion.cycle]) {
    const pose = motion.pose(time);
    for (const side of ["left", "right"]) {
      const longHead = `Long head of ${side} triceps brachii`;
      const tint = motion.muscleTint(longHead, pose[side]);
      assert.match(longHead, motion.secondary);
      assert.ok(tint > 0 && tint < 0.6 * pose[side].activation);
      for (const head of ["Lateral", "Medial"]) {
        const name = `${head} head of ${side} triceps brachii`;
        assert.match(name, motion.secondary);
        assert.equal(motion.muscleTint(name, pose[side]), undefined);
      }
    }
  }
});

test("cada ejercicio entrega pose para ambos brazos durante todo el ciclo", () => {
  for (const motion of Object.values(EXERCISE_MOTIONS)) {
    for (let t = 0; t < motion.cycle; t += 0.3) {
      const pose = motion.pose(t);
      for (const side of ["right", "left"]) {
        assert.ok(Number.isFinite(pose[side].flexion));
        assert.ok(pose[side].activation >= 0 && pose[side].activation <= 1);
      }
    }
  }
});

import {
  LATERAL_RAISE,
  lateralRaiseHeightAt,
  lateralRaiseArmPose,
  scapularPlaneDir,
  hingeLegPose,
} from "../dist/body-rig.js";

const deg = (rad) => (rad * 180) / Math.PI;

test("elevaciones laterales: arriba a la altura del hombro, nunca por encima de 90°", () => {
  const top = lateralRaiseArmPose("right", 1).upperDir;
  const fromSide = deg(Math.acos(-top[1])); // ángulo con la vertical hacia abajo
  assert.ok(fromSide > 80 && fromSide <= 90, `abducción ${fromSide.toFixed(1)}°`);
  const bottom = lateralRaiseArmPose("right", 0).upperDir;
  assert.ok(deg(Math.acos(-bottom[1])) > 10, "abajo las mancuernas no tocan el muslo");
});

test("elevaciones laterales: el brazo sube en el plano escapular, ~25° por delante del costado", () => {
  const [x, , z] = scapularPlaneDir("right", Math.PI / 2);
  const forward = deg(Math.atan2(z, -x));
  assert.ok(forward > 20 && forward < 35, `${forward.toFixed(1)}° al frente`);
  const left = scapularPlaneDir("left", Math.PI / 2);
  assert.ok(left[0] > 0 && Math.abs(left[2] - z) < 1e-9, "el izquierdo es el espejo");
});

test("elevaciones laterales: codo un poco doblado y fijo, antebrazo pronado", () => {
  const a = lateralRaiseArmPose("right", 0);
  const b = lateralRaiseArmPose("right", 1);
  assert.equal(a.flexion, b.flexion);
  assert.ok(deg(a.flexion) > 10 && deg(a.flexion) < 25);
  assert.equal(a.pronation, Math.PI / 2);
  assert.ok(b.activation > a.activation);
});

test("elevaciones laterales: sube más rápido de lo que baja", () => {
  assert.equal(lateralRaiseHeightAt(0.1), 0);
  assert.equal(lateralRaiseHeightAt(1.4), 1);
  const timeAbove = (from, to, step = 0.01) => {
    let n = 0;
    for (let t = from; t < to; t += step) if (lateralRaiseHeightAt(t) > 0 && lateralRaiseHeightAt(t) < 1) n++;
    return n * step;
  };
  assert.ok(timeAbove(1.6, 3.6) > timeAbove(0, 1.4) * 1.5);
});

test("inclinación: las piernas compensan para quedar verticales y el pie plano", () => {
  const legs = hingeLegPose(LATERAL_RAISE.lean);
  const net = LATERAL_RAISE.lean + legs.extension + legs.kneeFlexion + legs.ankle;
  assert.ok(Math.abs(net) < 1e-9);
  assert.ok(deg(LATERAL_RAISE.lean) > 8 && deg(LATERAL_RAISE.lean) < 20);
});

test("dominadas: barra fija, agarre bilateral y alcance durante todo el ciclo", () => {
  for (const motion of [EXERCISE_MOTIONS.pullup, EXERCISE_MOTIONS.chinup]) {
  for (let frame = 0; frame <= 120; frame++) {
    const pose = motion.pose(motion.cycle * frame / 120);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(pose.bar[i] + pose.translation[i] - PULLUP_BAR[i]) < 1e-9);
    assert.ok(pose.translation[1] > 0);
    for (const side of ["right", "left"]) {
      const { shoulder, elbow, wrist } = armJoints(side);
      const { upperDir, foreDir, handPitch, handRoll, shoulderOffset } = pose[side];
      const upperLength = Math.hypot(...elbow.map((v, i) => v - shoulder[i])) * RAW_TO_METERS;
      const foreLength = Math.hypot(...wrist.map((v, i) => v - elbow[i])) * RAW_TO_METERS;
      const wristPosition = shoulder.map((v, i) => v * RAW_TO_METERS + shoulderOffset[i] + upperDir[i] * upperLength + foreDir[i] * foreLength);
      const sign = side === "right" ? -1 : 1;
      const x = sign * 0.006 * Math.cos(handRoll) + 0.022 * Math.sin(handRoll);
      const z = -sign * 0.006 * Math.sin(handRoll) + 0.022 * Math.cos(handRoll);
      const palm = [wristPosition[0] + x, wristPosition[1] - 0.062 * Math.cos(handPitch) - z * Math.sin(handPitch), wristPosition[2] - 0.062 * Math.sin(handPitch) + z * Math.cos(handPitch)];
      assert.ok((motion === EXERCISE_MOTIONS.pullup ? 1 : -1) * Math.cos(handPitch) * Math.cos(handRoll) > 0.99);
      const grip = [sign * PULLUP_GRIP_WIDTH / 2, pose.bar[1], pose.bar[2]];
      assert.ok(Math.hypot(...palm.map((v, i) => v - grip[i])) < 1e-8, `${side}, fase ${frame}`);
    }
  }
  const initial = motion.pose(0);
  assert.ok(Math.abs(initial.right.handRoll + initial.left.handRoll) < 1e-12);
  assert.equal(Math.abs(initial.right.handRoll), motion === EXERCISE_MOTIONS.pullup ? Math.PI : 0);
  assert.ok(motion.pose(0).right.flexion < 0.35);
  assert.ok(motion.pose(1.4).right.flexion > 2);
  assert.deepEqual(motion.pose(0), motion.pose(motion.cycle));
  }
});

test("dominadas: el deltoides posterior se resalta desde el inicio del tirón", () => {
  const motion = EXERCISE_MOTIONS.pullup;
  for (const side of ["right", "left"]) {
    const posterior = `Spinal part of ${side} deltoid`;
    assert.match(posterior, motion.primary);
    const tintAt = (time) => motion.muscleTint(posterior, motion.pose(time)[side]);
    assert.ok(tintAt(0.65) > tintAt(0) + 0.5);
    assert.ok(tintAt(1.4) > 0.85);
    assert.equal(tintAt(motion.cycle), tintAt(0));
    for (const part of ["Clavicular", "Acromial"]) {
      const name = `${part} part of ${side} deltoid`;
      assert.doesNotMatch(name, motion.primary);
      assert.equal(motion.muscleTint(name, motion.pose(0.65)[side]), undefined);
    }
  }
});

test("dominadas: tinte ilustrativo distingue agarres sin alterar dorsal ni braquiorradial", () => {
  const pronated = EXERCISE_MOTIONS.pullup, supine = EXERCISE_MOTIONS.chinup;
  for (const time of [0, 0.7, 1.4, 2.5]) {
    const p = pronated.pose(time).right, s = supine.pose(time).right;
    for (const name of ["Long head of right biceps brachii", "Sternocostal part of right pectoralis major"]) {
      assert.match(name, pronated.secondary);
      assert.match(name, supine.secondary);
      assert.ok(supine.muscleTint(name, s) > pronated.muscleTint(name, p));
    }
    const trap = "Ascending part of right trapezius";
    assert.ok(pronated.muscleTint(trap, p) > supine.muscleTint(trap, s));
    for (const name of ["Right latissimus dorsi", "Right brachioradialis"]) {
      assert.equal(pronated.muscleTint(name, p), supine.muscleTint(name, s));
    }
    assert.equal(p.activation, s.activation);
  }
});

test("dominadas: flexión distal conserva muñeca y acerca dedos a la palma", () => {
  assert.deepEqual(pullupFingerOffset(-0.25, 0.85, 0.06), [0, 0, 0]);
  const tip = pullupFingerOffset(-0.25, 0.75, 0.06);
  assert.ok(tip[1] > 0.04 && tip[2] > 0.05);
  assert.deepEqual(tip, pullupFingerOffset(0.25, 0.75, 0.06));
  // Caja envolvente del rostro en el GLB: nariz en Z <= 0.1168 m.
  assert.ok(PULLUP_BAR[2] - 0.014 - 0.1168 >= 0.009);
});

test("remo con barra: ambas manos conservan el agarre durante el ciclo", () => {
  const row = EXERCISE_MOTIONS.row;
  for (let frame = 0; frame <= 120; frame += 1) {
    const pose = row.pose(row.cycle * frame / 120);
    for (const side of ["right", "left"]) {
      const { shoulder, elbow, wrist } = armJoints(side);
      const { upperDir, foreDir, handPitch, shoulderOffset } = pose[side];
      const upperLength = Math.hypot(...elbow.map((v, i) => v - shoulder[i])) / 10000;
      const foreLength = Math.hypot(...wrist.map((v, i) => v - elbow[i])) / 10000;
      const wristPosition = shoulder.map((v, i) => v / 10000 + shoulderOffset[i] + upperDir[i] * upperLength + foreDir[i] * foreLength);
      const c = Math.cos(handPitch), s = Math.sin(handPitch);
      const sign = side === "right" ? -1 : 1;
      assert.ok(Math.abs(wristPosition[0] + sign * 0.006 - sign * 0.26) < 1e-9);
      assert.ok(Math.abs(wristPosition[1] - 0.062 * c - 0.022 * s - pose.bar[1]) < 1e-9);
      assert.ok(Math.abs(wristPosition[2] - 0.062 * s + 0.022 * c - pose.bar[2]) < 1e-9);
    }
  }
});

test("remo con barra: el hombro se retrae y la espalda se acorta con sus anclajes fijos", () => {
  const row = EXERCISE_MOTIONS.row;
  const bottom = row.pose(0);
  const top = row.pose(1.2);
  assert.ok(top.left.shoulderOffset[0] < bottom.left.shoulderOffset[0]);
  assert.ok(top.left.shoulderOffset[2] < bottom.left.shoulderOffset[2]);

  const lowerBack = rowBackOffset("lat", "left", 0.03, 0.98, -0.085, top.backContraction);
  assert.ok(lowerBack.every((value) => value === 0));
  for (const muscle of ["trapezius-upper", "trapezius-middle", "trapezius-lower", "rhomboid"]) {
    assert.equal(rowBackWeights(muscle, [40, 14000]).torso, 1);
    const lateral = muscle === "rhomboid" ? 750 : 1300;
    assert.equal(rowBackWeights(muscle, [lateral, 14190]).scapula, 1);
    assert.equal(rowBackWeights(muscle, [-lateral, 14190]).scapula, 1);
  }
});

test("remo con barra: las uniones de trapecio y deltoides siguen el mismo anclaje", () => {
  const junctions = [
    ["trapezius-upper", "trapezius-middle", [1170, 14290]],
    ["trapezius-middle", "trapezius-lower", [1170, 14190]],
    ["trapezius-middle", "deltoid", [1610, 14150]],
  ];
  for (const [first, second, point] of junctions) {
    assert.equal(rowBackWeights(first, point).scapula, 1);
    assert.equal(rowBackWeights(second, point).scapula, 1);
    for (const muscle of [first, second]) {
      const offset = rowBackOffset(muscle, "left", point[0] / 10000, point[1] / 10000, -0.04, 1);
      assert.ok(offset.every((value) => value === 0));
    }
  }
});

test("remo con barra: los redondos y el infraespinoso se anclan a escápula y húmero", () => {
  for (const [name, muscle, innerX, outerX] of [
    ["Left teres major", "teres-major", 1000, 1720],
    ["Left teres minor", "teres-minor", 1310, 1890],
    ["Left infraspinatus muscle", "infraspinatus", 1000, 1880],
  ]) {
    assert.equal(rowBackMuscle(name), muscle);
    assert.equal(rowBackWeights(muscle, [innerX, 13400]).scapula, 1);
    assert.equal(rowBackWeights(muscle, [outerX, 13900]).upper, 1);
  }
});

test("encogimientos: los hombros suben juntos con codos largos y muñecas neutras", () => {
  const motion = EXERCISE_MOTIONS.shrug;
  const start = motion.pose(0);
  const top = motion.pose(1.3);
  assert.deepEqual(motion.pose(motion.cycle), start);
  assert.deepEqual(motion.pose(1.6), top);
  assert.ok(motion.pose(2.1).shoulderElevation > motion.pose(2.7).shoulderElevation);
  assert.ok(top.right.shoulderOffset[1] > 0.045 && top.right.shoulderOffset[1] < 0.06);
  assert.ok(top.right.activation > start.right.activation);
  for (let frame = 0; frame <= 100; frame++) {
    const pose = motion.pose(frame * motion.cycle / 100);
    assert.deepEqual(pose.translation, start.translation);
    assert.equal(pose.torso, undefined);
    assert.equal(pose.headPitch, undefined);
    assert.equal(pose.legs, undefined);
    assert.equal(pose.right.shoulderOffset[1], pose.left.shoulderOffset[1]);
    assert.ok(Math.abs(pose.right.shoulderOffset[0] + pose.left.shoulderOffset[0]) < 1e-12);
    assert.equal(pose.right.scapulaRotation, -pose.left.scapulaRotation);
    for (const side of ["right", "left"]) {
      const arm = pose[side];
      assert.deepEqual(arm.upperDir, start[side].upperDir);
      assert.deepEqual(arm.foreDir, start[side].foreDir);
      assert.ok(deg(arm.flexion) < 6);
      assert.equal(arm.handPitch, 0);
      assert.equal(arm.handRoll, (side === "right" ? 1 : -1) * Math.PI / 2);
      assert.equal(arm.alignHandWithForearm, true);
      assert.ok(Math.abs(arm.shoulderOffset[2]) < 0.005);
    }
  }
});

test("encogimientos: la cintura escapular sube con los anclajes cervicales fijos", () => {
  assert.equal(shrugShoulderWeights("trapezius-upper", [550, 15400]).torso, 1);
  assert.equal(shrugShoulderWeights("trapezius-upper", [1500, 14100]).scapula, 1);
  assert.equal(shrugShoulderWeights("levator", [400, 15000]).torso, 1);
  assert.equal(shrugShoulderWeights("levator", [1050, 13700]).scapula, 1);
  assert.equal(Math.hypot(...shrugTrapOffset(0.055, 1.54, -0.067)), 0);
  assert.equal(Math.hypot(...shrugTrapOffset(0.15, 1.41, -0.067)), 0);
  assert.ok(shrugTrapOffset(0.065, 1.43, -0.067)[2] < -0.003);
});

test("remo con barra: sube hacia el abdomen y vuelve a la extensión", () => {
  const row = EXERCISE_MOTIONS.row;
  const bottom = row.pose(0);
  const top = row.pose(1.2);
  assert.ok(deg(bottom.right.flexion) < 15);
  assert.ok(deg(top.right.flexion) > 90);
  assert.ok(bottom.bar[2] - top.bar[2] > 0.3);
  assert.deepEqual(row.pose(1.45), top);
  assert.deepEqual(row.pose(row.cycle), bottom);
});

test("búlgara: conserva los apoyos y las longitudes al intercambiar la pierna delantera", () => {
  const motion = EXERCISE_MOTIONS.bulgarian;
  const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));
  for (const [lead, rear] of [["right", "left"], ["left", "right"]]) {
    const top = motion.pose(0, lead);
    const bottom = motion.pose(motion.cycle / 2, lead);
    assert.deepEqual(motion.pose(motion.cycle, lead), top);
    assert.ok(deg(top.legs[lead].kneeFlexion) < 30);
    assert.ok(deg(bottom.legs[lead].kneeFlexion) > 95);
    assert.ok(bottom.legs[rear].knee[1] > 0.06 && bottom.legs[rear].knee[1] < 0.15);
    for (let frame = 0; frame <= 120; frame++) {
      const pose = motion.pose(motion.cycle * frame / 120, lead);
      assert.equal(pose[lead].holdsDumbbell, undefined);
      assert.equal(pose[rear].holdsDumbbell, true);
      assert.deepEqual(pose.legs[lead].ankle, top.legs[lead].ankle);
      assert.equal(pose.legs[lead].footPitch, undefined);
      assert.ok(pose.legs[lead].effort > pose.legs[rear].effort);
      for (const side of [lead, rear]) {
        const rest = legJoints(side);
        const leg = pose.legs[side];
        assert.ok(Math.abs(distance(leg.hip, leg.knee) - RAW_TO_METERS * distance(rest.hip, rest.knee)) < 1e-9);
        assert.ok(Math.abs(distance(leg.knee, leg.ankle) - RAW_TO_METERS * distance(rest.knee, rest.ankle)) < 1e-9);
      }
      const { ankle, footPitch } = pose.legs[rear];
      const [y, z] = BULGARIAN_INSTEP;
      assert.ok(Math.abs(ankle[1] + y * Math.cos(footPitch) - z * Math.sin(footPitch) - BULGARIAN_SUPPORT.height) < 1e-9);
      assert.ok(Math.abs(ankle[2] + y * Math.sin(footPitch) + z * Math.cos(footPitch) - BULGARIAN_SUPPORT.instepZ) < 1e-9);
    }
  }
});

test("búlgara: distingue el esfuerzo anterior y el agarre de la mancuerna", () => {
  const motion = EXERCISE_MOTIONS.bulgarian;
  const { left, right, legs } = motion.pose(2.1);
  const tint = (name, side) => motion.muscleTint(name, side === "right" ? right : left, undefined, legs[side]);
  assert.match("Right gluteus maximus", motion.primary);
  assert.match("Right vastus lateralis", motion.primary);
  assert.ok(tint("Right gluteus medius", "right") > tint("Left gluteus medius", "left"));
  assert.ok(tint("Long head of right biceps femoris", "right") > tint("Short head of right biceps femoris", "right"));
  assert.ok(tint("Left flexor digitorum profundus", "left") > 0);
  assert.equal(tint("Right flexor digitorum profundus", "right"), null);
});

test("sentadilla: ambas plantas conservan su posición y los segmentos su longitud", () => {
  const squat = EXERCISE_MOTIONS.squat;
  const start = squat.pose(0);
  const bottom = squat.pose(squat.cycle / 2);
  const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));
  for (let frame = 0; frame <= 120; frame += 1) {
    const pose = squat.pose(squat.cycle * frame / 120);
    for (const side of ["right", "left"]) {
      const { hip, knee, ankle, footYaw } = pose.legs[side];
      const rest = legJoints(side);
      assert.deepEqual(ankle, start.legs[side].ankle);
      assert.equal(footYaw, start.legs[side].footYaw);
      assert.ok(Math.abs(distance(hip, knee) - distance(rest.hip, rest.knee) / 10000) < 1e-9);
      assert.ok(Math.abs(distance(knee, ankle) - distance(rest.knee, rest.ankle) / 10000) < 1e-9);
    }
    const { hip, lean } = pose.torso;
    const barZ = hip[2] + (pose.bar[1] - 0.885) * Math.sin(lean) + (pose.bar[2] - 0.005) * Math.cos(lean);
    assert.ok(barZ >= 0.015 - 1e-9 && barZ <= 0.037 + 1e-9);
  }
  assert.ok(deg(start.legs.left.kneeFlexion) < 15);
  assert.ok(deg(bottom.legs.left.kneeFlexion) > 115);
  assert.ok(bottom.legs.left.hip[1] < bottom.legs.left.knee[1]);
  assert.deepEqual(squat.pose(squat.cycle), start);
});

test("hip thrust: la espalda alta pivota sobre la banca y ambas plantas quedan en el suelo", () => {
  const motion = EXERCISE_MOTIONS.hipthrust;
  const bottom = motion.pose(0);
  const top = motion.pose(1.5);
  const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));
  const worldBar = ({ torso: { hip, lean }, bar: [x, y, z] }) => [
    x, hip[1] + (y - 0.885) * Math.cos(lean) - (z - 0.005) * Math.sin(lean),
    hip[2] + (y - 0.885) * Math.sin(lean) + (z - 0.005) * Math.cos(lean),
  ];
  let previousBar = worldBar(bottom);
  for (let frame = 0; frame <= 120; frame++) {
    const pose = motion.pose(motion.cycle * frame / 120);
    const { hip, lean } = pose.torso;
    const [, y, z] = HIP_THRUST_BACK_CONTACT;
    const support = [0, hip[1] + (y - 0.885) * Math.cos(lean) - (z - 0.005) * Math.sin(lean),
      hip[2] + (y - 0.885) * Math.sin(lean) + (z - 0.005) * Math.cos(lean)];
    assert.ok(distance(support, HIP_THRUST_BENCH_EDGE) < 1e-9);
    for (const side of ["right", "left"]) {
      const leg = pose.legs[side];
      const rest = legJoints(side);
      assert.deepEqual(leg.ankle, bottom.legs[side].ankle);
      assert.equal(leg.footYaw, bottom.legs[side].footYaw);
      assert.ok(Math.abs(leg.ankle[1] - rest.ankle[1] * RAW_TO_METERS + 0.0041) < 1e-9);
      assert.ok(Math.abs(distance(leg.hip, leg.knee) - distance(rest.hip, rest.knee) * RAW_TO_METERS) < 1e-9);
      assert.ok(Math.abs(distance(leg.knee, leg.ankle) - distance(rest.knee, rest.ankle) * RAW_TO_METERS) < 1e-9);
    }
    const bar = worldBar(pose);
    assert.ok(distance(bar, previousBar) < 0.014);
    previousBar = bar;
  }
  assert.ok(bottom.legs.right.knee[1] - bottom.torso.hip[1] > 0.21);
  assert.ok(Math.abs(top.legs.right.knee[1] - top.torso.hip[1]) < 0.025);
  assert.ok(Math.abs(top.legs.right.knee[2] - top.legs.right.ankle[2]) < 0.05);
  assert.equal(top.torso.lean, -Math.PI / 2);
  assert.ok(worldBar(top)[1] - worldBar(bottom)[1] > 0.20);
  assert.deepEqual(motion.pose(motion.cycle), bottom);
});

test("hip thrust: almohadilla en el pliegue, agarre continuo y énfasis en glúteo mayor", () => {
  const motion = EXERCISE_MOTIONS.hipthrust;
  for (const [time, surfaceY, surfaceZ] of [[0, 0.9413, 0.1076], [1.5, 0.9134, 0.0965]]) {
    const { bar: [, y, z] } = motion.pose(time);
    // Vértices de contacto del oblicuo externo, en el espacio de reposo del GLB.
    assert.ok(Math.abs(Math.hypot(y - surfaceY, z - surfaceZ) - HIP_THRUST_PAD_RADIUS) < 0.004);
  }
  for (let frame = 0; frame <= 120; frame++) {
    const pose = motion.pose(motion.cycle * frame / 120);
    for (const side of ["right", "left"]) {
      const { upperDir, foreDir, handPitch, handRoll } = pose[side];
      const { shoulder, elbow, wrist } = armJoints(side);
      const upperLength = Math.hypot(...elbow.map((v, i) => v - shoulder[i])) * RAW_TO_METERS;
      const foreLength = Math.hypot(...wrist.map((v, i) => v - elbow[i])) * RAW_TO_METERS;
      const wristPosition = shoulder.map((v, i) => v * RAW_TO_METERS + upperDir[i] * upperLength + foreDir[i] * foreLength);
      const sign = side === "right" ? -1 : 1;
      const x = sign * 0.006 * Math.cos(handRoll) + 0.022 * Math.sin(handRoll);
      const z = -sign * 0.006 * Math.sin(handRoll) + 0.022 * Math.cos(handRoll);
      const palmY = wristPosition[1] - 0.062 * Math.cos(handPitch) - z * Math.sin(handPitch);
      const palmZ = wristPosition[2] - 0.062 * Math.sin(handPitch) + z * Math.cos(handPitch);
      assert.ok(Math.hypot(wristPosition[0] + x - sign * HIP_THRUST_GRIP_WIDTH / 2,
        palmY - pose.bar[1], palmZ - pose.bar[2]) < 1e-8, `${side}, fase ${frame}`);
      assert.ok(Math.cos(handPitch) * Math.cos(handRoll) < -0.9);
    }
  }
  assert.match("Right gluteus maximus", motion.primary);
  assert.doesNotMatch("Right gluteus medius", motion.primary);
  assert.match("Right semimembranosus", motion.secondary);
  assert.ok(motion.pose(1.5).legEffort > motion.pose(0).legEffort);
  assert.ok(motion.pose(1.5).headPitch > motion.pose(0).headPitch);
  assert.deepEqual(headWeights([0, 13500]), { torso: 1, head: 0 });
  assert.deepEqual(headWeights([200, 14400]), { torso: 0.5, head: 0.5 });
  assert.deepEqual(headWeights([200, 15400]), { torso: 0, head: 1 });
});

test("sentadilla: separa inserciones del cuádriceps, aductor mayor y pantorrilla", () => {
  const joints = legJoints("left");
  assert.equal(squatLegWeights([1000, 6450, 450], joints, "Left vastus lateralis").thigh, 1);
  assert.equal(squatLegWeights([850, 4180, 500], joints, "Left vastus lateralis").patella, 1);
  assert.equal(squatLegWeights([900, 9450, 500], joints, "Left rectus femoris").torso, 1);
  assert.equal(squatLegWeights([180, 4800, 0], joints, "Left adductor magnus").thigh, 1);
  assert.equal(squatLegWeights([300, 8550, 0], joints, "Left adductor magnus").torso, 1);
  assert.equal(squatLegWeights([900, 5020, -250], joints, "Left gastrocnemius").thigh, 1);
  assert.equal(squatLegWeights([900, 4000, -250], joints, "Left soleus").shin, 1);
});

test("sentadilla: las puntas de las cuatro porciones convergen en la huella patelar", () => {
  const left = legJoints("left");
  const right = legJoints("right");
  // Vértices distales del recto femoral, vasto lateral, medial e intermedio.
  for (const [x, y, z] of [[0.084, 0.392, 0.025], [0.086, 0.395, 0.027], [0.087, 0.418, 0.031], [0.086, 0.421, 0.032]]) {
    const [dx, dy, dz] = squatQuadAttachmentOffset(left, x, y, z);
    assert.ok(Math.abs(x + dx - 0.075) < 0.006);
    assert.ok(y + dy >= 0.455 && y + dy < 0.465);
    assert.ok(z + dz > 0.040 && z + dz < 0.044);
    assert.deepEqual(squatQuadAttachmentOffset(right, -x, y, z), [-dx, dy, dz]);
  }
  assert.ok(squatQuadAttachmentOffset(left, 0.12, 0.63, 0.06).every((value) => value === 0));
});
