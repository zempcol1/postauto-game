// Matsch und Kuhfladen: flache, unregelmässige Flecken auf der Strasse.
import * as THREE from 'three';
import { COLOR, merge, random } from '../geo.js';
import { ball, loft, mesh, once } from './shapes.js';

const KINDS = 6;

/** Etwa 1.8 × 1.4 m. Jeder dritte Fleck ist ein Kuhfladen. */
export function createMud(seed = 1) {
  const kind = Math.abs(Math.floor(seed)) % KINDS;
  const group = new THREE.Group();
  const geometry = once(`mud${kind}`, () => (kind % 3 === 2 ? cowPat(kind) : puddle(kind)));
  group.add(mesh(geometry, undefined, { cast: false, receive: true }));
  return { group };
}

// Ring mit unruhigem Rand. Punkte im Uhrzeigersinn von oben, damit die Haut
// zwischen aussen und innen nach oben zeigt.
function blobRing(rx, rz, y, wobble, n) {
  return wobble.slice(0, n).map((w, i) => {
    const a = (-i / n) * Math.PI * 2;
    return [Math.cos(a) * rx * w, y, Math.sin(a) * rz * w];
  });
}

function puddle(kind) {
  const rnd = random(90 + kind * 13);
  const n = 16;
  const wobble = Array.from({ length: n }, (_, i) => 0.78 + rnd() * 0.3 + (i % 5 === 0 ? 0.14 : 0));
  const tones = ['#4a3019', COLOR.mud, '#68482a', '#7a5836'];
  const rings = [
    blobRing(0.88, 0.68, 0.02, wobble, n), blobRing(0.78, 0.59, 0.05, wobble, n),
    blobRing(0.5, 0.36, 0.045, wobble.map((w) => w * (0.9 + rnd() * 0.2)), n),
  ];
  const parts = [loft(rings, (i) => (i === 0 ? '#4a3019' : tones[Math.floor(rnd() * 3)]), { end: '#7b6146' })];
  // Brocken und einzelne Spritzer daneben
  for (let i = 0; i < 6; i++) {
    const [a, r] = [rnd() * 6.3, 0.35 + rnd() * 0.4];
    parts.push(ball(0.07 + rnd() * 0.08, tones[i % 4], Math.cos(a) * r, 0.05, Math.sin(a) * r * 0.75, 1.3, 0.55, 1, 0));
  }
  for (let i = 0; i < 5; i++) {
    const a = rnd() * 6.3;
    parts.push(ball(0.05 + rnd() * 0.05, tones[i % 3], Math.cos(a) * 0.98, 0.03, Math.sin(a) * 0.8, 1.4, 0.4, 1, 0));
  }
  return merge(parts);
}

// Mehrere Fladen aus gestapelten Wülsten
function cowPat(kind) {
  const rnd = random(120 + kind);
  const parts = [];
  for (const [x, z, size] of [[-0.3, 0.12, 0.56], [0.48, -0.22, 0.36], [0.4, 0.42, 0.22]]) {
    const n = 12;
    const wobble = Array.from({ length: n }, () => 0.88 + rnd() * 0.24);
    // Jeder Wulst verläuft etwas anders, sonst sieht es nach Terrassen aus.
    const ring = (r, y) => blobRing(size * r, size * r * 0.86, y, wobble.map((w) => w * (0.94 + rnd() * 0.12)), n);
    const rings = [ring(1, 0.02), ring(0.94, 0.055), ring(0.72, 0.07), ring(0.64, 0.1), ring(0.36, 0.11), ring(0.28, 0.13)];
    const colors = ['#43351c', '#5c4a28', '#4f3f22', '#665330', '#574626'];
    parts.push(loft(rings, (i) => colors[i], { end: '#6b5834' }).translate(x, 0, z));
  }
  return merge(parts);
}
