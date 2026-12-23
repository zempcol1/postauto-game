// Bauhelfer für die Landschaft: Dreiecke sammeln, entlang der Strasse
// extrudieren und nach Streckenabschnitt zu wenigen Meshes bündeln.
import * as THREE from 'three';
import { at, place, nearest, LENGTH } from '../route.js';

// Strasse und Bahn laufen über die Streckendaten hinaus bis in den Dunst.
export const ROAD_FROM = -260;
export const ROAD_TO = 2920;

const colorCache = new Map();

/** Hexfarbe als [r, g, b] im linearen Farbraum. */
export function rgb(hex) {
  let c = colorCache.get(hex);
  if (!c) {
    c = new THREE.Color(hex).toArray();
    colorCache.set(hex, c);
  }
  return c;
}

/** Punkt in Strassenkoordinaten als [x, y, z]. */
export function point(s, d, h = 0) {
  const p = place(s, d, h);
  return [p.x, p.y, p.z];
}

const UP = new THREE.Vector3(0, 1, 0);

/** Matrix für ein Objekt neben der Strasse. yaw dreht zusätzlich zur Fahrtrichtung. */
export function frame(s, d, h = 0, yaw = 0, scale = 1) {
  const p = place(s, d, h);
  return new THREE.Matrix4().compose(
    new THREE.Vector3(p.x, p.y, p.z),
    new THREE.Quaternion().setFromAxisAngle(UP, yaw - p.heading),
    new THREE.Vector3(scale, scale, scale),
  );
}

/** Wie nearest(), aber auch vor dem Start und hinter dem Streckenende. */
export function nearestRoad(x, z, maxDist = 340) {
  let best = nearest(x, z, maxDist);
  for (const end of [0, LENGTH]) {
    const p = at(end);
    const dx = x - p.x;
    const dz = z - p.z;
    const along = dx * Math.sin(p.heading) - dz * Math.cos(p.heading);
    if (end === 0 ? along >= 0 : along <= 0) continue;
    const d = dx * Math.cos(p.heading) + dz * Math.sin(p.heading);
    if (!best || Math.abs(d) < best.dist) best = { s: end + along, d, dist: Math.abs(d) };
  }
  return best;
}

/** Sammelt eingefärbte Dreiecke (gegen den Uhrzeigersinn = Vorderseite). */
export class Tris {
  constructor() {
    this.position = [];
    this.normal = [];
    this.color = [];
  }

