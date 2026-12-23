// Alles, was am Bus gezeichnet ist: Posthorn, Zielanzeige, Kontrollschild, Lichtschein.
import { COLOR, random } from '../geo.js';
import { canvasTexture } from './shapes.js';

// Unser eigenes Posthorn als Folge von Kreisen entlang einer Kurve: Mundstück
// links, eine Schlaufe nach unten, Schalltrichter rechts. Feld 160 × 100.
export const HORN_ASPECT = 1.6;

function hornPath() {
  const path = [];
  const add = (x, y, r) => path.push({ x, y, r });
  const [cx, cy, loop] = [66, 57, 27];
  for (let t = 0; t <= 1; t += 0.01) add(16 + (cx - 16) * t, 22 + (cy - loop - 22) * t, 2.8 + t * 0.9);
  for (let t = 0; t <= 1; t += 0.005) {
    const a = -Math.PI / 2 + t * Math.PI * 2;
    const r = loop - t * 4;
    add(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3.7 + t * 1.6);
  }
  const over = path.length; // ab hier liegt das Rohr über der Schlaufe
  for (let t = 0; t <= 1; t += 0.005) {
    add(cx + t * 74, 34 + t * 2, 5.3 + t * 2.4 + t ** 5 * 17);
  }
  return { under: path.slice(0, over), over: path.slice(over), end: path.slice(over - 12, over) };
}

export function hornTexture() {
  return canvasTexture(512, 320, (ctx, w) => {
    ctx.scale(w / 160, w / 160);
    ctx.fillStyle = ctx.strokeStyle = COLOR.ink;
    const dot = ({ x, y, r }, grow = 0) => {
      ctx.beginPath();
      ctx.arc(x, y, r + grow, 0, Math.PI * 2);
      ctx.fill();
    };
    const { under, over, end } = hornPath();
    // Kordel mit Quaste
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(96, 40);
    ctx.quadraticCurveTo(116, 50, 109, 72);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(110, 66);
    ctx.lineTo(116, 90);
    ctx.lineTo(101, 88);
    ctx.fill();

    under.forEach((p) => dot(p));
    // Lücke freistellen, damit sich die Rohre sichtbar kreuzen.
    ctx.globalCompositeOperation = 'destination-out';
    over.slice(10, 90).forEach((p) => dot(p, 3));
    ctx.globalCompositeOperation = 'source-over';
    [...end, ...over].forEach((p) => dot(p));
    // Trichter: gerader Rand statt runder Kreise
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillRect(141, 0, 19, 100);
    ctx.globalCompositeOperation = 'source-over';
    ctx.beginPath();
    ctx.ellipse(141, 36, 6, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    // Mundstück
    ctx.beginPath();
    ctx.moveTo(7, 13);
    ctx.lineTo(18, 19);
    ctx.lineTo(18, 25);
    ctx.lineTo(7, 30);
    ctx.fill();
  });
}

/** Schrift aus Leuchtpunkten in Bernstein, füllt das Rechteck ab 0/0. */
function ledText(ctx, text, w, h) {
  ctx.fillStyle = '#0d0f0e';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffb030';
  ctx.font = `700 ${Math.round(h * 0.88)}px Archivo, Arial, sans-serif`;
  ctx.fillText(text, w / 2, h * 0.54, w * 0.95);
  // Feines Raster, von weitem darf es die Schrift nicht verdunkeln
  ctx.fillStyle = 'rgba(13, 15, 14, 0.4)';
  for (let x = 0; x < w; x += 6) ctx.fillRect(x, 0, 1.4, h);
  for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 1.4);
}

/** Ausschnitte der Schildertextur als [u0, v0, u1, v1]. */
export const SIGN = { ziel: [0, 80 / 256, 1, 1], schild: [0, 0, 304 / 1024, 72 / 256] };
export const ZIEL_ASPECT = 1024 / 176;

export function signTexture() {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    ledText(ctx, 'Hauptbahnhof', w, 176);
    // Kontrollschild mit erfundenem Kanton
    ctx.translate(0, h - 72);
    ctx.fillStyle = '#dfe0da';
    ctx.fillRect(0, 0, 304, 72);
    ctx.strokeStyle = ctx.fillStyle = '#1c2321';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 298, 66);
    ctx.font = '700 58px Archivo, Arial, sans-serif';
    ctx.fillText('OC · 1906', 152, 39, 270);
  });
}

/** Linienanzeige der S-Bahn. */
export function lineTexture() {
  return canvasTexture(256, 128, (ctx, w, h) => ledText(ctx, 'S4', w, h));
}

/** Weicher runder Lichtschein, wird über die Materialfarbe eingefärbt. */
export function glowTexture() {
  return canvasTexture(64, 64, (ctx, size) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.14)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  });
}

/** Fleckiges Braun für die Schmutzschicht. */
export function mudTexture() {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    const rnd = random(5);
    ctx.fillStyle = COLOR.mud;
    ctx.fillRect(0, 0, w, h);
    const tones = ['#4a3019', '#6d4c2c', '#7d5b38', '#53371d'];
    for (let i = 0; i < 700; i++) {
      ctx.globalAlpha = 0.25 + rnd() * 0.3;
      ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
      ctx.beginPath();
      ctx.ellipse(rnd() * w, rnd() * h, 3 + rnd() * 16, 3 + rnd() * 10, rnd() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}
