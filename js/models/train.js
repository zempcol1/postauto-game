// S-Bahn mit drei Wagen: weiss, rote Türen, dunkles Fensterband. Türen auf der
// Bahnsteigseite (-x). Vorn weisse, hinten rote Lichter.
import * as THREE from 'three';
import { PAINT, box, merge } from '../geo.js';
import { glowTexture, lineTexture } from './busDecals.js';
import {
  Faces, beam, decal, loft, mergeDecals, mesh, mirrorZ, once, tube,
} from './shapes.js';

const LENGTH = 18;
const END = LENGTH / 2;
const DOORS = [-4.3, 4.3];
const DOOR_HALF = 0.8;
const FLOOR = 0.62;
const DOOR_TOP = 2.5;

const RED = '#d0301f';
const WHITE = '#f4f2ea';
const GLASS = ['#1c2d33', '#48696d'];
const MASK = '#1a2529'; // schwarze Front um die Scheibe
const DARK = '#2f3538';
const ROOF = '#8f9691';
const HEADLIGHT = '#ffffff';
const TAILLIGHT = '#ff2415';

// Querschnitt rechts von unten nach oben, links wird gespiegelt.
const PROFILE = [[1.2, 0.42], [1.42, FLOOR], [1.43, 0.8], [1.45, 1.45], [1.45, DOOR_TOP], [1.4, 2.95], [1.15, 3.34], [0.6, 3.56]];
const ROW = { skirt: 0, stripe: 1, lower: 2, window: 3, upper: 4, shoulder: 5, roof: 6 };
const N = PROFILE.length * 2;
const RAKE = 0.5; // Neigung der Front, Meter nach hinten pro Meter Höhe

export function createTrain() {
  const parts = once('train', () => {
    const cab = buildCar({ cab: true });
    const cabin = buildCabin();
    return {
      bodies: [merge([cab, ...pantograph(6.3)]), buildCar({}), mirrorZ(cab)],
      lit: [merge([cabin, ...buildLamps(HEADLIGHT)]), cabin, merge([cabin, mirrorZ(merge(buildLamps(TAILLIGHT)))])],
      signs: [-1, 0, 1].map(buildSigns),
      leaves: [-1, 1].map(buildLeaves),
      doorLight: buildDoorLight(),
    };
  });
  // Selbstleuchtendes bleibt auch im Dunst hell, man sieht die Lichter von weitem.
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false });
  // Die Bahnsteigseite liegt morgens im Schatten, etwas heller bleibt Weiss dort weiss.
  const paintwork = PAINT.clone();
  paintwork.color.setScalar(1.4);
  const signs = new THREE.MeshBasicMaterial({ map: lineTexture(), toneMapped: false });
  const glow = glowTexture();
  const shine = (color, blending) => new THREE.MeshBasicMaterial({
    map: glow, color, blending, transparent: true, depthWrite: false, toneMapped: false, fog: false,
  });

  const leaves = [];
  const doorLights = [];
  const cars = parts.bodies.map((body, i) => {
    const car = new THREE.Group();
    const [a, b] = parts.leaves.map((leaf) => mesh(leaf, paintwork));
    leaves.push([a, -1], [b, 1]);
    const floorLight = mesh(parts.doorLight, shine('#ffd58a', THREE.AdditiveBlending), { cast: false });
    doorLights.push(floorLight);
    car.add(
      mesh(body, paintwork, { receive: true }), mesh(parts.lit[i], lit, { cast: false }),
      mesh(parts.signs[i], signs, { cast: false }), a, b, floorLight,
    );
    if (i !== 1) {
      const front = i === 0;
      car.add(mesh(buildGlow(front ? -1 : 1), shine(front ? '#fff6dc' : TAILLIGHT, THREE.NormalBlending), { cast: false }));
    }
    return car;
  });

  const train = {
    cars, // [vorderster, mittlerer, letzter]
    carLength: LENGTH, // Wagenkasten ohne die Faltenbälge an den Übergängen
    /** 0 = zu, 1 = offen */
    setDoors(open) {
      const t = Math.min(1, Math.max(0, open));
      const out = Math.min(1, t * 5); // zuerst ausschwenken, dann schieben
      const slide = Math.max(0, (t - 0.2) / 0.8);
      for (const [leaf, dir] of leaves) {
        leaf.position.x = -0.1 * out;
        leaf.position.z = dir * slide * (DOOR_HALF - 0.04);
      }
      for (const light of doorLights) {
        light.visible = slide > 0;
        light.material.opacity = slide * 0.55;
      }
    },
  };
  train.setDoors(0);
  return train;
}

// Ring bei z. narrow verjüngt die Nase, rake neigt die Front nach hinten.
function ring(z, narrow = 1, rake = 0) {
  const at = ([x, y], side) => [x * narrow * side, y, z + Math.max(0, y - 1.3) * rake];
  return [...PROFILE.map((p) => at(p, 1)), ...PROFILE.map((p) => at(p, -1)).reverse()];
}

