// Regionalzug mit drei Wagen, rot-weiss. Türen auf der Bahnsteigseite (-x).
import * as THREE from 'three';
import { PAINT, box, merge } from '../geo.js';
import { Faces, beam, loft, mesh, mirrorZ, once, tube } from './shapes.js';

const LENGTH = 18;
const END = LENGTH / 2;
const DOORS = [-4.3, 4.3];
const DOOR_HALF = 0.7;
const FLOOR = 0.62;
const DOOR_TOP = 2.5;

const RED = '#b93a2c';
const WHITE = '#eeeae0';
const GLASS = ['#22363c', '#48696d'];
const DARK = '#2f3538';
const ROOF = '#8f9691';

// Querschnitt rechts von unten nach oben, links wird gespiegelt.
const PROFILE = [[1.2, 0.42], [1.42, FLOOR], [1.45, 1.45], [1.45, DOOR_TOP], [1.4, 2.95], [1.15, 3.34], [0.6, 3.56]];
const ROW = { skirt: 0, lower: 1, window: 2, upper: 3, shoulder: 4, roof: 5 };
const N = PROFILE.length * 2;

export function createTrain() {
  const bodies = once('trainBodies', () => {
    const front = buildCar({ cab: true, lamp: '#fff4cf' });
    return [front, buildCar({}), mirrorZ(buildCar({ cab: true, lamp: '#ff3a22' }))];
  });
  const cabin = once('trainCabin', buildCabin);
  const [leafA, leafB] = once('trainDoors', () => [-1, 1].map(buildLeaves));
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true });

  const leaves = [];
  const cars = bodies.map((body) => {
    const car = new THREE.Group();
    const a = mesh(leafA);
    const b = mesh(leafB);
    leaves.push([a, -1], [b, 1]);
    car.add(mesh(body, PAINT, { receive: true }), mesh(cabin, lit, { cast: false }), a, b);
    return car;
  });

  return {
    cars, // [vorderster, mittlerer, letzter]
    carLength: LENGTH, // Wagenkasten ohne die Faltenbälge an den Übergängen
    /** 0 = zu, 1 = offen */
    setDoors(open) {
      const t = Math.min(1, Math.max(0, open));
      const out = Math.min(1, t * 5); // zuerst ausschwenken, dann schieben
      const slide = Math.max(0, (t - 0.2) / 0.8);
      for (const [leaf, dir] of leaves) {
        leaf.position.x = -0.07 * out;
        leaf.position.z = dir * slide * (DOOR_HALF - 0.04);
      }
    },
  };
}

// Ring bei z. narrow verjüngt die Nase, rake neigt die Front nach hinten.
function ring(z, narrow = 1, rake = 0) {
  const at = ([x, y], side) => [x * narrow * side, y, z + Math.max(0, y - 1.3) * rake];
  return [...PROFILE.map((p) => at(p, 1)), ...PROFILE.map((p) => at(p, -1)).reverse()];
}

function buildCar({ cab = false, lamp }) {
  const edges = DOORS.flatMap((z) => [z - DOOR_HALF, z + DOOR_HALF]);
  const rings = cab
    ? [ring(-END, 0.76, 0.5), ring(-END + 0.5, 0.94, 0.42), ring(-END + 1.3, 1, 0.2), ring(-END + 2.5)]
    : [ring(-END)];
  rings.push(...edges.map((z) => ring(z)), ring(END));
  const noseRings = cab ? 3 : 0;

  const color = (i, j) => {
    const left = j > N / 2 - 1;
    const row = left ? N - 2 - j : j; // Spiegelbild der rechten Seite
    if (row < 0) return DARK; // Boden
    const z = (rings[i][0][2] + rings[i + 1][0][2]) / 2;
    const door = DOORS.some((d) => Math.abs(z - d) < DOOR_HALF);
    if (left && door && (row === ROW.lower || row === ROW.window)) return null;
    if (row === ROW.skirt) return DARK;
    if (row === ROW.lower) return RED;
    if (row === ROW.window) {
      const [low, high] = i < noseRings - 1 ? ['#1d2f35', '#48696d'] : GLASS;
      return left ? [high, low, low, high] : [low, high, high, low];
    }
    if (row === ROW.upper || row === ROW.shoulder) return i < noseRings ? RED : WHITE;
    return ROOF;
  };
  const parts = [loft(rings, color, { start: cab ? null : DARK, end: DARK })];
  if (cab) parts.push(buildFace(rings[0]), ...buildCabDetails(lamp));
  else parts.push(bellows(-1));
  parts.push(bellows(1));

  // Rechte Türen nur aufgemalt, dazu Fensterteilung auf beiden Seiten
  const mid = (1.45 + DOOR_TOP) / 2;
  for (const z of DOORS) {
    parts.push(box(0.03, DOOR_TOP - FLOOR, DOOR_HALF * 2, WHITE, 1.445, (FLOOR + DOOR_TOP) / 2, z));
    for (const s of [-1, 1]) parts.push(box(0.02, 1.0, 0.46, '#2b4248', 1.462, 1.9, z + s * 0.34));
    parts.push(box(0.02, DOOR_TOP - FLOOR, 0.03, DARK, 1.462, (FLOOR + DOOR_TOP) / 2, z));
  }
  for (const side of [-1, 1]) {
    for (const z of [-2.6, -1.3, 0, 1.3, 2.6, 6.1, 7.4, ...(cab ? [-5.6] : [-6.1, -7.4])]) {
      parts.push(box(0.02, 1.02, 0.07, '#18262a', side * 1.45, mid, z));
    }
  }
  // Drehgestelle, Kästen unter dem Boden, Dachaufbauten
  for (const z of [-6.9, 6.9]) {
    parts.push(box(2.0, 0.34, 3.0, '#23282a', 0, 0.5, z));
    for (const dz of [-1, 1]) for (const s of [-1, 1]) parts.push(tube(0.42, 0.42, 0.14, 12, '#4a5053', 'x', s * 0.78, 0.42, z + dz));
  }
  parts.push(box(2.1, 0.36, 4.6, '#363d40', 0, 0.32, 0));
  parts.push(box(1.3, 0.24, 2.8, '#a7ada6', 0, 3.62, 3.4), box(1.3, 0.24, 2.0, '#a7ada6', 0, 3.62, -0.6));
  if (cab && lamp === '#fff4cf') parts.push(...pantograph(6.3));
  return merge(parts);
}

