// Leute. Eine Figur besteht aus Rumpf mit Kopf, zwei Armen und zwei Beinen.
// Es gibt eine feste Zahl Typen, deren Geometrien alle Figuren teilen.
import * as THREE from 'three';
import { COLOR, box, merge, random } from '../geo.js';
import { ball, beam, dome, hoop, mesh, once, taper, tube } from './shapes.js';

const SKIN = ['#f0c09a', '#e2a87e', '#c98a5e', '#8a5a3c'];
const HAIR = { blond: '#d8b26a', braun: '#5a3a24', schwarz: '#23201f', rot: '#a8502a', grau: '#c9c9c4' };

// Kleiderkasten. bottom: 'hose' | 'shorts' | 'rock'. coat: Länge unter der Hüfte.
// extras sind Funktionen weiter unten, sie hängen an Rumpf (body) oder Händen.
const ADULTS = [
  { name: 'Wanderer', skin: 0, hair: 'braun', head: ['hut', '#7a5a34'], top: '#b8432f', bottom: 'shorts', legs: '#8c7a54', shoes: '#5a3a24', extras: ['rucksack:#2f6a4f', 'stoecke'] },
  { name: 'Geschäftsmann', skin: 1, hair: 'schwarz', head: ['scheitel'], top: '#2c3f5a', bottom: 'hose', legs: '#26354b', shoes: '#1c1a1a', coat: 0.12, extras: ['krawatte:#c8321f', 'aktenkoffer:#6b3f24'] },
  { name: 'Grossmutter', skin: 0, hair: 'grau', head: ['dutt'], top: '#7d5a8c', bottom: 'rock', legs: '#4f4f63', shoes: '#3a2c2a', coat: 0.1, wide: 1.12, extras: ['handtasche:#8a3a4a', 'halstuch:#e7d8c4'] },
  { name: 'Grossvater', skin: 0, hair: 'grau', head: ['schiebermuetze', '#5d5a4e'], top: '#8a6242', bottom: 'hose', legs: '#4d5257', shoes: '#33261f', wide: 1.1, extras: ['schnauz:#c9c9c4', 'gehstock'] },
  { name: 'Frau im Rock', skin: 1, hair: 'braun', head: ['lang'], top: '#f1ece0', bottom: 'rock', legs: '#c8432f', shoes: '#7a2a22', extras: ['handtasche:#2f5a6a'] },
  { name: 'Studentin', skin: 2, hair: 'schwarz', head: ['kopfhoerer', '#e2572b'], top: '#2f8a86', bottom: 'hose', legs: '#3f5a80', shoes: '#f1ece0', extras: ['kapuze:#2f8a86', 'rucksack:#4a4458'] },
  { name: 'Teenager', skin: 0, hair: 'rot', head: ['wollmuetze', '#e2672b'], top: '#4a5f86', bottom: 'hose', legs: '#2d3338', shoes: '#c8321f', extras: ['schal:#e9e2d0'] },
  { name: 'Wanderin', skin: 1, hair: 'blond', head: ['rossschwanz', '#d9486a'], top: '#3aa0a8', bottom: 'hose', legs: '#6a6252', shoes: '#5a3a24', extras: ['rucksack:#c8432f', 'stoecke'] },
  { name: 'Bauer', skin: 1, hair: 'grau', head: ['strohhut', '#d8bf86'], top: '#e8e3d4', bottom: 'hose', legs: '#34568a', shoes: '#33261f', wide: 1.15, extras: ['latz:#34568a'] },
  { name: 'Touristin', skin: 0, hair: 'schwarz', head: ['hut', '#efe8d6'], top: '#e27a92', bottom: 'shorts', legs: '#e9e2d0', shoes: '#a86a42', extras: ['kamera'] },
  { name: 'Frau im Mantel', skin: 3, hair: 'schwarz', head: ['kurz'], top: '#a8784a', bottom: 'hose', legs: '#2d3338', shoes: '#1c1a1a', coat: 0.42, extras: ['schal:#8a2f3a', 'aktenkoffer:#2d3338'] },
  { name: 'Musiker', skin: 1, hair: 'blond', head: ['kurz'], top: '#4d6b3c', bottom: 'hose', legs: '#5a4a3c', shoes: '#33261f', coat: 0.1, extras: ['instrument'] },
  { name: 'Joggerin', skin: 2, hair: 'braun', head: ['rossschwanz', '#ffffff'], top: '#c94f7c', bottom: 'hose', legs: '#33384f', shoes: '#4fb0a8', slim: true, extras: [] },
  { name: 'Mann im Regenmantel', skin: 3, hair: 'grau', head: ['schiebermuetze', '#3b4f5e'], top: '#4f7f95', bottom: 'hose', legs: '#44484a', shoes: '#33261f', coat: 0.34, extras: ['handtasche:#7a5a34'] },
];