function buildCar({ cab = false }) {
  const edges = DOORS.flatMap((z) => [z - DOOR_HALF, z + DOOR_HALF]);
  const rings = cab
    ? [ring(-END, 0.76, RAKE), ring(-END + 0.5, 0.94, 0.42), ring(-END + 1.3, 1, 0.2), ring(-END + 2.5)]
    : [ring(-END)];
  rings.push(...edges.map((z) => ring(z)), ring(END));

  const color = (i, j) => {
    const left = j > N / 2 - 1;
    const row = left ? N - 2 - j : j; // Spiegelbild der rechten Seite
    if (row < 0) return DARK; // Boden
    const z = (rings[i][0][2] + rings[i + 1][0][2]) / 2;
    const door = DOORS.some((d) => Math.abs(z - d) < DOOR_HALF);
    if (left && door && row >= ROW.stripe && row <= ROW.window) return null;
    const tip = cab && i === 0; // Kante der Nase gehört zur Front
    if (row === ROW.skirt) return DARK;
    if (row === ROW.stripe) return RED;
    if (row === ROW.window) {
      const [low, high] = tip ? [MASK, MASK] : GLASS;
      return left ? [high, low, low, high] : [low, high, high, low];
    }
    if (row === ROW.lower) return tip ? RED : WHITE;
    if (row === ROW.upper) return tip ? MASK : WHITE;
    return row === ROW.shoulder ? WHITE : ROOF;
  };
  const parts = [loft(rings, color, { start: cab ? null : DARK, end: DARK })];
  if (cab) parts.push(buildFace(rings[0]), ...buildCabDetails());
  else parts.push(bellows(-1));
  parts.push(bellows(1));

  // Rechte Türen nur aufgemalt
  const doorY = (FLOOR + DOOR_TOP) / 2;
  const doorH = DOOR_TOP - FLOOR;
  for (const z of DOORS) {
    parts.push(box(0.03, doorH, DOOR_HALF * 2, RED, 1.445, doorY, z));
    for (const s of [-1, 1]) parts.push(box(0.02, 1.0, 0.52, '#22363c', 1.462, 1.9, z + s * 0.4));
    parts.push(box(0.02, doorH, 0.03, DARK, 1.462, doorY, z));
  }
  for (const side of [-1, 1]) {
    // Fensterteilung
    for (const z of [-1.3, 0, 1.3, 6.4, 7.7, ...(cab ? [-5.8] : [-6.4, -7.7])]) {
      parts.push(box(0.02, 1.02, 0.07, '#121d20', side * 1.45, (1.45 + DOOR_TOP) / 2, z));
    }
  }
  // Drehgestelle, Kästen unter dem Boden, Dachaufbauten
  for (const z of [-6.9, 6.9]) {
    parts.push(box(2.0, 0.34, 3.0, '#23282a', 0, 0.5, z));
    for (const dz of [-1, 1]) for (const s of [-1, 1]) parts.push(tube(0.42, 0.42, 0.14, 12, '#4a5053', 'x', s * 0.78, 0.42, z + dz));
  }
  parts.push(box(2.1, 0.36, 4.6, '#363d40', 0, 0.32, 0));
  parts.push(box(1.3, 0.24, 2.8, '#a7ada6', 0, 3.62, 3.4), box(1.3, 0.24, 2.0, '#a7ada6', 0, 3.62, -0.6));
  return merge(parts);
}

// Stirnseite: Streifen zwischen rechter und linker Kante, damit die Farben sauber trennen
function buildFace(points) {
  const faces = new Faces();
  const colors = [DARK, RED, RED, MASK, MASK, WHITE, ROOF];
  colors.forEach((c, j) => {
    const [r0, r1, l0, l1] = [points[j], points[j + 1], points[N - 1 - j], points[N - 2 - j]];
    faces.quad(r0, l0, l1, r1, c, j === ROW.window ? '#48696d' : c);
  });
  return faces.done();
}

function buildCabDetails() {
  const z = -END;
  const parts = [
    box(1.7, 0.34, 0.3, '#23282a', 0, 0.55, z - 0.05), // Kupplungsträger
    box(0.3, 0.22, 0.4, '#4a5053', 0, 0.62, z - 0.3),
    beam([-0.2, 1.5, z + 0.08], [0.35, 2.1, z + 0.36], 0.018, '#101416', 4),
  ];
  // Lampengehäuse
  for (const s of [-1, 1]) parts.push(box(0.5, 0.28, 0.06, '#23282a', s * 0.76, 1.08, z));
  return parts;
}

// Lampen der vorderen Stirnseite, für das Zugende werden sie gespiegelt
function buildLamps(color) {
  const z = -END;
  return [
    tube(0.12, 0.14, 0.08, 10, color, 'z', 0, 3.1, z + 0.84),
    ...[-1, 1].map((s) => box(0.42, 0.2, 0.08, color, s * 0.76, 1.08, z - 0.02)),
  ];
}

