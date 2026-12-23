// Dörfer: Chalets, Ställe, Kirche, Schulhaus und Zäune.
import * as THREE from 'three';
import { COWS, GALLERY, KIDS, STOPS, VILLAGES } from '../route.js';
import { COLOR, box, merge, paint, random } from '../geo.js';
import { frame, nearestRoad, point, without } from './build.js';

const GLASS = '#33474c';
const FRAME = '#f3ead6';
const DARK_WOOD = '#54321f';

// Lokales Koordinatensystem der Häuser: Giebelfront nach +z, Boden y = 0.
// Der Sockel reicht tief in den Boden, damit am Hang nichts schwebt.

/** Dünne Fläche, z. B. Fenster. ry dreht sie von +z weg. */
export function panel(w, h, color, x, y, z, ry = 0) {
  return paint(new THREE.PlaneGeometry(w, h), color).rotateY(ry).translate(x, y, z);
}

/** Giebeldreieck als Prisma, First entlang z. */
export function gable(w, h, l, y, color) {
  const x = w / 2;
  const z = l / 2;
  const p = [
    [-x, 0, z], [x, 0, z], [0, h, z], // vorne
    [x, 0, -z], [-x, 0, -z], [0, h, -z], // hinten
  ].flat();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return paint(g, color).translate(0, y, 0);
}

/** Zwei Dachflächen mit Überstand. w, l: Grundriss, h: Giebelhöhe über y. */
export function roof(w, h, l, y, color, over = 1) {
  const slope = Math.atan2(h, w / 2);
  const length = (w / 2 + over) / Math.cos(slope);
  return [-1, 1].map((side) => {
    const g = new THREE.BoxGeometry(length, 0.24, l + over * 2);
    g.translate(side * length * 0.5, 0.12, 0).rotateZ(-side * slope);
    return paint(g, color).translate(0, y + h, 0);
  });
}

function pushWindow(parts, x, y, z, ry, { shutter, flowers, w = 0.95, h = 1.15 }) {
  const items = [
    panel(w + 0.26, h + 0.26, FRAME, 0, 0, 0.03),
    panel(w, h, GLASS, 0, 0, 0.05),
    panel(0.07, h, FRAME, 0, 0, 0.06),
  ];
  if (shutter) {
    for (const side of [-1, 1]) items.push(panel(0.5, h + 0.24, shutter, side * (w / 2 + 0.4), 0, 0.05));
  }
  if (flowers) {
    items.push(box(w + 0.4, 0.24, 0.3, DARK_WOOD, 0, -h / 2 - 0.24, 0.18));
    items.push(box(w + 0.5, 0.26, 0.36, flowers, 0, -h / 2 - 0.02, 0.2));
  }
  for (const g of items) parts.push(g.rotateY(ry).translate(x, y, z));
}

function chalet({ w, l, wood, shutter, tile, flowers, pitch }) {
  const parts = [
    box(w, 6.4, l, COLOR.plaster, 0, -0.7, 0),
    box(w + 0.24, 2.7, l + 0.24, wood, 0, 3.85, 0),
    gable(w + 0.24, (w / 2) * pitch, l + 0.24, 5.2, wood),
    ...roof(w + 0.24, (w / 2) * pitch, l + 0.24, 5.15, tile, 1.15),
    box(0.7, 1.7, 0.7, COLOR.plaster, w * 0.22, 5.6 + (w / 2) * pitch * 0.7, -l * 0.2),
    // Balkon über die ganze Front.
    box(w + 0.5, 0.14, 1.15, DARK_WOOD, 0, 2.62, l / 2 + 0.6),
    box(w + 0.5, 0.72, 0.08, DARK_WOOD, 0, 3.05, l / 2 + 1.15),
    box(w + 0.3, 0.26, 0.3, flowers, 0, 3.52, l / 2 + 1.2),
    panel(1.1, 2.1, DARK_WOOD, 0, 1.05, l / 2 + 0.04),
  ];
  const front = l / 2 + 0.12;
  const x = w * 0.31;
  for (const wx of [-x, x]) {
    pushWindow(parts, wx, 1.35, l / 2, 0, { shutter });
    pushWindow(parts, wx, 4.15, front, 0, { shutter });
  }
  pushWindow(parts, 0, 4.15, front, 0, { shutter });
  pushWindow(parts, 0, 5.2 + (w / 2) * pitch * 0.36, front, 0, { shutter: null, w: 0.85, h: 0.85 });
  for (const side of [-1, 1]) {
    for (const wz of [-l * 0.27, l * 0.2]) {
      pushWindow(parts, (side * w) / 2, 1.35, wz, (side * Math.PI) / 2, { shutter });
      pushWindow(parts, side * (w / 2 + 0.12), 4.0, wz, (side * Math.PI) / 2, { shutter, flowers });
    }
    pushWindow(parts, side * w * 0.24, 4.0, -front, Math.PI, { shutter, flowers });
    pushWindow(parts, side * w * 0.24, 1.35, -l / 2, Math.PI, { shutter });
  }
  return { mesh: merge(parts), w: w + 1.6, l: l + 2.2 };
}