const CHILDREN = [
  { skin: 0, hair: 'blond', head: ['rossschwanz', '#c8321f'], top: '#d84f3a', bottom: 'rock', legs: '#3f5a80', shoes: '#f1ece0', extras: ['thek:#3a7fb0'] },
  { skin: 1, hair: 'braun', head: ['kappe', '#2f7d5a'], top: '#3f79b8', bottom: 'shorts', legs: '#6a6252', shoes: '#c8321f', extras: ['thek:#c8432f'] },
  { skin: 2, hair: 'schwarz', head: ['kurz'], top: '#3f9a6a', bottom: 'hose', legs: '#3b4660', shoes: '#e2672b', extras: ['thek:#e2672b'] },
  { skin: 0, hair: 'rot', head: ['zoepfe', '#3a7fb0'], top: '#8a5aa8', bottom: 'hose', legs: '#44506a', shoes: '#d9486a', extras: ['thek:#d9486a'] },
  { skin: 1, hair: 'schwarz', head: ['wollmuetze', '#c8321f'], top: '#f1ece0', bottom: 'hose', legs: '#4d6b3c', shoes: '#33261f', extras: ['thek:#3f9a6a'] },
];

const WORKER = {
  skin: 1, hair: 'braun', head: ['kappe', '#e2572b'], top: '#3b5566', bottom: 'hose', legs: '#33424d',
  shoes: '#23282a', wide: 1.08, extras: ['weste', 'eimer', 'mopp'],
};

/** Figur mit etwa 1.7 m (Kind 1.25 m). worker: Reinigung mit Eimer und Mopp. */
export function createPerson({ seed = 1, child = false, worker = false } = {}) {
  const list = child ? CHILDREN : ADULTS;
  const index = Math.abs(Math.floor(seed)) % list.length;
  const kind = worker ? 'worker' : `${child ? 'child' : 'adult'}${index}`;
  const parts = once(`person-${kind}`, () => buildParts(worker ? WORKER : list[index], child));
  const { hip, shoulder, armX, legX } = parts;

  const group = new THREE.Group();
  const rig = new THREE.Group(); // wippt beim Gehen
  // Kleine Grössenunterschiede, damit zwei gleiche Typen nicht gleich wirken.
  rig.scale.setScalar(worker ? 1 : 0.96 + random(seed + 77)() * 0.09);
  group.add(rig);
  const add = (geometry, x, y) => {
    const m = mesh(geometry);
    m.position.set(x, y, 0);
    rig.add(m);
    return m;
  };
  add(parts.body, 0, 0);
  const legs = [add(parts.leg, -legX, hip), add(parts.leg, legX, hip)];
  const armL = add(parts.armL, -armX, shoulder);
  const armR = add(parts.armR, armX, shoulder);

  let step = 0; // Ausschlag -1..1
  let lift = 0; // Winken 0..1
  let clock = 0;
  const pose = () => {
    legs[0].rotation.x = step * 0.62;
    legs[1].rotation.x = -step * 0.62;
    armL.rotation.set(-step * parts.swingL, 0, -0.1);
    armR.rotation.set(step * parts.swingR * (1 - lift), 0, 0.1 + lift * (2.55 + Math.sin(clock * 9) * 0.38));
  };
  pose();

  return {
    group,
    /** phase in Radiant (2π = zwei Schritte), amount 0..1 */
    walk(phase, amount) {
      step = Math.sin(phase) * amount;
      rig.position.y = Math.abs(Math.cos(phase)) * 0.045 * amount;
      pose();
    },
    /** Rechter Arm hoch und winken. time in Sekunden. */
    wave(amount, time = 0) {
      lift = Math.min(1, Math.max(0, amount));
      clock = time;
      pose();
    },
  };
}

