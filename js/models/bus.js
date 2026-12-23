// Der gelbe Bus. Aussen eine einzige verschmolzene Geometrie, dazu nur Teile,
// die sich bewegen, leuchten oder eine Textur brauchen.
import * as THREE from 'three';
import { COLOR, PAINT, box, merge, paint } from '../geo.js';
import {
  Faces, axle, ball, beam, decal, dome, loft, mergeDecals, mesh, taper, tube, wheel,
} from './shapes.js';
import {
  ARCH_R, AXLE_FRONT, AXLE_REAR, DOORS, DOOR_HALF, HALF_L, HALF_W, REAR_FLAT, ROOF_Y,
  SILL, WHEEL_R, WINDOW_FRONT, WINDOW_LOW, WINDOW_REAR, WINDOW_TOP, segment, wallRings,
} from './busShell.js';
import {
  HORN_ASPECT, SIGN, ZIEL_ASPECT, glowTexture, hornTexture, signTexture,
} from './busDecals.js';
import { dirtMaterial, dirtShell, dirtThreshold, leafDirt } from './busDirt.js';

const YELLOW = COLOR.bus;
// Im Schatten hellt sich das Gelb etwas auf, sonst wird es zu Ocker. Es ist die
// einzige kräftige gelbe Fläche im Bild und soll das immer bleiben.
const SHADE_LIFT = 0.5;
const DARK = '#2b3134';
const GLASS = ['#1f343a', '#44686d'];
const GLASS_LINE = '#141c1f';
const ROOF = '#cdd1c9';
const WARM = '#ffd58a';

const LAMP_X = 0.89;
const LAMP_Y = { blinker: 1.42, brake: [1.16, 0.9] };
const AXLE_Y = WHEEL_R;