function barn() {
  const w = 7.4;
  const l = 10;
  const parts = [
    box(w, 5, l, '#9c9284', 0, -1.4, 0),
    box(w + 0.2, 2.9, l + 0.2, '#6a4229', 0, 2.5, 0),
    gable(w + 0.2, 2.3, l + 0.2, 3.95, '#5f3a22'),
    ...roof(w + 0.2, 2.3, l + 0.2, 3.9, '#5b4a44', 0.9),
    panel(3, 2.7, '#3f2718', 0, 1.6, l / 2 + 0.13),
    panel(0.12, 2.7, '#8a5c38', 0, 1.6, l / 2 + 0.15),
  ];
  for (let x = -3; x <= 3; x += 1) parts.push(panel(0.07, 1.2, '#3f2718', x, 3.3, l / 2 + 0.14));
  return { mesh: merge(parts), w: w + 1.4, l: l + 1.4 };
}

function church() {
  const plaster = '#f6eedd';
  const slate = '#6b3d38';
  const parts = [
    box(8.4, 9.6, 14, plaster, 0, 1.6, -4),
    gable(8.4, 5, 14, 6.4, plaster).translate(0, 0, -4),
    ...roof(8.4, 5, 14, 6.3, COLOR.roof, 0.7).map((g) => g.translate(0, 0, -4)),
    // Turm mit spitzem Helm.
    box(4.6, 19, 4.6, plaster, 0, 6.5, 5),
    box(5, 0.4, 5, '#cbbfa8', 0, 16.1, 5),
    paint(new THREE.ConeGeometry(3.55, 13.5, 4).rotateY(Math.PI / 4), slate).translate(0, 23, 5),
    paint(new THREE.IcosahedronGeometry(0.34), '#e8b04a').translate(0, 30, 5),
    box(0.12, 1.7, 0.12, '#e8b04a', 0, 30.8, 5),
    box(0.8, 0.12, 0.12, '#e8b04a', 0, 31.1, 5),
    panel(1.7, 2.9, DARK_WOOD, 0, 1.45, 7.34),
  ];
  for (const ry of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const [nx, nz] = [Math.sin(ry), Math.cos(ry)];
    parts.push(panel(1, 2, '#3b3230', nx * 2.34, 10.2, 5 + nz * 2.34, ry));
  }
  for (const side of [-1, 1]) {
    for (const z of [-9, -5.5, -2]) {
      parts.push(panel(1.1, 3.2, '#4d6a72', side * 4.24, 3.4, z, (side * Math.PI) / 2));
    }
  }
  return merge(parts);
}

function school() {
  const w = 19;
  const parts = [
    box(w, 10.4, 9.5, '#f0e2c4', 0, 2, 0),
    box(w + 0.2, 1, 9.7, '#a89c8a', 0, 0.2, 0),
    // First quer zur Front: Dach und Giebel um 90 Grad gedreht.
    gable(9.5, 3.6, w, 7.2, '#f0e2c4').rotateY(Math.PI / 2),
    ...roof(9.5, 3.6, w, 7.1, '#8a4a36', 0.9).map((g) => g.rotateY(Math.PI / 2)),
    box(2.2, 2.6, 2.2, '#f0e2c4', 0, 11.6, 0),
    paint(new THREE.ConeGeometry(2, 2.6, 4).rotateY(Math.PI / 4), '#8a4a36').translate(0, 14.2, 0),
    box(3.4, 0.24, 1.8, '#a89c8a', 0, 3.1, 5.4),
    panel(1.9, 2.5, DARK_WOOD, 0, 1.35, 4.9),
  ];
  for (let i = -3; i <= 3; i++) {
    for (const y of [2.1, 5.4]) {
      if (i === 0 && y < 3) continue;
      pushWindow(parts, i * 2.5, y, 4.75, 0, { shutter: i ? '#3f6f5a' : null, w: 1.05, h: 1.6 });
    }
  }
  for (const side of [-1, 1]) {
    for (const z of [-2.4, 2.4]) {
      for (const y of [2.1, 5.4]) {
        pushWindow(parts, side * w / 2, y, z, (side * Math.PI) / 2, { shutter: '#3f6f5a', w: 1.05, h: 1.6 });
      }
    }
  }
  return merge(parts);
}

