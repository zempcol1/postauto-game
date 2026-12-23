// Die Strecke: reine Geometrie und Fahrplandaten, ohne Three.js.
//
// Koordinaten: s = Meter entlang der Strasse, d = Meter quer dazu (rechts positiv).
// Heading 0 zeigt nach -z, im Uhrzeigersinn positiv. Ein Three-Objekt, dessen
// Vorderseite nach -z zeigt, bekommt rotation.y = -heading.

const DEG = Math.PI / 180;

// [Länge m, Drehung Grad (rechts +), Gefälle, Hang links m, Hang rechts m]
// Hang: wie hoch das Gelände seitlich ansteigt (+) oder ins Tal abfällt (-).
const SEGMENTS = [
  [120, 0, -0.01, 30, 26],
  [90, 32, -0.03, 34, 10],
  [110, -40, -0.04, 40, -20],
  [100, 0, -0.012, 42, -34],
  [80, 26, -0.05, 42, -36],
  [100, 0, -0.04, 40, -36],
  [60, -22, -0.05, 40, -34],
  [70, 0, -0.05, 44, -30],
  [72, 165, -0.04, 30, 0],
  [150, 6, -0.045, 0, 40],
  [72, -165, -0.04, 0, 30],
  [110, 0, -0.06, 44, -30],
  [120, 28, -0.04, 48, -40],
  [110, -34, -0.03, 40, -34],
  [130, 0, -0.012, 26, -14],
  [100, 38, -0.03, 24, -18],
  [140, -46, -0.03, 28, -16],
  [120, 0, -0.012, 22, 10],
  [120, 40, -0.02, 20, 16],
  [380, -24, -0.004, 26, 30],
  [360, 0, 0, 34, 36],
];

const START_HEIGHT = 96;
const total = SEGMENTS.reduce((n, seg) => n + seg[0], 0);
const N = Math.floor(total) + 1;

function smooth(src, radius) {
  const out = new Float64Array(src.length);
  let sum = 0;
  const read = (i) => src[Math.max(0, Math.min(src.length - 1, i))];
  for (let i = -radius; i <= radius; i++) sum += read(i);
  for (let i = 0; i < src.length; i++) {
    out[i] = sum / (radius * 2 + 1);
    sum += read(i + radius + 1) - read(i - radius);
  }
  return out;
}

let kappa = new Float64Array(N);
let grade = new Float64Array(N);
let hillL = new Float64Array(N);
let hillR = new Float64Array(N);
{
  let i = 0;
  for (const [len, turn, g, l, r] of SEGMENTS) {
    for (let k = 0; k < len && i < N; k++, i++) {
      kappa[i] = (turn * DEG) / len;
      grade[i] = g;
      hillL[i] = l;
      hillR[i] = r;
    }
  }
  kappa[N - 1] = 0;
  hillL[N - 1] = hillL[N - 2];
  hillR[N - 1] = hillR[N - 2];
  kappa = smooth(smooth(kappa, 8), 6);
  grade = smooth(smooth(grade, 16), 12);
  hillL = smooth(hillL, 30);
  hillR = smooth(hillR, 30);
}

const X = new Float64Array(N);
const Y = new Float64Array(N);
const Z = new Float64Array(N);
const H = new Float64Array(N);
Y[0] = START_HEIGHT;
for (let i = 1; i < N; i++) {
  H[i] = H[i - 1] + kappa[i - 1];
  const mid = (H[i] + H[i - 1]) / 2;
  X[i] = X[i - 1] + Math.sin(mid);
  Z[i] = Z[i - 1] - Math.cos(mid);
  Y[i] = Y[i - 1] + grade[i - 1];
}

const lerp = (arr, i, f) => arr[i] + (arr[i + 1] - arr[i]) * f;

/** Punkt auf der Strassenmitte. Ausserhalb 0..LENGTH geht es geradeaus weiter. */
export function at(s) {
  const c = Math.max(0, Math.min(N - 1.001, s));
  const i = Math.floor(c);
  const f = c - i;
  const over = s - c;
  const heading = lerp(H, i, f);
  return {
    x: lerp(X, i, f) + Math.sin(heading) * over,
    y: lerp(Y, i, f),
    z: lerp(Z, i, f) - Math.cos(heading) * over,
    heading,
    kappa: Math.abs(over) > 0.01 ? 0 : lerp(kappa, i, f),
    grade: Math.abs(over) > 0.01 ? 0 : lerp(grade, i, f),
    hillL: lerp(hillL, i, f),
    hillR: lerp(hillR, i, f),
  };
}

/** Weltposition für s/d, h Meter über der Fahrbahn. */
export function place(s, d, h = 0) {
  const p = at(s);
  return {
    x: p.x + Math.cos(p.heading) * d,
    y: p.y + h,
    z: p.z + Math.sin(p.heading) * d,
    heading: p.heading,
  };
}

