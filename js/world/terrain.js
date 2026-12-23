// Das Gelände: ein Höhenfeld auf einem festen XZ-Raster. In Strassennähe
// eben, dahinter Hang oder Tal gemäss hillL/hillR der Strecke.
import * as THREE from 'three';
import { at, FLAT, RAIL, GALLERY, VILLAGES } from '../route.js';
import { COLOR, random } from '../geo.js';
import {
  ROAD_FROM, ROAD_TO, Tris, clamp, ease, mix, nearestRoad, noise, point, rgb, walk,
} from './build.js';

const CELL = 7.5;
const CHUNK = 32; // Zellen pro Kachel und Richtung
const REACH = 335; // so weit seitlich der Strasse gibt es Gelände
const DEEP = 72; // tiefer unter der Strasse liegt nur noch Nebel

export const VERGE = 11; // bis hier deckt das Strassenband den Boden eben ab
export const VERGE_END = 15.5; // und taucht bis hier flach unter das Gelände
export const RAIL_FLAT = 36;

/** 1 innerhalb der Galerie, läuft vor und nach ihr auf 0 aus. */
export function galleryEnds(s) {
  return ease(GALLERY.from - 32, GALLERY.from - 3, s) * (1 - ease(GALLERY.to + 3, GALLERY.to + 32, s));
}

/**
 * Aufschüttungen, die das grobe Raster nicht abbilden kann: der Hügel über
 * dem Tunnelportal und der Hang hinter der Galerie. rise(s, d) = Höhe über
 * der Strasse.
 */
export const PORTAL_HILL = {
  from: 1782, to: RAIL.from - 0.2, left: 12.5, right: 54, stepS: 4.5, stepD: 3.4,
  rise: (s, d) => 9.4 * ease(1782, 1824, s) * ease(12.5, 22.5, d) * (1 - ease(29, 54, d))
    + noise(s * 0.11, d * 0.13) * 1.6 * ease(14, 22, d) * (1 - ease(38, 52, d)) - 0.1,
};
const GALLERY_SLOPE = {
  from: GALLERY.from - 34, to: GALLERY.to + 34, left: -38, right: -8, stepS: 4.6, stepD: 3.6,
  rise: (s, d) => (8.3 + (-d - 8) * 0.1 + noise(s * 0.08, d * 0.08) * 1.4 * ease(-10, -20, d))
    * galleryEnds(s) * (1 - ease(-40, -62, d)) - 0.1,
};
const MOUNDS = [PORTAL_HILL, GALLERY_SLOPE];

function inVillage(s, margin) {
  return VILLAGES.some((v) => s > v.from - margin && s < v.to + margin);
}