/** Schein um die Lampen. dir: -1 = vorn, 1 = hinten. */
function buildGlow(dir) {
  const turn = dir < 0 ? Math.PI : 0;
  return mergeDecals([
    ...[-1, 1].map((s) => decal(1.7, 1.5).rotateY(turn).translate(s * 0.76, 1.08, dir * (END + 0.08))),
    decal(1.1, 1.1).rotateY(turn).translate(0, 3.1, dir * (END - 0.72)),
  ]);
}

/** Linienanzeigen neben den Türen und an der Stirnseite. cabEnd: -1, 0 oder 1. */
function buildSigns(cabEnd) {
  const list = [-1, 1].flatMap((side) => [-1, 1].map((d) =>
    decal(1.0, 0.5).rotateY((side * Math.PI) / 2).translate(side * 1.48, 2.05, d * 2.3)));
  if (cabEnd) {
    const y = 2.74;
    const lean = Math.atan(RAKE);
    // Zuerst zur Stirnseite drehen, dann mit der Front nach hinten neigen.
    list.push(decal(1.0, 0.46).rotateY(cabEnd < 0 ? Math.PI : 0).rotateX(-cabEnd * lean)
      .translate(0, y + 0.02, cabEnd * (END - (y - 1.3) * RAKE + 0.03)));
  }
  return mergeDecals(list);
}

const bellows = (dir) => merge([
  box(2.3, 2.7, 0.3, '#3a4043', 0, 1.95, dir * (END + 0.14)),
  box(2.4, 2.8, 0.06, '#23282a', 0, 1.95, dir * (END + 0.1)),
  box(2.4, 2.8, 0.06, '#23282a', 0, 1.95, dir * (END + 0.24)),
]);

// Reicht bis knapp unter den Fahrdraht (5.36 m über der Schiene)
function pantograph(z) {
  const c = '#5b2f2a';
  return [
    box(1.3, 0.1, 1.5, '#5e6663', 0, 3.62, z),
    ...[-1, 1].flatMap((s) => [
      beam([s * 0.5, 3.66, z + 0.6], [s * 0.4, 4.45, z - 0.75], 0.035, c),
      beam([s * 0.4, 4.45, z - 0.75], [s * 0.35, 5.28, z + 0.25], 0.03, c),
    ]),
    beam([-0.42, 4.45, z - 0.75], [0.42, 4.45, z - 0.75], 0.03, c),
    box(1.5, 0.05, 0.1, '#23282a', 0, 5.31, z + 0.16), box(1.5, 0.05, 0.1, '#23282a', 0, 5.31, z + 0.36),
  ];
}

// Beleuchtete Einstiegsräume hinter den linken Türen
function buildCabin() {
  const parts = [];
  for (const z of DOORS) {
    const l = 2.3; // endet vor den Rädern, die höher reichen als der Boden
    parts.push(
      box(2.7, 0.04, l, '#a39a86', 0, FLOOR, z), box(2.7, 0.04, l, '#fff6dc', 0, DOOR_TOP + 0.02, z),
      box(0.04, 1.9, l, '#ffe7b0', 1.38, 1.55, z), box(0.05, 0.8, 1.0, '#8fb9bb', 1.36, 1.95, z),
      box(2.7, 1.9, 0.04, '#f5d796', 0, 1.55, z - l / 2), box(2.7, 1.9, 0.04, '#f5d796', 0, 1.55, z + l / 2),
      beam([-0.6, FLOOR, z], [-0.6, DOOR_TOP, z], 0.03, '#c8432f'),
    );
    for (const s of [-1, 1]) {
      parts.push(box(1.0, 0.12, 0.46, '#3f6a86', 0.8, 1.06, z + s * 0.85), box(1.0, 0.9, 0.12, '#3f6a86', 0.8, 1.45, z + s * 1.05));
    }
  }
  return merge(parts);
}

// Schein auf dem Perron vor den offenen Türen. Der Perron liegt 16 cm über der Schiene.
function buildDoorLight() {
  return mergeDecals(DOORS.map((z) => decal(2.6, 3.0).rotateX(-Math.PI / 2).translate(-2.3, 0.19, z)));
}

// Alle Türflügel eines Wagens, die in dieselbe Richtung gleiten
function buildLeaves(dir) {
  return merge(DOORS.flatMap((z) => {
    const c = z + (dir * DOOR_HALF) / 2;
    const y = (FLOOR + DOOR_TOP) / 2;
    return [
      box(0.05, DOOR_TOP - FLOOR, DOOR_HALF - 0.01, RED, -1.44, y, c),
      box(0.02, 1.0, DOOR_HALF - 0.28, '#22363c', -1.47, 1.9, c),
      box(0.03, 0.2, 0.05, WHITE, -1.475, 1.2, z + dir * 0.1),
      box(0.02, DOOR_TOP - FLOOR, 0.025, DARK, -1.466, y, z + dir * 0.012),
    ];
  }));
}
