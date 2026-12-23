// Alle Schilder und Beschriftungen teilen sich ein Texturblatt und ein Mesh.
import * as THREE from 'three';
import { STOPS } from '../route.js';
import { COLOR, box, paint } from '../geo.js';
import { frame } from './build.js';

const SHEET = [1024, 1024];
const FONT = 'Archivo, "Arial Narrow", Arial, sans-serif';

// Felder auf dem Blatt: [x, y, Breite, Höhe] in Pixeln.
const FIELD = {
  stop: [0, 600, 200, 200],
  speed: [204, 600, 200, 200],
  cow: [408, 600, 200, 200],
  chevron: [612, 600, 200, 200],
  chevronLeft: [812, 600, -200, 200], // gespiegelt gelesen
  clock: [816, 600, 200, 200],
  school: [0, 806, 500, 90],
  town: [508, 806, 500, 140],
  station: [0, 900, 500, 100],
  lettering: [0, 318, 1000, 110],
  trackOne: [0, 436, 440, 88],
  trackTwo: [448, 436, 440, 88],
};
STOPS.forEach((stop, i) => { FIELD[stop.id] = [(i % 2) * 512, Math.floor(i / 2) * 104, 508, 100]; });

export function createSigns({ low, solid, mist }) {
  const canvas = document.createElement('canvas');
  const scale = low ? 1 : 2;
  canvas.width = SHEET[0] * scale;
  canvas.height = SHEET[1] * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  drawSheet(ctx);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  // Die Hausschrift ist beim Start eventuell noch nicht geladen.
  document.fonts?.load(`700 48px Archivo`).then((fonts) => {
    if (!fonts.length) return;
    drawSheet(ctx);
    texture.needsUpdate = true;
  }, () => {});

  const position = [];
  const normal = [];
  const uv = [];

  /** Bild eines Felds als Rechteck, Vorderseite nach +z der Matrix. */
  function face(name, w, h, matrix) {
    const [fx, fy, fw, fh] = FIELD[name];
    const [u0, u1] = [fx / SHEET[0], (fx + fw) / SHEET[0]];
    const [v1, v0] = [1 - fy / SHEET[1], 1 - (fy + fh) / SHEET[1]];
    const n = new THREE.Vector3(0, 0, 1).transformDirection(matrix);
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const p = new THREE.Vector3((x - 0.5) * w, (y - 0.5) * h, 0).applyMatrix4(matrix);
      position.push(p.x, p.y, p.z);
      normal.push(n.x, n.y, n.z);
      uv.push(x ? u1 : u0, y ? v1 : v0);
    }
  }

  const backs = {
    board: (w, h) => box(w + 0.12, h + 0.12, 0.08, '#e9e4d8', 0, 0, -0.05),
    disc: (w) => paint(new THREE.CylinderGeometry(w * 0.48, w * 0.48, 0.04, 18).rotateX(Math.PI / 2), '#8a8f90').translate(0, 0, -0.03),
    triangle: (w) => paint(new THREE.CylinderGeometry(w * 0.53, w * 0.53, 0.04, 3).rotateX(Math.PI / 2).rotateZ(Math.PI), '#8a8f90').translate(0, -w * 0.08, -0.03),
  };

  /**
   * Schild auf Pfosten. Ohne yaw schaut es dem ankommenden Bus entgegen.
   * poles: Querabstände der Pfosten zur Schildmitte.
   */
  function post(name, s, d, h, w, height, { back = 'board', poles = [0], yaw = 0 } = {}) {
    const matrix = frame(s, d, h, yaw);
    face(name, w, height, matrix);
    if (back) solid(s).add(backs[back](w, height), matrix);
    for (const x of poles) {
      const length = h + height * 0.4;
      solid(s).add(box(0.09, length, 0.09, '#6d7476', x, -h + length / 2, -0.12), matrix);
    }
  }

  return {
    face,
    post,
    mesh() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const material = mist(new THREE.MeshLambertMaterial({
        map: texture,
        alphaTest: 0.5,
        // Reflektierende Folie: auch im Gegenlicht lesbar.
        emissive: '#ffffff',
        emissiveMap: texture,
        emissiveIntensity: 0.32,
      }));
      const mesh = new THREE.Mesh(g, material);
      mesh.receiveShadow = true;
      return mesh;
    },
  };
}

