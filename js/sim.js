// Fahrsimulation: Bus, Haltestellen, Verkehr, Kühe, Zug. Reine Logik ohne
// DOM und Three.js. Alles, was passiert, geht über emit(name, daten) hinaus.
import {
  at, STOPS, COWS, KIDS, MUD, GALLERY, TRACTOR, FARM_TRACK, RAIL, TRAIN_DEPARTS, SECONDS_PER_MINUTE, LANE,
} from './route.js';

const TOP_SPEED = 17; // m/s, etwa 60 km/h
const SOFT_BRAKE = 3.8; // m/s², davon merkt der Kafi nichts
const COAST = 2.1; // so stark bremst der Bus, wenn man nur vom Gas geht
const HELP_FROM = 80; // so viele Meter vor dem Halt hilft die Bremse beim Zielen
const HARD_BRAKE = 8.5;
const HARSH = 5; // ab hier schwappt es
const CURVE_LIMIT = 4.7; // Querbeschleunigung, m/s²
const EDGE = 4.3; // weiter kommt der Bus nicht zur Seite
const DOOR = 3.6; // Vordertüre vor der Busmitte
const AXLE = 2.55; // Hinterachse hinter der Busmitte
const WHEELBASE = 4.8;
const MAX_TURN = Math.tan(0.57) / WHEELBASE; // Drehung je Meter bei vollem Einschlag
const MAX_YAW = 0.42; // rad/s, schneller dreht kein Bus
const SIDE_GRIP = 4; // m/s² zur Seite, mehr geben die Reifen nicht her
const MAX_ANGLE = 0.36; // stärkster Winkel zur Strasse, nur langsam möglich
const SIDEWAYS = 2.4; // m/s zur Seite bei vollem Einschlag
const DRIFT = 1.3; // m/s nach aussen in einer engen Kurve, wenn niemand lenkt
const DRY_SPEED = 8.5; // bis etwa 30 km/h spritzt nichts
const BUS_HALF = 5.25;
const TRAIN_STOP = 2210; // Zugmitte am Perron
// Der Traktor verlässt seine Spur kurz vor der Einfahrt und folgt dem Weg zum Hof.
const TURN_OFF = [[FARM_TRACK[0][0] - 8, LANE], ...FARM_TRACK];
const TURN_OFF_LENGTH = TURN_OFF.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - TURN_OFF[i][0], p[1] - TURN_OFF[i][1]), 0);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

/** Punkt [s, d] nach so vielen Metern auf dem Weg zum Hof, davor und dahinter geradeaus. */
function onTurnOff(metres) {
  let i = 0;
  for (; i < TURN_OFF.length - 2; i++) {
    const len = Math.hypot(TURN_OFF[i + 1][0] - TURN_OFF[i][0], TURN_OFF[i + 1][1] - TURN_OFF[i][1]);
    if (metres < len) break;
    metres -= len;
  }
  if (i === 0 && metres < 0) return [TURN_OFF[0][0] + metres, LANE];
  const [[s0, d0], [s1, d1]] = [TURN_OFF[i], TURN_OFF[i + 1]];
  const t = metres / Math.hypot(s1 - s0, d1 - d0);
  return [s0 + (s1 - s0) * t, d0 + (d1 - d0) * t];
}