export function createBus() {
  const group = new THREE.Group();
  // body kippt um die Achshöhe, die Räder bleiben ausserhalb.
  const body = new THREE.Group();
  body.position.y = AXLE_Y;
  group.add(body);
  const inner = new THREE.Group();
  inner.position.y = -AXLE_Y;
  body.add(inner);
  const add = (m, order = 0) => {
    m.renderOrder = order; // Durchsichtiges von innen nach aussen: Horn, Schmutz, Licht
    inner.add(m);
    return m;
  };

  add(mesh(buildBody(), bodyPaint(), { receive: true }));
  add(mesh(buildCabin(), new THREE.MeshBasicMaterial({ vertexColors: true }), { cast: false }));

  // Texturen auf der Karosserie. Der Schmutz liegt weiter aussen und deckt sie zu.
  const horn = new THREE.MeshLambertMaterial({ map: hornTexture(), transparent: true, depthWrite: false });
  add(mesh(buildHorns(), horn, { cast: false, receive: true }), 1);
  add(mesh(buildSigns(), new THREE.MeshBasicMaterial({ map: signTexture() }), { cast: false }));

  const mud = dirtMaterial();
  const dirtMeshes = [add(mesh(dirtShell(), mud, { cast: false, receive: true }), 2)];

  const glow = glowTexture();
  const doors = buildDoors(mud, dirtMeshes);
  doors.leaves.forEach((leaf) => add(leaf.mesh));
  const doorLight = add(mesh(buildDoorLight(), shine(glow, WARM), { cast: false }), 3);

  const brake = lamp('#8f1a12');
  add(mesh(buildBrakeLamps(), brake, { cast: false }));
  // Normal gemischt statt addiert: Rot auf Gelb addiert bliebe gelb.
  const brakeShine = shine(glow, '#ff1d0c');
  brakeShine.blending = THREE.NormalBlending;
  const brakeGlow = add(mesh(buildBrakeGlow(), brakeShine, { cast: false }), 3);
  const blinker = lamp('#b5651d');
  const blinkerLamps = add(mesh(buildBlinkers(), blinker, { cast: false }));
  const blinkerGlow = add(mesh(buildBlinkerGlow(), shine(glow, '#ff7a00'), { cast: false }), 3);

  // Eigenes Material, damit auch die Räder dreckig werden.
  const wheelPaint = PAINT.clone();
  const track = HALF_W * 2 - 0.34;
  const front = [-1, 1].map((side) => {
    const w = mesh(merge(wheel(WHEEL_R, 0.29, { side, bolts: 8 })), wheelPaint, { receive: true });
    w.position.set((side * track) / 2, AXLE_Y, AXLE_FRONT);
    w.rotation.order = 'YXZ'; // zuerst rollen, dann lenken
    group.add(w);
    return w;
  });
  const rear = mesh(merge(axle(WHEEL_R, 0.29, track, { bolts: 8 })), wheelPaint, { receive: true });
  rear.position.set(0, AXLE_Y, AXLE_REAR);
  group.add(rear);

  let blinkStart = -1; // Zeitpunkt des Einschaltens, -1 = aus
  // Der Blinker taktet sich selbst, main muss ihn nur ein- und ausschalten.
  blinkerLamps.onBeforeRender = () => {
    const lit = blinkStart >= 0 && (performance.now() - blinkStart) % 760 < 400;
    blinker.color.set(lit ? '#ff9a1f' : '#b5651d');
    blinkerGlow.material.opacity = lit ? 0.6 : 0;
  };

  const bus = {
    group,
    setDirt(amount) {
      const dirt = clamp(amount, 0, 1);
      mud.alphaTest = dirtThreshold(dirt);
      dirtMeshes.forEach((m) => { m.visible = dirt > 0.01; });
      wheelPaint.color.set('#ffffff').lerp(new THREE.Color('#8a6a48'), dirt);
    },
    setBrake(on) {
      brake.color.set(on ? '#ff3a1c' : '#8f1a12');
      brakeGlow.visible = on;
    },
    /** 0 = zu, 1 = offen: die Flügel schwenken an den Rand der Öffnung. */
    setDoors(open) {
      const t = clamp(open, 0, 1);
      const ease = t * t * (3 - 2 * t);
      for (const { mesh: leaf, z, dir } of doors.leaves) {
        leaf.position.z = z + dir * (DOOR_HALF / 2 + ease * (DOOR_HALF / 2 - 0.05));
        leaf.position.x = HALF_W - 0.03 + ease * 0.12;
        leaf.rotation.y = -dir * ease * Math.PI * 0.5;
      }
      doorLight.material.opacity = ease * 0.45;
      doorLight.visible = ease > 0.01;
    },
    /** Radiant, wie rotation.x / rotation.z: pitch > 0 hebt die Front, roll > 0 die rechte Seite. */
    setLean(pitch, roll) {
      body.rotation.set(clamp(pitch, -0.08, 0.08), 0, clamp(roll, -0.1, 0.1));
    },
    /** -1 = ganz links, 1 = ganz rechts. */
    setSteer(amount) {
      front.forEach((w) => { w.rotation.y = -clamp(amount, -1, 1) * 0.5; });
    },
    /** Rollt die Räder um so viele Meter weiter. */
    roll(metres) {
      for (const w of [...front, rear]) w.rotation.x = (w.rotation.x - metres / WHEEL_R) % (Math.PI * 2);
    },
    setBlinker(on) {
      if (on && blinkStart < 0) blinkStart = performance.now();
      if (!on) blinkStart = -1;
    },
  };
  bus.setDirt(0);
  bus.setBrake(false);
  bus.setDoors(0);
  return bus;
}

function bodyPaint() {
  const material = PAINT.clone();
  material.shadowSide = THREE.DoubleSide; // sonst scheint Licht durch die Türspalten
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float yellow = smoothstep(0.3, 0.8, diffuseColor.r - diffuseColor.b);
      outgoingLight += diffuseColor.rgb * yellow * ${SHADE_LIFT} * (1.0 - min(1.0, outgoingLight.r));
      #include <opaque_fragment>`,
    );
  };
  return material;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lamp = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false });