function drawSheet(ctx) {
  ctx.clearRect(0, 0, ...SHEET);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const stop of STOPS) {
    const [x, y, w, h] = FIELD[stop.id];
    board(ctx, x, y, w, h, '#fbf7ec', COLOR.ink);
    text(ctx, stop.name, x + w / 2, y + h / 2 + 3, w - 40, 50, COLOR.ink);
  }
  draw(ctx, 'stop', drawStop);
  draw(ctx, 'speed', drawSpeed);
  draw(ctx, 'cow', drawCow);
  draw(ctx, 'chevron', drawChevron);
  draw(ctx, 'clock', drawClock);

  const school = FIELD.school;
  board(ctx, ...school, COLOR.plaster);
  text(ctx, 'SCHULHAUS', school[0] + school[2] / 2, school[1] + 49, 460, 66, COLOR.wood);
  const town = FIELD.town;
  board(ctx, ...town, '#fbf7ec', COLOR.ink);
  text(ctx, 'Unterchäswil', town[0] + town[2] / 2, town[1] + 74, 450, 74, COLOR.ink);
  const station = FIELD.station;
  board(ctx, ...station, '#24506e');
  text(ctx, 'Hauptbahnhof', station[0] + station[2] / 2, station[1] + 54, 450, 64, '#ffffff');
  // Die grossen Buchstaben an der Bahnhofsfassade.
  const [lx, ly, lw, lh] = FIELD.lettering;
  board(ctx, lx, ly, lw, lh, '#24506e');
  text(ctx, 'Hauptbahnhof', lx + lw / 2, ly + lh / 2 + 5, lw - 60, 112, '#ffffff', 800);
  for (const [name, label] of [['trackOne', 'Gleis 1  S-Bahn'], ['trackTwo', 'Gleis 2']]) {
    const [x, y, w, h] = FIELD[name];
    board(ctx, x, y, w, h, '#24506e');
    text(ctx, label, x + w / 2, y + h / 2 + 3, w - 40, 54, '#ffffff');
  }
}

/** Zeichnet in ein 200er-Feld mit dem Ursprung in der Mitte. */
function draw(ctx, name, fn) {
  const [x, y, w, h] = FIELD[name];
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  fn(ctx);
  ctx.restore();
}

function board(ctx, x, y, w, h, fill, line) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  if (!line) return;
  ctx.strokeStyle = line;
  ctx.lineWidth = 5;
  ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
}

function text(ctx, value, x, y, maxWidth, size, color, weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const width = ctx.measureText(value).width;
  if (width > maxWidth) ctx.font = `${weight} ${Math.floor((size * maxWidth) / width)}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function drawStop(ctx) {
  ctx.fillStyle = COLOR.bus;
  ctx.fillRect(-98, -98, 196, 196);
  ctx.strokeStyle = COLOR.ink;
  ctx.lineWidth = 9;
  ctx.strokeRect(-88, -88, 176, 176);
  text(ctx, 'H', 0, 9, 200, 160, COLOR.ink, 800);
}

function drawSpeed(ctx) {
  circle(ctx, 96, COLOR.red);
  circle(ctx, 73, '#ffffff');
  text(ctx, '30', 0, 6, 130, 104, COLOR.ink, 800);
}

function drawCow(ctx) {
  triangle(ctx, 98, COLOR.red);
  triangle(ctx, 66, '#ffffff');
  // Kuh von der Seite, aus wenigen Flächen.
  ctx.fillStyle = COLOR.ink;
  ctx.fillRect(-28, 4, 50, 24);
  for (const x of [-26, -14, 6, 16]) ctx.fillRect(x, 24, 6, 24);
  ctx.beginPath();
  ctx.moveTo(-26, 4);
  ctx.lineTo(-44, 0);
  ctx.lineTo(-46, 16);
  ctx.lineTo(-26, 22);
  ctx.fill();
  ctx.fillRect(-40, -8, 4, 10);
  ctx.fillRect(22, 5, 4, 26);
}

function drawChevron(ctx) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-98, -98, 196, 196);
  ctx.fillStyle = COLOR.red;
  for (const x of [-92, 2]) {
    ctx.beginPath();
    ctx.moveTo(x, -86);
    ctx.lineTo(x + 36, -86);
    ctx.lineTo(x + 86, 0);
    ctx.lineTo(x + 36, 86);
    ctx.lineTo(x, 86);
    ctx.lineTo(x + 50, 0);
    ctx.fill();
  }
}

function drawClock(ctx) {
  circle(ctx, 98, COLOR.ink);
  circle(ctx, 86, '#fbf7ec');
  ctx.strokeStyle = COLOR.ink;
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 6);
    line(ctx, 0, -78, 0, -64, 7);
    ctx.restore();
  }
  // Kurz nach sieben: Zeit der Abfahrt.
  line(ctx, 0, 0, -24, 36, 11);
  line(ctx, 0, 0, 58, -22, 8);
}

function line(ctx, x0, y0, x1, y1, width) {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function circle(ctx, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
}

function triangle(ctx, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    ctx.lineTo(Math.sin(a) * radius * 1.08, 16 - Math.cos(a) * radius * 1.08);
  }
  ctx.fill();
}
