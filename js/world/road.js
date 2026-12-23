// Strasse mit Markierung, Leitpfosten, Leitplanken, Schildern, Haltestellen
// und Lawinengalerie.
import * as THREE from 'three';
import { at, COWS, GALLERY, KIDS, RAIL, ROAD_HALF, STOPS } from '../route.js';
import { COLOR, box, merge, paint } from '../geo.js';
import { ROAD_FROM, ROAD_TO, frame, noise, point, walk, without } from './build.js';
import { VERGE, VERGE_END, galleryEnds, meadowTone } from './terrain.js';

const CONCRETE = '#c9beab';
const CONCRETE_DARK = '#a4998b';
const GRAVEL = '#bcab8c';
const STEEL = '#c3c6bf';
const STEP = 3;

// Haarnadelkurven: aussen links bzw. aussen rechts.
const HAIRPINS = [
  { from: 725, to: 797, outside: -1 },
  { from: 945, to: 1017, outside: 1 },
];

// Hier kreuzt die Herde, warten Leute oder biegt der Traktor ab.
const COW_GAPS = COWS.map((c) => [c.s - 14, c.s + 14]);
const FARM_TRACK = [1684, 1724];
const GALLERY_GAP = [GALLERY.from - 34, GALLERY.to + 34];
const RIGHT_GAPS = [
  ...COW_GAPS,
  ...STOPS.map((stop) => [stop.s - 12, stop.s + 34]),
  [KIDS.s - 7, KIDS.s + 7],
  FARM_TRACK,
  [RAIL.platform[0] - 6, RAIL.platform[1] + 6],
];

export function buildRoad(ctx) {
  buildSurface(ctx);
  buildPosts(ctx);
  buildGuardRails(ctx);
  buildRoadSigns(ctx);
  buildGallery(ctx);
  buildFarmTrack(ctx);
  for (const stop of STOPS) buildStop(ctx, stop);
}

function buildSurface({ sections }) {
  const inGallery = (s) => s > GALLERY.from && s < GALLERY.to;
  sections.each('ground', ROAD_FROM, ROAD_TO, (tris, from, to) => {
    tris.strip(from, to, STEP, [-ROAD_HALF, 0], [0, 0], COLOR.road);
    tris.strip(from, to, STEP, [0, 0], [ROAD_HALF, 0], COLOR.road);
    for (const side of [-1, 1]) {
      const band = (d0, h0, d1, h1, color) => {
        const [a, b] = side > 0 ? [[d0, h0], [d1, h1]] : [[-d1, h1], [-d0, h0]];
        tris.strip(from, to, STEP, a, b, color);
      };
      const grass = (s) => {
        const p = point(s, side * 8);
        return meadowTone(p[0], p[2]);
      };
      band(ROAD_HALF, 0, 5.1, -0.02, GRAVEL);
      band(5.1, -0.02, VERGE, -0.02, (s) => (inGallery(s) ? CONCRETE_DARK : grass(s)));
      // Läuft ganz flach unter das Gelände, damit man keine Kante sieht.
      band(VERGE, -0.02, VERGE_END, -0.42, grass);
      band(3.88, 0.02, 4.13, 0.02, COLOR.marking);
    }
  });
  // Unterbrochene Mittellinie.
  for (let s = ROAD_FROM; s < ROAD_TO; s += 9) {
    sections.ground(s).strip(s, s + 3.6, 1.8, [-0.09, 0.02], [0.09, 0.02], COLOR.marking);
  }
}

function buildPosts({ sections }) {
  const post = merge([
    box(0.13, 1.02, 0.13, '#f5f1e6', 0, 0.5, 0),
    box(0.14, 0.2, 0.14, COLOR.ink, 0, 0.8, 0),
    box(0.07, 0.12, 0.15, '#e8a24a', 0, 0.8, 0),
  ]);
  const bends = HAIRPINS.map((h) => [h.from - 10, h.to + 10]);
  const blocked = (s, gaps) => gaps.some(([a, b]) => s > a && s < b);
  for (let s = ROAD_FROM; s < ROAD_TO; s += blocked(s, bends) ? 12 : 25) {
    if (blocked(s, [GALLERY_GAP])) continue;
    if (!blocked(s, RIGHT_GAPS)) sections.solid(s).add(post, frame(s, 5.35));
    if (!blocked(s, COW_GAPS)) sections.solid(s).add(post, frame(s, -5.35));
  }
}