const shine = (map, color) => new THREE.MeshBasicMaterial({
  map, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  toneMapped: false, fog: false,
});

// --- Karosserie ---------------------------------------------------------------

function buildBody() {
  const parts = [buildSkin(), ...buildUnderside(), ...buildRoof(), ...buildRear(), ...buildFront(), ...buildSides()];
  return merge(parts);
}

function buildSkin() {
  const color = (row, j) => {
    const { zone, z, door } = segment(j);
    if (door && row < 3) return null;
    if (row === 0) return DARK;
    if (row === 2) {
      // Die hinteren Ecken bleiben gelb und rahmen die Heckscheibe ein.
      if (zone === 'eckeHeck' || ((zone === 'rechts' || zone === 'links') && z > 4.5)) return YELLOW;
      return GLASS;
    }
    return row === 5 ? ROOF : YELLOW;
  };
  return loft(wallRings(), color, { end: ROOF });
}

// Boden und Radkästen: ohne sie sähe man durch die Haut hindurch.
function buildUnderside() {
  const color = '#14181a';
  const parts = [];
  const plate = (z0, z1) => parts.push(box(2.42, 0.04, z1 - z0, color, 0, SILL + 0.03, (z0 + z1) / 2));
  const wall = (z) => parts.push(box(2.42, 0.84, 0.03, color, 0, SILL + 0.42, z));
  for (const z of [AXLE_FRONT, AXLE_REAR]) {
    const half = z === AXLE_FRONT ? 0.56 : 0.72; // vorn mehr Platz zum Lenken
    parts.push(box(half * 2, 0.8, ARCH_R * 2 + 0.06, color, 0, SILL + 0.42, z));
    parts.push(box(2.42, 0.03, ARCH_R * 2 + 0.1, color, 0, WHEEL_R + ARCH_R + 0.05, z));
    wall(z - ARCH_R - 0.03);
    wall(z + ARCH_R + 0.03);
  }
  plate(-HALF_L + 0.25, AXLE_FRONT - ARCH_R);
  plate(AXLE_FRONT + ARCH_R, AXLE_REAR - ARCH_R);
  plate(AXLE_REAR + ARCH_R, HALF_L - 0.1);
  return parts;
}

function buildRoof() {
  const y = ROOF_Y;
  const parts = [];
  // Längssicken
  for (const x of [-0.78, 0.78]) parts.push(box(0.05, 0.03, 9.4, '#bcc1b9', x, y + 0.01, 0.05));
  // Klimaanlage mit zwei Lüftern
  const ac = -1.1;
  parts.push(taper(1.62, 0.25, 2.5, 1.42, 2.2, '#dfe2da', 0, y + 0.125, ac));
  parts.push(box(1.5, 0.08, 2.36, '#7f8885', 0, y + 0.05, ac));
  for (const z of [ac - 0.55, ac + 0.55]) {
    parts.push(tube(0.4, 0.42, 0.03, 14, '#c3c9c2', 'y', 0, y + 0.26, z));
    parts.push(tube(0.34, 0.34, 0.03, 14, '#3a4346', 'y', 0, y + 0.265, z));
    parts.push(box(0.66, 0.02, 0.05, '#8b9490', 0, y + 0.285, z), box(0.05, 0.02, 0.66, '#8b9490', 0, y + 0.285, z));
  }
  // Hinteres Aggregat mit Lamellen, aus der Verfolgerkamera am nächsten
  const unit = 3.75;
  parts.push(taper(1.5, 0.18, 1.5, 1.34, 1.3, '#dfe2da', 0, y + 0.09, unit));
  for (let i = 0; i < 6; i++) parts.push(box(1.1, 0.025, 0.09, '#5d6764', 0, y + 0.185, unit - 0.5 + i * 0.2));
  // Dachluken
  for (const z of [1.75, -3.65]) {
    parts.push(box(0.86, 0.05, 0.86, '#aab2ab', 0, y + 0.02, z));
    parts.push(taper(0.74, 0.07, 0.74, 0.62, 0.62, '#8fb0ad', 0, y + 0.07, z));
  }
  // Antenne
  parts.push(beam([0.5, y, -4.45], [0.5, y + 0.42, -4.3], 0.014, GLASS_LINE, 4));
  return parts;
}

