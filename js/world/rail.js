// Bahnlinie rechts der Strasse: Tunnelportal, Gleis, Fahrleitung, Bahnhof.
import * as THREE from 'three';
import { RAIL, STOPS } from '../route.js';
import { COLOR, box, merge, paint } from '../geo.js';
import { ROAD_TO, frame, point, walk } from './build.js';
import { PORTAL_HILL } from './terrain.js';

const D = RAIL.d;
const STONE = '#b5a58f';
const STONE_DARK = '#94846f';
const DARK = '#141a1c';

export const RAIL_TOP = 0.24; // Schienenoberkante über der Fahrbahnhöhe
export const PLATFORM_TOP = 0.4;

export function buildRailway(ctx) {
  buildTrack(ctx);
  buildPortal(ctx);
  buildStation(ctx);
  return buildWires(ctx);
}

function buildTrack({ sections }) {
  sections.each('ground', RAIL.from - 26, ROAD_TO, (tris, from, to) => {
    const profile = [[D + 2.5, -0.3], [D + 1.75, 0.1], [D - 1.75, 0.1], [D - 2.5, -0.3]];
    tris.extrude(from, to, 6, profile, '#9a8b7c', { closed: false });
    walk(from, to, 1.15, (s) => {
      // Schwelle: nur Oberseite und Stirnfläche, mehr sieht man nie.
      const [a, b, c, d] = [[0, -1.3], [0, 1.3], [0.42, 1.3], [0.42, -1.3]].map(([ds, dd]) => point(s + ds, D + dd, 0.15));
      tris.quad(a, b, c, d, '#6b5646');
      const low = [a, b].map((p) => [p[0], p[1] - 0.08, p[2]]);
      tris.quad(low[0], low[1], b, a, '#4f3f34');
    });
    for (const x of [-0.72, 0.72]) {
      tris.extrude(from, to, 6, [
        [D + x + 0.05, 0.13], [D + x + 0.05, RAIL_TOP], [D + x - 0.05, RAIL_TOP], [D + x - 0.05, 0.13],
      ], ['#6f5a50', '#d8d3c8', '#6f5a50'], { closed: false });
    }
  });
}

/** Portal aus Naturstein mit Rundbogen; dahinter eine dunkle Röhre. */
function buildPortal({ sections }) {
  const tris = sections.solid(RAIL.from - 1);
  const s = RAIL.from;
  const half = 2.75;
  const spring = 3.6; // Höhe des Bogenansatzes
  const top = 9.2;
  const left = D - 8.2;
  const arch = [];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * (i / 10);
    arch.push([D + Math.cos(a) * half, spring + Math.sin(a) * half]);
  }
  // Die Mauer fällt seitlich mit dem Hügel ab.
  const crown = (d) => Math.min(top, Math.max(0.2, PORTAL_HILL.rise(s - 0.5, d) + 0.7));
  const face = (points, color, offset = 0) => {
    const p = points.map(([d, h]) => point(s + offset, d, h));
    for (let i = 1; i < p.length - 1; i++) tris.tri(p[0], p[i], p[i + 1], color);
  };
  const front = (points, color) => {
    // Die Vorderseite schaut in Fahrtrichtung, darum umgekehrter Umlaufsinn.
    face([...points].reverse(), color, 0.35);
  };
  const cap = (a, b) => tris.extrude(s - 0.5, s + 0.65, 2, [[a, crown(a)], [b, crown(b)], [b, crown(b) + 0.35], [a, crown(a) + 0.35]], '#cbbca4');
  const wall = (from, to, n) => walk(from, to, (to - from) / n, (a, b) => {
    front([[a, -0.4], [b, -0.4], [b, crown(b)], [a, crown(a)]], Math.round(b * 3) % 2 ? STONE : '#ab9b85');
    cap(a, b);
  });
  wall(left, D - half, 3);
  wall(D + half, PORTAL_HILL.right - 1, 9);
  cap(D - half, D + half);
  for (let i = 0; i < arch.length - 1; i++) {
    const [a, b] = [arch[i + 1], arch[i]];
    front([a, b, [b[0], top], [a[0], top]], STONE);
    // Bogensteine, leicht vorstehend, und Laibung.
    const out = (p) => [D + (p[0] - D) * 1.22, spring + (p[1] - spring) * 1.22];
    const ring = [a, b, out(b), out(a)].map(([d, h]) => point(s + 0.5, d, h)).reverse();
    tris.quad(...ring, i % 2 ? '#cbbca4' : STONE_DARK);
  }
  const tube = [[D + half, -0.3], ...arch, [D - half, -0.3]];
  walk(s - 26, s + 0.5, 6, (s0, s1) => {
    for (let i = 0; i < tube.length - 1; i++) {
      const [a, b] = [tube[i], tube[i + 1]];
      const tone = s1 > s - 1 ? '#3b3632' : DARK;
      tris.quad(point(s0, ...a), point(s0, ...b), point(s1, ...b), point(s1, ...a), tone);
      tris.quad(point(s0, ...a), point(s1, ...a), point(s1, ...b), point(s0, ...b), DARK);
    }
  });
  // Schwarzer Abschluss tief im Berg.
  face(tube, DARK, -26);
}

