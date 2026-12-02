// Original SVG poses, using the same figure and equipment as the pull family.
import {
  C, path, line, rect, ellipse, ground, segment, arm, leg, head, torso,
  dumbbell, barbell, tower, seat, arrow, profileTorso, profileHead,
  endOnWeight, cableHandle, grip, faceHead,
} from "./exercise-drawing.js";

function flatBench() {
  return line("M56 124L46 160M145 124L160 160M33 162H173", C.metal, 5)
    + rect(42, 117, 112, 9, C.pad, 4)
    + line("M47 119H148", "#708b95", 1.5);
}

function restingHead(x, y, angle = -90) {
  return `<g transform="rotate(${angle} ${x} ${y})">${head(x, y)}</g>`;
}

function benchPress(kind = "barbell") {
  if (kind === "smith") return smithPress();
  const db = kind === "dumbbell";
  const farHand = db ? [86, 54] : [93, 60];
  const nearHand = db ? [111, 66] : [103, 64];
  return (db ? "" : line("M40 158V66H51M29 160H53", C.metal, 4))
    + flatBench()
    + leg([137, 106], [165, 126], [163, 156], true)
    + arm([79, 103], [96, 87], farHand, true)
    + (db ? endOnWeight(...farHand, true) + grip(...farHand) : "")
    + leg([142, 109], [180, 129], [180, 156])
    + profileTorso([78, 106], [137, 106]) + restingHead(60, 103)
    + arm([82, 107], [110, 94], nearHand)
    + endOnWeight(...nearHand, db) + grip(...nearHand)
    + arrow("M137 85V49", [137, 48], 180);
}

// Perfil: la barra atraviesa la imagen en profundidad y se ve por su extremo.
function smithPress() {
  return line("M115 24V160M121 24V160M96 162H139", C.metal, 4)
    + line("M115 24L121 24M115 160L121 160", C.dark, 3)
    + rect(111, 59, 12, 18, C.dark, 2)
    + flatBench()
    + leg([137, 106], [165, 126], [163, 156], true)
    + arm([79, 103], [96, 87], [100, 65], true)
    + leg([142, 109], [180, 129], [180, 156])
    + profileTorso([78, 106], [137, 106]) + restingHead(60, 103)
    + arm([82, 107], [108, 93], [104, 70])
    + line("M99 65L116 69", "#b5c3c8", 4)
    + ellipse(115, 69, 9, 10, C.shoe)
    + ellipse(116, 69, 6.5, 8, C.plate)
    + ellipse(116, 69, 2, 2, "#b7c9ce")
    + grip(100, 65) + grip(104, 70)
    + arrow("M139 86V49", [139, 48], 180);
}

function inclinePress(db = true) {
  const farHand = db ? [104, 39] : [114, 43];
  const nearHand = db ? [130, 51] : [123, 49];
  return line("M78 100L57 159M128 133L151 159M46 162H169", C.metal, 5)
    + path("M65 79Q62 74 68 71L77 69 135 119 126 131Z", C.pad)
    + rect(125, 121, 34, 8, C.pad, 3)
    + leg([129, 115], [165, 125], [166, 156], true)
    + arm([87, 78], [111, 74], farHand, true)
    + (db ? endOnWeight(...farHand, true) + grip(...farHand) : "")
    + leg([133, 118], [178, 131], [179, 156])
    + profileTorso([85, 77], [129, 115]) + restingHead(72, 61, -48)
    + arm([88, 82], [126, 85], nearHand)
    + endOnWeight(...nearHand, db) + grip(...nearHand)
    + arrow("M152 81L143 42", [143, 41], 165);
}

function declinePress() {
  return line("M59 137L48 161M142 111L158 161M35 163H188", C.metal, 5)
    + path("M49 133L148 99 152 108 52 142Z", C.pad)
    + line("M160 94L186 112V142", C.metal, 4)
    + leg([137, 98], [166, 91], [177, 119], true)
    + arm([78, 114], [98, 98], [91, 72], true)
    + leg([141, 100], [174, 96], [185, 124])
    + profileTorso([78, 118], [137, 98]) + restingHead(59, 121, -108)
    + arm([83, 119], [110, 103], [103, 75])
    + endOnWeight(103, 75) + grip(103, 75)
    + line("M176 127L191 123", C.pad, 9)
    + arrow("M136 98V62", [136, 61], 180);
}

