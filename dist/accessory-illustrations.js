import {
  C, path, line, rect, ellipse, ground, arm, leg, head, torso, arrow, seat,
  profileTorso, segment, grip, dumbbell, tower,
} from "./exercise-drawing.js";

const mat = () => rect(19, 153, 204, 6, "#a8c1c5", 3);
const turn = (x, y, angle, drawing) =>
  `<g transform="translate(${x} ${y}) rotate(${angle})">${drawing}</g>`;

// Orient the face with the trunk for supine, seated and prone poses.
function upperBody(shoulder, hip, face, tilt = 0) {
  return profileTorso(shoulder, hip)
    + segment(shoulder, face, 4.4, 3.8, C.shade)
    + turn(...face, tilt, head(0, 0));
}

function reverseCrunch() {
  return mat() + leg([116,119], [91,87], [131,73], true)
    + upperBody([69,142], [120,120], [49,142], -76)
    + leg([121,118], [101,88], [144,80])
    + arm([68,139], [94,148], [123,149])
    + arrow("M156 139Q153 118 141 109", [140,108], 128);
}

function bicycleCrunch() {
  return mat() + leg([124,141], [163,129], [199,117], true)
    + arm([83,111], [66,87], [64,99], true)
    + upperBody([83,113], [123,142], [68,98], -29)
    + leg([124,140], [114,99], [152,103])
    + arm([84,111], [104,99], [74,96])
    + arrow("M160 80Q143 72 127 85", [126,86], 52);
}

function sitUp() {
  return mat() + leg([109,143], [141,112], [162,148], true)
    + upperBody([89,92], [111,142], [83,72], -12)
    + leg([114,143], [149,112], [172,148])
    + arm([88,93], [108,107], [99,87])
    + arrow("M49 108Q49 85 63 75", [64,74], -136);
}

function deadBug() {
  return mat() + leg([119,143], [155,124], [194,109], true)
    + arm([75,142], [77,113], [79,85], true)
    + upperBody([73,142], [120,144], [53,139], -75)
    + leg([122,142], [122,106], [158,106])
    + arm([73,142], [48,130], [26,116])
    + arrow("M162 87Q180 86 190 96", [191,97], -45);
}

function neckFlexion() {
  return seat(78,111,125) + leg([135,101], [169,102], [201,105], true)
    + upperBody([83,100], [133,101], [64,83], -38)
    + leg([138,102], [172,101], [205,103])
    + arm([85,99], [108,106], [133,104])
    + arrow("M37 106Q30 89 42 74", [43,73], -145);
}

function machineCrunch() {
  return tower(168,62) + seat(97,123,44)
    + line("M136 116L144 74",C.pad,9)
    + leg([119,115], [86,118], [80,149], true,-1)
    + profileTorso([101,79],[121,116])
    + segment([101,79],[90,66],4,3.5,C.shade)
    + turn(87,62,-48,head(0,0,-1))
    + leg([118,116],[82,119],[76,154],false,-1)
    + line("M181 62L136 60L97 87",C.metal,5)
    + ellipse(136,60,6,6,C.dark) + line("M94 83L102 92",C.pad,9)
    + arm([104,81],[110,99],[97,86]) + grip(97,86)
    + arrow("M69 70Q57 83 63 98",[64,99],-25);
}

function backExtension() {
  return line("M46 158H148M60 155L106 103M137 157L110 103",C.metal,5)
    + leg([107,100],[84,123],[59,146],true,-1)
    + leg([112,101],[88,125],[64,148],false,-1)
    + line("M99 110L113 97",C.pad,11)
    + line("M53 144L67 151",C.pad,8)
    + upperBody([148,75],[110,100],[163,66],38)
    + arm([148,76],[141,95],[150,83])
    + arrow("M181 110Q191 94 185 76",[184,75],155);
}

function tibialisRaise() {
  return rect(69,25,7,138,"#c0cfd4") + line("M69 27V162",C.metal,2)
    + upperBody([85,63],[93,102],[82,47],-3)
    + arm([85,66],[91,85],[96,97])
    + segment([93,101],[108,129],9,5,C.skin)
    + segment([92,99],[101,117],10,7,C.shorts)
    + segment([108,129],[124,156],5.5,3.5,C.skin)
    + turn(124,157,-29,path("M-4-5Q1-2 5-5L17-2Q22 0 19 5H-4Z",C.shoe))
    + arrow("M157 156Q159 144 150 138",[149,137],134);
}