const CHALETS = [
  { w: 8.6, l: 9.6, wood: '#8a5430', shutter: COLOR.red, tile: COLOR.roof, flowers: '#d4443a', pitch: 0.52 },
  { w: 9.8, l: 10.4, wood: '#6e4227', shutter: COLOR.red, tile: '#5d4640', flowers: '#e06a5a', pitch: 0.46 },
  { w: 7.8, l: 8.8, wood: '#a06a3e', shutter: '#2f6549', tile: '#6b3f34', flowers: '#d4443a', pitch: 0.6 },
  { w: 9, l: 11, wood: '#7a4b2c', shutter: '#b8402c', tile: '#6b3f34', flowers: '#e8a0a0', pitch: 0.5 },
  { w: 8.2, l: 9, wood: '#95603a', shutter: COLOR.red, tile: COLOR.roof, flowers: '#c8321f', pitch: 0.55 },
  { w: 8.8, l: 9.4, wood: '#ead9b8', shutter: '#3f6f5a', tile: '#8a4a36', flowers: '#c8321f', pitch: 0.62 },
];

/** Sitzt der Grundriss überall mindestens gap Meter neben jeder Strasse? */
function clearOfRoad(matrix, w, l, gap) {
  const v = new THREE.Vector3();
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [-1, 0], [1, 0]]) {
    v.set((x * w) / 2, 0, (z * l) / 2).applyMatrix4(matrix);
    const n = nearestRoad(v.x, v.z, 60);
    if (n && n.dist < gap) return false;
  }
  return true;
}

export function buildVillages(ctx) {
  const { sections, signs, heightAt, taken, railZone } = ctx;
  const r = random(41);

  /** Setzt ein Haus auf mittlere Bodenhöhe und merkt sich den Platz. */
  const settle = (geometry, matrix, s, radius) => {
    const v = new THREE.Vector3().setFromMatrixPosition(matrix);
    matrix.setPosition(v.x, heightAt(v.x, v.z), v.z);
    sections.solid(s).add(geometry, matrix);
    taken.push({ x: v.x, z: v.z, r: radius });
    return matrix;
  };

  for (const village of VILLAGES) {
    if (!village.church) continue;
    const m = settle(church(), frame(village.church + 4, -25, 0, 1.0), village.church, 14);
    for (const ry of [0, Math.PI / 2, -Math.PI / 2]) {
      const clock = new THREE.Matrix4().makeRotationY(ry);
      clock.setPosition(Math.sin(ry) * 2.36, 13.6, 5 + Math.cos(ry) * 2.36);
      signs.face('clock', 2.5, 2.5, m.clone().multiply(clock));
    }
  }

  const hall = settle(school(), frame(1366, -19, 0, 0.95), 1366, 14);
  signs.face('school', 6.6, 1.19, hall.clone().multiply(new THREE.Matrix4().makeTranslation(0, 3.85, 4.86)));
  signs.face('clock', 1.5, 1.5, hall.clone().multiply(new THREE.Matrix4().makeTranslation(0, 11.7, 1.12)));

  const prototypes = CHALETS.map(chalet);
  const stable = barn();
  const free = (x, z, radius) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + radius);

  const tryHouse = (house, s, d, yaw, radius = 7) => {
    if (d > 0 && s > railZone.from && d < railZone.right + 8) return false;
    if (d > 0 && STOPS.some((stop) => s > stop.s - 20 && s < stop.s + 40) && d < 17) return false;
    if (d > 0 && s > 1676 && s < 1736 && d < 52) return false; // Einfahrt zum Hof
    const p = point(s, d);
    if (!free(p[0], p[2], radius)) return false;
    const matrix = frame(s, d, 0, yaw);
    if (!clearOfRoad(matrix, house.w, house.l, 8.6)) return false;
    settle(house.mesh, matrix, s, radius);
    return true;
  };

  // Fester Platz im Dorf gegenüber der Kirche, sonst klafft dort eine Lücke.
  tryHouse(prototypes[3], 1757, 18, -1.15);

  // Reihen parallel zur Strasse, nach hinten lockerer.
  for (const village of VILLAGES) {
    for (const row of [15, 33, 52]) {
      for (const side of [-1, 1]) {
        const gap = (row === 15 ? 17 : 21) / village.density;
        for (let s = village.from + r() * 10; s < village.to; s += gap * (0.85 + r() * 0.5)) {
          if (r() < (row > 40 ? 0.45 : 0.12)) continue;
          const d = side * (row + (r() - 0.3) * 5 + (side > 0 && s > railZone.from ? 34 : 0));
          // Front zur Strasse und etwas dem ankommenden Bus entgegen.
          const yaw = -side * (Math.PI / 2 - 0.35 - r() * 0.5);
          tryHouse(prototypes[Math.floor(r() * prototypes.length)], s, d, yaw);
        }
      }
    }
  }

  // Einzelne Ställe draussen auf den Wiesen.
  for (const [s, d] of [[268, -34], [430, -30], [560, -38], [655, -31], [880, 31], [1235, -33], [1452, -36], [1530, -30], [1590, 34], [1880, -34], [1712, 58]]) {
    tryHouse(stable, s, d, -Math.sign(d) * (0.9 + r() * 0.4), 8);
  }

  buildFences(ctx, r);
}

