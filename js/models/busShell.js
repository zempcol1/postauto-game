// Masse und Aussenhaut des Busses. Die Haut besteht aus waagrechten Ringen, die
// übereinander liegen: Schürze, gelbe Wand, Fensterband, Dachkante. Die
// Schmutzschicht benutzt dieselben Ringe, nur etwas weiter aussen.

export const HALF_L = 5.25;
export const HALF_W = 1.25;
export const AXLE_FRONT = -2.25;
export const AXLE_REAR = 2.55;
export const WHEEL_R = 0.5;
export const ARCH_R = 0.62;
export const DOORS = [{ z: -3.6 }, { z: 0.3 }];
export const DOOR_HALF = 0.65;

export const SILL = 0.32; // Unterkante
export const SKIRT = 0.58; // Oberkante der dunklen Schürze
export const WINDOW_LOW = 1.4; // Fensterband seitlich
export const WINDOW_REAR = 1.72; // Heckscheibe sitzt höher, Platz für das Horn
export const WINDOW_FRONT = 1.12;
export const WINDOW_TOP = 2.4;
export const ROOF_Y = 2.84;

const CORNER_REAR = 0.22;
const CORNER_FRONT = 0.42;
const CORNER_STEPS = 4;
/** Gerade Breite der Heckfläche, von der Mitte aus. */
export const REAR_FLAT = HALF_W - CORNER_REAR;

// Punkte einer Seitenwand von hinten nach vorn. floor ist die Unterkante, im
// Radkasten folgt sie dem Bogen.
function sidePoints() {
  const points = [
    HALF_L - CORNER_REAR, 4.5, -(HALF_L - CORNER_FRONT),
    ...DOORS.flatMap(({ z }) => [z + DOOR_HALF, z - DOOR_HALF]),
  ].map((z) => ({ z, floor: SILL }));
  for (const axle of [AXLE_REAR, AXLE_FRONT]) {
    points.push({ z: axle + ARCH_R, floor: SILL });
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI;
      points.push({ z: axle + Math.cos(a) * ARCH_R, floor: WHEEL_R + Math.sin(a) * ARCH_R });
    }
    points.push({ z: axle - ARCH_R, floor: SILL });
  }
  return points.sort((a, b) => b.z - a.z); // stabil: Doppelpunkte bleiben in Reihenfolge
}

// Umriss von oben: rechte Seite nach vorn, Front, linke Seite nach hinten, Heck.
function outline() {
  const points = [];
  const add = (x, z, nx, nz, floor = SILL) => points.push({ x, z, nx, nz, floor });
  const corner = (cx, cz, r, normal, from, to) => {
    for (let i = from; i <= to; i++) {
      const [nx, nz] = normal((i / CORNER_STEPS) * (Math.PI / 2));
      add(cx + nx * r, cz + nz * r, nx, nz);
    }
  };
  const side = sidePoints();
  const { cos, sin } = Math;
  const [fx, fz] = [HALF_W - CORNER_FRONT, HALF_L - CORNER_FRONT];
  const [rx, rz] = [HALF_W - CORNER_REAR, HALF_L - CORNER_REAR];

  side.forEach((p) => add(HALF_W, p.z, 1, 0, p.floor));
  corner(fx, -fz, CORNER_FRONT, (a) => [cos(a), -sin(a)], 1, CORNER_STEPS);
  corner(-fx, -fz, CORNER_FRONT, (a) => [-sin(a), -cos(a)], 0, CORNER_STEPS - 1);
  side.reverse().forEach((p) => add(-HALF_W, p.z, -1, 0, p.floor));
  corner(-rx, rz, CORNER_REAR, (a) => [-cos(a), sin(a)], 1, CORNER_STEPS);
  corner(rx, rz, CORNER_REAR, (a) => [sin(a), cos(a)], 0, CORNER_STEPS - 1);

  // Abgewickelte Länge für die Schmutztextur.
  let arc = 0;
  points.forEach((p, i) => {
    if (i > 0) arc += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
    p.arc = arc;
  });
  return points;
}

export const OUTLINE = outline();
export const PERIMETER = (() => {
  const [a, b] = [OUTLINE[0], OUTLINE[OUTLINE.length - 1]];
  return b.arc + Math.hypot(a.x - b.x, a.z - b.z);
})();

/** Abgewickelte Position eines Punkts auf einer Seite des Busses. */
export function arcAt(zone, along) {
  if (zone === 'rechts') return HALF_L - CORNER_REAR - along;
  if (zone === 'links') {
    const start = OUTLINE.find((p) => p.nx === -1);
    return start.arc + along - start.z;
  }
  const start = OUTLINE.find((p) => p.nz === 1); // Heck, along = x
  return start.arc + along - start.x;
}

const mix = (a, b, t) => a + (b - a) * t;

/** Die Ringe von unten nach oben, um outset nach aussen versetzt. */
export function wallRings(outset = 0) {
  const windowLow = (p) =>
    p.nz > 0 ? mix(WINDOW_LOW, WINDOW_REAR, p.nz) : mix(WINDOW_LOW, WINDOW_FRONT, -p.nz);
  const rows = [
    [(p) => Math.max(SILL, p.floor), -0.03],
    [(p) => Math.max(SKIRT, p.floor), 0],
    [windowLow, 0],
    [() => WINDOW_TOP, 0],
    [() => 2.6, 0],
    [() => 2.74, -0.07],
    [() => ROOF_Y, -0.22],
  ];
  return rows.map(([height, inset]) =>
    OUTLINE.map((p) => {
      const y = height(p);
      const e = inset + outset;
      // Die Front ist leicht nach hinten geneigt.
      const rake = p.nz < 0 ? -p.nz * Math.max(0, y - WINDOW_FRONT) * 0.07 : 0;
      return [p.x + p.nx * e, y + (inset < -0.1 ? outset : 0), p.z + p.nz * e + rake];
    }));
}

/** Beschreibt den Abschnitt j zwischen zwei Umrisspunkten. */
export function segment(j) {
  const a = OUTLINE[j];
  const b = OUTLINE[(j + 1) % OUTLINE.length];
  const z = (a.z + b.z) / 2;
  if (a.nz === 0 && b.nz === 0) {
    const right = a.nx > 0;
    const door = right && DOORS.some((d) => Math.abs(z - d.z) < DOOR_HALF);
    return { zone: right ? 'rechts' : 'links', z, door };
  }
  if (a.nz === -1 && b.nz === -1) return { zone: 'front', z, door: false };
  if (a.nz === 1 && b.nz === 1) return { zone: 'heck', z, door: false };
  return { zone: z < 0 ? 'eckeFront' : 'eckeHeck', z, door: false };
}