export function createTerrain({ material }) {
  // Stützpunkte der Strasse, inklusive der geraden Verlängerungen.
  const STEP = 8;
  const count = Math.floor((ROAD_TO + 60 - ROAD_FROM) / STEP) + 1;
  const samples = Array.from({ length: count }, (_, i) => at(ROAD_FROM + i * STEP));
  const sx = Float32Array.from(samples, (p) => p.x);
  const sy = Float32Array.from(samples, (p) => p.y);
  const sz = Float32Array.from(samples, (p) => p.z);
  const sc = Float32Array.from(samples, (p) => Math.cos(p.heading));
  const ss = Float32Array.from(samples, (p) => Math.sin(p.heading));
  const sl = Float32Array.from(samples, (p) => p.hillL);
  const sr = Float32Array.from(samples, (p) => p.hillR);

  const galleryFrom = Math.floor((GALLERY_SLOPE.from - ROAD_FROM) / STEP);
  const galleryTo = Math.ceil((GALLERY_SLOPE.to - ROAD_FROM) / STEP);

  const x0 = Math.min(...sx) - REACH;
  const z0 = Math.min(...sz) - 30;
  const nx = Math.ceil((Math.max(...sx) + REACH - x0) / CELL) + 1;
  const nz = Math.ceil((Math.max(...sz) + 30 - z0) / CELL) + 1;

  const size = nx * nz;
  const px = new Float32Array(size);
  const pz = new Float32Array(size);
  const height = new Float32Array(size);
  const dist = new Float32Array(size).fill(1e9);
  const along = new Float32Array(size);
  const side = new Float32Array(size); // Querabstand d, rechts positiv
  const hill = new Float32Array(size);
  const ok = new Uint8Array(size);

  const r = random(7);
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const i = iz * nx + ix;
      // Raster leicht verwackeln, sonst sieht man die Reihen.
      px[i] = x0 + (ix + (r() - 0.5) * 0.5) * CELL;
      pz[i] = z0 + (iz + (r() - 0.5) * 0.5) * CELL;
      shapeVertex(i, px[i], pz[i]);
      ok[i] = dist[i] < REACH && height[i] > at(along[i]).y - DEEP ? 1 : 0;
    }
  }

  function shapeVertex(i, x, z) {
    let best = 1e12;
    let k = 0;
    let sumW = 0;
    let sumY = 0;
    let sumHill = 0;
    for (let j = 0; j < count; j++) {
      const dx = x - sx[j];
      const dz = z - sz[j];
      const d2 = dx * dx + dz * dz;
      if (d2 < best) {
        best = d2;
        k = j;
      }
      if (d2 > 260000) continue;
      // Alle nahen Strassenpunkte mischen, damit zwischen den Kehren nichts bricht.
      const w = 1 / (d2 * d2 + 5000);
      const across = clamp(((dx * sc[j] + dz * ss[j]) / Math.sqrt(d2 + 1)) * 0.7 + 0.5);
      sumW += w;
      sumY += w * sy[j];
      sumHill += w * (sl[j] + (sr[j] - sl[j]) * across);
    }
    const rough = Math.sqrt(best);
    if (rough > REACH) return;

    // Genauen Lotfusspunkt suchen.
    let s = ROAD_FROM + k * STEP;
    let p = at(s);
    let d = 0;
    for (let n = 0; n < (rough < 60 ? 3 : 1); n++) {
      const dx = x - p.x;
      const dz = z - p.z;
      d = dx * Math.cos(p.heading) + dz * Math.sin(p.heading);
      const step = dx * Math.sin(p.heading) - dz * Math.cos(p.heading);
      s += clamp(step / Math.max(0.3, 1 - p.kappa * d), -STEP, STEP);
      p = at(s);
    }
    const near = Math.min(rough, Math.hypot(x - p.x, z - p.z));
    dist[i] = near;
    along[i] = s;
    side[i] = d;

    // Rechts der Strasse braucht die Bahn einen breiteren ebenen Streifen.
    // und der Hauptbahnhof einen noch breiteren.
    const wide = d > 0
      ? (RAIL_FLAT - FLAT) * ease(RAIL.from - 70, RAIL.from - 48, s) + 13 * ease(2100, 2132, s) * (1 - ease(2292, 2330, s))
      : 0;
    const away = near - FLAT - wide;
    const H = sumHill / sumW;
    hill[i] = H;

    const base = mix(p.y, sumY / sumW, ease(0, 11, away));
    let y = base + H * ease(0, 95, away);
    // Bergseite: steigt weiter zu einem Grat. Talseite: fällt weiter in den Nebel.
    if (H > 0) y += H * 0.95 * ease(80, 250, away) - Math.max(0, away - 262) * 1.1;
    else y += (H / 36) * 0.38 * Math.max(0, away - 80);
    y += (noise(x / 74, z / 74) - 0.5) * 26 * ease(10, 120, away);
    y += (noise(x / 23 + 9, z / 23) - 0.5) * 7 * ease(4, 50, away);
    // Unter dem Strassenband etwas tiefer, damit nichts durchsticht.
    y -= 0.32 * (1 - ease(8, 13, near));
    height[i] = Math.max(y, behindGallery(x, z));
  }

  /**
   * Hinter der Galerie übernimmt das Raster die Höhe der Aufschüttung: vorne
   * knapp darunter, weiter hinten knapp darüber, damit die Naht verschwindet.
   */
  function behindGallery(x, z) {
    let best = 1e9;
    let k = -1;
    for (let j = galleryFrom; j <= galleryTo; j++) {
      const d2 = (x - sx[j]) ** 2 + (z - sz[j]) ** 2;
      if (d2 < best) {
        best = d2;
        k = j;
      }
    }
    if (best > 4000) return -1e9;
    const dx = x - sx[k];
    const dz = z - sz[k];
    const d = dx * sc[k] + dz * ss[k];
    const s = ROAD_FROM + k * STEP + dx * ss[k] - dz * sc[k];
    if (d > -20 || galleryEnds(s) < 0.02) return -1e9;
    return at(s).y + GALLERY_SLOPE.rise(s, d) + mix(-0.6, 0.35, ease(-22, -31, d));
  }

  /** 0..1: wie sehr hier Wald steht. Steuert Bäume und Bodenfarbe. */
  function forest(x, z, near, s, h) {
    const n = noise(x / 85 + 3, z / 85 + 7) * 0.65 + noise(x / 31, z / 31) * 0.35;
    let limit = mix(0.78, 0.36, ease(18, 120, near));
    if (h < -8) limit += 0.14 * (1 - ease(70, 150, near)); // Aussicht ins Tal freihalten
    if (inVillage(s, 25)) limit += 0.3 * (1 - ease(50, 150, near));
    return ease(limit - 0.06, limit + 0.08, n);
  }

  function buildMeshes() {
    const out = [];
    for (let cz = 0; cz < nz - 1; cz += CHUNK) {
      for (let cx = 0; cx < nx - 1; cx += CHUNK) {
        const tris = new Tris();
        for (let iz = cz; iz < Math.min(cz + CHUNK, nz - 1); iz++) {
          for (let ix = cx; ix < Math.min(cx + CHUNK, nx - 1); ix++) {
            const a = iz * nx + ix;
            if (!(ok[a] && ok[a + 1] && ok[a + nx] && ok[a + nx + 1])) continue;
            for (const corner of corners(a, ix, iz)) face(tris, ...corner);
          }
        }
        if (!tris.position.length) continue;
        const mesh = new THREE.Mesh(tris.geometry(), material);
        mesh.receiveShadow = true;
        out.push(mesh);
      }
    }
    return out;
  }

  /** Die zwei Dreiecke einer Zelle, Diagonale abwechselnd. */
  function corners(a, ix, iz) {
    const b = a + 1;
    const c = a + nx;
    const d = c + 1;
    return (ix + iz) % 2 ? [[a, c, b], [b, c, d]] : [[a, c, d], [a, d, b]];
  }

  function face(tris, a, b, c) {
    const A = [px[a], height[a], pz[a]];
    const B = [px[b], height[b], pz[b]];
    const C = [px[c], height[c], pz[c]];
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const up = uz * vx - ux * vz;
    const steep = up / Math.hypot(uy * vz - uz * vy, up, ux * vy - uy * vx);
    const x = (A[0] + B[0] + C[0]) / 3;
    const z = (A[2] + B[2] + C[2]) / 3;
    tris.tri(A, B, C, groundTone(x, z, dist[a], along[a], hill[a], steep));
  }

  function groundTone(x, z, near, s, h, up) {
    if (up < 0.7) return rgb(noise(x / 9, z / 9) > 0.5 ? '#a08a74' : '#8f7a6b');
    if (forest(x, z, near, s, h) > 0.5) return rgb(noise(x / 16, z / 16) > 0.5 ? '#3f6f42' : '#38653f');
    if (up < 0.8) return rgb(COLOR.meadowDark);
    return meadowTone(x, z, near);
  }

  /** Höhe der sichtbaren Oberfläche an einer beliebigen Stelle. */
  function heightAt(x, z) {
    const n = nearestRoad(x, z, 60);
    if (n && n.dist < VERGE) return at(n.s).y;
    let y = meshHeight(x, z);
    if (n && n.dist < VERGE_END) y = Math.max(y, at(n.s).y - 0.4 * ease(VERGE, VERGE_END, n.dist));
    if (n) {
      for (const m of MOUNDS) {
        if (n.s < m.from || n.s > m.to || n.d < m.left || n.d > m.right) continue;
        y = Math.max(y, at(n.s).y + m.rise(n.s, n.d));
      }
    }
    return y;
  }

  /** Sucht das Dreieck unter dem Punkt; wegen des Verwackelns auch nebenan. */
  function meshHeight(x, z) {
    const cx = Math.floor((x - x0) / CELL);
    const cz = Math.floor((z - z0) / CELL);
    for (let ring = 0; ring < 2; ring++) {
      for (let iz = cz - ring; iz <= cz + ring; iz++) {
        for (let ix = cx - ring; ix <= cx + ring; ix++) {
          if (ix < 0 || iz < 0 || ix >= nx - 1 || iz >= nz - 1) continue;
          for (const [a, b, c] of corners(iz * nx + ix, ix, iz)) {
            const det = (pz[b] - pz[c]) * (px[a] - px[c]) + (px[c] - px[b]) * (pz[a] - pz[c]);
            const u = ((pz[b] - pz[c]) * (x - px[c]) + (px[c] - px[b]) * (z - pz[c])) / det;
            const v = ((pz[c] - pz[a]) * (x - px[c]) + (px[a] - px[c]) * (z - pz[c])) / det;
            if (u < -0.001 || v < -0.001 || u + v > 1.001) continue;
            return u * height[a] + v * height[b] + (1 - u - v) * height[c];
          }
        }
      }
    }
    return 0;
  }

  return {
    meshes: [...buildMeshes(), ...MOUNDS.map((m) => buildMound(m, material))],
    heightAt,
    forest,
    cell: CELL,
    /** Läuft über alle Rasterpunkte mit Gelände, z. B. um Bäume zu setzen. */
    eachVertex(fn) {
      for (let i = 0; i < size; i++) {
        if (!ok[i]) continue;
        fn({ x: px[i], y: height[i], z: pz[i], dist: dist[i], s: along[i], d: side[i], hill: hill[i] });
      }
    },
  };
}

