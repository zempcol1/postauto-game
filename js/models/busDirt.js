// Schmutz am Bus. Eine Textur speichert für jede Stelle, wie früh sie dreckig
// wird (weiss = sofort, schwarz = nie). setDirt verschiebt nur die Schwelle
// (alphaTest), dadurch wächst der Matsch fleckig und lückenlos von unten hoch.
import * as THREE from 'three';
import { random } from '../geo.js';
import { canvasTexture } from './shapes.js';
import { mudTexture } from './busDecals.js';
import {
  ARCH_R, AXLE_FRONT, AXLE_REAR, HALF_L, HALF_W, PERIMETER, ROOF_Y, SILL,
  WHEEL_R, WINDOW_REAR, OUTLINE, arcAt, segment, wallRings,
} from './busShell.js';

const OUTSET = 0.02;
const WALL = 0.78; // Anteil der Texturhöhe für die Wände, darüber liegt das Dach
const ROOF_START = 0.81;
const WALL_H = ROOF_Y - SILL;

const wallUv = (arc, y) => [arc / PERIMETER, ((y - SILL) / WALL_H) * WALL];
const roofUv = (x, z) =>
  [(z + HALF_L) / (HALF_L * 2), ROOF_START + ((x + HALF_W) / (HALF_W * 2)) * (1 - ROOF_START)];

/** Schmutzhaut über Wände und Dach. Die Türflügel haben ihre eigene, siehe leafDirt. */
export function dirtShell() {
  const position = [];
  const uv = [];
  const quad = (corners, uvs) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      position.push(...corners[i]);
      uv.push(...uvs[i]);
    }
  };
  const rings = wallRings(OUTSET);
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < OUTLINE.length; j++) {
      if (segment(j).door && i < 3) continue;
      const k = (j + 1) % OUTLINE.length;
      const arcs = [OUTLINE[j].arc, k === 0 ? PERIMETER : OUTLINE[k].arc];
      const corners = [rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]];
      quad(corners, corners.map((p, n) => wallUv(arcs[n === 1 || n === 2 ? 1 : 0], p[1])));
    }
  }
  const [x, z, y] = [HALF_W - 0.22, HALF_L - 0.24, ROOF_Y + OUTSET];
  const roof = [[-x, y, z], [x, y, z], [x, y, -z + 0.1], [-x, y, -z + 0.1]];
  quad(roof, roof.map((p) => roofUv(p[0], p[2])));
  // Der Stossfänger steht weiter vor als die Haut.
  const [w, b] = [1.17, HALF_L + 0.01];
  const bumper = [[-w, 0.34, b + 0.1], [w, 0.34, b + 0.1], [w, 0.57, b + 0.07], [-w, 0.57, b + 0.07]];
  quad(bumper, bumper.map((p) => wallUv(arcAt('heck', p[0]), p[1])));
  return finish(position, uv);
}

/** Schmutz für einen Türflügel: Mitte im Ursprung, Aussenseite +x. */
export function leafDirt(z, y, width, height) {
  const x = 0.035;
  const corners = [
    [x, -height / 2, width / 2], [x, -height / 2, -width / 2],
    [x, height / 2, -width / 2], [x, height / 2, width / 2],
  ];
  const order = [0, 1, 2, 0, 2, 3];
  return finish(
    order.flatMap((i) => corners[i]),
    order.flatMap((i) => wallUv(arcAt('rechts', z + corners[i][2]), y + corners[i][1])),
  );
}

