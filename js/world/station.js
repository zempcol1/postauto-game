// Der Hauptbahnhof, für ein Dorf eine Nummer zu gross: Fassade quer über den
// Gleisen, Perronhalle, Vorplatz. Die S-Bahn steht auf Gleis 1 (d = RAIL.d).
// Zwischen Strasse und Gleis 1 bleibt alles niedrig, damit man sie immer sieht.
import * as THREE from 'three';
import { RAIL } from '../route.js';
import { COLOR, box, merge, paint } from '../geo.js';
import { Tris, frame, point, walk } from './build.js';
import { gable, panel, roof } from './houses.js';
import { HALL, PLATFORM_TOP, STATION, sidingD } from './rail.js';

const STONE = '#f5dcb0';
const TRIM = '#f8ead0';
const BASE = '#b09f88';
const COPPER = '#6fa391';
const COPPER_DARK = '#5a8b7c';
const GLASS = '#33474c';
const IRON = '#3f5d58';
const GOLD = '#e8b04a';

const D = RAIL.d;
const TRACK_2 = sidingD(STATION.face);
const EDGE = 1.62; // Perronkante ab Gleismitte
const STOP_S = 2210;

export function buildStation(ctx) {
  buildForecourt(ctx);
  buildPlatforms(ctx);
  buildHall(ctx);
  buildFacade(ctx);
  furnish(ctx);
}

function buildForecourt({ sections }) {
  sections.each('ground', RAIL.platform[0] - 8, STATION.face, (tris, a, b) => {
    let i = 0;
    // Plattenbänder in zwei Tönen, damit der Platz nicht leer wirkt.
    walk(a, b, 4, (s0, s1) => {
      tris.strip(s0, s1, 4, [4.9, 0.006], [16.7, 0.05], i++ % 2 ? '#c4b8a4' : '#b7ab98');
    });
  });
}

function buildPlatforms({ sections }) {
  const platform = (from, to, left, right, edges) => {
    sections.each('solid', from, to, (tris, a, b) => {
      tris.extrude(a, b, 6, [[left, -0.3], [right, -0.3], [right, PLATFORM_TOP], [left, PLATFORM_TOP]], [null, '#8d8274', '#cdc1ab', '#a39786']);
      for (const d of edges) {
        tris.strip(a, b, 6, [d - 0.1, PLATFORM_TOP + 0.012], [d + 0.1, PLATFORM_TOP + 0.012], COLOR.marking);
      }
    });
  };
  const to = STATION.face - 0.6;
  platform(RAIL.platform[0], to, 16.6, D - EDGE, [D - EDGE - 0.5]);
  platform(RAIL.platform[0] + 4, to, D + EDGE, TRACK_2 - EDGE, [D + EDGE + 0.5, TRACK_2 - EDGE - 0.5]);
}

/** Tonnengewölbe aus Glas und Eisen über Mittelperron und Gleis 2. */
function buildHall({ sections, signs }) {
  const left = D + 3;
  const right = TRACK_2 + 4.8;
  const middle = (left + right) / 2;
  const half = (right - left) / 2;
  const spring = 5;
  const rise = 3.9;
  const arc = (grow = 0) => Array.from({ length: 11 }, (_, i) => {
    const a = (Math.PI * i) / 10;
    return [middle + Math.cos(a) * (half + grow), spring + Math.sin(a) * (rise + grow)];
  });
  const { from, to } = HALL;
  const bay = (to - from) / 6;
  const skin = arc();
  const back = [...skin].reverse();

  // Glasflächen ohne Schattenwurf, sonst stünde die S-Bahn im Dunkeln.
  const glass = sections.ground(from + 1);
  walk(from, to, bay / 2, (s0, s1) => {
    const tone = skin.map((_, i) => ((i + Math.round(s0 / (bay / 2))) % 2 ? '#a8cfc6' : '#bfddd3'));
    glass.extrude(s0, s1, 9, skin, tone, { closed: false });
    glass.extrude(s0, s1, 9, back, '#9dc0b8', { closed: false });
  });
  // Stirnseite: Fächer aus Glas mit eisernen Speichen.
  const hub = [middle, spring];
  for (let i = 0; i < skin.length - 1; i++) {
    const [h, p, q] = [hub, skin[i], skin[i + 1]].map(([d, y]) => point(from, d, y));
    glass.tri(h, p, q, i % 2 ? '#d9ebe0' : '#a8cfc6');
    glass.tri(h, q, p, '#9dc0b8');
  }

  const iron = sections.solid(from + 1);
  const outer = arc(0.16);
  walk(from, to + 0.01, bay, (s) => {
    iron.extrude(s - 0.16, s + 0.16, 1, outer, IRON, { closed: false });
    iron.extrude(s - 0.17, s + 0.17, 1, [[left, spring - 0.14], [right, spring - 0.14], [right, spring + 0.14], [left, spring + 0.14]], IRON);
    for (const d of [left + 0.3, right - 0.3]) iron.add(COLUMN, frame(s, d));
  });
  for (let i = 1; i < skin.length - 1; i += 1) {
    const a = Math.atan2(skin[i][1] - spring, skin[i][0] - middle);
    const n = [Math.cos(a), Math.sin(a)];
    const tip = skin[i];
    const w = 0.07;
    iron.quad(
      point(from - 0.05, hub[0] + n[1] * w, hub[1] - n[0] * w), point(from - 0.05, tip[0] + n[1] * w, tip[1] - n[0] * w),
      point(from - 0.05, tip[0] - n[1] * w, tip[1] + n[0] * w), point(from - 0.05, hub[0] - n[1] * w, hub[1] + n[0] * w), IRON,
    );
  }
  // Lüftungsaufsatz auf dem First.
  const peak = spring + rise;
  iron.extrude(from, to, 9, [[middle - 1, peak - 0.3], [middle + 1, peak - 0.3], [middle + 1, peak + 0.45], [middle, peak + 0.8], [middle - 1, peak + 0.45]],
    [null, TRIM, COPPER, COPPER_DARK, TRIM]);

  signs.post('trackOne', from - 0.35, left + 2.1, 4.3, 3.6, 0.72, { poles: [] });
  signs.post('trackTwo', from - 0.35, right - 2.6, 4.3, 3.6, 0.72, { poles: [] });
}