export function createSim({ random = Math.random, emit = () => {} } = {}) {
  const bus = {
    s: STOPS[0].s, d: LANE, rear: LANE, v: 0, psi: 0, yaw: 0, steer: 0, wheel: 0, sway: 0,
    gas: 0, brake: 0, accel: 0, lateral: 0,
    dirt: 0, coffee: 1, spill: 0, slosh: 0, sloshV: 0, doors: 0, braking: false, offroad: false,
  };
  const stats = {
    brakes: 0, curves: 0, offroad: 0, hits: 0, missed: 0, left: 0, overshoot: 0, runnerLeft: 0,
    delays: [], splashes: 0, boarded: 0, expected: 0, horns: 0, trainCaught: false,
  };
  const state = {
    time: 0, // Sekunden seit Abfahrt
    phase: 'drive', // drive | stop | arrived | finished
    delay: 0, plan: STOPS[0].s, boardedNow: 5,
    bus, stats,
    stops: STOPS.map((stop) => ({ ...stop, state: 'open' })),
    people: [], cows: [], cars: [], tractor: null, mud: MUD.map((m, i) => ({ ...m, seed: i * 3 + 2, hit: false })),
    train: { s: TRAIN_STOP, doors: 1, visible: true },
    current: null, // Haltestelle, an der wir gerade stehen
    stopPhase: '',
  };
  state.stops[0].state = 'done';

  const minutes = () => state.time / SECONDS_PER_MINUTE;
  const timers = { harsh: 0, curve: 0, coolHarsh: 0, coolCurve: 0, coolOff: 0, off: 0, press: 0, step: 0, hands: 0, idle: 0, car: 5, horn: -99, arrived: 0, arrivedAt: 0 };
  let mustClean = false; // nach einem Platsch: am nächsten Halt putzen
  let driver = null; // der Chauffeur, solange er draussen ist
  let gasWasFree = false;
  let approachHarsh = false;
  let lastCow = -99;
  let lastTraffic = -99;
  let tractorDelay = 0;
  let personId = 1;
  let runnerStop = ['kehre', 'schulhaus'][Math.floor(random() * 2)];

  // --- Leute -------------------------------------------------------------
  const addPerson = (p) => {
    const person = { id: personId++, seed: personId * 7 + Math.floor(random() * 90), phase: random() * 6, walk: 0, wave: 0, face: 0, ...p };
    state.people.push(person);
    return person;
  };
  for (const stop of state.stops) {
    for (let i = 0; i < stop.waiting; i++) {
      addPerson({ role: 'wait', stop: stop.id, s: stop.s + DOOR - 1.4 - i * 1.15, d: 5.9 + (i % 2) * 0.7, face: -Math.PI / 2, child: stop.id === 'schulhaus' && i < 3 });
    }
    stats.expected += stop.waiting;
  }
  for (let i = 0; i < 3; i++) addPerson({ role: 'kid', s: KIDS.s + i * 1.3 - 1.3, d: KIDS.d + (i % 2) * 0.6, face: -Math.PI / 2, child: true });

  // Läuft auf ein Ziel zu. true, sobald angekommen.
  function walkTo(p, s, d, speed, dt) {
    const ds = s - p.s;
    const dd = d - p.d;
    const dist = Math.hypot(ds, dd);
    if (dist < 0.12) {
      p.walk = 0;
      return true;
    }
    const step = Math.min(dist, speed * dt);
    p.s += (ds / dist) * step;
    p.d += (dd / dist) * step;
    p.face = Math.atan2(dd, ds);
    p.phase += step * 3.4;
    p.walk = 1;
    return false;
  }
  const remove = (list, item) => list.splice(list.indexOf(item), 1);

  function updatePeople(dt) {
    const near = bus.s;
    for (const p of [...state.people]) {
      if (p.role === 'angry') {
        if (bus.s - p.s > 60) remove(state.people, p);
      } else if (p.role === 'kid') {
        p.wave = Math.abs(p.s - near) < 90 ? 1 : 0;
      } else if (p.role === 'wait') {
        const dist = p.s - near;
        p.wave = dist > 5 && dist < 45 && bus.v > 9 ? 1 : 0;
      } else if (p.role === 'board' || p.role === 'runner') {
        p.wave = p.role === 'runner' && !p.near ? 1 : 0;
        const door = near + DOOR;
        const lined = p.near || walkTo(p, door, 4.6, p.role === 'runner' ? 5.2 : 2.6, dt);
        if (lined) p.near = true;
        if (lined && walkTo(p, door, bus.d + 0.4, 2.4, dt)) {
          remove(state.people, p);
          stats.boarded++;
          state.boardedNow++;
        }
      } else if (p.role === 'leave') {
        if (walkTo(p, p.toS, p.toD, 1.7, dt)) {
          if (p.next) [p.toS, p.toD, p.next] = [...p.next, null];
          else remove(state.people, p);
        }
      }
    }
  }

  // Der Chauffeur steigt vorne aus, rennt ums Heck, putzt und rennt zurück.
  function updateDriver(dt) {
    if (!driver) return;
    const p = driver;
    const side = bus.d + 2.1;
    const tail = bus.s - BUS_HALF - 1.05;
    const ways = {
      out: [[bus.s + DOOR, side], [tail, side], [tail, bus.d + 0.6]],
      back: [[tail, side], [bus.s + DOOR, side], [bus.s + DOOR, bus.d + 0.4]],
    };
    if (p.job === 'scrub') {
      p.time += dt;
      p.d = bus.d + 0.6 * Math.cos(p.time * 2.6);
      p.face = 0;
      p.phase += dt * 9;
      p.walk = 0.3;
      bus.dirt = Math.max(0, bus.dirt - dt * 0.42);
      if (bus.dirt === 0) {
        p.job = 'back';
        p.leg = 0;
        emit('cleaned');
      }
    } else if (walkTo(p, ...ways[p.job][p.leg], 7, dt) && ++p.leg === 3) {
      if (p.job === 'out') {
        p.job = 'scrub';
        emit('scrub');
      } else {
        remove(state.people, p);
        driver = null;
      }
    }
  }

  // --- Kühe --------------------------------------------------------------
  // Immer bei der ersten Weide. Nach dem Schulhaus kommt entweder die zweite
  // Herde oder der Traktor, nie beides.
  const withTractor = random() < 0.5;
  const herds = COWS.filter((_, i) => i === 0 || !withTractor).map((h, n) => {
    const from = random() < 0.5 ? -1 : 1;
    const cows = [0, 1, 2].map((i) => ({
      seed: n * 3 + i + 1, s: h.s + (random() - 0.5) * 2 + i * 1.9 - 1.9, d: from * (7.5 + i * 1.7), from, phase: random() * 6, walk: 0, rush: 0,
    }));
    state.cows.push(...cows);
    return { s: h.s, cows, active: false, done: false, hit: false, harsh: false, slow: false };
  });

  // Ein Salto in die Wiese, Landung auf allen vieren. Danach schaut sie beleidigt.
  function flyCow(cow, dt) {
    const f = cow.fly;
    f.time += dt;
    const u = Math.min(1, f.time / 1.5);
    cow.s = f.s + f.far * u;
    cow.d = f.d + (-cow.from * 8 - f.d) * u;
    cow.h = 18 * u * (1 - u);
    cow.flip = Math.PI * 2 * u;
    cow.phase += u < 1 ? dt * 16 : 0;
    cow.walk = u < 1 ? 1 : 0;
    cow.landed = Math.max(0, f.time - 1.5);
  }

  function updateCows(dt) {
    for (const herd of herds) {
      const dist = herd.s - bus.s;
      if (!herd.active && !herd.done && dist < 95 && dist > 0) {
        herd.active = true;
        emit('cowsAhead');
      }
      if (!herd.active) continue;
      if (dist > -4 && dist < 45 && bus.v < 2.5) herd.slow = true;
      if (dist < 70 && dist > -10) lastCow = state.time;
      let across = 0;
      for (const cow of herd.cows) {
        if (cow.fly) {
          flyCow(cow, dt);
          across++;
          continue;
        }
        const target = -cow.from * 9.5;
        cow.rush = Math.max(0, cow.rush - dt);
        const speed = cow.rush > 0 ? 3.4 : 1.35;
        const before = cow.d;
        cow.d = approach(cow.d, target, speed * dt);
        cow.phase += Math.abs(cow.d - before) * 3;
        cow.walk = cow.d === target ? 0 : 1;
        if (cow.d * -cow.from > 4.6) across++;
        const ahead = cow.s - bus.s;
        if (Math.abs(ahead) < BUS_HALF + 0.9 && Math.abs(cow.d - bus.d) < 2) {
          if (bus.v > 1.6 && !herd.hit) {
            herd.hit = true;
            stats.hits++;
            jolt(0.3);
            emit('cowHit', context({ side: -cow.from }));
            for (const c of herd.cows) c.rush = 6;
            cow.fly = { time: 0, s: cow.s, d: cow.d, far: clamp(bus.v, 5, 12) };
            bus.v *= 0.2;
          } else if (ahead > 0) bus.v = 0;
        }
      }
      if (across === herd.cows.length) {
        herd.active = false;
        herd.done = true;
        if (herd.slow && !herd.hit && !herd.harsh) emit('cowWait');
      }
    }
    // Die Kühe laufen auch dann fertig, wenn die Herde schon über der Strasse ist.
    for (const herd of herds) {
      if (!herd.done) continue;
      for (const cow of herd.cows) {
        if (cow.fly) {
          flyCow(cow, dt);
          continue;
        }
        const before = cow.d;
        cow.d = approach(cow.d, -cow.from * 9.5, 1.35 * dt);
        cow.phase += Math.abs(cow.d - before) * 3;
        cow.walk = cow.d === before ? 0 : 1;
      }
    }
  }

  // --- Verkehr -----------------------------------------------------------
  // Nach einem Zusammenstoss: Hüpfer, Pirouette, Endstation Wiese.
  function spinCar(car, dt) {
    car.v = approach(car.v, 0, 6 * dt); // zuerst rückwärts, der Bus ist schwerer
    car.s -= car.v * dt;
    car.travelled += car.v * dt;
    car.up -= 15 * dt;
    car.h += car.up * dt;
    if (car.h < 0) {
      car.h = 0;
      car.up = car.up < -1.5 ? -car.up * 0.42 : 0;
    }
    const grounded = car.h === 0;
    car.spin = approach(car.spin, 0, (grounded ? 12 : 3) * dt);
    car.turn += car.spin * dt;
    car.out = approach(car.out, 0, (grounded ? 7 : 2) * dt);
    car.d = approach(car.d, car.rest, car.out * dt);
    if (car.spin === 0 && !car.angry && car.rest < -5) {
      car.angry = true; // die Person steigt aus und schimpft
      addPerson({ role: 'angry', s: car.s + 0.4, d: car.d + 2.2, face: Math.PI / 2, jump: true });
    }
  }

  function updateTraffic(dt) {
    timers.car -= dt;
    if (timers.car <= 0 && state.phase === 'drive' && bus.s > 420 && bus.s < 1950) {
      timers.car = 15 + random() * 10;
      state.cars.push({ id: personId++, seed: 1 + Math.floor(random() * 50), s: bus.s + 240, d: -LANE, v: 10, hit: false, travelled: 0 });
    }
    for (const car of [...state.cars]) {
      if (car.hit) {
        spinCar(car, dt);
        if (car.s - bus.s < -30) remove(state.cars, car);
        continue;
      }
      const bend = Math.abs(at(car.s).kappa);
      let want = Math.min(11, Math.sqrt(3.2 / Math.max(bend, 0.004)));
      for (const herd of herds) {
        const gap = car.s - herd.s;
        if (herd.active && gap > 0 && gap < 24) want = 0;
      }
      car.v = approach(car.v, want, (want < car.v ? 7 : 3) * dt);
      car.s -= car.v * dt;
      car.travelled += car.v * dt;
      const gap = car.s - bus.s;
      if (gap > -8 && gap < 60 && car.v > 3) lastTraffic = state.time;
      // Weicht etwas aus, wenn der Bus zu weit links ist.
      const squeeze = gap > 0 && gap < 40 && bus.d < 1.1;
      car.d = approach(car.d, squeeze ? -3 : -LANE, 1.6 * dt);
      if (Math.abs(gap) < BUS_HALF + 2 && Math.abs(car.d - bus.d) < 2.05) {
        car.hit = true;
        Object.assign(car, { v: -(6 + bus.v), h: 0, up: 5.5, turn: 0, spin: (random() < 0.5 ? -1 : 1) * 9, out: 7.5, rest: bus.s > GALLERY.from - 12 && bus.s < GALLERY.to + 12 ? -4 : -9 });
        stats.hits++;
        bus.v *= 0.25;
        bus.rear = Math.min(EDGE, bus.rear + 0.5);
        jolt(0.3);
        emit('crash', context());
      }
      if (gap < -70) remove(state.cars, car);
    }

    const t = state.tractor;
    if (!t && withTractor && bus.s > TRACTOR.from - 95 && bus.s < TRACTOR.from) {
      state.tractor = { h: 0, up: 0, s: TRACTOR.from, d: LANE, turn: 0, off: 0, v: 0, hit: false };
    } else if (t) {
      t.up -= 15 * dt;
      t.h = Math.max(0, t.h + t.up * dt);
      if (t.h === 0) t.up = 0;
      if (t.s < TURN_OFF[0][0]) {
        t.v = approach(t.v, t.hit ? 8 : 6.2, 1.5 * dt);
        t.s += t.v * dt;
      } else {
        // Zum Hof hinauf und dort stehen bleiben, bis der Bus vorbei ist.
        const rest = Math.max(0, TURN_OFF_LENGTH - 5 - t.off);
        t.v = approach(t.v, Math.min(4.3, Math.sqrt(2 * rest)), 1.5 * dt);
        t.off += Math.min(rest, t.v * dt);
        [t.s, t.d] = onTurnOff(t.off);
        const [back, front] = [onTurnOff(t.off - 3), onTurnOff(t.off + 3)];
        t.turn = approach(t.turn, Math.atan2(front[1] - back[1], front[0] - back[0]), 0.7 * dt);
      }
      t.away = t.d > 6; // die Strasse ist wieder frei
      const gap = t.s - bus.s;
      if (gap > 0 && gap < 28 && bus.d > 0 && !t.away) tractorDelay += dt;
      if (gap > 0 && gap < BUS_HALF + 5 && Math.abs(t.d - bus.d) < 2.1) {
        if (bus.v - t.v > 2 && !t.hit) {
          t.hit = true;
          t.up = 4;
          bus.dirt = 1; // das Fass war voll
          mustClean = true;
          stats.hits++;
          jolt(0.25);
          emit('tractorHit', context());
        }
        bus.v = Math.min(bus.v, t.v * 0.9);
      }
      if (gap < (t.away ? -60 : -120)) state.tractor = null;
    }
  }

  // --- Zug ---------------------------------------------------------------
  // Die S-Bahn wartet am Perron. Wer zu spät kommt, sieht sie wegfahren.
  function updateTrain(dt) {
    const train = state.train;
    const due = TRAIN_DEPARTS * SECONDS_PER_MINUTE;
    const departAt = stats.trainCaught ? timers.arrivedAt + 7 : due;
    train.wait = due - state.time;
    if (state.time < departAt) {
      train.doors = approach(train.doors, state.time > departAt - 1.5 ? 0 : 1, dt);
      return;
    }
    train.doors = 0;
    if (!train.left) {
      train.left = true;
      emit('trainLeaves', { caught: stats.trainCaught });
    }
    train.s = TRAIN_STOP + 0.8 * (state.time - departAt) ** 2;
    train.visible = train.s < TRAIN_STOP + 600;
  }

  // --- Ereignisse unterwegs ----------------------------------------------
  function jolt(amount) {
    bus.spill = Math.min(bus.coffee, bus.spill + amount);
    bus.sloshV += bus.slosh < 0 ? -3 : 3;
    approachHarsh = true;
  }
  /** Was der Kundendienst nicht wissen kann, die Person am Steuer aber schon. */
  const context = (extra = {}) => ({
    cow: state.time - lastCow < 4,
    traffic: state.time - lastTraffic < 3,
    tractor: !!state.tractor && Math.abs(state.tractor.s - bus.s) < 40,
    tractorDelay: tractorDelay > 7,
    horn: state.time - timers.horn < 10,
    late: state.delay > 0.8,
    ...extra,
  });

  function comfort(dt) {
    timers.coolHarsh -= dt;
    timers.coolCurve -= dt;
    timers.coolOff -= dt;
    timers.harsh = bus.accel < -HARSH ? timers.harsh + dt : 0;
    if (timers.harsh > 0.18 && timers.coolHarsh <= 0) {
      timers.coolHarsh = 8;
      stats.brakes++;
      jolt(0.22);
      for (const herd of herds) if (herd.active && !herd.slow) herd.harsh = true;
      emit('brake', context());
    }
    timers.curve = Math.abs(bus.lateral) > CURVE_LIMIT ? timers.curve + dt : 0;
    if (timers.curve > 0.45 && timers.coolCurve <= 0) {
      timers.coolCurve = 14;
      stats.curves++;
      jolt(0.14);
      emit('curve', context());
    }
    bus.offroad = Math.abs(bus.d) > 3.45 && bus.v > 2;
    timers.off = bus.offroad ? timers.off + dt : 0;
    if (timers.off > 0.7 && timers.coolOff <= 0) {
      timers.coolOff = 14;
      stats.offroad++;
      jolt(0.1);
      emit('offroad', context());
    }
    // Was überschwappt, läuft in einem Schwall aus. Solange voll gebremst wird,
    // läuft es weiter: Aus Tempo 60 bis zum Stillstand kostet das gut den halben Becher.
    const pouring = timers.harsh > 0.18;
    if (pouring) bus.spill = Math.min(bus.coffee, Math.max(bus.spill, 0.06));
    const gone = Math.min(bus.spill, dt * (pouring ? 0.3 : 0.5));
    bus.spill -= gone;
    bus.coffee = Math.max(0, bus.coffee - gone);
    // Der Kafi ist ein gedämpftes Pendel.
    const push = clamp(bus.sway * 0.06 + bus.accel * 0.05, -0.6, 0.6);
    bus.sloshV += ((push - bus.slosh) * 46 - bus.sloshV * 5) * dt;
    bus.slosh = clamp(bus.slosh + bus.sloshV * dt, -0.75, 0.75);
  }

  function updateMud() {
    for (const m of state.mud) {
      if (m.hit) continue;
      if (Math.abs(m.s - bus.s) < BUS_HALF && Math.abs(m.d - bus.d) < 1.75) {
        m.hit = true;
        if (bus.v <= DRY_SPEED) continue; // langsam durch: nichts passiert
        bus.dirt = Math.min(1, Math.max(0.65, bus.dirt + 0.35));
        stats.splashes++;
        mustClean = true;
        emit('splash');
      }
    }
  }

  // --- Haltestellen ------------------------------------------------------
  const nextStop = () => state.stops.find((stop) => stop.state === 'open');

  function updateStops(dt, input) {
    const stop = nextStop();
    if (!stop) return;
    const gap = stop.s - bus.s;
    const last = stop.id === 'bahnhof';
    if (state.phase === 'drive') {
      if (bus.v < 0.3 && gap < 8.5 && (gap > -26 || last) && bus.d > 0.2) openDoors(stop, gap);
      else if (gap < -26 && !last) {
        stop.state = 'missed';
        stats.missed++;
        stats.delays.push(Math.max(0, state.delay));
        approachHarsh = false;
        emit('missed', context({ stop: stop.name }));
      }
      return;
    }
    if (state.phase !== 'stop') return;

    bus.v = 0;
    timers.step -= dt;
    const people = state.people.filter((p) => p.stop === stop.id);
    if (!input.gas) gasWasFree = true;
    timers.press = input.gas && gasWasFree && !driver ? timers.press + dt : 0; // ohne Chauffeur fährt nichts

    if (state.stopPhase === 'opening') {
      bus.doors = approach(bus.doors, 1, dt * 1.8);
      if (bus.doors === 1) {
        state.stopPhase = 'boarding';
        timers.step = 0;
        emit('doorsOpen', { stop });
        if (mustClean) {
          mustClean = false;
          driver = addPerson({ role: 'driver', driver: true, s: bus.s + DOOR, d: bus.d + 0.4, job: 'out', leg: 0, time: 0 });
          emit('driverOut');
        }
      }
    } else if (state.stopPhase === 'boarding') {
      if (stop.toLeave > 0) {
        if (timers.step <= 0) {
          stop.toLeave--;
          state.boardedNow--;
          timers.step = 0.5;
          const back = random() < 0.5;
          addPerson({
            role: 'leave', s: bus.s + DOOR - (back ? 4.8 : 0), d: bus.d + 0.8, child: stop.id === 'schulhaus',
            toS: bus.s + DOOR - (back ? 4.8 : 0), toD: 6.4 + random(), next: last ? [bus.s + 2 + random() * 14, 17.4 + random()] : [bus.s - 14 - random() * 6, 9 + random() * 3],
          });
        }
      } else {
        const waiting = people.filter((p) => p.role === 'wait');
        if (waiting.length && timers.step <= 0) {
          waiting[0].role = 'board';
          timers.step = 0.55;
        }
        if (!people.length) {
          if (last) return arrive();
          if (stop.id === runnerStop) {
            runnerStop = null;
            addPerson({ role: 'runner', stop: stop.id, s: bus.s + 27, d: 4.9 }); // knapp vor den Schildmasten
            state.stopPhase = 'runner';
            stats.expected++;
            emit('runner');
          } else state.stopPhase = 'ready';
        }
      }
      if (timers.press > 0.35 && !last) leave(stop, people);
    } else if (state.stopPhase === 'runner') {
      if (!people.length) {
        state.stopPhase = 'ready';
        emit('waited', { stop: stop.name });
      } else if (timers.press > 0.25) leave(stop, people);
    } else if (state.stopPhase === 'ready' && input.gas && !driver) leave(stop, []);
    else if (state.stopPhase === 'closing') {
      bus.doors = approach(bus.doors, 0, dt * 2.6);
      if (bus.doors === 0) {
        state.phase = 'drive';
        state.stopPhase = '';
        state.current = null;
      }
    }
  }

  function openDoors(stop, gap) {
    state.phase = 'stop';
    state.stopPhase = 'opening';
    state.current = stop;
    stop.toLeave = Math.min(stop.alight, state.boardedNow, 7);
    stop.arrivedDelay = state.delay;
    stop.smooth = !approachHarsh;
    stats.delays.push(Math.max(0, state.delay));
    gasWasFree = false;
    timers.press = 0;
    timers.idle = 0;
    if (gap < -12 && stop.id !== 'bahnhof') {
      stats.overshoot++;
      emit('overshoot', { stop: stop.name });
    }
    emit('arrive', { stop });
  }

  function leave(stop, leftBehind) {
    stop.state = 'done';
    state.stopPhase = 'closing';
    approachHarsh = false;
    const runner = leftBehind.some((p) => p.role === 'runner');
    const others = leftBehind.length - (runner ? 1 : 0);
    for (const p of leftBehind) {
      p.role = 'leave';
      p.toS = p.s - 6;
      p.toD = 10;
    }
    if (runner) {
      stats.runnerLeft++;
      emit('runnerLeft', context({ stop: stop.name }));
    }
    if (others > 0) {
      stats.left += others;
      emit('left', context({ stop: stop.name }));
    }
    emit('depart', {
      stop: stop.name, delay: stop.arrivedDelay, smooth: stop.smooth, complete: !leftBehind.length,
    });
  }

  function arrive() {
    const stop = state.current;
    stop.state = 'done';
    state.phase = 'arrived';
    state.stopPhase = '';
    timers.arrivedAt = state.time;
    stats.trainCaught = state.time <= TRAIN_DEPARTS * SECONDS_PER_MINUTE + 1;
    emit('terminus', { ...context(), caught: stats.trainCaught, smooth: stop.smooth, dirt: bus.dirt });
  }

  // --- Fahren ------------------------------------------------------------
  function drive(dt, input) {
    const road = at(bus.s);
    const overrun = bus.s > STOPS.at(-1).s + 18; // Endstation: weiter geht es nur mit dem Zug
    const canDrive = state.phase === 'drive';
    const gas = canDrive && input.gas && !overrun && !input.brake && !input.stop;
    bus.gas = approach(bus.gas, gas ? 1 : 0, dt * 3);
    let wanted = input.stop ? HARD_BRAKE : input.brake || overrun || !canDrive ? SOFT_BRAKE : 0;
    // Haltehilfe: Wer vor einem Halt die Bremse gedrückt hält, rollt genau auf
    // die Markierung. Zu früh bremsen macht nichts, zu spät hilft sie nicht mehr.
    const stop = canDrive && input.brake && !input.stop ? nextStop() : null;
    const gap = stop ? stop.s - bus.s : -1;
    if (gap > 0.3 && gap < HELP_FROM) {
      const ideal = Math.max(1.6, Math.sqrt(2 * 2.4 * gap));
      wanted = bus.v > ideal ? clamp((bus.v * bus.v) / (2 * gap), 1.5, SOFT_BRAKE) : 0;
    }
    bus.brake = approach(bus.brake, wanted, dt * (wanted > SOFT_BRAKE ? 60 : 14));
    bus.braking = input.brake || input.stop || wanted > 0;
    const rolling = gap > 0.3 && gap < HELP_FROM && !wanted; // rollt zur Markierung aus

    const before = bus.v;
    let a = bus.gas * 3 * (1 - (bus.v / TOP_SPEED) ** 2);
    if (bus.v > 0.05) a -= (gas ? 0.35 : rolling || wanted ? 0.1 : COAST) + (bus.offroad ? 1.6 : 0) + road.grade * 2.6;
    bus.v = clamp(bus.v + a * dt, 0, TOP_SPEED + 2);
    if (wanted) bus.v = Math.max(0, bus.v - bus.brake * dt);
    const real = dt > 0 ? (bus.v - before) / dt : 0;
    bus.accel += (real - bus.accel) * Math.min(1, dt * 14);

    // Lenken wie mit einem echten Fahrwerk: Die Hinterachse rollt immer genau in
    // die Richtung, in die der Bus zeigt, und drehen kann er nur im Fahren, so
    // weit es Radeinschlag und Tempo zulassen. psi ist sein Winkel zur Strasse.
    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    bus.steer = approach(bus.steer, steer, dt * 8);
    bus.lateral = -road.kappa * bus.v * bus.v; // zieht nach aussen
    // Jede Kurve trägt den Bus nach aussen, je enger und schneller, desto mehr.
    // Mitlenken zieht ihn zurück, am inneren Rand der Spur nur noch halb so stark.
    const bend = clamp(road.kappa * 45, -1, 1);
    const inside = Math.sign(bend) * (bus.d - LANE);
    const grip = bus.steer * bend > 0 ? 1 - 0.6 * Math.min(1, Math.abs(bend) * 3) * clamp(inside / 0.8, 0, 1) : 1;
    const pull = bend * DRIFT * Math.min(1.2, (bus.v / 9) ** 2);
    let aside = (bus.steer * SIDEWAYS - pull) * grip;
    timers.hands = steer ? 0 : timers.hands + dt;
    // Auf gerader Strasse bleibt der Bus, wo man ihn hinlenkt. Erst knapp neben
    // der eigenen Spur führt er nach einem Moment von selbst zurück.
    const offset = clamp(bus.d, LANE - 0.8, LANE + 0.8) - bus.d;
    if (!steer && Math.abs(offset) < 0.9) aside += offset * 0.6 * clamp(timers.hands - 0.8, 0, 1) * Math.max(0, 1 - Math.abs(bend) * 6);
    // Zu schnell in der Kurve schiebt es ihn nach aussen.
    aside += Math.sign(bus.lateral) * Math.min(3, Math.max(0, Math.abs(bus.lateral) - 3.2) * 0.4);
    // So schnell stellt sich der Bus auf den gewünschten Winkel ein. Langsam zählt
    // die gefahrene Strecke: Beim Geradestellen fährt er noch ein Stück dorthin,
    // wo er hinzeigt, und die Mitte pendelt nie zurück.
    const settle = Math.min(2.8, (0.7 * bus.v) / AXLE);
    // Am Strassenrand rechtzeitig aufrichten, statt schräg am Rand zu schleifen.
    const drift = Math.sin(bus.psi) * bus.v / Math.max(settle, 0.1);
    const room = aside > 0 ? EDGE - bus.d - Math.max(0, drift) : bus.d + EDGE + Math.min(0, drift);
    const angle = clamp(aside / Math.max(bus.v, 1), -MAX_ANGLE, MAX_ANGLE) * clamp(room / 0.8, 0, 1);
    const most = Math.min(MAX_YAW, bus.v * MAX_TURN, SIDE_GRIP / Math.max(bus.v, 1));
    bus.yaw = approach(bus.yaw, clamp((angle - bus.psi) * settle, -most, most), most * 7 * dt);
    bus.psi += bus.yaw * dt;
    bus.rear = clamp(bus.rear + Math.sin(bus.psi) * bus.v * dt, -EDGE, EDGE);
    bus.d = clamp(bus.rear + Math.sin(bus.psi) * AXLE, -EDGE, EDGE);
    // Radeinschlag, der genau zu diesem Bogen gehört. Die Strasse dreht mit.
    bus.wheel = Math.atan(WHEELBASE * ((bus.v > 0.3 ? bus.yaw / bus.v : 0) + road.kappa));
    if (Math.abs(bus.d) === EDGE) bus.v *= 1 - 0.5 * dt;
    // Was man im Bus spürt: Kurve und Lenkbewegung zusammen.
    const swerve = clamp(-bus.yaw * bus.v, -3.5, 3.5);
    bus.sway += (bus.lateral + swerve - bus.sway) * Math.min(1, dt * 10);
    bus.s += bus.v * Math.cos(bus.psi) * dt;
  }

  function updateIdle(dt) {
    const reason = state.phase !== 'drive' || state.time - lastCow < 5;
    timers.idle = bus.v < 0.3 && !reason ? timers.idle + dt : 0;
    if (timers.idle > 12) {
      timers.idle = -1e6; // nur einmal pro Halt
      emit('idle');
    }
  }

  // Fahrplanposition und Verspätung, linear zwischen den Haltestellen.
  function updatePlan() {
    const m = minutes();
    const dueAt = (s) => {
      for (let i = 1; i < STOPS.length; i++) {
        const [a, b] = [STOPS[i - 1], STOPS[i]];
        if (s <= b.s || i === STOPS.length - 1) return a.due + ((b.due - a.due) * (s - a.s)) / (b.s - a.s);
      }
      return 0;
    };
    const target = state.phase === 'stop' ? state.current.due : Math.min(dueAt(bus.s), STOPS.at(-1).due);
    state.delay = m - target;
    let plan = STOPS.at(-1).s;
    for (let i = 1; i < STOPS.length; i++) {
      const [a, b] = [STOPS[i - 1], STOPS[i]];
      if (m < b.due) {
        plan = a.s + ((b.s - a.s) * (m - a.due)) / (b.due - a.due);
        break;
      }
    }
    state.plan = plan;
  }

  /** Ein Zeitschritt. input: { left, right, gas, brake, stop } */
  function update(dt, input) {
    state.time += dt;
    if (state.phase !== 'arrived' && state.phase !== 'finished') updatePlan();
    drive(dt, input);
    comfort(dt);
    updateMud();
    updateStops(dt, input);
    updatePeople(dt);
    updateDriver(dt);
    updateCows(dt);
    updateTraffic(dt);
    updateTrain(dt);
    updateIdle(dt);
    if (state.phase === 'arrived') {
      timers.arrived += dt;
      if (timers.arrived > 11) {
        state.phase = 'finished';
        emit('finished');
      }
    }
  }

  function horn() {
    const recently = state.time - timers.horn < 2;
    timers.horn = state.time;
    let useful = false;
    for (const herd of herds) {
      const dist = herd.s - bus.s;
      if (herd.active && dist < 60 && dist > -5) {
        useful = true;
        for (const cow of herd.cows) cow.rush = 2.6;
      }
    }
    if (!state.kidsHappy && Math.abs(KIDS.s - bus.s) < 48) {
      state.kidsHappy = true;
      useful = true;
      for (const p of state.people) if (p.role === 'kid') p.jump = true;
      emit('kids');
    } else if (Math.abs(KIDS.s - bus.s) < 48) useful = true;
    if (!useful && !recently && bus.s > 200 && ++stats.horns === 4) emit('horn');
    return useful;
  }

  return {
    state, update, horn, nextStop,
    runnerActive: () => state.stopPhase === 'runner',
    mudAhead: () => state.mud.some((m) => !m.hit && m.s - bus.s > 4 && m.s - bus.s < 60) && bus.v > DRY_SPEED,
    kidsAhead: () => !state.kidsHappy && KIDS.s - bus.s < 60 && KIDS.s - bus.s > -5,
    cowsAhead: () => herds.some((h) => h.active && h.s - bus.s < 90 && h.s - bus.s > 0),
  };
}