function scapularPushup() {
  return leg([112,112],[84,133],[56,151],true,-1)
    + arm([161,99],[160,127],[158,155],true)
    + upperBody([155,94],[111,112],[173,88],65)
    + leg([112,112],[83,130],[54,151],false,-1)
    + line("M52 152L46 160H56",C.shoe,5)
    + arm([154,97],[153,127],[151,157])
    + line("M150 159H160",C.skin,4)
    + arrow("M133 86Q132 74 136 64",[136,63],-163);
}

// Three-quarter view keeps the lateral cable and the forward press distinct.
function standingBase(x) {
  return leg([x-6,100],[x-15,127],[x-19,156],true)
    + leg([x+7,101],[x+17,129],[x+24,156])
    + torso(x,59) + head(x+2,46);
}
function cableGrip(x,y) {
  return line(`M${x-9} ${y-4}l9 4 -9 4Z`,C.dark,2.5) + grip(x,y);
}
function externalRotation() {
  return tower(27,89) + standingBase(126)
    + line("M40 89L149 90",C.dark,1.7)
    + arm([113,68],[111,90],[116,107],true)
    + arm([140,67],[140,93],[159,94]) + cableGrip(159,94)
    + arrow("M153 109Q169 111 177 99",[178,98],-142);
}
function woodchop() {
  return tower(29,36) + standingBase(131)
    + line("M42 36L146 105",C.dark,1.7)
    + arm([118,67],[136,86],[155,104],true)
    + arm([143,69],[152,90],[158,109]) + cableGrip(155,107)
    + arrow("M167 72Q180 84 178 101",[178,102],10);
}
function pallofPress() {
  return tower(26,78) + standingBase(123)
    + line("M39 78L151 72",C.dark,1.7)
    + arm([114,67],[136,72],[161,72],true)
    + arm([135,69],[148,75],[163,73]) + cableGrip(162,73)
    + arrow("M146 54L169 54",[170,54],-90);
}

function wristExtension() {
  return seat(55,120,83)
    + segment([29,124],[102,103],12,5,C.skin)
    + line("M31 129L98 107",C.shade,2)
    + segment([101,103],[144,102],6,3.8,C.skin)
    + segment([144,102],[158,87],4,3,C.skin)
    + dumbbell(161,86,-18) + grip(160,87)
    + arrow("M185 110Q191 92 181 80",[180,79],143);
}

// Close-ups make finger motion and resistance visible at picker size.
function fingerFlexion() {
  return path("M42 152L76 109Q76 84 95 69Q106 61 119 67L134 81L130 108Q119 129 91 134L74 161Z",C.skin)
    + line("M96 62L99 103M127 60L115 103",C.metal,5)
    + line("M98 104L102 122M115 103L110 122",C.dark,8)
    + ellipse(112,57,14,13,C.metal) + ellipse(112,57,8,7,"#f2f6f6")
    + line("M100 60Q109 41 125 55",C.dark,2)
    + [0,1,2,3].map(i=>line(`M${129-i*2} ${77+i*9}q9 1 5 6l-14 1`,C.shade,8)
      + line(`M${129-i*2} ${76+i*9}q8 1 4 5l-13 1`,C.light,6)).join("")
    + line("M89 94Q88 76 97 72L109 80",C.skin,11)
    + arrow("M163 84Q155 80 146 82",[144,82],75);
}
function fingerExtension() {
  return path("M94 159L100 123Q88 112 88 93L117 78L148 87Q151 109 132 127L128 159Z",C.skin)
    + [[95,101,66,80],[105,91,87,52],[117,88,112,42],[129,90,138,48],[140,96,161,65]].map(
      ([x,y,tx,ty])=>line(`M${x} ${y}L${tx} ${ty}`,C.skin,10)).join("")
    + path("M65 80L86 52L112 42L138 48L162 66L159 71L137 54L112 48L89 58L69 86Z","#55848a")
    + line("M68 84Q113 98 159 70","#315e68",3)
    + arrow("M152 43L167 37",[168,37],-110)
    + arrow("M74 62L60 54",[59,53],119);
}

const figures = {
  "neck-flexion": neckFlexion, "neck-crunch": neckFlexion, "external-rotation": externalRotation,
  "finger-flexion": fingerFlexion, "finger-extension": fingerExtension,
  "wrist-extension": wristExtension, "cable-woodchop": woodchop,
  "reverse-crunch": reverseCrunch, "bicycle-crunch": bicycleCrunch,
  "sit-up": sitUp, "machine-crunch": machineCrunch, "dead-bug": deadBug,
  "pallof-press": pallofPress, "back-extension": backExtension,
  "tibialis-raise": tibialisRaise, "scapular-pushup": scapularPushup,
};

export function accessoryIllustration(id) {
  return Object.hasOwn(figures, id) ? ground() + figures[id]() : "";
}
