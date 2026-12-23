// Kühe: Braunvieh und zwei gefleckte. Körper als Loft, damit die Flecken einzelne
// Facetten einfärben können.
import * as THREE from 'three';
import { COLOR, box, merge, random } from '../geo.js';
import { ball, beam, ellipse, loft, mesh, once, taper, tube } from './shapes.js';

const BREEDS = [
  { coat: '#86694f', spot: '#6a4f3b', amount: 0.18, muzzle: '#e9dcc8', nose: '#4a3a34', band: '#c8321f' }, // Braunvieh
  { coat: '#f3ece0', spot: '#a8522c', amount: 0.52, muzzle: '#f0c4ae', nose: '#d99a88', band: '#2160a6' }, // Fleckvieh
  { coat: '#f3ece0', spot: '#2a2829', amount: 0.5, muzzle: '#efc0b0', nose: '#c98a80', band: '#c8321f' }, // schwarz gefleckt
  { coat: '#ab8d6f', spot: '#8a6c52', amount: 0.25, muzzle: '#f1e6d4', nose: '#4a3a34', band: '#1b7a4b' }, // helles Braunvieh
];
const HIP = 0.74; // Drehpunkt der Beine
const NECK = [0, 1.22, -0.86];

/** Schulterhöhe etwa 1.45 m, Länge 2.6 m mit Kopf. */
export function createCow(seed = 1) {
  const kind = Math.abs(Math.floor(seed)) % BREEDS.length;
  const parts = once(`cow${kind}`, () => buildParts(BREEDS[kind], kind));
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);
  const add = (geometry, x, y, z) => {
    const m = mesh(geometry);
    m.position.set(x, y, z);
    rig.add(m);
    return m;
  };
  add(parts.body, 0, 0, 0);
  const head = add(parts.head, ...NECK);
  const tail = add(parts.tail, 0, 1.36, 0.98);
  const legs = [[-1, -0.62], [1, -0.62], [-1, 0.68], [1, 0.68]].map(([side, z]) =>
    add(z < 0 ? parts.foreleg : parts.hindleg, side * 0.21, HIP, z));

  const cow = {
    group,
    /** phase in Radiant, amount 0..1. Kreuzgang: gegenüberliegende Beine zusammen. */
    walk(phase, amount) {
      const swing = Math.sin(phase) * 0.5 * amount;
      legs[0].rotation.x = legs[3].rotation.x = swing;
      legs[1].rotation.x = legs[2].rotation.x = -swing;
      head.rotation.x = Math.sin(phase * 2) * 0.11 * amount;
      head.rotation.z = Math.sin(phase) * 0.06 * amount;
      tail.rotation.z = Math.sin(phase * 0.7 + kind) * (0.12 + 0.25 * amount);
      rig.position.y = Math.abs(Math.cos(phase)) * 0.04 * amount;
      rig.rotation.z = Math.sin(phase) * 0.025 * amount;
    },
  };
  cow.walk(seed, 0);
  return cow;
}

