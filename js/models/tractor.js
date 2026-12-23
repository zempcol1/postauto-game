// Alter roter Traktor mit Güllefass. Gespann rund 8.6 m lang, Ursprung in der Mitte.
import * as THREE from 'three';
import { COLOR, box, merge } from '../geo.js';
import { axle, ball, beam, ellipse, loft, mesh, once, profile, taper, tube } from './shapes.js';

const RED = '#a8402f';
const RIM = '#cfc6ae';
const IRON = '#363c3e';
const SLURRY = '#5b4325';
const TANK = '#8d9c8c';

const WHEELS = [
  { z: -3.55, r: 0.45, width: 0.24, track: 1.42 },
  { z: -1.55, r: 0.8, width: 0.44, track: 1.7 },
  { z: 2.55, r: 0.6, width: 0.42, track: 1.86 },
];

export function createTractor() {
  const group = new THREE.Group();
  group.add(mesh(once('tractor', () => merge([...buildTractor(), ...buildDriver(), ...buildTrailer()]))));
  const wheels = WHEELS.map(({ z, r, width, track }, i) => {
    const w = mesh(once(`tractorAxle${i}`, () => merge([
      ...axle(r, width, track, { rim: RIM, rimR: 0.55, bolts: 6 }),
      ...(i < 2 ? lugs(r, width, track) : []),
    ])));
    w.position.set(0, r, z);
    group.add(w);
    return { mesh: w, r };
  });
  return {
    group,
    roll(metres) {
      for (const { mesh: w, r } of wheels) w.rotation.x = (w.rotation.x - metres / r) % (Math.PI * 2);
    },
  };
}

// Stollen auf den Traktorreifen
function lugs(r, width, track) {
  const parts = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      parts.push(box(width * 1.02, 0.06, 0.07, '#191c1e', 0, r + 0.01, 0)
        .rotateX((i / 14) * Math.PI * 2).translate((side * track) / 2, 0, 0));
    }
  }
  return parts;
}

function buildTractor() {
  const parts = [
    // Motorhaube, Kühler, Motorblock, Getriebe
    taper(0.66, 0.62, 1.75, 0.54, 1.68, RED, 0, 1.3, -3.2),
    box(0.56, 0.5, 0.06, IRON, 0, 1.27, -4.08), box(0.6, 0.06, 0.09, RIM, 0, 1.56, -4.07),
    box(0.46, 0.5, 1.9, IRON, 0, 0.82, -3.1), box(0.6, 0.55, 1.1, IRON, 0, 0.85, -1.75),
    box(0.9, 0.12, 0.14, IRON, 0, 0.5, -3.55),
    // Trittbretter, Sitz, Armaturen
    box(1.1, 0.05, 0.8, '#4c4a42', 0, 0.86, -2.15), box(0.5, 0.3, 0.12, RED, 0, 1.45, -2.3),
    box(0.46, 0.08, 0.42, '#3b3530', 0, 1.3, -1.4), box(0.46, 0.34, 0.07, '#3b3530', 0, 1.48, -1.18),
    // Lenkrad
    beam([0, 1.5, -2.2], [0, 1.74, -1.98], 0.025, IRON),
    tube(0.21, 0.21, 0.035, 12, COLOR.ink, 'y').rotateX(0.7).translate(0, 1.76, -1.96),
    // Auspuff mit Klappe
    beam([0.2, 1.55, -3.45], [0.2, 2.42, -3.45], 0.045, IRON, 7),
    tube(0.075, 0.075, 0.42, 8, '#6b5a4c', 'y', 0.2, 1.95, -3.45),
    box(0.13, 0.02, 0.13, IRON).rotateX(0.6).translate(0.2, 2.46, -3.4),
    // Anhängekupplung
    box(0.12, 0.1, 0.7, IRON, 0, 0.62, -0.9),
  ];
  for (const side of [-1, 1]) {
    parts.push(tube(0.1, 0.08, 0.1, 9, '#fff2cf', 'z', side * 0.36, 1.42, -4.02));
    // Kotflügel als Bogen über dem Hinterrad
    const arc = (r) => Array.from({ length: 7 }, (_, i) => {
      const a = 0.15 + (i / 6) * 2.2;
      return [-1.55 + Math.cos(a) * r, 0.8 + Math.sin(a) * r];
    });
    parts.push(profile([...arc(0.95), ...arc(0.88).reverse()], 0.5, RED, 0, side * 0.82));
    parts.push(box(0.05, 0.62, 1.0, RED, side * 0.55, 1.36, -1.5));
    parts.push(box(0.1, 0.1, 0.05, '#c8321f', side * 0.95, 1.5, -0.72));
  }
  return parts;
}