function closeGripPress() {
  // A shallow three-quarter view exposes both hands and the narrow grip.
  return line("M72 122L56 159M157 143L170 159M44 162H189", C.metal, 5)
    + path("M58 110L66 103 165 131 158 141Z", C.pad)
    + leg([143, 117], [176, 130], [173, 155], true)
    + arm([96, 102], [110, 94], [98, 68], true)
    + leg([147, 124], [190, 139], [188, 157])
    + profileTorso([93, 108], [144, 120]) + restingHead(75, 103, -77)
    + arm([94, 112], [118, 103], [111, 74])
    + line("M62 52L144 89", C.metal, 3)
    + ellipse(67, 54, 6, 11, C.shoe) + ellipse(72, 56, 6, 12, C.plate)
    + ellipse(135, 85, 6, 12, C.plate) + ellipse(140, 87, 6, 11, C.shoe)
    + grip(98, 68) + grip(111, 74)
    + arrow("M162 99V64", [162, 63], 180);
}

// Press de pecho en máquina de discos: respaldo reclinado, palanca que baja
// desde un pivote trasero con el disco cargado y manijas frente al pecho.
function machinePress(incline = false) {
  if (incline) return inclineMachinePress();
  const shoulder = [88, 82], hip = [102, 122];
  const hand = [134, 86], farHand = [129, 82];
  const pivot = [66, 30];
  const lever = ([x, y], dx, color, width) =>
    line(`M${pivot[0] + dx} ${pivot[1] - dx * .8}L${x - 8} ${y - 46}L${x + 2} ${y + 2}`, color, width);
  const plate = (x, y, far) => ellipse(x, y, 17, 17, far ? C.plate : C.shoe)
    + ellipse(x, y, 13, 13, far ? "#6f8892" : C.plate)
    + ellipse(x, y, 4.5, 4.5, far ? C.metal : C.dark) + ellipse(x, y, 2, 2, "#c5d4da")
    + (far ? "" : line(`M${x - 8} ${y - 8}q-3 4-3 9`, C.metal, 1.3));
  return line("M40 162H160M58 160L62 22M50 24H112", C.metal, 5)
    + line("M48 70H60M48 102H60", C.metal, 3)
    // Palanca lejana con su disco, desplazada y en tonos claros.
    + lever(farHand, -2, "#a5b8be", 5) + plate(farHand[0] - 9, farHand[1] - 46, true)
    + path("M60 60Q59 53 66 52L71 52Q77 53 78 59L92 118L76 121Z", C.pad)
    + line("M68 59L82 115", "#708b95", 1.5)
    + seat(82, 122, 46)
    + leg([hip[0] + 2, hip[1] - 1], [137, 123], [133, 156], true)
    + arm([shoulder[0] - 2, shoulder[1] + 2], [108, 103], farHand, true) + grip(...farHand)
    + leg([hip[0] + 5, hip[1] + 2], [143, 127], [141, 157])
    + profileTorso(shoulder, hip) + faceHead(shoulder, 84, 58, -12)
    + lever(hand, 0, C.metal, 6) + ellipse(...pivot, 6, 6, C.dark) + ellipse(...pivot, 2, 2, "#c5d4da")
    + plate(hand[0] - 7, hand[1] - 44, false)
    + line(`M${hand[0] - 6} ${hand[1] - 3}L${hand[0] + 7} ${hand[1] + 3}`, C.dark, 5)
    + arm([shoulder[0] + 3, shoulder[1] + 5], [112, 106], hand) + grip(...hand)
    + arrow("M152 88L184 80", [185, 80], -104);
}

