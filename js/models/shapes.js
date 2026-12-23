// Bausteine für die Modelle: Grundkörper, Lofts und Profile. Alles kommt
// eingefärbt und ohne Index/UV heraus, damit merge() es verbinden kann.
import * as THREE from 'three';
import { PAINT, paint } from '../geo.js';

const HALF = Math.PI / 2;

/** Mesh mit den üblichen Schatteneinstellungen. */
export function mesh(geometry, material = PAINT, { cast = true, receive = false } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/** Kegelstumpf entlang einer Achse. rEnd ist der Radius am positiven Ende. */
export function tube(rEnd, rStart, length, segments, color, axis = 'y', x = 0, y = 0, z = 0) {
  const g = new THREE.CylinderGeometry(rEnd, rStart, length, segments);
  if (axis === 'x') g.rotateZ(-HALF);
  if (axis === 'z') g.rotateX(HALF);
  return paint(g, color).translate(x, y, z);
}

/** Stange zwischen zwei Punkten [x, y, z]. */
export function beam(from, to, radius, color, segments = 5) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const dir = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(radius, radius, dir.length(), segments);
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()),
  );
  return paint(g, color).translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
}

/** Facettierte Kugel, mit sx/sy/sz zum Ellipsoid gestreckt. */
export function ball(r, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, detail = 1) {
  return paint(new THREE.IcosahedronGeometry(r, detail), color).scale(sx, sy, sz).translate(x, y, z);
}

/** Kugelkappe (Haare, Mützen), offen nach unten. span: 0.5 = Halbkugel. */
export function dome(r, color, x, y, z, { span = 0.5, tilt = 0, sx = 1, sy = 1, sz = 1 } = {}) {
  const g = new THREE.SphereGeometry(r, 9, 4, 0, Math.PI * 2, 0, Math.PI * span);
  return paint(g, color).rotateX(tilt).scale(sx, sy, sz).translate(x, y, z);
}

/** Halber Reif in der xy-Ebene, offen nach unten. */
export function hoop(radius, thickness, color) {
  return paint(new THREE.TorusGeometry(radius, thickness, 4, 10, Math.PI), color);
}

/** Quader, dessen Deckfläche tw × tl misst und um dz verschoben ist. */
export function taper(w, h, l, tw, tl, color, x = 0, y = 0, z = 0, dz = 0) {
  const g = new THREE.BoxGeometry(w, h, l);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < 0) continue;
    p.setX(i, (p.getX(i) * tw) / w);
    p.setZ(i, (p.getZ(i) * tl) / l + dz);
  }
  return paint(g, color).translate(x, y, z);
}

/** Sammelt einzelne Flächen mit Eckfarben, gegen den Uhrzeigersinn = Vorderseite. */
export class Faces {
  constructor() {
    this.points = [];
    this.colors = [];
  }

  tri(a, b, c, ca, cb = ca, cc = ca) {
    // Entartete Dreiecke (doppelte Punkte an Kanten) weglassen.
    if (same(a, b) || same(b, c) || same(a, c)) return;
    this.points.push(...a, ...b, ...c);
    for (const color of [ca, cb, cc]) this.colors.push(...rgb(color));
  }

  /** Viereck. Zwei Farben: Verlauf von Kante a-b zu c-d. Vier: eine pro Ecke. */
  quad(a, b, c, d, ca, cb = ca, cc, cd) {
    const [q, r, s] = cc ? [cb, cc, cd] : [ca, cb, cb];
    this.tri(a, b, c, ca, q, r);
    this.tri(a, c, d, ca, r, s);
  }

  /** Fächer über einen geschlossenen Ring. */
  fan(ring, color, flip = false) {
    const n = ring.length;
    const mid = [0, 1, 2].map((k) => ring.reduce((sum, p) => sum + p[k], 0) / n);
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % n];
      if (flip) this.tri(mid, q, p, color);
      else this.tri(mid, p, q, color);
    });
  }

  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.points, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.computeVertexNormals();
    return g;
  }
}

/**
 * Haut über gestapelte Ringe mit gleich vielen Punkten. Laufen die Ringe von
 * -z nach +z, müssen ihre Punkte von hinten (+z) gesehen gegen den Uhrzeigersinn
 * liegen. color(i, j) liefert die Farbe, einen Verlauf (siehe quad) oder null
 * für ein Loch.
 */
