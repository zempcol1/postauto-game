// Bäume, Felsen und Heuhaufen. Bäume sind Instanzen, nach Streckenabschnitt
// gruppiert, damit nur die sichtbaren gezeichnet werden.
import * as THREE from 'three';
import { COWS, GALLERY, KIDS, RAIL, STOPS } from '../route.js';
import { COLOR, box, merge, paint, random } from '../geo.js';
import { ease, nearestRoad, noise, point } from './build.js';

const CHUNK = 260;

/** Fichte aus gestapelten Kegeln, unten breiter und dunkler. */
function spruce(width, height, tiers, tones, sides, trunk = true) {
  const parts = trunk ? [paint(new THREE.CylinderGeometry(0.16, 0.24, 1.8, 4, 1, true), '#8a7a72').translate(0, 0.5, 0)] : [];
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const h = (height / tiers) * 1.55;
    const cone = new THREE.ConeGeometry(width * (1 - t * 0.72), h, sides, 1, true);
    cone.rotateY(i * 0.9).translate(0, 1 + (height - 1.2) * t + h * 0.42, 0);
    parts.push(paint(cone, tones[i % tones.length]));
  }
  return merge(parts);
}

/** Laubbaum: verbeulte Kugel auf einem Stamm. */
function leafTree(tone, seed) {
  const r = random(seed);
  const crown = new THREE.IcosahedronGeometry(2.3, 1);
  const p = crown.attributes.position;
  const bumps = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join();
    if (!bumps.has(key)) bumps.set(key, 0.84 + r() * 0.34);
    const m = bumps.get(key);
    p.setXYZ(i, p.getX(i) * m, p.getY(i) * m * 1.12, p.getZ(i) * m);
  }
  crown.deleteAttribute('normal');
  return merge([
    paint(new THREE.CylinderGeometry(0.2, 0.3, 2.4, 5, 1, true), '#8a7a72').translate(0, 0.9, 0),
    paint(crown, tone).translate(0, 4, 0),
  ]);
}

// Graustufen; die eigentliche Farbe kommt pro Instanz dazu.
const LIGHT = '#ffffff';
const SHADED = '#dfe6e2';

// near: am Strassenrand, mit Schatten. far: Hänge, nur Silhouette.
const KINDS = {
  spruce: () => spruce(2.6, 11, 4, [SHADED, LIGHT], 7),
  leaf: () => leafTree(LIGHT, 3),
  far: () => spruce(2.7, 11, 3, [SHADED, LIGHT], 5, false),
};

const TONES = {
  tall: [COLOR.forest, '#25564a'],
  young: [COLOR.forestLight, '#275a45'],
  larch: ['#b8743a', '#a86532'],
  leaf: ['#5d8a43', '#6f9a48'],
};
const NEAR = 85;

// Von Hand gesetzt [s, d, Art, Grösse]: Dorfbäume neben dem Chalet gegenüber
// der Kirche und die Gruppe auf dem Hügel über dem Tunnel.
const PLACED_TREES = [
  [1740, 14.5, 'leaf', 1.05], [1743.5, 19, 'leaf', 0.85], [1770, 14, 'leaf', 0.9],
  [1812, 25, 'tall', 0.9], [1817, 31, 'tall', 1.05], [1822, 23, 'young', 1], [1826, 28, 'larch', 0.85],
  [1831, 34, 'tall', 1.1], [1836, 26, 'tall', 0.8], [1841, 32, 'young', 1.1], [1808, 34, 'leaf', 1],
];