/** Masten in solid, Drähte als ein einziges Linien-Objekt. */
function buildWires({ sections }) {
  const mast = merge([
    box(0.24, 7.4, 0.24, '#8b8f86', 2.9, 3.5, 0),
    box(3.1, 0.1, 0.1, '#8b8f86', 1.4, 6.7, 0),
    box(2.4, 0.08, 0.08, '#8b8f86', 1.75, 6.15, 0),
    box(0.12, 0.5, 0.12, '#7a4a38', 0.1, 6.4, 0),
  ]);
  const line = [];
  let last = null;
  for (let s = RAIL.from + 18; s < ROAD_TO; s += 42) {
    sections.solid(s).add(mast, frame(s, D));
    const now = [point(s, D, 5.6), point(s, D, 6.6)];
    if (last) {
      line.push(...last[0], ...now[0]);
      // Tragseil hängt in der Mitte durch.
      const sag = point(s - 21, D, 5.95);
      line.push(...last[1], ...sag, ...sag, ...now[1]);
    }
    last = now;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#4a4744' }));
}

function buildStation({ sections, signs, taken }) {
  const [from, to] = RAIL.platform;
  const edge = D - 1.62;
  sections.each('ground', from - 6, to + 6, (tris, a, b) => {
    // Vorplatz zwischen Haltestelle und Perron.
    tris.strip(a, b, 6, [4.9, 0.006], [16.6, 0.1], '#b8ad9c');
  });
  sections.each('solid', from, to, (tris, a, b) => {
    tris.extrude(a, b, 6, [[16.6, -0.3], [edge, -0.3], [edge, PLATFORM_TOP], [16.6, PLATFORM_TOP]], [null, '#8d8274', '#c9bda8', '#a39786']);
    tris.strip(a, b, 6, [edge - 0.62, PLATFORM_TOP + 0.012], [edge - 0.42, PLATFORM_TOP + 0.012], COLOR.marking);
  });

  // Perrondach auf Stützen.
  const roofFrom = 2196;
  const roofTo = 2256;
  const tris = sections.solid(roofFrom);
  tris.extrude(roofFrom, roofTo, 6, [[16.1, 3.75], [18.2, 3.5], [20.3, 3.75], [20.3, 3.95], [18.2, 3.72], [16.1, 3.95]],
    ['#d8ccb6', '#d8ccb6', '#f0e6d2', '#8a4a36', '#8a4a36', '#f0e6d2']);
  const pillar = merge([
    box(0.2, 3.5, 0.2, '#3f5d58', 0, 1.75, 0),
    box(3.4, 0.14, 0.14, '#3f5d58', 0, 3.44, 0),
  ]);
  const bench = merge([
    box(0.5, 0.08, 2.4, '#b07a48', 0, 0.46, 0),
    box(0.07, 0.4, 2.4, '#b07a48', 0, 0.8, 0),
    box(0.4, 0.44, 0.1, COLOR.ink, 0, 0.22, -0.9),
    box(0.4, 0.44, 0.1, COLOR.ink, 0, 0.22, 0.9),
  ]);
  for (let s = roofFrom + 3; s < roofTo; s += 9) {
    sections.solid(s).add(pillar, frame(s, 18.2, PLATFORM_TOP));
    if (Math.round((s - roofFrom) / 9) % 2) sections.solid(s).add(bench, frame(s + 4.5, 17.6, PLATFORM_TOP));
  }
  // Bahnhofsschilder quer zum Perron und zur Strasse hin.
  for (const s of [roofFrom + 0.4, roofTo - 1]) signs.post('station', s, 18.2, 3.05, 3.4, 0.68, { poles: [] });
  signs.post('station', roofFrom + 30, 16.05, 3.25, 5, 1, { yaw: -Math.PI / 2, poles: [] });

  // Stationsgebäude vor der Haltestelle, damit der Blick auf den Zug frei bleibt.
  const s = STOPS.at(-1).s - 36;
  const place = frame(s, 12.6, 0.05, -Math.PI / 2);
  sections.solid(s).add(stationHouse(), place);
  signs.face('station', 5, 1, place.clone().multiply(new THREE.Matrix4().makeTranslation(0, 3.62, 3.32)));
  signs.face('station', 4, 0.8, place.clone().multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(-9.1, 3.6, 0)));
  signs.face('clock', 1.7, 1.7, place.clone().multiply(new THREE.Matrix4().makeTranslation(0, 7.55, 3.42)));
  signs.face('clock', 1.6, 1.6, place.clone().multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(-9.1, 6.9, 0)));
  const p = point(s, 12.6);
  taken.push({ x: p[0], z: p[2], r: 11 });
}