// --- Aufbau ---------------------------------------------------------------------

function buildParts(look, child) {
  // Kinder: kürzere Beine und Arme, im Verhältnis grösserer Kopf.
  const hip = child ? 0.5 : 0.8;
  const torso = child ? 0.4 : 0.56;
  const top = hip + torso;
  const headR = child ? 0.175 : 0.18;
  const width = (child ? 0.34 : look.slim ? 0.38 : 0.44) * (look.wide ?? 1);
  const depth = (child ? 0.22 : 0.26) * (look.wide ?? 1);
  const skin = SKIN[look.skin];
  const headY = top + headR + 0.05;

  const body = [
    taper(width, torso, depth, width * 0.86, depth * 0.86, look.top, 0, hip + torso / 2, 0),
    taper(width * 0.86, 0.06, depth * 0.86, width * 0.45, depth * 0.6, look.top, 0, top + 0.03, 0),
    tube(0.06, 0.07, 0.1, 6, skin, 'y', 0, top + 0.06, 0),
    ball(headR, skin, 0, headY, 0, 0.94, 1.06, 0.96),
    box(0.05, 0.06, 0.06, skin, 0, headY - 0.02, -headR * 0.96),
    box(0.035, 0.05, 0.03, COLOR.ink, -0.07, headY + 0.03, -headR * 0.86),
    box(0.035, 0.05, 0.03, COLOR.ink, 0.07, headY + 0.03, -headR * 0.86),
  ];
  if (look.bottom === 'rock') {
    const length = child ? 0.24 : 0.4;
    body.push(taper(width * 1.32, length, depth * 1.6, width * 0.96, depth * 0.96, look.legs, 0, hip - length / 2 + 0.06, 0));
  } else {
    body.push(box(width * 0.97, 0.13, depth * 0.96, look.legs, 0, hip - 0.01, 0));
  }
  if (look.coat) {
    body.push(taper(width * 1.16, look.coat + 0.12, depth * 1.3, width * 0.99, depth * 0.99, look.top, 0, hip - look.coat / 2 + 0.05, 0));
  }

  // Bein mit Drehpunkt an der Hüfte
  const legW = child ? 0.12 : look.slim ? 0.13 : 0.16;
  const bare = look.bottom !== 'hose';
  const leg = [
    box(legW + 0.02, 0.1, child ? 0.2 : 0.27, look.shoes, 0, -hip + 0.05, -0.04),
    taper(legW * 0.8, hip - 0.08, legW * 0.9, legW, legW * 1.15, bare ? skin : look.legs, 0, -hip / 2 + 0.04, 0),
  ];
  if (bare) leg.push(box(legW * 0.92, 0.14, legW * 1.04, '#f1ece0', 0, -hip + 0.16, 0)); // Socken
  if (look.bottom === 'shorts') leg.push(taper(legW * 1.2, hip * 0.48, legW * 1.35, legW * 1.1, legW * 1.3, look.legs, 0, -hip * 0.22, 0));

  // Arm mit Drehpunkt an der Schulter
  const reach = child ? 0.38 : 0.56;
  const armW = child ? 0.1 : look.slim ? 0.1 : 0.125;
  const arm = () => [
    taper(armW * 0.86, reach, armW * 0.9, armW, armW * 1.15, look.top, 0, -reach / 2 + 0.04, 0),
    ball(armW * 0.62, skin, 0, -reach, 0, 1, 1.15, 1, 0),
  ];

  const ctx = {
    body, armL: arm(), armR: arm(), skin, hair: HAIR[look.hair], width, depth, hip, top, headR, headY, reach,
    swingL: 0.6, swingR: 0.6,
  };
  const [hat, hatColor] = look.head;
  HATS[hat](ctx, hatColor);
  for (const extra of look.extras) {
    const [name, color] = extra.split(':');
    EXTRAS[name](ctx, color);
  }

  return {
    body: merge(ctx.body), leg: merge(leg), armL: merge(ctx.armL), armR: merge(ctx.armR),
    hip, shoulder: top - 0.05, armX: width / 2 + armW * 0.3, legX: width * 0.24,
    swingL: ctx.swingL, swingR: ctx.swingR,
  };
}