export function plantTrees(ctx) {
  const { terrain, low, material, taken, railZone } = ctx;
  const r = random(97);
  const groups = new Map();
  const share = low ? 0.42 : 1;

  const put = (tone, x, y, z, v, scale) => {
    const shape = tone === 'leaf' ? 'leaf' : v.dist > NEAR ? 'far' : 'spruce';
    const key = `${shape}:${Math.floor(v.s / CHUNK)}`;
    if (!groups.has(key)) groups.set(key, []);
    // Junge Fichten sind kleiner und etwas breiter gebaut.
    const slim = tone === 'young' ? 1.3 : 1;
    const tall = tone === 'young' ? scale * 0.68 : scale;
    groups.get(key).push({
      x, y: y - 0.25, z, wide: tall * slim, tall, turn: r() * 6.28,
      tone: TONES[tone][r() < 0.6 ? 0 : 1], tint: 0.88 + r() * 0.26,
    });
  };

  terrain.eachVertex((v) => {
    if (v.dist < 12 || v.dist > 300) return;
    const x = v.x + (r() - 0.5) * terrain.cell;
    const z = v.z + (r() - 0.5) * terrain.cell;
    const chance = r();
    const pick = r();
    const size = r();
    const wood = terrain.forest(x, z, v.dist, v.s, v.hill);
    // Weit weg stehen die Bäume lockerer, dort zählt nur die Silhouette.
    const density = wood * 0.74 * (1 - ease(130, 300, v.dist) * 0.62) * share;
    const single = v.dist < 90 ? 0.012 : 0.006;
    if (chance > density + single) return;
    if (!mayGrow(x, z, 3.2)) return;
    const y = terrain.heightAt(x, z);
    if (wood < 0.4) {
      put(pick < 0.55 ? 'leaf' : pick < 0.85 ? 'young' : 'larch', x, y, z, v, 0.8 + size * 0.5);
      return;
    }
    const orange = noise(x / 46 + 20, z / 46) > 0.7;
    const kind = orange && pick < 0.6 ? 'larch' : pick < 0.68 ? 'tall' : 'young';
    put(kind, x, y, z, v, 0.8 + size * 0.55);
  });

  for (const [s, d, tone, scale] of PLACED_TREES) {
    const p = point(s, d);
    put(tone, p[0], terrain.heightAt(p[0], p[2]), p[2], { s, dist: d }, scale);
  }

  /** Hält Strasse, Bahn, Häuser, Herde und wartende Leute frei. */
  function mayGrow(x, z, radius) {
    if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + radius)) return false;
    const n = nearestRoad(x, z, 60);
    if (!n) return true;
    if (n.dist < 9.5 + radius) return false;
    if (n.d > 0 && n.s > railZone.from && n.d < railZone.right) return false;
    if (n.d > 12 && n.d < 33 && n.s > RAIL.from - 26 && n.s < RAIL.from) return false;
    if (n.d < 0 && n.s > GALLERY.from - 8 && n.s < GALLERY.to + 8 && n.d > -15) return false;
    if (COWS.some((c) => Math.abs(n.s - c.s) < 16) && n.dist < 19) return false;
    if (n.d > 0 && n.d < 16 && STOPS.some((stop) => n.s > stop.s - 16 && n.s < stop.s + 40)) return false;
    if (n.d > 0 && n.d < 17 && Math.abs(n.s - KIDS.s) < 12) return false;
    if (n.d > 0 && n.d < 52 && n.s > 1680 && n.s < 1732) return false;
    return true;
  }
  ctx.mayGrow = mayGrow;

  const geometries = Object.fromEntries(Object.entries(KINDS).map(([k, make]) => [k, make()]));
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();
  return [...groups].map(([key, list]) => {
    const shape = key.split(':')[0];
    const mesh = new THREE.InstancedMesh(geometries[shape], material, list.length);
    list.forEach((t, i) => {
      matrix.compose(
        new THREE.Vector3(t.x, t.y, t.z),
        turn.setFromAxisAngle(up, t.turn),
        new THREE.Vector3(t.wide, t.tall, t.wide),
      );
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.set(t.tone).multiplyScalar(t.tint));
    });
    mesh.castShadow = shape !== 'far';
    mesh.receiveShadow = shape !== 'far';
    mesh.computeBoundingSphere();
    return mesh;
  });
}

/** Felsbrocken und Heuhaufen, direkt in die Streckenabschnitte gebaut. */
export function scatterRocks({ sections, heightAt, mayGrow }) {
  const r = random(311);
  const rocks = [1, 2, 3].map((seed) => {
    const q = random(seed * 17);
    const g = new THREE.IcosahedronGeometry(1, 0);
    const p = g.attributes.position;
    const bumps = new Map();
    for (let i = 0; i < p.count; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join();
      if (!bumps.has(key)) bumps.set(key, 0.7 + q() * 0.6);
      const m = bumps.get(key);
      p.setXYZ(i, p.getX(i) * m, p.getY(i) * m * 0.8, p.getZ(i) * m);
    }
    g.deleteAttribute('normal');
    return paint(g, seed === 2 ? '#a08a74' : COLOR.rock);
  });
  const hay = merge([
    paint(new THREE.CylinderGeometry(0.75, 1.15, 1.1, 8), '#c79a55').translate(0, 0.5, 0),
    paint(new THREE.ConeGeometry(0.95, 1, 8), '#b98a48').translate(0, 1.5, 0),
    box(0.1, 2.8, 0.1, COLOR.wood, 0, 1.2, 0),
  ]);

  const drop = (geometry, s, d, scale, sink, turn) => {
    const p = point(s, d);
    if (!mayGrow(p[0], p[2], scale)) return;
    const m = new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(scale, scale, scale));
    m.setPosition(p[0], heightAt(p[0], p[2]) - sink * scale, p[2]);
    sections.solid(s).add(geometry, m);
  };
  for (let s = 130; s < 1660; s += 5 + r() * 9) {
    const side = r() < 0.72 ? -1 : 1;
    const wild = ease(560, 760, s) * (1 - ease(1220, 1320, s)); // in den Kehren steiniger
    if (r() > 0.35 + wild * 0.65) continue;
    drop(rocks[Math.floor(r() * 3)], s, side * (12.5 + r() ** 2 * 60), 0.6 + r() ** 3 * 3.2, 0.12, r() * 6.28);
  }
  // Heuhaufen in lockeren Reihen auf den flacheren Wiesen.
  for (const [from, to, d] of [[300, 372, -17], [1420, 1445, -19], [1472, 1660, -17], [1560, 1660, 16], [1850, 1955, -18]]) {
    for (let s = from; s < to; s += 9) {
      for (const row of [0, 7]) {
        if (r() < 0.75) drop(hay, s + r() * 2, d + Math.sign(d) * (row + r()), 0.95 + r() * 0.25, 0.05, r() * 6);
      }
    }
  }
}