function buildRear() {
  const z = HALF_L;
  const parts = [];
  const flat = (w, h, depth, color, x, y) => parts.push(box(w, h, depth, color, x, y, z + depth / 2 - 0.01));
  // Stossfänger mit Trittkante
  parts.push(taper(2.36, 0.24, 0.16, 2.3, 0.1, '#353c3f', 0, 0.45, z + 0.02));
  // Fuge der Motorhaube
  for (const x of [-0.72, 0.72]) flat(0.02, 1.0, 0.014, '#d9a900', x, 1.13);
  flat(1.46, 0.02, 0.014, '#d9a900', 0, 1.63);
  // Heckscheibe: Rahmen, Spiegelung, Fahrgäste, Wischer
  const w = REAR_FLAT;
  flat(w * 2 - 0.02, 0.04, 0.02, GLASS_LINE, 0, WINDOW_REAR + 0.01);
  for (const side of [-1, 1]) flat(0.04, WINDOW_TOP - WINDOW_REAR, 0.02, GLASS_LINE, side * (w - 0.02), (WINDOW_TOP + WINDOW_REAR) / 2);
  parts.push(reflection(-0.86, 0.2), reflection(-0.58, 0.08));
  for (const [x, tall] of [[0.12, 0], [0.62, 0.05], [-0.22, -0.02]]) {
    parts.push(silhouette(tall).translate(x, WINDOW_REAR + 0.02, z + 0.004));
  }
  parts.push(beam([0, WINDOW_REAR, z + 0.05], [0.42, WINDOW_REAR + 0.13, z + 0.05], 0.014, GLASS_LINE, 4));
  // Gehäuse der Zielanzeige und dritte Bremsleuchte
  flat(2.0, 0.37, 0.05, '#0d0f0e', 0, 2.215);
  flat(1.0, 0.09, 0.03, DARK, 0, 2.5);
  // Leuchten
  for (const side of [-1, 1]) {
    parts.push(box(0.27, 0.98, 0.05, '#23282a', side * LAMP_X, 1.13, z + 0.015));
    parts.push(tube(0.075, 0.075, 0.04, 10, '#e8e4d8', 'z', side * LAMP_X, 0.71, z + 0.03));
  }
  flat(0.62, 0.17, 0.13, '#23282a', 0, 0.455);
  return parts;

  function reflection(x, width) {
    const f = new Faces();
    const [y0, y1] = [WINDOW_REAR + 0.04, 2.1];
    f.quad([x, y0, z + 0.005], [x + width, y0, z + 0.005], [x + width + 0.2, y1, z + 0.005], [x + 0.2, y1, z + 0.005], '#5d8587', '#7ba19f');
    return f.done();
  }
}

/** Kopf und Schultern eines Fahrgasts als flache Figur, Vorderseite +z. */
function silhouette(tall = 0) {
  const color = '#16262b';
  const head = new THREE.CircleGeometry(0.1, 9).translate(0, 0.24 + tall, 0);
  const shoulders = new THREE.CircleGeometry(0.17, 9, 0, Math.PI).scale(1, 0.85 + tall, 1);
  return merge([paint(head, color), paint(shoulders, color)]);
}