const COLUMN = merge([
  box(0.28, 5, 0.28, IRON, 0, 2.5, 0),
  box(0.6, 0.5, 0.6, BASE, 0, PLATFORM_TOP + 0.2, 0),
  box(0.7, 0.2, 0.5, IRON, 0, 4.7, 0),
]);

// --- Fassade ---------------------------------------------------------------
// Lokale Koordinaten: x quer (Mitte zwischen den Gleisen), Front nach +z.

const WIDTH = 35;
const WALL = 13.4; // Höhe bis zum Gesims
const OPENINGS = [
  { x: D - STATION.d, half: 3.3, spring: 5.1 },
  { x: TRACK_2 - STATION.d, half: 3.3, spring: 5.1 },
];

/** Rand einer Durchfahrt von links unten über den Bogen nach rechts unten. */
function archPath({ x, half, spring }) {
  const path = [[x - half, -0.5]];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * (1 - i / 10);
    path.push([x + Math.cos(a) * half, spring + Math.sin(a) * half]);
  }
  path.push([x + half, -0.5]);
  return path;
}

function facadeWall() {
  const tris = new Tris();
  const far = -STATION.depth;
  // Wandstück als Rechteck oder Bogenfeld, vorne und hinten.
  const both = (points, color) => {
    tris.quad(...points.map(([x, y]) => [x, y, 0]), color);
    tris.quad(...[...points].reverse().map(([x, y]) => [x, y, far]), color);
  };
  let x = -WIDTH / 2;
  for (const opening of [...OPENINGS, null]) {
    const end = opening ? opening.x - opening.half : WIDTH / 2;
    both([[x, -0.5], [end, -0.5], [end, WALL], [x, WALL]], STONE);
    if (!opening) break;
    const path = archPath(opening);
    for (let i = 0; i < path.length - 1; i++) {
      const [a, b] = [path[i], path[i + 1]];
      if (b[0] > a[0]) both([a, b, [b[0], WALL], [a[0], WALL]], STONE);
      // Laibung der Durchfahrt.
      tris.quad([...a, 0], [...a, far], [...b, far], [...b, 0], i % 2 ? '#c9ae82' : '#d2b98d');
      // Vorstehender Bogenrand.
      const grow = ([px, py]) => [opening.x + (px - opening.x) * 1.14, py > opening.spring ? opening.spring + (py - opening.spring) * 1.14 : py];
      tris.quad([...a, 0.14], [...b, 0.14], [...grow(b), 0.14], [...grow(a), 0.14], TRIM);
    }
    x = opening.x + opening.half;
  }
  for (const side of [-1, 1]) {
    const e = (side * WIDTH) / 2;
    const corners = [[e, -0.5, 0], [e, -0.5, far], [e, WALL, far], [e, WALL, 0]];
    tris.quad(...(side > 0 ? corners : corners.reverse()), STONE);
  }
  return tris.geometry();
}