// Stirnseite: Streifen zwischen rechter und linker Kante, damit die Farben sauber trennen
function buildFace(points) {
  const faces = new Faces();
  const colors = [DARK, RED, '#1d2f35', '#1d2f35', RED, ROOF];
  colors.forEach((c, j) => {
    const [r0, r1, l0, l1] = [points[j], points[j + 1], points[N - 1 - j], points[N - 2 - j]];
    faces.quad(r0, l0, l1, r1, c, j === ROW.window ? '#48696d' : c);
  });
  return faces.done();
}

function buildCabDetails(lamp) {
  const z = -END;
  const parts = [
    box(1.7, 0.34, 0.3, '#23282a', 0, 0.55, z - 0.05), // Kupplungsträger
    box(0.3, 0.22, 0.4, '#4a5053', 0, 0.62, z - 0.3),
    box(1.5, 0.05, 0.03, WHITE, 0, 1.36, z + 0.02),
    tube(0.1, 0.12, 0.06, 9, lamp, 'z', 0, 3.1, z + 0.86),
    beam([-0.2, 1.5, z + 0.08], [0.35, 2.1, z + 0.36], 0.018, '#101416', 4),
  ];
  for (const s of [-1, 1]) {
    parts.push(box(0.36, 0.2, 0.06, '#23282a', s * 0.76, 1.08, z));
    parts.push(tube(0.075, 0.075, 0.06, 9, lamp, 'z', s * 0.84, 1.08, z - 0.03), tube(0.075, 0.075, 0.06, 9, lamp, 'z', s * 0.66, 1.08, z - 0.03));
  }
  return parts;
}

const bellows = (dir) => merge([
  box(2.3, 2.7, 0.3, '#3a4043', 0, 1.95, dir * (END + 0.14)),
  box(2.4, 2.8, 0.06, '#23282a', 0, 1.95, dir * (END + 0.1)),
  box(2.4, 2.8, 0.06, '#23282a', 0, 1.95, dir * (END + 0.24)),
]);

function pantograph(z) {
  const c = '#5b2f2a';
  return [
    box(1.3, 0.1, 1.5, '#5e6663', 0, 3.62, z),
    ...[-1, 1].flatMap((s) => [
      beam([s * 0.5, 3.66, z + 0.6], [s * 0.4, 4.2, z - 0.7], 0.035, c),
      beam([s * 0.4, 4.2, z - 0.7], [s * 0.35, 4.85, z + 0.25], 0.03, c),
    ]),
    beam([-0.42, 4.2, z - 0.7], [0.42, 4.2, z - 0.7], 0.03, c),
    box(1.5, 0.05, 0.1, '#23282a', 0, 4.88, z + 0.18), box(1.5, 0.05, 0.1, '#23282a', 0, 4.88, z + 0.38),
  ];
}

// Beleuchtete Einstiegsräume hinter den linken Türen
function buildCabin() {
  const parts = [];
  for (const z of DOORS) {
    const l = 2.3; // endet vor den Rädern, die höher reichen als der Boden
    parts.push(
      box(2.7, 0.04, l, '#8d8a80', 0, FLOOR, z), box(2.7, 0.04, l, '#fff6dc', 0, DOOR_TOP + 0.02, z),
      box(0.04, 1.9, l, '#f1dcae', 1.38, 1.55, z), box(0.05, 0.8, 1.0, '#8fb9bb', 1.36, 1.95, z),
      box(2.7, 1.9, 0.04, '#e3c892', 0, 1.55, z - l / 2), box(2.7, 1.9, 0.04, '#e3c892', 0, 1.55, z + l / 2),
      beam([-0.6, FLOOR, z], [-0.6, DOOR_TOP, z], 0.03, '#c8432f'),
    );
    for (const s of [-1, 1]) {
      parts.push(box(1.0, 0.12, 0.46, '#3f6a86', 0.8, 1.06, z + s * 0.85), box(1.0, 0.9, 0.12, '#3f6a86', 0.8, 1.45, z + s * 1.05));
    }
  }
  return merge(parts);
}

// Alle Türflügel eines Wagens, die in dieselbe Richtung gleiten
function buildLeaves(dir) {
  return merge(DOORS.flatMap((z) => {
    const c = z + (dir * DOOR_HALF) / 2;
    const y = (FLOOR + DOOR_TOP) / 2;
    return [
      box(0.05, DOOR_TOP - FLOOR, DOOR_HALF - 0.01, WHITE, -1.44, y, c),
      box(0.02, 1.0, DOOR_HALF - 0.24, '#33505a', -1.47, 1.9, c),
      box(0.03, 0.2, 0.05, '#c8432f', -1.475, 1.25, z + dir * 0.1),
      box(0.02, DOOR_TOP - FLOOR, 0.025, DARK, -1.466, y, z + dir * 0.012),
    ];
  }));
}