function buildFront() {
  const z = -HALF_L;
  const parts = [
    taper(2.0, 0.26, 0.16, 1.9, 0.1, '#353c3f', 0, 0.46, z - 0.02),
    // Kühlergrill
    box(1.0, 0.09, 0.03, DARK, 0, 0.72, z - 0.005),
    // Anzeigekasten oben in der Frontscheibe
    box(1.72, 0.32, 0.06, '#0d0f0e', 0, 2.235, z + 0.055),
    // Scheibenwischer
    beam([-0.55, WINDOW_FRONT, z - 0.03], [0.1, WINDOW_FRONT + 0.34, z], 0.014, GLASS_LINE, 4),
    beam([0.15, WINDOW_FRONT, z - 0.03], [0.78, WINDOW_FRONT + 0.34, z], 0.014, GLASS_LINE, 4),
  ];
  for (const side of [-1, 1]) {
    parts.push(box(0.4, 0.22, 0.12, '#23282a', side * 0.86, 0.84, z + 0.05));
    parts.push(tube(0.09, 0.09, 0.03, 10, '#fff4cf', 'z', side * 0.94, 0.84, z - 0.02));
    parts.push(tube(0.075, 0.075, 0.03, 10, '#fff4cf', 'z', side * 0.74, 0.84, z - 0.02));
    // Aussenspiegel, weit ausgestellt, Glas gegen hinten
    const [mx, my, mz] = [side * 1.55, 1.98, z - 0.22];
    parts.push(beam([side * 1.02, 2.5, z + 0.2], [mx, 2.42, mz], 0.032, DARK));
    parts.push(beam([mx, 2.44, mz], [mx, my, mz], 0.032, DARK));
    parts.push(taper(0.26, 0.46, 0.13, 0.24, 0.11, DARK, mx, my, mz));
    parts.push(box(0.2, 0.38, 0.02, '#a9ccc9', mx, my, mz + 0.066));
  }
  return parts;
}

function buildSides() {
  const parts = [];
  const mid = (WINDOW_LOW + WINDOW_TOP) / 2;
  const h = WINDOW_TOP - WINDOW_LOW;
  const divider = (side, z) => parts.push(box(0.02, h, 0.05, GLASS_LINE, side * HALF_W, mid, z));
  [3.4, 2.15, 0.95, -0.35, -1.65, -2.95, -4.25].forEach((z) => divider(-1, z));
  [3.4, 2.15, -1.65].forEach((z) => divider(1, z));
  // Fahrgäste im Fensterband
  for (const [side, z, tall] of [
    [-1, 3.9, 0], [-1, 2.8, 0.04], [-1, 0.3, 0], [-1, -0.9, 0.05], [1, 4.0, 0.02], [1, 2.75, 0], [1, 1.5, 0.05], [1, -1.1, 0],
  ]) {
    parts.push(silhouette(tall).scale(1.25, 1.25, 1).rotateY((side * Math.PI) / 2)
      .translate(side * (HALF_W + 0.004), WINDOW_LOW + 0.02, z));
  }
  for (const side of [-1, 1]) {
    for (const z of [AXLE_FRONT, AXLE_REAR]) parts.push(archLip(side, z));
    // Seitliche Markierungsleuchten
    for (const z of [4.6, 3.45, 1.55, -1.3]) parts.push(box(0.03, 0.06, 0.12, '#e08a2c', side * HALF_W, 0.68, z));
    // Zierlinie über der Schürze
    for (const [z0, z1] of side < 0 ? [[-4.8, -2.95], [-1.55, 1.85], [3.25, 5]] : [[-1.55, -0.36], [0.96, 1.85], [3.25, 5]]) {
      parts.push(box(0.014, 0.03, z1 - z0, '#d9a900', side * HALF_W, 0.6, (z0 + z1) / 2));
    }
  }
  return parts;
}

// Dunkler Rand um den Radkasten
function archLip(side, z) {
  const faces = new Faces();
  const x = side * (HALF_W + 0.012);
  const point = (r, i) => {
    const a = (i / 10) * Math.PI;
    return [x, WHEEL_R + Math.sin(a) * r, z + Math.cos(a) * r];
  };
  for (let i = 0; i < 10; i++) {
    const [a, b, c, d] = [point(ARCH_R - 0.01, i), point(ARCH_R - 0.01, i + 1), point(ARCH_R + 0.07, i + 1), point(ARCH_R + 0.07, i)];
    if (side > 0) faces.quad(a, b, c, d, DARK);
    else faces.quad(b, a, d, c, DARK);
  }
  return faces.done();
}

