// Gegenverkehr: vier Formen in gedämpften Farben, damit nur der Bus leuchtet.
import * as THREE from 'three';
import { COLOR, box, merge } from '../geo.js';
import { archPoints, axle, beam, mesh, once, profile, tube } from './shapes.js';

const GLASS = '#2c4248';
const TRIM = '#2b3134';

// Profile als [z, y], vorn = -z. bodyTop läuft vom Heck über das Dach nach vorn.
const SHAPES = [
  { // Kleinwagen
    width: 1.66, wheels: [-1.16, 1.18], r: 0.32, front: -1.86, back: 1.8,
    bodyTop: [[1.82, 0.62], [1.74, 0.94], [-0.8, 0.92], [-1.68, 0.78], [-1.88, 0.6]],
    glass: [[-1.0, 0.88], [-0.26, 1.46], [1.12, 1.46], [1.66, 0.9]], pillars: [0.42],
  },
  { // Kombi
    width: 1.76, wheels: [-1.42, 1.38], r: 0.34, front: -2.3, back: 2.25,
    bodyTop: [[2.28, 0.62], [2.22, 0.96], [-0.95, 0.94], [-2.05, 0.8], [-2.32, 0.6]],
    glass: [[-1.18, 0.9], [-0.4, 1.46], [1.75, 1.46], [2.16, 0.92]], pillars: [0.36, 1.2], rack: true,
  },
  { // Lieferwagen
    width: 1.9, wheels: [-1.62, 1.5], r: 0.36, front: -2.45, back: 2.45, van: true,
    bodyTop: [[2.48, 0.7], [2.44, 2.22], [-0.72, 2.26], [-1.05, 2.2], [-1.78, 1.22], [-2.36, 1.02], [-2.48, 0.7]],
  },
  { // Kleiner Geländewagen, kantig
    width: 1.66, wheels: [-1.14, 1.14], r: 0.36, front: -1.75, back: 1.7,
    bodyTop: [[1.72, 0.7], [1.7, 1.04], [-0.72, 1.02], [-1.7, 0.98], [-1.76, 0.7]],
    glass: [[-0.84, 0.98], [-0.52, 1.6], [1.5, 1.62], [1.62, 1.0]], pillars: [0.22, 1.0], spare: true,
  },
];
const PAINTS = ['#4b7480', '#96584a', '#dcd6c8', '#7f9183', '#66779a', '#454e52'];

/** Vier Formen, sechs Farben. */
export function createCar(seed = 1) {
  const n = Math.abs(Math.floor(seed));
  const [kind, tone] = [n % SHAPES.length, n % PAINTS.length];
  const shape = SHAPES[kind];
  const group = new THREE.Group();
  group.add(mesh(once(`car${kind}-${tone}`, () => buildBody(shape, PAINTS[tone]))));
  const wheels = shape.wheels.map((z) => {
    const w = mesh(once(`carAxle${kind}`, () =>
      merge(axle(shape.r, 0.2, shape.width - 0.18, { bolts: 5, rimR: 0.62 }))));
    w.position.set(0, shape.r, z);
    group.add(w);
    return w;
  });
  return {
    group,
    roll(metres) {
      for (const w of wheels) w.rotation.x = (w.rotation.x - metres / shape.r) % (Math.PI * 2);
    },
  };
}