const hairCap = ({ body, hair, headR, headY }, options = {}) =>
  body.push(dome(headR * 1.12, hair, 0, headY + 0.015, 0.012, { span: 0.52, tilt: 0.42, ...options }));

// Frisuren und Kopfbedeckungen
const HATS = {
  kurz(c) { hairCap(c); },
  scheitel(c) {
    hairCap(c, { span: 0.48 });
    c.body.push(ball(0.11, c.hair, 0.05, c.headY + c.headR * 0.86, -0.08, 1.2, 0.6, 0.9));
  },
  lang(c) {
    hairCap(c);
    c.body.push(taper(0.3, 0.36, 0.1, 0.34, 0.16, c.hair, 0, c.headY - 0.12, 0.13));
  },
  dutt(c) {
    hairCap(c);
    c.body.push(ball(0.1, c.hair, 0, c.headY + c.headR + 0.05, 0.08));
  },
  rossschwanz(c, band) {
    hairCap(c);
    const y = c.headY + 0.07;
    c.body.push(box(0.08, 0.08, 0.05, band, 0, y, c.headR + 0.03));
    c.body.push(taper(0.05, 0.3, 0.05, 0.12, 0.11, c.hair, 0, y - 0.13, c.headR + 0.1, -0.03));
  },
  zoepfe(c, band) {
    hairCap(c);
    for (const side of [-1, 1]) {
      const x = side * (c.headR + 0.05);
      c.body.push(box(0.07, 0.05, 0.07, band, x, c.headY - 0.01, 0.05));
      c.body.push(taper(0.05, 0.2, 0.05, 0.09, 0.09, c.hair, x + side * 0.02, c.headY - 0.13, 0.05));
    }
  },
  hut(c, color) {
    hairCap(c);
    const y = c.headY + c.headR * 0.5;
    c.body.push(tube(0.3, 0.32, 0.03, 12, color, 'y', 0, y, 0));
    c.body.push(tube(0.15, 0.19, 0.17, 10, color, 'y', 0, y + 0.09, 0));
    c.body.push(tube(0.192, 0.196, 0.045, 10, COLOR.ink, 'y', 0, y + 0.035, 0));
  },
  strohhut(c, color) {
    hairCap(c);
    const y = c.headY + c.headR * 0.5;
    c.body.push(tube(0.34, 0.39, 0.035, 12, color, 'y', 0, y, 0));
    c.body.push(tube(0.16, 0.2, 0.15, 10, color, 'y', 0, y + 0.08, 0));
    c.body.push(tube(0.202, 0.205, 0.05, 10, '#8a3a2a', 'y', 0, y + 0.035, 0));
  },
  schiebermuetze(c, color) {
    hairCap(c);
    c.body.push(tube(0.17, 0.215, 0.09, 9, color, 'y', 0, c.headY + c.headR * 0.72, -0.015));
    c.body.push(taper(0.24, 0.03, 0.14, 0.2, 0.12, color, 0, c.headY + c.headR * 0.55, -0.22));
  },
  kappe(c, color) {
    hairCap(c);
    c.body.push(dome(c.headR * 1.18, color, 0, c.headY + 0.05, 0, { span: 0.45, tilt: 0.1 }));
    c.body.push(taper(0.24, 0.03, 0.17, 0.2, 0.14, color, 0, c.headY + 0.09, -c.headR - 0.08));
  },
  wollmuetze(c, color) {
    hairCap(c);
    c.body.push(dome(c.headR * 1.2, color, 0, c.headY + 0.03, 0.01, { span: 0.5, tilt: 0.16, sy: 1.12 }));
    c.body.push(ball(0.065, '#f1ece0', 0, c.headY + c.headR * 1.42, 0.05));
  },
  kopfhoerer(c, color) {
    hairCap(c);
    c.body.push(taper(0.3, 0.2, 0.12, 0.33, 0.15, c.hair, 0, c.headY - 0.08, 0.14));
    for (const side of [-1, 1]) c.body.push(tube(0.075, 0.075, 0.06, 8, color, 'x', side * (c.headR + 0.02), c.headY, 0));
    c.body.push(hoop(c.headR * 1.17, 0.022, color).translate(0, c.headY, 0));
  },
};