function buildGuardRails({ sections }) {
  const support = box(0.12, 0.8, 0.1, '#8f9591', 0, 0.3, 0);
  const TAPER = 4; // Enden in den Boden abgesenkt
  const rail = (start, end, side) => {
    const from = start + TAPER;
    const to = end - TAPER;
    sections.each('solid', from, to, (tris, a, b) => {
      const d = side * 5.65;
      tris.extrude(a, b, STEP, [[d - 0.05, 0.42], [d + 0.05, 0.42], [d + 0.05, 0.8], [d - 0.05, 0.8]], STEEL);
      walk(a, b, 4, (s) => tris.add(support, frame(s, d + side * 0.12)));
    });
    for (const [s, dir] of [[from, -1], [to, 1]]) {
      const d = side * 5.65;
      const corners = [[s, 0.42], [s + dir * TAPER, -0.3], [s + dir * TAPER, 0.02], [s, 0.8]].map(([v, h]) => point(v, d, h));
      sections.solid(s).quad(...corners, STEEL);
      sections.solid(s).quad(...corners.reverse(), STEEL);
    }
  };
  const gallery = [GALLERY.from - 1, GALLERY.to + 1];
  const right = [[186, 728], [HAIRPINS[1].from - 6, 1482]];
  for (const [from, to] of right) {
    for (const part of without(from, to, [...RIGHT_GAPS, gallery])) rail(...part, 1);
  }
  rail(HAIRPINS[0].from - 6, HAIRPINS[0].to + 6, -1);
}

function buildRoadSigns({ signs }) {
  for (const { from, to, outside } of HAIRPINS) {
    signs.post('speed', from - 34, 6.3, 2.5, 1.05, 1.05, { back: 'disc' });
    const name = outside < 0 ? 'chevron' : 'chevronLeft';
    for (let s = from + 14; s < to; s += 9) {
      // Zum Fahrer gedreht, der noch ein Stück weiter vorn in der Kurve ist.
      const yaw = at(s).heading - at(s - 16).heading;
      signs.post(name, s, outside * 6.8, 1.6, 1.5, 1.5, { yaw });
    }
  }
  for (const cow of COWS) signs.post('cow', cow.s - 62, 6.3, 2.4, 1.3, 1.3, { back: 'triangle' });
  signs.post('station', 1932, 7.6, 2.2, 3.6, 0.72, { poles: [-1.3, 1.3] });
  signs.post('town', 1664, 7.2, 2.1, 3, 0.84, { poles: [-1.1, 1.1] });
}

function buildGallery({ sections }) {
  const { from, to } = GALLERY;
  sections.each('solid', from, to, (tris, a, b) => {
    // Rückwand, Dachplatte, Stirnbalken, Brüstung.
    tris.extrude(a, b, 5, [[-8.4, -0.4], [-7.8, -0.4], [-7.8, 7.4], [-8.4, 7.4]], [null, CONCRETE, null, null]);
    tris.extrude(a, b, 5, [[-8.6, 7.4], [8.2, 7.4], [8.2, 8.1], [-8.6, 8.3]], [CONCRETE_DARK, CONCRETE, CONCRETE, CONCRETE]);
    tris.extrude(a, b, 5, [[7.1, 6.8], [8.2, 6.8], [8.2, 7.4], [7.1, 7.4]], CONCRETE);
    tris.extrude(a, b, 5, [[7.35, -0.4], [7.85, -0.4], [7.85, 0.75], [7.35, 0.75]], CONCRETE);
    tris.strip(a, b, 5, [-8.6, 8.45], [6.6, 8.35], (s) => (noise(s / 14, 3) > 0.5 ? COLOR.meadow : '#88a84c'));
    tris.extrude(a, b, 5, [[6.6, 8.1], [6.6, 8.35]], COLOR.meadowDark, { closed: false });
  });
  const column = box(0.75, 7.4, 1.1, CONCRETE, 0, 3.4, 0);
  const rib = box(15, 0.45, 0.7, CONCRETE_DARK, -0.3, 7.2, 0);
  for (let s = from + 0.6; s <= to; s += 8.98) {
    sections.solid(s).add(column, frame(s, 7.6));
    sections.solid(s).add(rib, frame(s, 0));
  }
  // Stützmauern vor und nach dem Bauwerk, sie halten den aufgeschütteten Hang.
  const wall = (s0, s1) => {
    const top = (s) => Math.max(0.1, 8.5 * galleryEnds(s) + 0.35);
    const tris = sections.solid((s0 + s1) / 2);
    tris.quad(point(s0, -7.8, -0.4), point(s1, -7.8, -0.4), point(s1, -7.8, top(s1)), point(s0, -7.8, top(s0)), CONCRETE);
    tris.quad(point(s0, -8.5, top(s0)), point(s0, -7.8, top(s0)), point(s1, -7.8, top(s1)), point(s1, -8.5, top(s1)), CONCRETE_DARK);
  };
  walk(from - 30, from, 4, wall);
  walk(to, to + 30, 4, wall);
}