// La palanca pivota desde abajo; el respaldo acompaña la inclinación del tronco.
function inclineMachinePress() {
  // Vista frontal de una máquina de palancas independientes cargada con discos.
  return line("M52 40L48 157M188 40L192 157M35 161H205", C.metal, 5)
    + line("M52 40L67 91L85 91M188 40L173 91L155 91", C.metal, 6)
    + ellipse(52, 40, 6, 6, C.dark) + ellipse(188, 40, 6, 6, C.dark)
    + ellipse(60, 65, 8, 11, C.plate) + ellipse(180, 65, 8, 11, C.plate)
    + ellipse(60, 65, 2.5, 3, "#b7c9ce") + ellipse(180, 65, 2.5, 3, "#b7c9ce")
    + rect(102, 70, 36, 56, C.pad, 5) + seat(98, 126, 44)
    + leg([109, 121], [91, 139], [87, 157], true, -1)
    + leg([131, 121], [149, 139], [153, 157])
    + torso(120, 76) + head(120, 60)
    + arm([105, 84], [82, 105], [85, 91], true)
    + arm([135, 84], [158, 105], [155, 91])
    + line("M77 91H91M149 91H163", C.dark, 5)
    + grip(85, 91) + grip(155, 91)
    + arrow("M73 79V59", [73, 58], 180)
    + arrow("M167 79V59", [167, 58], 180);
}

function pushup(incline = false) {
  const s = incline ? [81, 86] : [79, 119];
  const h = incline ? [133, 112] : [137, 131];
  const palm = incline ? [68, 115] : [66, 158];
  return (incline ? line("M37 124L30 160M86 124L98 160", C.metal, 5)
    + rect(28, 115, 71, 10, C.pad, 4) : "")
    + leg([h[0] + 2, h[1] - 3], [165, 134], [192, 155], true)
    + arm([s[0] + 5, s[1] - 3], [98, incline ? 106 : 143], [palm[0] + 10, palm[1] - 3], true)
    + leg(h, [163, 140], [190, 157])
    + profileTorso(s, h) + restingHead(s[0] - 17, s[1] - 7, 25)
    + arm(s, [92, incline ? 110 : 147], palm)
    + line(`M${palm[0] - 7} ${palm[1] + 2}h15`, C.skin, 4)
    + arrow(incline ? "M112 79L106 59" : "M110 113V92", incline ? [106, 58] : [110, 91], 180);
}

function fly() {
  // El banco comparte la perspectiva del press; el arco distingue la apertura.
  return flatBench()
    + leg([137, 106], [165, 126], [163, 156], true)
    + arm([79, 103], [84, 76], [86, 54], true)
    + endOnWeight(86, 54, true) + grip(86, 54)
    + leg([142, 109], [180, 129], [180, 156])
    + profileTorso([78, 106], [137, 106]) + restingHead(60, 103)
    + arm([82, 107], [101, 85], [111, 66])
    + endOnWeight(111, 66, true) + grip(111, 66)
    + arrow("M48 72Q53 50 69 45", [70, 45], -100)
    + arrow("M148 86Q149 65 132 54", [131, 53], 135);
}