export function loft(rings, color, { start = null, end = null } = {}) {
  const faces = new Faces();
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    for (let j = 0; j < a.length; j++) {
      const c = typeof color === 'function' ? color(i, j) : color;
      if (!c) continue;
      const k = (j + 1) % a.length;
      if (Array.isArray(c)) faces.quad(a[j], a[k], b[k], b[j], ...c);
      else faces.quad(a[j], a[k], b[k], b[j], c);
    }
  }
  if (start) faces.fan(rings[0], start, true);
  if (end) faces.fan(rings[rings.length - 1], end);
  return faces.done();
}

/** Ellipsenring in der xy-Ebene für Lofts entlang z. */
export function ellipse(rx, ry, y, z, n = 10) {
  return Array.from({ length: n }, (_, j) => {
    const a = ((j + 0.5) / n) * Math.PI * 2;
    return [Math.cos(a) * rx, y + Math.sin(a) * ry, z];
  });
}

/**
 * Seitenprofil aus [z, y]-Punkten, quer über die Breite gezogen und an den
 * Kanten abgeschrägt.
 */
export function profile(points, width, color, bevel = 0.06, x = 0) {
  // Die Form liegt in der xy-Ebene und wird danach um y gedreht: Form-x = -z.
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  });
  return paint(g.translate(0, 0, bevel - width / 2).rotateY(HALF), color).translate(x, 0, 0);
}

/** Punkte eines Radkastens fürs Profil, von vorn (-z) nach hinten. */
export function archPoints(z, y, r, steps = 7) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = Math.PI - (i / steps) * Math.PI;
    return [z + Math.cos(a) * r, y + Math.sin(a) * r];
  });
}

/** Spiegelt an der Ebene z = 0 und hält die Flächen nach aussen gerichtet. */
export function mirrorZ(geometry) {
  const g = geometry.clone().scale(1, 1, -1);
  for (const { array } of Object.values(g.attributes)) {
    for (let i = 0; i < array.length; i += 9) {
      for (let k = 0; k < 3; k++) {
        const t = array[i + 3 + k];
        array[i + 3 + k] = array[i + 6 + k];
        array[i + 6 + k] = t;
      }
    }
  }
  return g;
}

/** Rad mit Aussenseite nach +x (side = 1) oder -x (side = -1), Achse im Ursprung. */
export function wheel(r, width, { side = 1, tyre = '#23272a', rim = '#b9beb9', rimR = 0.6, bolts = 6 } = {}) {
  const out = width / 2;
  const parts = [
    tube(r, r, width, 18, tyre, 'x'),
    tube(r * rimR * 0.9, r * rimR, 0.03, 14, rim, 'x', out + 0.01),
    tube(r * 0.16, r * 0.2, 0.06, 8, '#7f8682', 'x', out + 0.04),
  ];
  // Dunkle Löcher, sonst sieht man die Drehung nicht.
  for (let i = 0; i < bolts; i++) {
    const a = (i / bolts) * Math.PI * 2;
    const d = r * rimR * 0.6;
    parts.push(tube(r * 0.085, r * 0.085, 0.02, 6, '#3a4043', 'x', out + 0.02, Math.cos(a) * d, Math.sin(a) * d));
  }
  if (side < 0) parts.forEach((g) => g.rotateY(Math.PI));
  return parts;
}

/** Linkes und rechtes Rad einer Achse, Mitte im Ursprung. */
export function axle(r, width, track, options = {}) {
  return [-1, 1].flatMap((side) =>
    wheel(r, width, { ...options, side }).map((g) => g.translate((side * track) / 2, 0, 0)));
}

/** Rechnet jedes Modell nur einmal und gibt danach dasselbe Ergebnis zurück. */
const cache = new Map();
export function once(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

const colorCache = new Map();
function rgb(color) {
  if (!colorCache.has(color)) colorCache.set(color, new THREE.Color(color).toArray());
  return colorCache.get(color);
}

function same(a, b) {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6;
}

/** Rechteck in der xy-Ebene, Vorderseite +z, mit Ausschnitt [u0, v0, u1, v1] einer Textur. */
export function decal(w, h, [u0, v0, u1, v1] = [0, 0, 1, 1]) {
  const g = new THREE.PlaneGeometry(w, h).toNonIndexed();
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  }
  return g;
}

/** Wie merge(), aber für texturierte Flächen (position, normal, uv). */
export function mergeDecals(list) {
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const data = list.flatMap((g) => Array.from(g.attributes[name].array));
    out.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  }
  return out;
}

/** Textur aus einer Zeichenfunktion. */
export function canvasTexture(width, height, draw, { color = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