/** Weidezäune auf der Bergseite, offen wo die Herde kreuzt. */
function buildFences({ sections, heightAt, taken }, r) {
  const wood = '#a07a52';
  const cowGaps = COWS.map((c) => [c.s - 14, c.s + 14]);
  const runs = [
    [215, 345, -10.2], [395, 700, -10.4], [440, 640, 9.6], [1215, 1284, -10.4], [KIDS.s - 24, KIDS.s + 24, 10.4],
    [1425, 1660, -10.6], [1480, 1668, 9.8], [1838, 1950, -10.4],
  ];
  for (const [from, to, d] of runs) {
    for (const [a, b] of without(from, to, [...cowGaps, [GALLERY.from - 36, GALLERY.to + 36]])) {
      const n = Math.max(1, Math.round((b - a) / 3.2));
      let last = null;
      for (let i = 0; i <= n; i++) {
        const s = a + ((b - a) * i) / n;
        const p = point(s, d);
        const blocked = taken.some((t) => Math.hypot(t.x - p[0], t.z - p[2]) < t.r - 1);
        if (blocked) {
          last = null;
          continue;
        }
        p[1] = heightAt(p[0], p[2]);
        const tris = sections.solid(s);
        tris.add(FENCE_POST, frame(s, d, p[1] - point(s, d)[1], r() * 0.3));
        if (last) for (const h of [0.5, 0.92]) plank(tris, last, p, h, wood);
        last = p;
      }
    }
  }
}

const FENCE_POST = box(0.13, 1.5, 0.13, '#7d5a3a', 0, 0.45, 0);

/** Latte zwischen zwei Pfosten: zwei senkrechte Flächen und eine Oberkante. */
function plank(tris, a, b, h, color) {
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const nx = (-(b[2] - a[2]) / len) * 0.05;
  const nz = ((b[0] - a[0]) / len) * 0.05;
  const at = (p, side, y) => [p[0] + nx * side, p[1] + h + y, p[2] + nz * side];
  tris.quad(at(a, 1, -0.07), at(b, 1, -0.07), at(b, 1, 0.07), at(a, 1, 0.07), color);
  tris.quad(at(b, -1, -0.07), at(a, -1, -0.07), at(a, -1, 0.07), at(b, -1, 0.07), color);
  tris.quad(at(a, 1, 0.07), at(b, 1, 0.07), at(b, -1, 0.07), at(a, -1, 0.07), color);
}