// Raster für die Suche nach dem nächsten Strassenpunkt.
const CELL = 24;
const grid = new Map();
const key = (cx, cz) => cx * 73856093 + cz * 19349663;
for (let i = 0; i < N; i += 2) {
  const k = key(Math.floor(X[i] / CELL), Math.floor(Z[i] / CELL));
  if (!grid.has(k)) grid.set(k, []);
  grid.get(k).push(i);
}

/** Nächster Strassenpunkt: { s, d (rechts +), dist }. Weiter weg als maxDist: null. */
export function nearest(x, z, maxDist = 340) {
  const cx = Math.floor(x / CELL);
  const cz = Math.floor(z / CELL);
  let best = -1;
  let bestD2 = maxDist * maxDist;
  const rings = Math.ceil(maxDist / CELL) + 1;
  for (let r = 0; r <= rings; r++) {
    if (best >= 0 && bestD2 < ((r - 1) * CELL) ** 2) break;
    for (let ix = -r; ix <= r; ix++) {
      const edge = Math.abs(ix) === r;
      for (let iz = -r; iz <= r; iz += edge || r === 0 ? 1 : 2 * r) {
        const list = grid.get(key(cx + ix, cz + iz));
        if (!list) continue;
        for (const i of list) {
          const d2 = (X[i] - x) ** 2 + (Z[i] - z) ** 2;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = i;
          }
        }
      }
    }
  }
  if (best < 0) return null;
  // Auf der Tangente verfeinern.
  const h = H[best];
  const dx = x - X[best];
  const dz = z - Z[best];
  const along = dx * Math.sin(h) - dz * Math.cos(h);
  const d = dx * Math.cos(h) + dz * Math.sin(h);
  return { s: best + Math.max(-2, Math.min(2, along)), d, dist: Math.sqrt(bestD2) };
}

export const LENGTH = N - 1;
export const ROAD_HALF = 4.3; // halbe Fahrbahnbreite
export const LANE = 2.1; // Mitte der eigenen (rechten) Spur, Gegenspur: -LANE
export const FLAT = 17; // so weit neben der Strasse ist das Gelände eben

// Eine Spielminute dauert 10 echte Sekunden.
export const SECONDS_PER_MINUTE = 10;
export const START_MINUTE = 7 * 60 + 12;

// due: Fahrplanminuten nach Abfahrt. waiting: Leute, die einsteigen wollen.
export const STOPS = [
  { id: 'post', name: 'Oberchäswil, Post', short: 'Post', s: 30, due: 0, waiting: 0, alight: 0 },
  { id: 'chueweid', name: 'Chueweid', short: 'Chueweid', s: 370, due: 5, waiting: 3, alight: 0 },
  { id: 'kehre', name: 'Spitzkehre', short: 'Spitzkehre', s: 850, due: 9.5, waiting: 2, alight: 1 },
  { id: 'schulhaus', name: 'Schulhaus', short: 'Schulhaus', s: 1340, due: 14.5, waiting: 4, alight: 2 },
  { id: 'bahnhof', name: 'Hauptbahnhof', short: 'Hauptbahnhof', s: 2210, due: 23, waiting: 0, alight: 99 },
];

// Abfahrt der S-Bahn, Fahrplanminuten nach dem Start. Bis dahin wartet sie am Perron.
export const TRAIN_DEPARTS = 25;

export const COWS = [{ s: 545 }, { s: 1455 }];
export const KIDS = { s: 1275, d: 7.5 };
// Lawinengalerie: Dach über der Fahrbahn, offen zum Tal (rechts).
export const GALLERY = { from: 1085, to: 1185 };
export const TRACTOR = { from: 1500 };
// Weg zum Hof, Mitte der Fahrspur als [s, d]. Hier biegt der Traktor ab.
export const FARM_TRACK = [[1686, 3.8], [1694, 5.4], [1702, 7.8], [1710, 11.5], [1716, 17], [1720, 25], [1722, 34], [1722, 46]];
export const RAIL = { from: 1850, d: 22, platform: [2150, 2270] };
// Kuhfladen auf der Strasse. Ausweichen muss niemand: Wer
// langsam durchfährt, bleibt sauber.
// Der erste liegt genau dort, wo der Bus durchfährt, wenn man nur Gas gibt und nicht lenkt.
export const MUD = [{ s: 230, d: 0 }, { s: 605, d: 2.1 }, { s: 1235, d: 2.1 }];
// Häusergruppen: Bereich entlang der Strecke, in dem Chalets stehen.
export const VILLAGES = [
  { from: -40, to: 130, density: 1, church: 95 },
  { from: 1290, to: 1420, density: 0.5 },
  { from: 1680, to: 1830, density: 1, church: 1770 },
  { from: 1960, to: 2420, density: 0.8 },
];