/** Hohes Fenster mit hellem Rahmen und Bogenabschluss. */
function tallWindow(parts, w, h, x, y, z, ry = 0) {
  const add = (g) => parts.push(g.rotateY(ry).translate(x, y, z));
  add(panel(w + 0.4, h + 0.4, TRIM, 0, 0, 0.05));
  add(panel(w, h, GLASS, 0, 0, 0.08));
  add(panel(0.09, h, TRIM, 0, 0, 0.1));
  add(panel(w, 0.09, TRIM, 0, h * 0.18, 0.1));
}

function facade() {
  const depth = STATION.depth;
  const mid = -depth / 2;
  const attic = 23;
  const parts = [
    facadeWall(),
    // Gesims, Attika und Giebel mit Kupferdach.
    box(WIDTH + 0.9, 0.55, depth + 1.1, TRIM, 0, WALL + 0.2, mid),
    box(attic, 3.4, depth, STONE, 0, WALL + 2.1, mid),
    box(attic + 0.7, 0.45, depth + 0.9, TRIM, 0, WALL + 3.9, mid),
    gable(attic, 5.4, depth, WALL + 4.1, STONE).translate(0, 0, mid),
    ...roof(attic, 5.4, depth, WALL + 4.1, COPPER, 0.9).map((g) => g.translate(0, 0, mid)),
    // Steinring um die grosse Uhr.
    paint(new THREE.CylinderGeometry(3.45, 3.45, 0.6, 20).rotateX(Math.PI / 2), TRIM).translate(0, CLOCK_Y, 0.2),
    // Fahnenmast auf dem First, mit Schweizer Fahne.
    box(0.14, 5.4, 0.14, '#d8d3c8', 0, WALL + 12, -0.4),
  ];
  for (const ry of [0, Math.PI]) {
    const push = (w, h, color, x, y, z) => parts.push(panel(w, h, color, x, y, z).rotateY(ry).translate(0, WALL + 13.2, -0.4));
    const dir = ry ? -1 : 1;
    push(2.7, 2.7, COLOR.red, dir * 1.45, 0, 0.02);
    push(1.7, 0.52, '#ffffff', dir * 1.45, 0, 0.05);
    push(0.52, 1.7, '#ffffff', dir * 1.45, 0, 0.05);
  }
  // Pilaster und Sockel.
  for (const x of [-9.2, -0.95, 0.95, 9.2]) {
    parts.push(box(0.75, WALL - 4, 0.36, TRIM, x, (WALL - 4) / 2, 0.14));
    parts.push(box(1, 0.9, 0.5, BASE, x, 0.45, 0.18));
  }
  tallWindow(parts, 1, 3.6, 0, 4.4, 0);
  for (const x of [5.2, 7.4, 9.6]) for (const side of [-1, 1]) tallWindow(parts, 1.1, 1.8, side * x, WALL + 2, 0);

  // Ecktürme mit Kupferhauben.
  for (const side of [-1, 1]) {
    const x = side * (WIDTH / 2 - 2.7);
    const z = -2.4;
    const size = 5.8;
    const top = 18.4;
    parts.push(
      box(size, top + 0.6, size, STONE, x, top / 2 - 0.3, z),
      box(size + 0.3, 1.3, size + 0.3, BASE, x, 0.4, z),
      box(size + 0.8, 0.5, size + 0.8, TRIM, x, WALL + 0.2, z),
      box(size + 0.9, 0.6, size + 0.9, TRIM, x, top, z),
      paint(new THREE.CylinderGeometry(2.5, 4.3, 2.6, 4).rotateY(Math.PI / 4), COPPER).translate(x, top + 1.6, z),
      paint(new THREE.ConeGeometry(2.5, 5, 4).rotateY(Math.PI / 4), COPPER_DARK).translate(x, top + 5.4, z),
      paint(new THREE.IcosahedronGeometry(0.4), GOLD).translate(x, top + 8.1, z),
    );
    const front = z + size / 2;
    tallWindow(parts, 1.5, 2.6, x, 15, front);
    tallWindow(parts, 1.5, 3, x, 9.2, front);
    parts.push(panel(3.1, 4.7, TRIM, x, 2.35, front + 0.17), panel(2.5, 4.2, '#54321f', x, 2.1, front + 0.19));
    for (const y of [15, 9.2, 4]) tallWindow(parts, 1.5, 2.6, x + (side * size) / 2, y, z, (side * Math.PI) / 2);
    for (const y of [4, 9.2]) tallWindow(parts, 1.5, 2.6, (side * WIDTH) / 2, y, -8.6, (side * Math.PI) / 2);
  }
  return merge(parts);
}

const CLOCK_Y = WALL + 4.6;