// --- Innenraum hinter den Türen, unbeleuchtetes Material = wirkt erhellt --------

function buildCabin() {
  const parts = [];
  // Raum als umgestülpter Quader: man sieht nur die Innenseiten.
  const room = (z0, z1) => {
    const [l, z] = [z1 - z0, (z0 + z1) / 2];
    const wall = (w, h, d, color, x, y, zz) => parts.push(box(w, h, d, color, x, y, zz));
    wall(2.36, 0.04, l, '#8d7f6c', 0, 0.4, z);
    wall(2.36, 0.04, l, '#fff3cf', 0, 2.5, z);
    wall(0.04, 1.0, l, '#e2bd7c', -1.19, 0.9, z);
    wall(0.03, 1.1, l, '#f7dfa8', -1.19, 1.95, z);
    wall(0.05, 0.7, l - 0.7, '#8fb9bb', -1.17, 1.85, z);
    for (const end of [z0, z1]) wall(2.36, 2.1, 0.03, '#e9c88c', 0, 1.45, end);
    wall(0.3, 0.03, l - 0.4, '#ffffff', 0.35, 2.46, z);
  };
  room(-4.95, AXLE_FRONT - ARCH_R - 0.06);
  room(AXLE_FRONT + ARCH_R + 0.06, AXLE_REAR - ARCH_R - 0.06);
  // Sitze und Haltestangen
  const seat = (x, z, color = '#2f6a70') => {
    parts.push(box(0.46, 0.12, 0.44, color, x, 0.86, z), box(0.46, 0.66, 0.1, color, x, 1.2, z + 0.24));
    parts.push(box(0.1, 0.4, 0.3, '#5d5a54', x, 0.62, z));
  };
  for (const z of [-0.95, -0.1, 0.75]) seat(-0.88, z), seat(-0.36, z);
  for (const [x, z] of [[0.95, -0.42], [0.95, 1.02], [0.1, 0.3], [0.95, -2.98]]) {
    parts.push(beam([x, 0.42, z], [x, 2.48, z], 0.026, '#e2572b'));
  }
  // Fahrer mit Lenkrad
  seat(-0.62, -3.75, '#3b474b');
  parts.push(taper(0.5, 0.6, 0.3, 0.4, 0.24, '#27506b', -0.62, 1.25, -3.78));
  parts.push(ball(0.15, '#d9a27c', -0.62, 1.72, -3.8), dome(0.17, '#1d3a4f', -0.62, 1.75, -3.8, { sy: 0.8 }));
  parts.push(box(0.26, 0.03, 0.14, '#1d3a4f', -0.62, 1.77, -4.0));
  parts.push(beam([-0.45, 1.35, -3.85], [-0.4, 1.2, -4.3], 0.05, '#27506b'));
  parts.push(tube(0.24, 0.24, 0.04, 12, '#23282a', 'y', -0.62, 1.16, -4.35));
  parts.push(box(1.3, 0.5, 0.35, '#3b474b', -0.5, 0.85, -4.75));
  return merge(parts);
}

// --- Türen ----------------------------------------------------------------------