// Accessoires. Was in der Hand liegt, schwingt mit dem Arm mit.
const EXTRAS = {
  rucksack({ body, top, hip, depth, width }, color) {
    const y = (top + hip) / 2 + 0.06;
    body.push(taper(width * 0.8, 0.5, 0.22, width * 0.66, 0.17, color, 0, y, depth / 2 + 0.1));
    body.push(box(width * 0.56, 0.17, 0.08, '#e9e2d0', 0, y - 0.1, depth / 2 + 0.23));
    body.push(tube(0.075, 0.075, width * 0.92, 8, '#c9b48a', 'x', 0, y + 0.31, depth / 2 + 0.09));
    for (const side of [-1, 1]) body.push(box(0.05, 0.42, 0.03, color, side * width * 0.26, y + 0.04, -depth / 2 + 0.005));
  },
  // Schultasche mit Leuchtstreifen
  thek({ body, top, hip, depth }, color) {
    const [y, z] = [(top + hip) / 2 + 0.04, depth / 2 + 0.1];
    body.push(box(0.36, 0.34, 0.18, color, 0, y, z), box(0.38, 0.13, 0.2, color, 0, y + 0.12, z));
    body.push(box(0.37, 0.045, 0.205, '#ffffff', 0, y + 0.03, z), box(0.37, 0.045, 0.19, '#ff7a2b', 0, y - 0.03, z));
    body.push(box(0.06, 0.07, 0.03, '#ffffff', -0.1, y - 0.1, z + 0.09), box(0.06, 0.07, 0.03, '#ffffff', 0.1, y - 0.1, z + 0.09));
    for (const side of [-1, 1]) body.push(box(0.045, 0.32, 0.03, color, side * 0.1, y + 0.02, -depth / 2 + 0.002));
  },
  stoecke(c) {
    for (const arm of [c.armL, c.armR]) {
      arm.push(beam([0, -c.reach + 0.1, -0.04], [0, -c.reach - 0.66, 0.02], 0.016, '#3a4346', 4));
      arm.push(tube(0.024, 0.024, 0.14, 5, '#e2572b', 'y', 0, -c.reach + 0.1, -0.04));
      arm.push(tube(0.045, 0.045, 0.015, 6, '#3a4346', 'y', 0, -c.reach - 0.58, 0.014));
    }
    c.swingL = c.swingR = 0.42;
  },
  gehstock(c) {
    c.armR.push(beam([0, -c.reach + 0.02, -0.05], [0, -c.reach - 0.66, -0.05], 0.02, COLOR.wood, 5));
    c.armR.push(box(0.035, 0.04, 0.16, COLOR.wood, 0, -c.reach + 0.03, -0.02));
    c.swingR = 0.3;
  },
  handtasche({ armL, reach }, color) {
    armL.push(taper(0.1, 0.2, 0.3, 0.08, 0.22, color, -0.02, -reach - 0.22, 0));
    armL.push(beam([-0.02, -reach - 0.13, -0.09], [-0.02, -reach + 0.02, 0], 0.012, color, 4));
    armL.push(beam([-0.02, -reach - 0.13, 0.09], [-0.02, -reach + 0.02, 0], 0.012, color, 4));
  },
  aktenkoffer(c, color) {
    c.armL.push(box(0.1, 0.3, 0.42, color, -0.02, -c.reach - 0.22, 0));
    c.armL.push(box(0.11, 0.03, 0.43, COLOR.ink, -0.02, -c.reach - 0.17, 0), box(0.03, 0.05, 0.14, COLOR.ink, -0.02, -c.reach - 0.05, 0));
    c.swingL = 0.35;
  },
  krawatte({ body, top, depth }, color) {
    body.push(taper(0.17, 0.26, 0.02, 0.22, 0.02, '#f1ece0', 0, top - 0.12, -depth * 0.46));
    body.push(taper(0.075, 0.27, 0.02, 0.045, 0.02, color, 0, top - 0.13, -depth * 0.49));
  },
  schnauz({ body, headY, headR }, color) {
    body.push(box(0.15, 0.045, 0.05, color, 0, headY - 0.07, -headR * 0.93));
  },
  schal({ body, top, depth, width }, color) {
    body.push(tube(0.12, 0.15, 0.1, 8, color, 'y', 0, top + 0.07, 0));
    body.push(taper(0.1, 0.34, 0.04, 0.09, 0.04, color, width * 0.16, top - 0.12, -depth / 2 - 0.005));
  },
  halstuch({ body, top }, color) {
    body.push(tube(0.1, 0.17, 0.09, 7, color, 'y', 0, top + 0.05, -0.01));
  },
  kapuze({ body, top }, color) {
    body.push(taper(0.32, 0.15, 0.14, 0.24, 0.08, color, 0, top + 0.02, 0.13));
  },
  latz({ body, top, hip, width, depth }, color) {
    body.push(box(width * 0.66, 0.34, 0.02, color, 0, hip + 0.22, -depth * 0.49), box(width * 1.02, 0.2, depth * 1.04, color, 0, hip + 0.06, 0));
    for (const side of [-1, 1]) for (const z of [-1, 1]) body.push(box(0.05, 0.3, 0.02, color, side * width * 0.25, top - 0.13, z * depth * 0.48));
  },
  kamera({ body, hip, depth }) {
    body.push(box(0.17, 0.11, 0.08, COLOR.ink, 0, hip + 0.28, -depth / 2 - 0.03));
    body.push(tube(0.04, 0.04, 0.06, 8, '#7f8682', 'z', 0, hip + 0.28, -depth / 2 - 0.09));
    for (const side of [-1, 1]) body.push(beam([side * 0.07, hip + 0.32, -depth / 2 - 0.02], [side * 0.1, hip + 0.57, -depth * 0.36], 0.012, COLOR.ink, 4));
  },
  // Koffer für ein Blasinstrument auf dem Rücken
  instrument({ body, top, depth }) {
    const z = depth / 2 + 0.11;
    body.push(tube(0.07, 0.09, 0.75, 8, '#2d2a2e', 'y', 0, top + 0.02, z), tube(0.09, 0.2, 0.32, 8, '#2d2a2e', 'y', 0, top - 0.5, z));
    body.push(tube(0.095, 0.1, 0.05, 8, '#b08a3c', 'y', 0, top - 0.33, z));
    body.push(beam([-0.16, top - 0.45, -depth / 2 - 0.005], [0.14, top, -depth / 2 - 0.005], 0.022, '#2d2a2e', 4));
  },
  weste({ body, width, depth, hip, top }) {
    const h = top - hip;
    body.push(taper(width * 1.07, h, depth * 1.12, width * 0.9, depth * 0.95, '#f26a21', 0, hip + h / 2 + 0.01, 0));
    for (const y of [0.14, 0.3]) body.push(taper(width * 1.075, 0.055, depth * 1.13, width * 1.05, depth * 1.1, '#f4f1e4', 0, hip + y, 0));
  },
  eimer(c) {
    const y = -c.reach - 0.3;
    c.armL.push(tube(0.16, 0.12, 0.26, 10, '#3a7fb0', 'y', -0.03, y, 0), tube(0.145, 0.145, 0.01, 10, '#d5e9ea', 'y', -0.03, y + 0.128, 0));
    c.armL.push(beam([-0.03, y + 0.12, -0.15], [-0.03, -c.reach, 0], 0.01, '#7f8682', 4), beam([-0.03, y + 0.12, 0.15], [-0.03, -c.reach, 0], 0.01, '#7f8682', 4));
    c.swingL = 0.25;
  },
  mopp(c) {
    // Stiel steht neben der Hand, Fransen nach oben: so sieht man ihn von weitem.
    c.armR.push(beam([0.03, -c.reach - 0.62, -0.06], [0.03, 0.62, -0.06], 0.02, '#c9a878', 5));
    c.armR.push(box(0.2, 0.06, 0.09, '#3a7fb0', 0.03, 0.62, -0.06), taper(0.22, 0.2, 0.16, 0.34, 0.24, '#eef0ea', 0.03, 0.75, -0.06));
    c.swingR = 0.18;
  },
};