/** Front nach +z, 18 m lang, 6.4 m tief. */
function stationHouse() {
  const wall = '#efdcb8';
  const tile = '#8a4a36';
  const parts = [
    box(18, 7, 6.4, wall, 0, 2.8, 0),
    box(18.2, 1, 6.6, '#a89c8a', 0, 0.2, 0),
    box(5, 3, 0.4, wall, 0, 6.9, 3.15),
  ];
  // Satteldach mit First entlang x.
  const slope = 0.56;
  for (const side of [-1, 1]) {
    const depth = 4.4 / Math.cos(slope);
    parts.push(paint(new THREE.BoxGeometry(19.6, 0.24, depth), tile)
      .translate(0, 0.12, side * depth * 0.5).rotateX(side * slope).translate(0, 8.35, 0));
  }
  const gable = new THREE.BufferGeometry();
  gable.setAttribute('position', new THREE.Float32BufferAttribute([
    9, 6.3, 3.2, 9, 6.3, -3.2, 9, 8.35, 0, -9, 6.3, -3.2, -9, 6.3, 3.2, -9, 8.35, 0,
  ], 3));
  gable.computeVertexNormals();
  parts.push(paint(gable, wall));
  for (let i = -3; i <= 3; i++) {
    const x = i * 2.45;
    parts.push(paint(new THREE.PlaneGeometry(1.5, 2.5), '#f7efdd').translate(x, 1.75, 3.22));
    parts.push(paint(new THREE.PlaneGeometry(1.2, 2.25), i ? '#33474c' : '#54321f').translate(x, 1.65, 3.24));
    if (i) {
      parts.push(paint(new THREE.PlaneGeometry(1.2, 1.5), '#33474c').translate(x, 4.95, 3.22));
      for (const e of [-1, 1]) parts.push(paint(new THREE.PlaneGeometry(0.45, 1.6), '#3f6f5a').translate(x + e * 0.86, 4.95, 3.23));
    }
  }
  for (const e of [-1, 1]) {
    for (const z of [-1.7, 1.7]) {
      parts.push(paint(new THREE.PlaneGeometry(1.1, 1.9), '#33474c').rotateY((e * Math.PI) / 2).translate(e * 9.03, 1.8, z));
    }
  }
  return merge(parts);
}
