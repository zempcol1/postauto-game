// Kleine Helfer für Low-Poly-Modelle: alles wird eingefärbt und zu einer
// einzigen Geometrie verschmolzen, damit ein Modell ein Draw Call bleibt.
import * as THREE from 'three';

/** Gemeinsames Material für alles mit Vertexfarben. */
export const PAINT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

const tmpColor = new THREE.Color();

/** Färbt eine Geometrie ein. Gibt sie nicht-indexiert, ohne UVs zurück. */
export function paint(geometry, color) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  tmpColor.set(color);
  for (let i = 0; i < n; i++) tmpColor.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** Eingefärbter Quader, Mittelpunkt bei x/y/z. */
export function box(w, h, l, color, x = 0, y = 0, z = 0) {
  return paint(new THREE.BoxGeometry(w, h, l), color).translate(x, y, z);
}

/** Verschmilzt eingefärbte Geometrien. */
export function merge(list) {
  const total = list.reduce((n, g) => n + g.attributes.position.count, 0);
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const data = new Float32Array(total * 3);
    let offset = 0;
    for (const g of list) {
      data.set(g.attributes[name].array, offset);
      offset += g.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(data, 3));
  }
  out.computeBoundingSphere();
  return out;
}

/** Deterministischer Zufall, damit die Landschaft immer gleich aussieht. */
export function random(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Farben, die in mehreren Modulen vorkommen. */
export const COLOR = {
  bus: '#ffcc00',
  ink: '#1c2321',
  sky: '#5f9f9a',
  horizon: '#f4d6a0',
  fog: '#cfd8bf',
  meadow: '#79a548',
  meadowDark: '#558241',
  forest: '#1f4a3c',
  forestLight: '#2f6549',
  road: '#4c5256',
  marking: '#f3f1e6',
  peakSun: '#e0793a',
  peakShade: '#64506a',
  snow: '#fbf0e2',
  rock: '#8b8478',
  wood: '#7a4b2c',
  plaster: '#efe6d3',
  roof: '#4a3733',
  red: '#c8321f',
  mud: '#5a3d22',
};