function buildDoors(mud, dirtMeshes) {
  const [width, height, y] = [DOOR_HALF - 0.015, 2.02, 1.38];
  const outside = [box(0.05, height, width, GLASS_LINE)];
  for (const side of [-1, 1]) {
    const f = new Faces();
    const x = side * 0.028;
    const [a, b] = [width / 2 - 0.06, height / 2 - 0.07];
    const corners = [[x, -b, side * a], [x, -b, -side * a], [x, b, -side * a], [x, b, side * a]];
    f.quad(...corners, '#345359', '#6b9293');
    outside.push(f.done());
  }
  outside.push(box(0.09, 0.05, width - 0.14, '#e2572b', 0, -0.25, 0));
  const geometry = merge(outside);
  const leaves = DOORS.flatMap(({ z }) => [-1, 1].map((dir) => {
    const leaf = mesh(geometry, PAINT, { receive: true });
    leaf.position.y = y;
    const dirt = mesh(leafDirt(z + (dir * DOOR_HALF) / 2, y, width, height), mud, { cast: false });
    dirt.renderOrder = 2;
    leaf.add(dirt);
    dirtMeshes.push(dirt);
    return { mesh: leaf, z, dir };
  }));
  return { leaves };
}

// Warmer Schein auf dem Boden vor den offenen Türen
function buildDoorLight() {
  return mergeDecals(DOORS.map(({ z }) =>
    decal(3.6, 3.4).rotateX(-Math.PI / 2).translate(HALF_W + 0.8, 0.06, z)));
}

// --- Beschriftung -----------------------------------------------------------------

function buildHorns() {
  const gap = 0.01;
  const flip = [1, 0, 0, 1]; // Trichter zeigt auf beiden Seiten nach vorn
  const horn = (height, part) => decal(height * HORN_ASPECT, height, part);
  return mergeDecals([
    horn(0.8).translate(0, 1.23, HALF_L + gap),
    horn(0.74).rotateY(Math.PI / 2).translate(HALF_W + gap, 1.0, 4.05),
    horn(0.74, flip).rotateY(-Math.PI / 2).translate(-HALF_W - gap, 1.0, 0.15),
  ]);
}

function buildSigns() {
  const ziel = (width) => decal(width, width / ZIEL_ASPECT, SIGN.ziel);
  return mergeDecals([
    ziel(1.96).translate(0, 2.215, HALF_L + 0.045),
    ziel(1.68).rotateY(Math.PI).translate(0, 2.235, -HALF_L + 0.02),
    decal(0.56, 0.13, SIGN.schild).translate(0, 0.455, HALF_L + 0.125),
    decal(0.5, 0.11, SIGN.schild).rotateY(Math.PI).translate(0, 0.45, -HALF_L - 0.11),
  ]);
}

// --- Leuchten ------------------------------------------------------------------------

function buildBrakeLamps() {
  const z = HALF_L + 0.045;
  const parts = [box(0.94, 0.05, 0.02, '#fff', 0, 2.5, HALF_L + 0.02)];
  for (const side of [-1, 1]) {
    for (const y of LAMP_Y.brake) parts.push(tube(0.105, 0.115, 0.05, 12, '#fff', 'z', side * LAMP_X, y, z));
  }
  return merge(parts);
}

function buildBrakeGlow() {
  const z = HALF_L + 0.055; // hinter den Lampen, vor allem anderen
  return mergeDecals([
    ...[-1, 1].map((side) => decal(1.9, 2.1).translate(side * LAMP_X, 1.03, z)),
    decal(2.1, 0.6).translate(0, 2.5, z - 0.03),
  ]);
}

function buildBlinkers() {
  const y = LAMP_Y.blinker;
  return merge([
    tube(0.1, 0.11, 0.05, 12, '#fff', 'z', LAMP_X, y, HALF_L + 0.045),
    box(0.1, 0.12, 0.1, '#fff', 1.13, 0.84, -HALF_L + 0.14),
    box(0.03, 0.09, 0.16, '#fff', HALF_W + 0.01, 1.2, -1.45),
  ]);
}

function buildBlinkerGlow() {
  return mergeDecals([
    decal(1.1, 1.1).translate(LAMP_X, LAMP_Y.blinker, HALF_L + 0.12),
    decal(0.8, 0.8).rotateY(Math.PI / 2).translate(HALF_W + 0.06, 1.2, -1.45),
  ]);
}
