// Zeichnet den Zustand der Simulation: Bus, Verkehr, Leute, Kamera.
import * as THREE from 'three';
import { createWorld } from './world.js';
import * as models from './models.js';
import { at, place, RAIL, GALLERY } from './route.js';
import { COLOR } from './geo.js';
import { createImpact } from './impact.js';
import { RAIL_TOP, PLATFORM_TOP } from './world/rail.js';

// Das Startplakat: Ort, Kühe und Blick je nach Bildschirmform.
const POSTER = {
  s: 545,
  cows: [[553, 6.4, 2], [557, 8.6, 0], [560, 7.2, 1]].map(([s, d, seed]) => ({ s, d, seed, from: 1, phase: seed, walk: 0 })),
  wide: { back: 11.5, side: 6.5, up: 1.8, ahead: 8, aside: -2, height: 4, lift: 0.02 },
  normal: { back: 11, side: 6.5, up: 1.8, ahead: 8, aside: -2, height: 4, lift: 0 },
  tall: { back: 14, side: 5.6, up: 2.3, ahead: 8, aside: -0.2, height: 4, lift: 0.05 },
  view: (aspect) => (aspect < 1 ? POSTER.tall : aspect > 2.05 ? POSTER.wide : POSTER.normal),
};

const damp = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));

