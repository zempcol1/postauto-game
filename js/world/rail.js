// Bahnlinie rechts der Strasse: Tunnelportal, Gleise, Fahrleitung.
import * as THREE from 'three';
import { RAIL } from '../route.js';
import { box, merge } from '../geo.js';
import { ROAD_TO, ease, frame, point, walk } from './build.js';
import { PORTAL_HILL } from './terrain.js';

const D = RAIL.d;
const STONE = '#b5a58f';
const STONE_DARK = '#94846f';
const DARK = '#141a1c';

export const RAIL_TOP = 0.24; // Schienenoberkante über der Fahrbahnhöhe
export const PLATFORM_TOP = 0.4;

// Lage des Hauptbahnhofs: Beginn der Fassade, ihre Tiefe und die Perronhalle.
export const STATION = { face: 2263, depth: 12, d: D + 5 };
export const HALL = { from: 2188, to: 2238 };

export function buildRailway(ctx) {
  buildTrack(ctx, mainD, RAIL.from - 26, ROAD_TO, 0.1);
  buildTrack(ctx, sidingD, 2056, 2366, 0.07);
  buildPortal(ctx);
  return buildWires(ctx);
}

/** Querlage des Nebengleises: zweigt vor dem Bahnhof ab und mündet danach wieder ein. */
export function sidingD(s) {
  return D + 10 * ease(2056, 2134, s) * (1 - ease(2288, 2366, s));
}

const mainD = () => D;

function buildTrack({ sections }, dAt, from, to, bed) {
  const apart = (s) => dAt === mainD || dAt(s) - D > 2.7; // auf der Weiche keine doppelten Schwellen
  sections.each('ground', from, to, (tris, a, b) => {
    walk(a, b, 6, (s0, s1) => {
      const along = (x0, h0, x1, h1, color) => tris.quad(
        point(s0, dAt(s0) + x0, h0), point(s0, dAt(s0) + x1, h1),
        point(s1, dAt(s1) + x1, h1), point(s1, dAt(s1) + x0, h0), color,
      );
      along(-2.5, -0.3, -1.75, bed, '#9a8b7c');
      along(-1.75, bed, 1.75, bed, '#9a8b7c');
      along(1.75, bed, 2.5, -0.3, '#9a8b7c');
      for (const x of [-0.72, 0.72]) {
        along(x - 0.05, 0.13, x - 0.05, RAIL_TOP, '#6f5a50');
        along(x - 0.05, RAIL_TOP, x + 0.05, RAIL_TOP, '#d8d3c8');
        along(x + 0.05, RAIL_TOP, x + 0.05, 0.13, '#6f5a50');
      }
    });
    walk(a, b, 1.15, (s) => {
      if (!apart(s)) return;
      // Schwelle: nur Oberseite und Stirnfläche, mehr sieht man nie.
      const [p, q, u, v] = [[0, -1.3], [0, 1.3], [0.42, 1.3], [0.42, -1.3]].map(([ds, dd]) => point(s + ds, dAt(s) + dd, 0.15));
      tris.quad(p, q, u, v, '#6b5646');
      const low = [p, q].map((c) => [c[0], c[1] - 0.08, c[2]]);
      tris.quad(low[0], low[1], q, p, '#4f3f34');
    });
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
  const steel = '#8b8f86';
  const mast = merge([
    box(0.24, 7.4, 0.24, steel, 2.9, 3.5, 0),
    box(3.1, 0.1, 0.1, steel, 1.4, 6.7, 0),
    box(2.4, 0.08, 0.08, steel, 1.75, 6.15, 0),
    box(0.12, 0.5, 0.12, '#7a4a38', 0.1, 6.4, 0),
  ]);
  // Im Bahnhof steht der Mast auf dem Mittelperron und trägt beide Fahrdrähte.
  const double = merge([
    box(0.26, 7.6, 0.26, steel, 5, 3.6, 0),
    box(10.6, 0.12, 0.12, steel, 5, 6.75, 0),
    box(0.12, 0.5, 0.12, '#7a4a38', 0.1, 6.45, 0),
    box(0.12, 0.5, 0.12, '#7a4a38', 9.9, 6.45, 0),
  ]);
  const line = [];
  const wire = (dAt, from, to) => {
    let last = null;
    for (let s = from; s < to; s += 42) {
      const now = [point(s, dAt(s), 5.6), point(s, dAt(s), 6.6)];
      if (last) {
        line.push(...last[0], ...now[0]);
        // Tragseil hängt in der Mitte durch.
        const sag = point(s - 21, (dAt(s - 42) + dAt(s)) / 2, 5.95);
        line.push(...last[1], ...sag, ...sag, ...now[1]);
      }
      last = now;
    }
  };
  const first = RAIL.from + 18;
  for (let s = first; s < ROAD_TO; s += 42) {
    if (s > HALL.from && s < STATION.face + STATION.depth) continue; // dort hängen die Drähte am Bauwerk
    sections.solid(s).add(sidingD(s) - D > 9 ? double : mast, frame(s, D));
  }
  wire(mainD, first, ROAD_TO);
  wire(sidingD, first + 42 * 5, first + 42 * 12);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#4a4744' }));
}