// Pec deck de perfil: brazos casi extendidos que cierran las palancas
// colgadas de un pivote superior delante del pecho.
function pecDeck() {
  const shoulder = [97, 80];
  const hip = [101, 122];
  const hand = [147, 84];
  const farHand = [142, 80];
  const pivot = [108, 31];
  const lever = ([x, y], color, width) =>
    line(`M${pivot[0]} ${pivot[1]}Q${x + 8} ${pivot[1] - 2} ${x + 6} ${y - 14}L${x} ${y - 10}`, color, width);
  const handle = ([x, y], color) => line(`M${x} ${y - 10}V${y + 9}`, color, 4.5);
  return tower(14, 31)
    // Bastidor: viga superior desde la torre, poste del respaldo y base.
    + line(`M27 31H${pivot[0]}M72 31V160M40 162H150`, C.metal, 5)
    + line("M27 31H72", C.dark, 1.5)
    // Palanca y manija del lado lejano, más claras para dar profundidad.
    + lever(farHand, "#a5b8be", 5) + handle(farHand, C.plate)
    + path("M74 60Q75 54 81 54H86Q91 54 91 60L95 120H79Z", C.pad)
    + line("M82 60L86 117", "#708b95", 1.5)
    + line("M84 92H72", C.metal, 4)
    + seat(80, 122, 46)
    + leg([hip[0] + 2, hip[1] - 1], [137, 123], [136, 156], true)
    + arm([shoulder[0] - 2, shoulder[1] + 2], [118, 95], farHand, true) + grip(...farHand)
    + leg([hip[0] + 5, hip[1] + 2], [143, 127], [143, 157])
    + profileTorso(shoulder, hip) + faceHead(shoulder, shoulder[0] + 2, shoulder[1] - 24)
    + lever(hand, C.metal, 6) + ellipse(...pivot, 6, 6, C.dark) + ellipse(...pivot, 2, 2, "#c5d4da")
    + handle(hand, C.dark)
    + arm([shoulder[0] + 3, shoulder[1] + 5], [122, 100], hand) + grip(...hand)
    + arrow("M160 82Q176 78 189 86", [190, 87], -63);
}

function cableFly() {
  return tower(18, 45) + tower(195, 45)
    + line("M31 45L95 100M208 45L145 100", C.dark, 1.5)
    + leg([112, 119], [96, 140], [83, 158], true, -1)
    + leg([128, 119], [146, 137], [157, 158])
    + torso(120, 75) + head(120, 59)
    + arm([105, 82], [76, 91], [95, 100], true)
    + arm([135, 82], [164, 91], [145, 100])
    + line("M89 95L96 104L101 98ZM139 98L144 104L151 95Z", C.dark, 2.5)
    + grip(95, 100) + grip(145, 100)
    + arrow("M80 117Q93 127 105 116", [106, 115], -130)
    + arrow("M160 117Q147 127 135 116", [134, 115], 130);
}

function dips() {
  return line("M63 85H174M68 85V158M166 85V158", "#a6b7bc", 4)
    + leg([104, 111], [117, 131], [94, 141], true, -1)
    + arm([110, 67], [91, 73], [98, 85], true)
    + leg([108, 113], [122, 135], [99, 146], false, -1)
    + profileTorso([115, 69], [106, 111]) + profileHead([115, 69], 126, 52)
    + line("M57 91H180M63 91V160M173 91V160M51 162H75M161 162H185", C.metal, 5)
    + line("M88 91H119", C.dark, 5)
    + arm([115, 75], [95, 80], [103, 91]) + grip(103, 91)
    + arrow("M194 119V84", [194, 83], 180);
}

function overheadPress(kind = "barbell") {
  const db = kind === "dumbbell", machine = kind === "machine";
  const hands = db ? [[81, 45], [159, 45]] : machine ? [[80, 44], [160, 44]] : [[86, 34], [154, 34]];
  return (machine ? tower(186, 28)
    + line("M199 28H166L160 44M166 28H74L80 44", C.metal, 5)
    + rect(103, 76, 34, 56, C.pad, 5) : "")
    + (db || machine ? seat(96, 128, 48) : "")
    + (db || machine ? leg([112, 125], [93, 143], [88, 158], true, -1)
      + leg([128, 125], [147, 143], [152, 158])
      : leg([112, 116], [103, 138], [98, 158], true, -1)
        + leg([128, 116], [137, 138], [142, 158]))
    + torso(120, db || machine ? 81 : 73) + head(120, db || machine ? 65 : 57)
    + arm([105, db || machine ? 88 : 80], [79, 76], hands[0], true)
    + arm([135, db || machine ? 88 : 80], [161, 76], hands[1])
    + (db ? dumbbell(...hands[0]) + dumbbell(...hands[1])
      : machine ? line("M73 44H87M153 44H167", C.dark, 4) : barbell(120, 34))
    + grip(...hands[0]) + grip(...hands[1])
    + arrow("M57 72V36", [57, 35], 180);
}