// Bauer mit Strohhut
function buildDriver() {
  const shirt = '#5f7fa6';
  const skin = '#e2a87e';
  const parts = [
    taper(0.5, 0.6, 0.3, 0.42, 0.26, shirt, 0, 1.64, -1.4),
    box(0.3, 0.36, 0.03, '#2f4a6b', 0, 1.56, -1.57),
    ball(0.18, skin, 0, 2.13, -1.42, 0.95, 1.05, 0.95),
    box(0.17, 0.06, 0.05, '#c9c9c4', 0, 2.06, -1.59), box(0.05, 0.06, 0.06, skin, 0, 2.12, -1.6),
    tube(0.36, 0.4, 0.035, 12, '#d8c08c', 'y', 0, 2.22, -1.42),
    tube(0.17, 0.21, 0.17, 10, '#d8c08c', 'y', 0, 2.31, -1.42),
    tube(0.212, 0.215, 0.05, 10, '#7a3a2a', 'y', 0, 2.26, -1.42),
  ];
  for (const side of [-1, 1]) {
    parts.push(beam([side * 0.26, 1.86, -1.42], [side * 0.3, 1.6, -1.62], 0.07, shirt));
    parts.push(beam([side * 0.3, 1.6, -1.62], [side * 0.18, 1.78, -1.9], 0.055, shirt), ball(0.065, skin, side * 0.17, 1.8, -1.94, 1, 1, 1, 0));
    parts.push(beam([side * 0.14, 1.38, -1.5], [side * 0.2, 1.34, -1.95], 0.095, '#2f4a6b'), beam([side * 0.2, 1.34, -1.95], [side * 0.2, 0.95, -2.05], 0.08, '#2f4a6b'));
    parts.push(box(0.13, 0.12, 0.28, '#33261f', side * 0.2, 0.93, -2.12));
  }
  return parts;
}

function buildTrailer() {
  const sections = [[0.45, 0.45], [0.62, 0.7], [0.85, 0.8], [2.0, 0.82], [3.3, 0.82], [3.95, 0.8], [4.16, 0.68], [4.28, 0.42]];
  const n = 14;
  // Hinten und unten läuft die Gülle herunter.
  const stained = (i, j) => j >= 7 && (i >= 5 ? j !== 8 : i === 4 && (j === 10 || j === 11));
  const parts = [
    loft(sections.map(([z, r]) => ellipse(r, r, 1.52, z, n)), (i, j) => (stained(i, j) ? SLURRY : TANK), { start: TANK, end: SLURRY }),
    // Spannringe
    ...[1.25, 2.3, 3.35].map((z) => tube(0.84, 0.84, 0.07, 18, '#5e6d60', 'z', 0, 1.52, z)),
    // Domdeckel, Leiter
    tube(0.3, 0.34, 0.16, 10, '#5e6d60', 'y', 0, 2.38, 1.8), tube(0.1, 0.1, 0.08, 8, IRON, 'y', 0, 2.5, 1.8),
    // Rahmen und Deichsel
    box(1.1, 0.12, 3.5, IRON, 0, 0.72, 2.4), box(1.7, 0.12, 0.14, IRON, 0, 0.6, 2.55),
    beam([-0.45, 0.74, 0.7], [0, 0.66, -0.6], 0.06, IRON), beam([0.45, 0.74, 0.7], [0, 0.66, -0.6], 0.06, IRON),
    beam([0, 0.7, 0.2], [0, 0.05, 0.2], 0.045, IRON),
    // Schieber mit Prallteller
    tube(0.13, 0.13, 0.35, 9, IRON, 'z', 0, 1.12, 4.36), box(0.05, 0.32, 0.05, '#c8321f', 0, 1.36, 4.4),
    taper(0.62, 0.04, 0.4, 0.42, 0.3, IRON, 0, 0.92, 4.55),
    // Rücklichter und Rückstrahler
    box(1.9, 0.12, 0.06, IRON, 0, 0.72, 4.2),
  ];
  for (const side of [-1, 1]) {
    parts.push(box(0.2, 0.11, 0.04, '#c8321f', side * 0.82, 0.72, 4.25), box(0.26, 0.26, 0.03, '#f3f1e6', side * 0.8, 0.96, 4.2), box(0.16, 0.16, 0.02, '#c8321f', side * 0.8, 0.96, 4.23));
    for (const y of [1.15, 1.45, 1.75, 2.05]) if (side > 0) parts.push(box(0.05, 0.04, 0.34, IRON, 0.86, y, 0.95));
  }
  for (const z of [0.78, 1.12]) parts.push(beam([0.86, 0.95, z], [0.86, 2.15, z], 0.02, IRON, 4));
  // Tropfen unter dem Schieber
  for (const [x, y, z, r] of [[0.05, 0.72, 4.62, 0.05], [-0.09, 0.5, 4.66, 0.045], [0.1, 0.3, 4.7, 0.05], [-0.02, 0.14, 4.72, 0.04]]) {
    parts.push(ball(r, SLURRY, x, y, z, 1, 1.7, 1, 0));
  }
  parts.push(tube(0.02, 0.36, 0.03, 9, SLURRY, 'y', 0, 0.035, 4.7));
  return parts;
}