function buildBody(shape, color) {
  const { width, wheels, r, front, back, bodyTop, van } = shape;
  const low = 0.26;
  const outline = [
    [front, low], ...wheels.flatMap((z) => archPoints(z, r, r + 0.07)
      .map(([pz, py]) => [pz, Math.max(low, py)])), [back, low], ...bodyTop,
  ];
  const half = width / 2;
  const parts = [
    profile(outline, width, color, 0.07),
    // dunkler Kern, damit man nicht durch die Radkästen sieht
    box(width - 0.5, 0.5, back - front - 0.3, '#14181a', 0, 0.45, (front + back) / 2),
    box(width - 0.06, 0.14, 0.1, TRIM, 0, 0.36, front),
    box(width - 0.06, 0.14, 0.1, TRIM, 0, 0.36, back),
    box(0.5, 0.11, 0.02, '#e6e6df', 0, 0.46, back + 0.055),
    box(0.8, 0.1, 0.02, TRIM, 0, 0.6, front - 0.02),
  ];
  for (const side of [-1, 1]) {
    parts.push(box(0.3, 0.13, 0.05, '#fff2cf', side * (half - 0.27), 0.68, front + 0.01));
    parts.push(box(0.16, 0.24, 0.05, '#a8261c', side * (half - 0.17), 0.76, back - 0.01));
  }
  if (van) parts.push(...vanDetails(shape));
  else parts.push(...cabin(shape, color));
  return merge(parts);
}

// Glashaus mit Dach und Holmen, gegen oben schmaler
function cabin({ width, glass, pillars, rack, spare }, color) {
  const w = width - 0.14;
  const [[z0, y0], [z1, y1], [z2, y2], [z3, y3]] = glass;
  const parts = [
    profile(glass, w, GLASS, 0.03),
    profile([[z1 - 0.07, y1 - 0.03], [z1 + 0.06, y1 + 0.06], [z2 - 0.06, y2 + 0.06], [z2 + 0.07, y2 - 0.03]], w + 0.02, color, 0.03),
  ];
  for (const side of [-1, 1]) {
    const x = side * (w / 2 - 0.02);
    parts.push(beam([x, y0 - 0.02, z0 + 0.02], [x, y1, z1], 0.045, color, 4));
    parts.push(beam([x, y3 - 0.02, z3 - 0.03], [x, y2, z2], 0.06, color, 4));
    for (const z of pillars) parts.push(box(0.05, y1 - y0 + 0.04, 0.08, color, x, (y0 + y1) / 2, z));
    if (rack) parts.push(box(0.04, 0.05, z2 - z1 - 0.4, TRIM, x * 0.9, y1 + 0.1, (z1 + z2) / 2));
  }
  const all = merge(parts);
  const p = all.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - Math.max(0, p.getY(i) - y0) * 0.2));
  const extra = [-1, 1].map((side) => box(0.16, 0.12, 0.08, color, side * (width / 2 + 0.05), y0 + 0.1, z0 + 0.42));
  if (spare) extra.push(tube(0.3, 0.3, 0.16, 12, '#23272a', 'z', 0, 0.86, 1.78), tube(0.17, 0.17, 0.03, 10, '#b9beb9', 'z', 0, 0.86, 1.87));
  return [all, ...extra];
}

function vanDetails({ width }) {
  const half = width / 2;
  const parts = [
    // Frontscheibe liegt schräg auf dem Profil
    box(width - 0.3, 1.02, 0.04, GLASS).rotateX(0.64).translate(0, 1.72, -1.45),
    box(0.03, 0.85, 0.04, TRIM, 0, 1.55, 2.47),
  ];
  for (const side of [-1, 1]) {
    const x = side * (half + 0.004);
    parts.push(box(0.02, 0.5, 0.62, GLASS, x, 1.62, -0.72), box(0.02, 0.24, 0.36, GLASS, x, 1.38, -1.16));
    parts.push(box(0.02, 1.35, 0.025, '#8c8a80', x, 1.35, -0.3), box(0.02, 1.35, 0.025, '#8c8a80', x, 1.35, 0.85));
    parts.push(box(0.02, 0.22, 4.2, '#8fa39a', x, 0.86, 0.15));
    parts.push(box(0.6, 0.52, 0.03, GLASS, side * 0.42, 1.72, 2.45));
    parts.push(box(0.14, 0.26, 0.1, COLOR.ink, side * (half + 0.13), 1.42, -1.25));
  }
  return parts;
}