  tri(a, b, c, color) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    this.position.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.normal.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    const [r, g, bl] = typeof color === 'string' ? rgb(color) : color;
    this.color.push(r, g, bl, r, g, bl, r, g, bl);
  }

  quad(a, b, c, d, color) {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  /** Fügt eine fertige, eingefärbte Geometrie an der Stelle matrix ein. */
  add(geometry, matrix) {
    const e = matrix.elements;
    const p = geometry.attributes.position.array;
    const n = geometry.attributes.normal.array;
    const c = geometry.attributes.color.array;
    const scale = Math.hypot(e[0], e[1], e[2]) || 1;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      this.position.push(
        e[0] * x + e[4] * y + e[8] * z + e[12],
        e[1] * x + e[5] * y + e[9] * z + e[13],
        e[2] * x + e[6] * y + e[10] * z + e[14],
      );
      const nx = n[i], ny = n[i + 1], nz = n[i + 2];
      this.normal.push(
        (e[0] * nx + e[4] * ny + e[8] * nz) / scale,
        (e[1] * nx + e[5] * ny + e[9] * nz) / scale,
        (e[2] * nx + e[6] * ny + e[10] * nz) / scale,
      );
      this.color.push(c[i], c[i + 1], c[i + 2]);
    }
  }

  /** Band zwischen zwei Längslinien, dLeft < dRight, sichtbar von oben. */
  strip(from, to, step, [dLeft, hLeft], [dRight, hRight], color) {
    walk(from, to, step, (s0, s1) => {
      this.quad(
        point(s0, dLeft, hLeft), point(s0, dRight, hRight),
        point(s1, dRight, hRight), point(s1, dLeft, hLeft),
        typeof color === 'function' ? color((s0 + s1) / 2) : color,
      );
    });
  }

  /**
   * Zieht ein Profil [[d, h], ...] der Strasse entlang. In Fahrtrichtung
   * gesehen gegen den Uhrzeigersinn angegeben, zeigen die Flächen nach aussen.
   * color darf pro Kante verschieden sein, null lässt eine Kante weg.
   */
  extrude(from, to, step, profile, color, { closed = true, caps = closed } = {}) {
    const edges = closed ? profile.length : profile.length - 1;
    const tone = (i) => (Array.isArray(color) ? color[i] : color);
    walk(from, to, step, (s0, s1) => {
      for (let i = 0; i < edges; i++) {
        if (!tone(i)) continue;
        const a = profile[i];
        const b = profile[(i + 1) % profile.length];
        this.quad(
          point(s0, a[0], a[1]), point(s1, a[0], a[1]),
          point(s1, b[0], b[1]), point(s0, b[0], b[1]), tone(i),
        );
      }
    });
    if (!caps) return;
    const capTone = tone(0) || tone(1);
    for (let i = 1; i < profile.length - 1; i++) {
      this.tri(...[0, i, i + 1].map((k) => point(from, ...profile[k])), capTone);
      this.tri(...[0, i + 1, i].map((k) => point(to, ...profile[k])), capTone);
    }
  }

  /** Bodenmarkierung: Linienzug in Strassenkoordinaten [[s, d], ...]. */
  stroke(points, width, color, h = 0.03) {
    for (let i = 0; i < points.length - 1; i++) {
      const [s0, d0] = points[i];
      const [s1, d1] = points[i + 1];
      const len = Math.hypot(s1 - s0, d1 - d0);
      const es = ((s1 - s0) / len) * width * 0.5;
      const ed = ((d1 - d0) / len) * width * 0.5;
      // Enden etwas verlängern, damit Ecken geschlossen sind.
      const a = [s0 - es, d0 - ed];
      const b = [s1 + es, d1 + ed];
      this.quad(
        point(a[0] + ed, a[1] - es, h), point(a[0] - ed, a[1] + es, h),
        point(b[0] - ed, b[1] + es, h), point(b[0] + ed, b[1] - es, h), color,
      );
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) {
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(this[name]), 3));
    }
    g.computeBoundingSphere();
    return g;
  }
}

/** Ruft fn(s0, s1) für gleich lange Teilstücke auf. */
export function walk(from, to, step, fn) {
  const n = Math.max(1, Math.round((to - from) / step));
  for (let i = 0; i < n; i++) {
    fn(from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n);
  }
}

/**
 * Bündelt Geometrie nach Streckenabschnitt. ground wirft keinen Schatten
 * (Fahrbahn, Schotter), solid schon (Häuser, Pfosten, Geländer).
 */
export class Sections {
  constructor(size) {
    this.size = size;
    this.map = { ground: new Map(), solid: new Map() };
  }

  get(kind, s) {
    const i = Math.floor(s / this.size);
    const map = this.map[kind];
    if (!map.has(i)) map.set(i, new Tris());
    return map.get(i);
  }

  ground(s) { return this.get('ground', s); }

  solid(s) { return this.get('solid', s); }

  /** Teilt einen langen Bereich an den Abschnittsgrenzen auf. */
  each(kind, from, to, fn) {
    let s = from;
    while (s < to - 0.001) {
      const end = Math.min(to, (Math.floor(s / this.size + 1e-6) + 1) * this.size);
      fn(this.get(kind, s + 0.001), s, end);
      s = end;
    }
  }

  meshes(material) {
    const out = [];
    for (const [kind, map] of Object.entries(this.map)) {
      for (const tris of map.values()) {
        const mesh = new THREE.Mesh(tris.geometry(), material);
        mesh.castShadow = kind === 'solid';
        mesh.receiveShadow = true;
        out.push(mesh);
      }
    }
    return out;
  }
}

/** Zieht von einem Bereich mehrere Lücken [von, bis] ab. */
export function without(from, to, gaps) {
  let parts = [[from, to]];
  for (const [a, b] of gaps) {
    parts = parts.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]]));
  }
  return parts.filter(([p, q]) => q - p > 2);
}

export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const mix = (a, b, t) => a + (b - a) * t;

/** Weicher Übergang 0..1 zwischen a und b. */
export function ease(a, b, v) {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function hash(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Weiches Rauschen 0..1. */
export function noise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  return mix(
    mix(hash(ix, iz), hash(ix + 1, iz), u),
    mix(hash(ix, iz + 1), hash(ix + 1, iz + 1), u),
    v,
  );
}