function lateral(cable = false) {
  if (cable) return tower(21, 146)
    + line("M34 146L181 83", C.dark, 1.5)
    + leg([116, 120], [107, 140], [102, 158], true, -1)
    + leg([131, 120], [140, 140], [145, 158])
    + torso(124, 77) + head(124, 61)
    + arm([109, 85], [85, 104], [50, 105], true) + grip(50, 105)
    + arm([139, 85], [160, 88], [181, 83])
    + line("M175 79L182 88L187 80Z", C.dark, 2.5) + grip(181, 83)
    + arrow("M185 121Q207 108 199 88", [198, 87], 150);
  return leg([112, 120], [103, 140], [98, 158], true, -1)
    + leg([128, 120], [137, 140], [142, 158])
    + torso(120, 77) + head(120, 61)
    + arm([105, 85], [79, 84], [54, 91], true)
    + arm([135, 85], [161, 84], [186, 91])
    + dumbbell(54, 91, 75) + dumbbell(186, 91, -75)
    + grip(54, 91) + grip(186, 91)
    + arrow("M49 127Q31 110 40 90", [41, 89], -150)
    + arrow("M191 127Q209 110 200 90", [199, 89], 150);
}

function tricepsPushdown() {
  return tower(185, 26) + line("M198 26H149L146 120", C.dark, 1.5)
    + line("M185 20H149", C.metal, 5)
    + leg([106, 119], [95, 139], [88, 158], true)
    + arm([112, 80], [124, 101], [141, 118], true)
    + leg([111, 122], [122, 141], [126, 158])
    + profileTorso([116, 77], [108, 117]) + profileHead([116, 77],123, 61)
    + arm([119, 83], [129, 103], [151, 123])
    + cableHandle(146, 120) + grip(141, 118) + grip(151, 123)
    + arrow("M161 88Q174 106 163 124", [162, 125], 30);
}

function overheadExtension() {
  return leg([112, 118], [103, 139], [98, 158], true, -1)
    + leg([128, 118], [137, 139], [142, 158])
    + arm([105, 81], [101, 36], [118, 49], true)
    + dumbbell(120, 44, 90) + torso(120, 75) + head(120, 60)
    + arm([135, 81], [139, 36], [123, 49]) + grip(123, 49)
    + arrow("M163 53Q173 32 151 21", [150, 21], 110);
}

function lyingExtension() {
  return flatBench()
    + leg([137, 106], [165, 126], [163, 156], true)
    + arm([78, 102], [80, 65], [56, 60], true)
    + leg([142, 109], [180, 129], [180, 156])
    + profileTorso([78, 106], [137, 106]) + restingHead(60, 103)
    + arm([82, 107], [87, 67], [60, 63])
    + endOnWeight(60, 63) + grip(60, 63)
    + arrow("M43 45Q62 24 87 40", [88, 41], -50);
}

const illustrations = {
  bench: () => benchPress(), "dumbbell-press": () => benchPress("dumbbell"),
  "smith-press": () => benchPress("smith"), "decline-press": declinePress,
  "close-grip-press": closeGripPress, "machine-press": () => machinePress(),
  incline: () => inclinePress(), "incline-barbell": () => inclinePress(false),
  "incline-machine": () => machinePress(true),
  pushup: () => pushup(), "incline-pushup": () => pushup(true),
  fly, "pec-deck": pecDeck, "cable-fly": cableFly, dips,
  ohp: () => overheadPress(), "dumbbell-ohp": () => overheadPress("dumbbell"),
  "machine-ohp": () => overheadPress("machine"),
  lateral: () => lateral(), "cable-lateral": () => lateral(true),
  triceps: tricepsPushdown, overhead: overheadExtension, skullcrusher: lyingExtension,
};

export function pushIllustration(id) {
  // Only catalog IDs select detailed equipment; unknown records use local poses.
  const draw = Object.hasOwn(illustrations, id) && illustrations[id];
  return draw ? ground() + draw() : "";
}