export function createScene(canvas, { quality }) {
  const low = quality === 'low';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true; // der Zug kommt aus dem Tunnelportal

  const scene = new THREE.Scene();
  const world = createWorld({ quality });
  scene.add(world.group);
  scene.fog = world.fog;
  scene.background = world.background ?? null;
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1500);

  const bus = models.createBus();
  scene.add(bus.group);

  // --- Vorrat an Modellen, damit im Spiel nichts neu gebaut wird -----------
  const pools = new Map(); // Art → freie Modelle
  const active = new Map(); // Schlüssel → { model, kind, used }
  function use(id, kind, create) {
    let entry = active.get(id);
    if (!entry) {
      const model = pools.get(kind)?.pop() ?? create();
      scene.add(model.group);
      entry = { model, kind };
      active.set(id, entry);
    }
    entry.used = true;
    return entry.model;
  }
  function sweep() {
    for (const [id, entry] of active) {
      if (entry.used) entry.used = false;
      else {
        scene.remove(entry.model.group);
        if (!pools.has(entry.kind)) pools.set(entry.kind, []);
        pools.get(entry.kind).push(entry.model);
        active.delete(id);
      }
    }
  }

  const train = models.createTrain();
  {
    const portal = place(RAIL.from, RAIL.d);
    const normal = new THREE.Vector3(Math.sin(portal.heading), 0, -Math.cos(portal.heading));
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, new THREE.Vector3(portal.x, portal.y, portal.z));
    for (const car of train.cars) {
      scene.add(car);
      car.traverse((o) => {
        if (!o.isMesh) return;
        o.material = o.material.clone();
        o.material.clippingPlanes = [plane];
        o.material.clipShadows = true;
      });
    }
  }

  const impact = createImpact(scene);
  let rattle = 0; // 1 direkt nach einem Zusammenstoss, klingt aus

  // --- Matschspritzer und Noten --------------------------------------------
  const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), new THREE.MeshLambertMaterial({ color: COLOR.mud }), 40);
  bits.frustumCulled = false;
  scene.add(bits);
  const drops = Array.from({ length: 40 }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() }));
  let nextDrop = 0;
  const matrix = new THREE.Matrix4();

  const noteTexture = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = COLOR.ink;
    g.beginPath();
    g.ellipse(22, 48, 13, 10, -0.4, 0, Math.PI * 2);
    g.fill();
    g.fillRect(31, 8, 5, 40);
    g.beginPath();
    g.moveTo(34, 8);
    g.quadraticCurveTo(58, 18, 46, 36);
    g.quadraticCurveTo(50, 22, 34, 22);
    g.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const notes = Array.from({ length: 6 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTexture, transparent: true, depthWrite: false, fog: false }));
    sprite.visible = false;
    sprite.userData.life = 0;
    scene.add(sprite);
    return sprite;
  });

  function splash(strong) {
    for (let i = 0; i < (strong ? 20 : 9); i++) {
      const drop = drops[nextDrop++ % drops.length];
      const side = i % 2 ? 1 : -1;
      const p = place(busPose.s + 3.2 - Math.random() * 7, busPose.d + side * 1.35, 0.3);
      drop.p.set(p.x, p.y, p.z);
      const out = side * (1.5 + Math.random() * 3);
      drop.v.set(Math.cos(p.heading) * out, 2 + Math.random() * (strong ? 4.5 : 2), Math.sin(p.heading) * out);
      drop.life = 1.1;
    }
  }
  /** kind: crash | cowHit | tractorHit */
  function bang(kind, side) {
    impact.bang(kind, busPose.s, busPose.d, side);
    rattle = 1;
    if (camera_) camera_.shake = 0.55;
  }
  function playNotes() {
    notes.forEach((note, i) => {
      note.userData.life = 1.7 + i * 0.16;
      note.userData.delay = i * 0.16;
      note.userData.side = (i % 2 ? 1 : -1) * (0.6 + Math.random() * 1.4);
    });
  }
  function updateEffects(dt) {
    drops.forEach((drop, i) => {
      if (drop.life > 0) {
        drop.life -= dt;
        drop.v.y -= 11 * dt;
        drop.p.addScaledVector(drop.v, dt);
      }
      const size = drop.life > 0 ? 0.6 + drop.life : 0;
      matrix.makeScale(size, size, size).setPosition(drop.p);
      bits.setMatrixAt(i, matrix);
    });
    bits.instanceMatrix.needsUpdate = true;
    for (const note of notes) {
      const u = note.userData;
      if (u.life <= 0) continue;
      u.life -= dt;
      u.delay -= dt;
      note.visible = u.life > 0 && u.delay <= 0;
      const age = -u.delay;
      const p = place(busPose.s + 1, busPose.d + u.side * (1 + age), 3.6 + age * 2.2);
      note.position.set(p.x, p.y, p.z);
      note.scale.setScalar(0.9);
      note.material.opacity = Math.min(1, Math.max(0, u.life) * 1.6);
    }
  }

  // --- Setzen und zeichnen -------------------------------------------------
  const busPose = { s: 30, d: 2.1 };
  const put = (group, s, d, turn = 0, h = 0) => {
    const p = place(s, d, h);
    group.position.set(p.x, p.y, p.z);
    group.rotation.set(0, -(p.heading + turn), 0);
  };
  const tilt = (group, s, facing = 1) => {
    group.rotation.order = 'YXZ';
    group.rotation.x = Math.atan(at(s).grade) * facing;
  };

  let camera_ = null;
  let heading = 0; // Winkel des Busses, verzögert
  let lift = -1; // so weit rutscht das Bild nach oben (Anteil der Höhe)
  let clock = 0;
  let travelled = 0;
  let lastS = 30;

  function follow(state, b, dt, mode) {
    let goal;
    heading = damp(heading, b.psi, 4, dt);
    if (mode === 'intro') {
      const { back, side, up, ahead, aside, height } = POSTER.view(camera.aspect);
      const sway = Math.sin(clock * 0.12);
      goal = { back: back + sway * 0.6, side: side + sway * 0.6, up, ahead, aside, height };
    } else if (state.phase === 'arrived' || state.phase === 'finished') {
      goal = { back: 17, side: -5, up: 8, ahead: 8, aside: 12, height: 1.2 };
    } else if (state.phase === 'stop') {
      goal = { back: 14.5, side: b.d + 1.7, up: 5.2, ahead: 6, aside: b.d + 2.2, height: 1.2 };
    } else {
      // Hoch genug, um über den Bus auf Kühe zu sehen, in der Galerie unter dem Dach.
      const roofed = b.s > GALLERY.from - 25 && b.s < GALLERY.to + 25;
      // Die Kamera schwenkt mit etwas Verzögerung hinter den Bus, wie jemand, der hinterherfährt.
      const back = 13 + b.v * 0.06;
      const swing = heading * 0.75;
      goal = { back, side: b.d * 0.85 - swing * back, up: roofed ? 5.4 : 6.5, ahead: 12, aside: b.d * 0.75 + 0.2 + swing * 12 - at(b.s).kappa * 75, height: 1.4 };
    }
    if (!camera_ || (mode === 'intro') !== camera_.intro) camera_ = { ...goal, shake: 0, intro: mode === 'intro' };
    for (const k of Object.keys(goal)) camera_[k] = damp(camera_[k], goal[k], k === 'side' || k === 'aside' ? 9 : 2, dt);
    camera_.shake = damp(camera_.shake, b.offroad ? 0.12 : 0, 8, dt);
    const c = camera_;
    const eye = place(b.s - c.back, c.side);
    // Augenhöhe zwischen eigener Strasse und Bus, damit Gefälle nicht kippt.
    const ground = (eye.y + at(b.s).y) / 2;
    const look = place(b.s + c.ahead, c.aside, c.height);
    camera.position.set(eye.x, ground + c.up + Math.sin(clock * 47) * c.shake, eye.z);
    camera.lookAt(look.x, look.y, look.z);
    // Unten liegen im Hochformat die Tasten und auf dem Plakat der Fuss. Der Bus soll darüber stehen.
    const wanted = mode === 'intro' ? POSTER.view(camera.aspect).lift : camera.aspect < 1 ? 0.15 : 0;
    if (wanted !== lift) {
      lift = wanted;
      camera.setViewOffset(100, 100, 0, lift * 100, 100, 100);
    }
  }

  function render(state, dt, mode = 'play') {
    clock += dt;
    const b = mode === 'intro' ? { ...state.bus, s: POSTER.s } : state.bus;
    if (Math.abs(b.s - lastS) > 30) lastS = b.s; // neue Runde
    const moved = b.s - lastS;
    travelled += moved;
    lastS = b.s;
    busPose.s = b.s;
    busPose.d = b.d;

    rattle = Math.max(0, rattle - dt * 0.9);
    const hit = rattle * rattle;
    put(bus.group, b.s, b.d, b.psi, Math.abs(Math.sin(clock * 13)) * 0.3 * hit);
    tilt(bus.group, b.s);
    bus.roll(moved);
    bus.setSteer(b.wheel * 2);
    bus.setLean(b.accel * 0.007, -b.sway * 0.013 + Math.sin(clock * 17) * 0.11 * hit + (b.offroad ? Math.sin(clock * 31) * 0.012 : 0));
    bus.setBrake(b.braking);
    bus.setDoors(b.doors);
    bus.setDirt(b.dirt);
    bus.setBlinker(state.phase === 'stop' && Math.sin(clock * 9) > 0);

    for (const p of state.people) {
      const seed = p.seed % 14;
      const person = use(`p${p.id}`, `person-${p.driver ? 'd' : p.child ? 'c' : 'a'}${seed}`, () => models.createPerson({ seed, child: p.child, driver: p.driver }));
      const hop = p.jump ? Math.abs(Math.sin(clock * 7 + p.id)) * 0.35 : 0;
      const step = p.s > RAIL.platform[0] ? Math.max(0, Math.min(1, (p.d - 16.2) * 2)) * PLATFORM_TOP : 0;
      put(person.group, p.s, p.d, p.face, hop + step);
      person.walk(p.phase, p.walk);
      if (p.driver) person.scrub(p.job === 'scrub', clock);
      else person.wave(p.wave || (p.jump ? 1 : 0), clock + p.id);
    }
    (mode === 'intro' ? POSTER.cows : state.cows).forEach((cow, i) => {
      const model = use(`cow${i}`, `cow${cow.seed}`, () => models.createCow(cow.seed));
      if (cow.fly) {
        // Salto um die eigene Mitte, danach federt sie kurz nach und dreht sich zum Bus.
        const u = Math.min(1, cow.fly.time / 1.5);
        const squash = 1 - 0.35 * Math.exp(-5 * cow.landed) * Math.cos(cow.landed * 22) * (u < 1 ? 0 : 1);
        put(model.group, cow.s, cow.d, cow.from * Math.PI * (u - 0.5), cow.h + (1 - Math.cos(cow.flip)) * 0.75);
        model.group.rotation.order = 'YXZ';
        model.group.rotation.x = -cow.flip;
        model.group.scale.set(1 + (1 - squash) * 0.4, squash, 1 + (1 - squash) * 0.4);
        if (u === 1 && cow.landed < 6) impact.dizzy(model.group.position.x, model.group.position.y + 2.2, model.group.position.z, clock);
      } else {
        put(model.group, cow.s, cow.d, (-cow.from * Math.PI) / 2);
        model.group.scale.setScalar(1);
      }
      model.walk(cow.phase, cow.walk);
    });
    for (const car of state.cars) {
      const seed = car.seed % 6;
      const model = use(`car${car.id}`, `car${seed}`, () => models.createCar(seed));
      put(model.group, car.s, car.d, Math.PI + (car.turn ?? 0), car.h ?? 0);
      tilt(model.group, car.s, -1);
      model.group.rotation.z = (car.h ?? 0) * 0.35 * Math.sign(car.spin ?? 0);
      model.roll(car.v * dt);
    }
    if (state.tractor) {
      const t = state.tractor;
      const model = use('tractor', 'tractor', models.createTractor);
      put(model.group, t.s, t.d, t.turn, t.h);
      tilt(model.group, t.s);
      if (t.off) {
        // Neben der Strasse steht er auf dem Gelände: Höhe und Neigung unter den Achsen.
        const { x, z } = model.group.position;
        const yaw = model.group.rotation.y;
        const ground = (m) => world.heightAt(x - Math.sin(yaw) * m, z - Math.cos(yaw) * m);
        const [front, back] = [ground(3), ground(-3)];
        model.group.position.y = (front + back) / 2 + Math.min(0.17, Math.max(0, t.d - 6) * 0.03) + t.h;
        model.group.rotation.x = Math.atan((front - back) / 6);
      }
      model.group.rotation.x -= t.h * 0.3;
      model.roll(t.v * dt);
    }
    state.mud.forEach((m, i) => {
      if (Math.abs(m.s - b.s) > 260) return;
      const model = use(`mud${i}`, `mud${m.seed}`, () => models.createMud(m.seed));
      put(model.group, m.s, m.d, m.seed);
      model.group.scale.setScalar(m.hit ? 0.8 : 1.1);
    });
    sweep();

    train.cars.forEach((car, i) => {
      const s = state.train.s + (1 - i) * (train.carLength + 0.7);
      car.visible = state.train.visible && s > RAIL.from - train.carLength;
      put(car, s, RAIL.d, 0, RAIL_TOP);
    });
    train.setDoors(state.train.doors);

    updateEffects(dt);
    impact.update(dt);
    world.update(dt, bus.group.position);
    follow(state, b, dt, mode);
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Im Hochformat zählt die Breite, sonst sieht man die Haltestellen nicht.
    const minWidth = (50 * Math.PI) / 180;
    const vertical = (2 * Math.atan(Math.tan(minWidth / 2) / camera.aspect) * 180) / Math.PI;
    camera.fov = Math.min(82, Math.max(60, vertical));
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  return { render, splash, bang, playNotes, renderer, camera, reset: () => { camera_ = null; rattle = 0; heading = 0; } };
}