/** Wiesenfarbe: wenige ruhige Töne in grossen Flächen, wie Druckfarben. */
export function meadowTone(x, z, near = 0) {
  const n = noise(x / 58 + 40, z / 58) * 0.75 + noise(x / 17, z / 17 + 5) * 0.25;
  if (n > 0.66) return rgb('#a3ad55');
  if (n > 0.48) return rgb('#88a84c');
  if (n > 0.3 || near < 14) return rgb(COLOR.meadow);
  return rgb('#699748');
}

function buildMound(mound, material) {
  const tris = new Tris();
  walk(mound.from, mound.to, mound.stepS, (s0, s1) => {
    walk(mound.left, mound.right, mound.stepD, (d0, d1) => {
      const a = point(s0, d0, mound.rise(s0, d0));
      const b = point(s0, d1, mound.rise(s0, d1));
      const c = point(s1, d1, mound.rise(s1, d1));
      const d = point(s1, d0, mound.rise(s1, d0));
      const slope = Math.abs(b[1] - a[1]) / (d1 - d0);
      let tone = meadowTone(a[0], a[2]);
      if (slope > 1.6) tone = noise(s0 / 5, d0 / 3) > 0.5 ? '#a08a74' : '#8f7a6b';
      else if (slope > 0.95) tone = COLOR.meadowDark;
      tris.quad(a, b, c, d, tone);
    });
  });
  const mesh = new THREE.Mesh(tris.geometry(), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