/** Einfahrt zum Hof, wo der Traktor nach rechts abbiegt. */
function buildFarmTrack({ sections, heightAt }) {
  const nodes = [[1686, 3.8], [1694, 5.4], [1702, 7.8], [1710, 11.5], [1716, 17], [1720, 25], [1722, 34], [1722, 46]];
  const lift = (s, d) => {
    const p = point(s, d);
    p[1] = heightAt(p[0], p[2]) + (d < VERGE ? 0.012 : 0.17);
    return p;
  };
  const tris = sections.ground(1700);
  const edge = (i, side, half) => {
    const a = nodes[Math.max(0, i - 1)];
    const b = nodes[Math.min(nodes.length - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [nodes[i][0] - ((b[1] - a[1]) / len) * side * half, Math.max(4.35, nodes[i][1] + ((b[0] - a[0]) / len) * side * half)];
  };
  for (let i = 0; i < nodes.length - 1; i++) {
    // Zwei Fahrspuren, dazwischen bleibt Gras stehen.
    for (const [inner, outer] of [[-1, -0.28], [0.28, 1]]) {
      walk(0, 1, 0.25, (t0, t1) => {
        const spot = (side, t) => {
          const p = edge(i, side, 1.75);
          const q = edge(i + 1, side, 1.75);
          return lift(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t);
        };
        tris.quad(spot(inner, t0), spot(outer, t0), spot(outer, t1), spot(inner, t1), '#b59c74');
      });
    }
  }
}

const SHELTER = createShelter();

function createShelter() {
  const roof = (side) => paint(new THREE.BoxGeometry(1.75, 0.12, 5.6), COLOR.roof)
    .rotateZ(-side * 0.42).translate(side * 0.72, 3.02, 0);
  const parts = [
    box(0.12, 1.9, 4.6, COLOR.wood, 0.95, 1.2, 0),
    box(1.5, 1.9, 0.1, COLOR.wood, 0.2, 1.2, -2.3),
    box(1.5, 1.9, 0.1, COLOR.wood, 0.2, 1.2, 2.3),
    box(2.4, 0.14, 5, '#5f3a22', 0, 2.62, 0),
    roof(1), roof(-1),
    box(0.46, 0.08, 3.4, '#b07a48', 0.55, 0.52, 0),
    box(0.06, 0.34, 3.4, '#b07a48', 0.84, 0.86, 0),
    box(0.08, 0.5, 0.4, COLOR.ink, 0.55, 0.25, -1.3),
    box(0.08, 0.5, 0.4, COLOR.ink, 0.55, 0.25, 1.3),
  ];
  for (const x of [-0.9, 0.95]) {
    for (const z of [-2.35, 2.35]) parts.push(box(0.14, 2.65, 0.14, '#5f3a22', x, 1.32, z));
  }
  return merge(parts);
}

// Buchstaben BUS aus Strichen, je 0..1 breit und hoch.
const LETTERS = [
  [[0, 0], [0, 1], [0.7, 1], [0.95, 0.88], [0.95, 0.64], [0.7, 0.52], [0, 0.52], [0.75, 0.52], [1, 0.38], [1, 0.14], [0.75, 0], [0, 0]],
  [[0, 1], [0, 0.2], [0.22, 0], [0.78, 0], [1, 0.2], [1, 1]],
  [[1, 0.82], [0.8, 1], [0.2, 1], [0, 0.84], [0, 0.64], [0.2, 0.52], [0.8, 0.48], [1, 0.34], [1, 0.16], [0.8, 0], [0.2, 0], [0, 0.18]],
];

function buildStop({ sections, signs }, stop) {
  const { s } = stop;
  const ground = sections.ground(s);

  // Wartefläche neben der Fahrbahn, bis unter das Häuschen.
  ground.strip(s - 12, s + 14, STEP, [ROAD_HALF + 0.05, 0.015], [4.75, 0.015], '#efe9da');
  // Beim Hauptbahnhof liegt dort schon der Vorplatz.
  const terminus = stop === STOPS.at(-1);
  if (!terminus) ground.strip(s - 12, s + 14, STEP, [4.75, 0.012], [10.9, 0.012], '#b8ad9c');

  // Gelbe Zickzacklinie mit BUS auf der rechten Spur.
  const zigzag = (from, to) => {
    const line = [];
    const n = 5;
    for (let i = 0; i <= n; i++) line.push([from + ((to - from) * i) / n, i % 2 ? 3.6 : 0.65]);
    ground.stroke(line, 0.2, COLOR.bus);
  };
  zigzag(s - 7.9, s - 2.5);
  zigzag(s + 7.9, s + 2.5);
  LETTERS.forEach((letter, i) => {
    ground.stroke(letter.map(([x, y]) => [s - 1.65 + y * 3.3, 0.75 + i * 1.02 + x * 0.72]), 0.2, COLOR.bus);
  });

  sections.solid(s).add(SHELTER, frame(s - 1.8, 9.75));
  // Name über dem Häuschen, zur Strasse hin.
  signs.face(stop.id, 4.2, 0.83, frame(s - 1.8, 8.5, 3.15, -Math.PI / 2));
  sections.solid(s).add(box(4.32, 0.95, 0.08, '#e9e4d8', 0, 0, -0.05), frame(s - 1.8, 8.5, 3.15, -Math.PI / 2));
  // Grosse Namenstafel mit H-Schild für den ankommenden Bus.
  // Am Hauptbahnhof steht sie weiter vorn, dort laufen die Leute zum Perron.
  const board = s + (terminus ? 20 : 9.5);
  signs.post(stop.id, board, 7.7, 3.15, 4.5, 0.89, { poles: [-1.9, 1.9] });
  signs.post('stop', board, 5.8, 4.12, 0.95, 0.95);
}