function finish(position, uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export function dirtMaterial() {
  const material = new THREE.MeshLambertMaterial({
    map: mudTexture(),
    alphaMap: canvasTexture(2048, 512, drawField, { color: false }),
    alphaTest: 0.99,
    transparent: true,
    flatShading: true,
  });
  // Statt hart abzuschneiden wird der Rand über einen Pixel weich, das sieht
  // auch ohne Kantenglättung des Renderers sauber aus.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `diffuseColor.a = smoothstep(alphaTest, alphaTest + fwidth(diffuseColor.a), diffuseColor.a);
      if (diffuseColor.a == 0.0) discard;`,
    );
  };
  return material;
}

/** Schwelle für dirt 0..1. */
export const dirtThreshold = (dirt) => 0.97 - dirt * 0.83;

function drawField(ctx, w, h) {
  const rnd = random(11);
  const pxX = w / PERIMETER;
  const pxY = (h * WALL) / WALL_H;
  const range = (a, b) => a + rnd() * (b - a);

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);

  // --- Wände, gezeichnet in Metern: x = Abwicklung, y = Höhe -----------------
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, h * (1 - WALL) - 4, w, h);
  ctx.clip();
  ctx.setTransform(pxX, 0, 0, -pxY, 0, h + SILL * pxY);
  ctx.globalCompositeOperation = 'lighter';

  const fade = (x0, x1, stops) => {
    const g = ctx.createLinearGradient(0, SILL, 0, ROOF_Y);
    stops.forEach(([y, value]) => g.addColorStop((y - SILL) / WALL_H, gray(value)));
    ctx.fillStyle = g;
    ctx.fillRect(x0, SILL - 0.1, x1 - x0, WALL_H + 0.2);
  };
  fade(0, PERIMETER, [[SILL, 0.44], [0.9, 0.3], [1.4, 0.17], [2.2, 0.04], [ROOF_Y, 0]]);
  // Das Heck saugt den Dreck an.
  const rear = arcAt('heck', 0);
  fade(rear - 1.2, rear + 1.2, [[SILL, 0.16], [1.6, 0.14], [2.4, 0.06], [ROOF_Y, 0.02]]);

  const blob = (x, y, r, value) => {
    // Am Anfang und Ende der Abwicklung läuft der Fleck weiter.
    for (const wrap of [-PERIMETER, 0, PERIMETER]) {
      if (x + wrap + r < 0 || x + wrap - r > PERIMETER) continue;
      const g = ctx.createRadialGradient(x + wrap, y, 0, x + wrap, y, r);
      g.addColorStop(0, gray(value));
      g.addColorStop(0.55, gray(value * 0.6));
      g.addColorStop(1, gray(0));
      ctx.fillStyle = g;
      ctx.fillRect(x + wrap - r, y - r, r * 2, r * 2);
    }
  };
  const low = () => SILL + rnd() ** 1.8 * WALL_H; // dichter gegen unten
  for (let i = 0; i < 420; i++) blob(rnd() * PERIMETER, low(), range(0.1, 0.42), range(0.1, 0.34));
  for (let i = 0; i < 70; i++) blob(rear + range(-1.2, 1.2), low(), range(0.12, 0.4), range(0.12, 0.36));

  // Spritzfächer der Räder, die Tropfen fliegen nach hinten (+z).
  const splash = (zone, axle) => {
    const back = zone === 'rechts' ? -1 : 1; // Richtung "nach hinten" in der Abwicklung
    const x0 = arcAt(zone, axle);
    for (let i = 0; i < 90; i++) {
      const a = range(-0.1, 1.5);
      const d = ARCH_R + rnd() ** 1.6 * 1.5;
      const x = x0 + back * Math.cos(a) * d;
      const y = WHEEL_R - 0.1 + Math.sin(a) * d * 0.62;
      blob(x, y, range(0.04, 0.2) * (1.4 - d / 2.6), range(0.3, 0.75));
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 15) * Math.PI;
      blob(x0 + Math.cos(a) * (ARCH_R + 0.03), WHEEL_R + Math.sin(a) * ARCH_R, 0.16, 0.5);
    }
  };
  for (const zone of ['rechts', 'links']) for (const axle of [AXLE_FRONT, AXLE_REAR]) splash(zone, axle);
  // Heck: zwei Fahnen hinter den Hinterrädern und viele Spritzer.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 60; i++) {
      blob(rear + side * range(0.45, 1.2), SILL + rnd() ** 1.5 * 1.3, range(0.05, 0.2), range(0.25, 0.6));
    }
  }
  for (let i = 0; i < 420; i++) blob(rnd() * PERIMETER, low(), range(0.02, 0.06), range(0.3, 0.9));
  for (let i = 0; i < 130; i++) blob(rear + range(-1.2, 1.2), low(), range(0.02, 0.07), range(0.4, 0.9));

  // Was sauber bleibt: ein Teil des Horns, der Bogen des Heckwischers und der
  // Spruch, den jemand mit dem Finger in den Dreck geschrieben hat.
  ctx.globalCompositeOperation = 'source-over';
  const dim = (x, y, r, amount) => {
    const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${amount})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  // Schalltrichter und Schlaufe bleiben erkennbar, dir zeigt zum Trichter.
  for (const [x, y, dir] of [[rear, 1.23, 1], [arcAt('links', 0.15), 1.0, -1], [arcAt('rechts', 4.05), 1.0, 1]]) {
    dim(x + dir * 0.44, y + 0.12, 0.4, 0.95);
    dim(x - dir * 0.1, y - 0.03, 0.44, 0.95);
    for (let i = 0; i < 9; i++) blob(x + range(-0.5, 0.6), y + range(-0.3, 0.3), range(0.06, 0.13), range(0.4, 0.8));
  }

  ctx.strokeStyle = '#000';
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.arc(rear, WINDOW_REAR + 0.04, 0.42, 0, Math.PI);
  ctx.stroke();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.05;
  writeInMud(ctx, rear - 0.72, 0.68, 0.25);
  ctx.restore();

  // --- Dach: nur vereinzelte Spritzer, mehr gegen hinten ---------------------
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h * (1 - ROOF_START) + 2);
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  const roofX = w / (HALF_L * 2);
  const roofY = (h * (1 - ROOF_START)) / (HALF_W * 2);
  ctx.setTransform(roofX, 0, 0, roofY, 0, 0);
  for (let i = 0; i < 170; i++) {
    const x = (1 - rnd() ** 1.7) * HALF_L * 2;
    const y = rnd() * HALF_W * 2;
    const r = range(0.05, 0.36);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, gray(range(0.15, 0.4)));
    g.addColorStop(1, gray(0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
}

const gray = (value) => `rgba(255,255,255,${Math.min(1, Math.max(0, value)).toFixed(3)})`;

// Buchstaben als Fingerstriche, damit sie auf jedem Gerät gleich aussehen.
const LETTERS = {
  W: [0.95, [[0, 1], [0.2, 0], [0.42, 0.72], [0.62, 0], [0.84, 1]]],
  a: [0.6, [[0.42, 0.56], [0.2, 0.62], [0.03, 0.36], [0.1, 0.06], [0.28, 0.02], [0.42, 0.3], [0.43, 0.6], [0.47, 0]]],
  s: [0.5, [[0.36, 0.55], [0.18, 0.62], [0.05, 0.48], [0.2, 0.32], [0.34, 0.16], [0.2, 0], [0, 0.06]]],
  c: [0.52, [[0.4, 0.52], [0.2, 0.62], [0.02, 0.38], [0.08, 0.08], [0.24, 0], [0.4, 0.1]]],
  h: [0.56, [[0.02, 1.02], [0, 0]], [[0.01, 0.38], [0.2, 0.62], [0.36, 0.48], [0.39, 0]]],
  m: [0.82, [[0.02, 0.62], [0, 0]], [[0.01, 0.38], [0.16, 0.62], [0.29, 0.46], [0.3, 0]], [[0.3, 0.38], [0.46, 0.62], [0.6, 0.46], [0.62, 0]]],
  i: [0.24, [[0.02, 0.6], [0.03, 0]], [[0.03, 0.88], [0.04, 0.89]]],
  '!': [0.3, [[0.08, 1.05], [0.04, 0.34]], [[0.03, 0.02], [0.04, 0.03]]],
  ' ': [0.34],
};

function writeInMud(ctx, x, y, size) {
  for (const letter of 'Wasch mich!') {
    const [advance, ...strokes] = LETTERS[letter];
    for (const stroke of strokes) {
      ctx.beginPath();
      stroke.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](x + px * size, y + py * size));
      ctx.stroke();
    }
    x += advance * size;
  }
}