function buildFacade({ sections, signs, taken }) {
  const place = frame(STATION.face, STATION.d);
  sections.solid(STATION.face).add(facade(), place);
  const at = (x, y, z) => place.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
  signs.face('clock', 6, 6, at(0, CLOCK_Y, 0.54));
  signs.face('lettering', 21, 2.31, at(0, WALL - 1.6, 0.2));
  for (let d = STATION.d - 15; d <= STATION.d + 16; d += 7.5) {
    const p = point(STATION.face + 6, d);
    taken.push({ x: p[0], z: p[2], r: 10 });
  }
}

// --- Kleinkram auf dem Platz -----------------------------------------------

function lamp() {
  const parts = [
    box(0.14, 4.6, 0.14, IRON, 0, 2.3, 0),
    box(0.4, 0.5, 0.4, IRON, 0, 0.25, 0),
    box(1.5, 0.1, 0.1, IRON, 0, 4.4, 0),
  ];
  for (const x of [-0.72, 0.72]) parts.push(paint(new THREE.IcosahedronGeometry(0.32), '#fff3d2').translate(x, 4.05, 0));
  return merge(parts);
}

function bench() {
  return merge([
    box(0.5, 0.08, 2.4, '#b07a48', 0, 0.46, 0),
    box(0.07, 0.4, 2.4, '#b07a48', -0.24, 0.8, 0),
    box(0.4, 0.44, 0.1, COLOR.ink, 0, 0.22, -0.9),
    box(0.4, 0.44, 0.1, COLOR.ink, 0, 0.22, 0.9),
  ]);
}

function flowerTub(color) {
  return merge([
    paint(new THREE.CylinderGeometry(1, 0.75, 0.75, 8), '#a89c8a').translate(0, 0.37, 0),
    paint(new THREE.IcosahedronGeometry(0.92), COLOR.forestLight).scale(1, 0.55, 1).translate(0, 0.8, 0),
    ...[[0.4, 0.3], [-0.45, 0.2], [0, -0.45], [0.1, 0.05]].map(([x, z]) => (
      paint(new THREE.IcosahedronGeometry(0.34), color).translate(x, 1.12, z))),
  ]);
}

/** Velo, Längsachse z. */
function bike(color) {
  const parts = [];
  for (const z of [-0.52, 0.52]) {
    parts.push(paint(new THREE.TorusGeometry(0.33, 0.035, 3, 10).rotateY(Math.PI / 2), COLOR.ink).translate(0, 0.35, z));
  }
  const bar = (length, angle, y, z) => paint(new THREE.BoxGeometry(0.05, 0.05, length), color).rotateX(angle).translate(0, y, z);
  parts.push(
    bar(0.8, 0, 0.78, 0.02), bar(0.72, 0.85, 0.55, -0.02), bar(0.62, -1.2, 0.6, 0.34), bar(0.7, 1.25, 0.66, -0.44),
    box(0.16, 0.07, 0.3, COLOR.ink, 0, 0.93, 0.28), box(0.5, 0.05, 0.05, COLOR.ink, 0, 1, -0.36),
  );
  return merge(parts);
}

function furnish({ sections }) {
  const set = (geometry, s, d, h = 0, yaw = 0) => sections.solid(s).add(geometry, frame(s, d, h, yaw));
  // Rechts nur ausserhalb der Sichtachse auf die S-Bahn, links durchgehend.
  const light = lamp();
  for (let s = 2128; s < 2262; s += 22) set(light, s, -6.4);
  for (const s of [2236, 2254]) set(light, s, 6.6);
  for (const s of [2164, 2184]) set(light, s, D + 5, PLATFORM_TOP);

  const seat = bench();
  for (const s of [2162, 2176, 2190, 2238, 2250]) set(seat, s, 17.3, PLATFORM_TOP);
  for (const s of [2170, 2206, 2222, 2240]) set(seat, s, D + 5, PLATFORM_TOP);

  const tubs = [flowerTub('#d4443a'), flowerTub('#f0c9c4')];
  [[2156, 14.6], [2168, 14.6], [2180, 14.6], [2192, 14.6], [2248, 14.6], [2257, 9.4], [2257, 16.2]]
    .forEach(([s, d], i) => set(tubs[i % 2], s, d));

  // Veloständer, zwei Plätze leer.
  const colors = [COLOR.red, '#3f6f8a', '#5d8a43', '#d8d3c8'];
  const rack = box(0.08, 0.5, 6.6, '#8b8f86', 0, 0.25, 0);
  set(rack, STOP_S + 31, 12.2);
  [0, 1, 3, 4, 6].forEach((slot, i) => set(bike(colors[i % 4]), STOP_S + 28.2 + slot * 0.95, 12.7, 0, Math.PI / 2 + 0.12));
}
