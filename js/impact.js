// Zusammenstösse wie im Comic: Knallwort, fliegende Teile, Radkappe und Sternchen.
import * as THREE from 'three';
import { place } from './route.js';

const KINDS = {
  crash: { word: 'KRACH!', ink: '#c5341f', at: [4, -1.4, 6], parts: 34, size: 0.17, colors: ['#e6ecea', '#2b3134', '#ffcc00', '#9fb3b5'] },
  cowHit: { word: 'MUUUH!', ink: '#1f4037', at: [4, 0, 5.8], parts: 34, size: 0.15, colors: ['#7fb04a', '#fffdf4', '#e27a92', '#ffcc00'] },
  tractorHit: { word: 'PLATSCH!', ink: '#6b4420', at: [4, 0, 6], parts: 80, size: 0.24, colors: ['#5d3c1c', '#74502a', '#6b4420'] },
};
const PARTS = 90;
const STARS = 5;

const canvasTexture = (w, h, draw) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

// Gezackte Sprechblase mit Schatten, das Wort leicht schräg.
const burstTexture = ({ word, ink }) => canvasTexture(640, 400, (g) => {
  const spikes = (grow, dx, dy) => {
    g.beginPath();
    for (let i = 0; i < 36; i++) {
      const r = (i % 2 ? 0.74 : 0.93 + 0.07 * Math.sin(i * 2.7)) * grow;
      const a = (i / 36) * Math.PI * 2;
      g.lineTo(320 + dx + Math.cos(a) * 300 * r, 200 + dy + Math.sin(a) * 185 * r);
    }
    g.closePath();
    g.fill();
  };
  g.fillStyle = ink;
  spikes(1, 8, 10);
  g.fillStyle = '#fff3d9';
  spikes(0.96, 0, 0);
  g.translate(320, 205);
  g.rotate(-0.09);
  g.font = '100px Shrikhand, Georgia, serif';
  g.font = `${Math.min(112, (100 * 400) / g.measureText(word).width)}px Shrikhand, Georgia, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = ink;
  g.fillText(word, 0, 0);
});

const starTexture = () => canvasTexture(64, 64, (g) => {
  g.fillStyle = '#ffcc00';
  g.strokeStyle = '#1c2321';
  g.lineWidth = 4;
  g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 12 : 27;
    g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.stroke();
});

export function createImpact(scene) {
  const sprite = (map) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    s.visible = false;
    s.renderOrder = 10;
    scene.add(s);
    return s;
  };
  const textures = {}; // erst beim ersten Knall zeichnen, dann ist die Schrift geladen
  const burst = sprite(null);
  let burstAge = 9;

  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), PARTS);
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);
  const parts = Array.from({ length: PARTS }, () => ({ life: 0, size: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler() }));
  const [matrix, turn, scale, color] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Color()];

  const stars = Array.from({ length: STARS }, () => sprite(null));
  let starred = false;

  const cap = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 12).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#dfe6e4', flatShading: true }));
  cap.add(disc);
  cap.visible = false;
  scene.add(cap);
  let roll = null;

  /** kind: crash | cowHit | tractorHit. side: dorthin fliegt etwas, das Wort weicht aus. */
  function bang(kind, s, d, side = 0) {
    const k = KINDS[kind];
    const [ds, , h] = k.at;
    const dd = k.at[1] - side * 4.5;
    const p = place(s + ds, d + dd, h);
    burst.material.map = textures[kind] ??= burstTexture(k);
    burst.material.needsUpdate = true;
    burst.position.set(p.x, p.y, p.z);
    burstAge = 0;

    const hit = place(s + 5.4, d + k.at[1] * 0.6, 1.2);
    for (let i = 0; i < k.parts; i++) {
      const q = parts[i];
      const a = Math.random() * Math.PI * 2;
      const out = 2 + Math.random() * 6;
      q.p.set(hit.x, hit.y, hit.z);
      q.v.set(Math.cos(a) * out, 3 + Math.random() * 7, Math.sin(a) * out);
      q.r.set(a, a * 2, 0);
      q.size = k.size * (0.6 + Math.random());
      q.life = 1.3 + Math.random() * 0.5;
      mesh.setColorAt(i, color.set(k.colors[i % k.colors.length]));
    }
    mesh.count = PARTS;
    mesh.instanceColor.needsUpdate = true;
    if (kind === 'crash') roll = { s: s + 6, d: d - 1.6, v: 11, age: 0 };
  }

  /** Kreist um den Kopf der Kuh. Muss jedes Bild neu verlangt werden. */
  function dizzy(x, y, z, time) {
    starred = true;
    stars.forEach((star, i) => {
      const a = time * 4 + (i / STARS) * Math.PI * 2;
      star.material.map ??= textures.star ??= starTexture();
      star.position.set(x + Math.cos(a) * 0.95, y + Math.sin(a * 2) * 0.1, z + Math.sin(a) * 0.95);
      star.scale.setScalar(0.55);
    });
  }

  function update(dt) {
    burstAge += dt;
    burst.visible = burstAge < 1.1;
    if (burst.visible) {
      const pop = burstAge < 0.1 ? burstAge * 12 : Math.max(1, 1.2 - (burstAge - 0.1) * 1.6);
      burst.scale.set(8 * pop, 5 * pop, 1);
      burst.material.opacity = Math.min(1, (1.1 - burstAge) * 5);
    }
    if (mesh.count) {
      let alive = 0;
      parts.forEach((q, i) => {
        if (q.life > 0) {
          alive++;
          q.life -= dt;
          q.v.y -= 15 * dt;
          q.p.addScaledVector(q.v, dt);
          q.r.x += dt * 9;
          q.r.y += dt * 6;
        }
        scale.setScalar(q.life > 0 ? q.size : 0);
        mesh.setMatrixAt(i, matrix.compose(q.p, turn.setFromEuler(q.r), scale));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (!alive) mesh.count = 0;
    }
    for (const star of stars) star.visible = starred;
    starred = false;

    cap.visible = !!roll;
    if (roll) {
      // Die Radkappe rollt davon, eiert und kippt um.
      roll.age += dt;
      roll.v = Math.max(0, roll.v - dt * 2.6);
      roll.s += roll.v * dt;
      roll.d -= dt * 0.5;
      const tip = Math.min(1, Math.max(0, (2.2 - roll.v) / 2.2));
      const p = place(roll.s, roll.d, 0.36 - tip * 0.3);
      cap.position.set(p.x, p.y, p.z);
      cap.rotation.set(0, -p.heading, (tip * Math.PI) / 2 + Math.sin(roll.age * 11) * 0.22 * (1 - tip));
      disc.rotation.x -= (roll.v * dt) / 0.34;
      if (roll.age > 9) roll = null;
    }
  }

  return { bang, dizzy, update };
}
