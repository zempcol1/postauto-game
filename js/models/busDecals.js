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

/** Ausschnitte der Schildertextur als [u0, v0, u1, v1]. */
export const SIGN = { ziel: [0, 0.5, 1, 1], schild: [0, 0, 1, 0.46] };

export function signTexture() {
  return canvasTexture(512, 256, (ctx, w) => {
    // Zielanzeige: Leuchtpunkte in Bernstein
    ctx.fillStyle = '#0d0f0e';
    ctx.fillRect(0, 0, w, 128);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffa51f';
    ctx.font = '700 104px Archivo, Arial, sans-serif';
    ctx.fillText('Bahnhof', w / 2, 68, w - 40);
    ctx.fillStyle = 'rgba(13, 15, 14, 0.55)';
    for (let i = 0; i < w; i += 5) ctx.fillRect(i, 0, 1.4, 128);
    for (let i = 0; i < 128; i += 5) ctx.fillRect(0, i, w, 1.4);
    // Kontrollschild mit erfundenem Kanton
    ctx.fillStyle = '#dfe0da';
    ctx.fillRect(0, 138, w, 118);
    ctx.strokeStyle = '#1c2321';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 143, w - 10, 108);
    ctx.fillStyle = '#1c2321';
    ctx.font = '700 96px Archivo, Arial, sans-serif';
    ctx.fillText('OC · 1906', w / 2, 201, w - 50);
  });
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