function buildParts({ coat, spot, amount, muzzle, nose, band }, kind) {
  // --- Rumpf: [z, Breite, Höhe, Mitte], von der Brust nach hinten
  const sections = [
    [-0.98, 0.16, 0.2, 1.16], [-0.88, 0.3, 0.37, 1.09], [-0.64, 0.37, 0.44, 1.04], [-0.38, 0.41, 0.46, 1.01],
    [-0.1, 0.44, 0.47, 0.99], [0.18, 0.45, 0.47, 0.99], [0.44, 0.44, 0.46, 1.01], [0.68, 0.4, 0.43, 1.05],
    [0.88, 0.34, 0.38, 1.08], [1.0, 0.18, 0.22, 1.14],
  ];
  const n = 14;
  // Flecken: ein paar Zentren auf dem Rumpf, alles in ihrer Nähe wird dunkel.
  const rnd = random(43 + kind * 7);
  const spots = Array.from({ length: 7 }, () => [rnd() * 9, rnd() * n, 1.0 + rnd() * 1.1]);
  const isSpot = (i, j) => spots.some(([si, sj, r]) => {
    const dj = Math.min(Math.abs(j - sj), n - Math.abs(j - sj));
    return Math.hypot(i - si, dj * 0.85) < r * amount * 2;
  });
  const belly = '#e9d6c0';
  const rings = sections.map(([z, rx, ry, y]) => ellipse(rx, ry, y, z, n));
  const color = (i, j) => {
    if (j >= 9 && j <= 11 && kind % 3 === 0) return belly;
    return isSpot(i, j) ? spot : coat;
  };
  const body = [
    loft(rings, color, { start: coat, end: coat }),
    // Euter
    ball(0.2, '#eeb6a4', 0, 0.62, 0.5, 1, 0.8, 1.05),
    ...[-1, 1].map((s) => tube(0.03, 0.025, 0.09, 5, '#e39c8c', 'y', s * 0.09, 0.47, 0.44)),
  ];

  // --- Hals, Kopf, Glocke. Ursprung am Halsansatz.
  const skull = kind === 2 ? spot : coat;
  const blaze = kind === 1 || kind === 2 ? '#f7f1e6' : coat;
  const ear = (s) => taper(0.1, 0.32, 0.05, 0.05, 0.04, skull, 0, 0.16, 0)
    .rotateX(0.3).rotateZ(-s * 1.75).translate(s * 0.14, 0.55, -0.32);
  const horn = (s) => [
    beam([s * 0.08, 0.6, -0.36], [s * 0.22, 0.7, -0.36], 0.036, '#eadfc6'),
    beam([s * 0.21, 0.69, -0.36], [s * 0.24, 0.84, -0.42], 0.026, '#d8c7a4'),
  ];
  // Kopf vom Maul zum Nacken: [z, Breite, Höhe, Mitte]
  const skullRings = [
    [-1.06, 0.17, 0.12, 0.26], [-0.98, 0.23, 0.17, 0.27], [-0.84, 0.21, 0.165, 0.3],
    [-0.6, 0.21, 0.2, 0.39], [-0.4, 0.24, 0.22, 0.45], [-0.22, 0.17, 0.17, 0.46],
  ].map(([z, rx, ry, y]) => ellipse(rx, ry, y, z, 8));
  const head = [
    // Hals schräg nach vorn oben
    loft([
      ellipse(0.15, 0.18, 0.36, -0.42, 8), ellipse(0.2, 0.28, 0.14, -0.14, 8), ellipse(0.27, 0.34, -0.06, 0.14, 8),
    ], skull),
    // Grosses, helles Flotzmaul, dazu je nach Rasse eine Blesse auf der Stirn
    loft(skullRings, (i, j) => (i < 2 ? muzzle : j === 1 || j === 2 ? blaze : skull), { start: nose, end: skull }),
    ...[-1, 1].flatMap((s) => [
      box(0.07, 0.055, 0.03, COLOR.ink, s * 0.08, 0.31, -1.065),
      // Augen mit Lid: schaut gemütlich
      ball(0.075, '#ffffff', s * 0.185, 0.5, -0.56, 0.7, 1, 1),
      ball(0.05, COLOR.ink, s * 0.215, 0.49, -0.585, 0.7, 1.1, 1),
      box(0.08, 0.035, 0.14, skull, s * 0.185, 0.56, -0.56),
      ear(s), ...horn(s),
    ]),
    box(0.2, 0.02, 0.02, COLOR.ink, 0, 0.2, -1.06), // Mund
    ball(0.12, blaze, 0, 0.66, -0.38, 0.9, 0.55, 1), // Stirnlocke
  ];
  // Breites Glockenband mit heller Kante, darunter die Glocke
  const collar = (rx, ry, width, c) => loft([
    ellipse(rx, ry, 0.16, -0.2 - width / 2, 12), ellipse(rx + 0.03, ry + 0.03, 0.12, -0.2 + width / 2, 12),
  ], c);
  head.push(collar(0.235, 0.31, 0.2, '#f1e3c4'), collar(0.245, 0.32, 0.13, band));
  head.push(
    box(0.12, 0.06, 0.08, '#5a4326', 0, -0.2, -0.2),
    tube(0.09, 0.17, 0.24, 8, '#b98d45', 'y', 0, -0.34, -0.2),
    tube(0.175, 0.185, 0.04, 8, '#8f6a30', 'y', 0, -0.47, -0.2),
    ball(0.045, '#5a4326', 0, -0.51, -0.2, 1, 1, 1, 0),
  );

  const leg = (thigh) => merge([
    taper(0.16, 0.36, 0.17, 0.2 + thigh, 0.24 + thigh * 1.4, skull, 0, -0.13, 0),
    taper(0.13, 0.36, 0.13, 0.15, 0.16, kind === 0 || kind === 3 ? coat : '#f3ece0', 0, -0.47, 0),
    taper(0.18, 0.1, 0.2, 0.14, 0.15, '#33292a', 0, -HIP + 0.05, -0.01),
  ]);
  const tail = merge([
    beam([0, 0, 0], [0, -0.1, 0.12], 0.035, coat),
    beam([0, -0.1, 0.12], [0, -0.62, 0.14], 0.028, coat),
    taper(0.05, 0.22, 0.05, 0.1, 0.1, spot, 0, -0.7, 0.14),
  ]);
  return { body: merge(body), head: merge(head), tail, foreleg: leg(0), hindleg: leg(0.05) };
}
