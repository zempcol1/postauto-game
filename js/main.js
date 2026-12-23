// Einstieg: verbindet Runde, 3D-Szene, Oberfläche, Eingabe und Ton.
import { createRound } from './director.js';
import { createScene } from './scene.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createHud } from './ui/hud.js';
import { createDeskView } from './ui/deskView.js';
import { createScreens } from './ui/screens.js';
import { at, STOPS, START_MINUTE } from './route.js';

const STEP = 1 / 60; // längster Simulationsschritt
const MAX_FINAL_QUESTIONS = 2;
const IMPACTS = ['crash', 'cowHit', 'tractorHit'];
const SLOW_MS = 650; // Zeitlupe nach einem Zusammenstoss
const touch = matchMedia('(pointer: coarse)').matches;
const $ = (id) => document.getElementById(id);

const audio = createAudio();
const hud = createHud($('hud'));
const deskView = createDeskView($('desk'));
const screens = createScreens($('screens'));
const { input, setEnabled } = createInput({ onTap });

let scene;
try {
  scene = createScene($('view'), { quality: touch ? 'low' : 'high' });
} catch (error) {
  console.error(error);
  $('notice-title').textContent = 'Hier fehlt die 3D-Grafik';
  $('notice-text').textContent = 'Dein Browser kann WebGL gerade nicht nutzen. Versuch es mit einem anderen Browser oder schalte die Hardwarebeschleunigung ein.';
  $('notice').hidden = false;
  throw error;
}

let round;
let mode = 'intro'; // intro | play | question | report
let askAt = Infinity; // Zeitpunkt der nächsten Rückfrage (Spielzeit)
let finalQuestions = 0;
let lastStage = '';
let slowUntil = 0;
let honked = false; // hat das Posthorn schon gefunden

const clockText = (minutes) => {
  const m = Math.floor(START_MINUTE + minutes);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const FIRST = STOPS[0].s;
const LAST = STOPS.at(-1).s;
const along = (s) => Math.max(0, Math.min(1, (s - FIRST) / (LAST - FIRST)));

function setMuteLabel() {
  for (const b of document.querySelectorAll('[data-control="mute"]')) {
    b.setAttribute('aria-pressed', String(audio.muted));
    b.setAttribute('aria-label', audio.muted ? 'Ton einschalten' : 'Ton ausschalten');
  }
}

function onTap(name) {
  if (name === 'mute') {
    audio.toggle();
    setMuteLabel();
  } else if (name === 'horn' && mode === 'play') {
    honked = true;
    round.sim.horn();
    audio.play('horn');
    scene.playNotes();
  }
}

// --- Ereignisse der Fahrt --------------------------------------------------
const TOASTS = {
  brake: ['Der Kafi schwappt über.', 'schlecht'],
  curve: ['Zu schnell in der Kurve.', 'schlecht'],
  offroad: ['Das war nicht mehr die Strasse.', 'schlecht'],
  cowHit: ['Muh! Die Kuh Flöckli ist beleidigt.', 'schlecht'],
  crash: ['Der parkiert jetzt in der Wiese.', 'schlecht'],
  tractorHit: ['Das Fass war voll. Am nächsten Halt musst du putzen.', 'schlecht'],
  missed: ['Haltestelle verpasst.', 'schlecht'],
  left: ['Da standen noch Leute.', 'schlecht'],
  runnerLeft: ['Er war fast da.', 'schlecht'],
  overshoot: ['Zu weit gefahren. Die Leute laufen nach.', 'schlecht'],
  waited: ['Gewartet. Das merkt man sich.', 'gut'],
  kids: ['Die Kinder jubeln.', 'gut'],
  cowWait: ['Die Herde ist drüben.', 'gut'],
  splash: ['Platsch! Am nächsten Halt musst du putzen.', 'schlecht'],
  driverOut: ['Raus und putzen!', 'schlecht'],
  cleaned: ['Wieder sauber!', 'gut'],
};
const SOUNDS = {
  brake: ['screech', 'spill'], curve: ['screech', 'spill'], offroad: ['bump'], cowHit: ['bump', 'boing', 'moo'], crash: ['krach', 'hupe'],
  tractorHit: ['krach', 'splash'], cowsAhead: ['bells'], arrive: ['doors', 'chime'], depart: ['doors'], kids: ['cheer'], cowWait: ['moo'],
  waited: ['chime'], trainLeaves: ['train'], splash: ['splash'], scrub: ['scrub'], cleaned: ['chime'],
};

function onEvent(name, data) {
  if (TOASTS[name]) hud.toast(...TOASTS[name]);
  for (const sound of SOUNDS[name] ?? []) audio.play(sound);
  if (name === 'splash') scene.splash(true);
  if (IMPACTS.includes(name)) {
    scene.bang(name, data?.side);
    slowUntil = performance.now() + SLOW_MS;
    if (name === 'tractorHit') hud.splat();
  }
  if (name === 'trainLeaves' && !data.caught) hud.toast('Die S-Bahn fährt ohne deine Fahrgäste ab.', 'schlecht');
  if (name === 'doorsOpen') askAt = round.sim.state.time + 0.5;
  if (name === 'terminus') hud.toast(data.caught ? 'Anschluss erreicht!' : 'Die S-Bahn ist weg.', data.caught ? 'gut' : 'schlecht');
  if (name === 'terminus' && data.caught) audio.play('fanfare');
  if (name === 'finished') finish();
}

// --- Rückfragen ------------------------------------------------------------
function ask(then) {
  const q = round.desk.question();
  if (!q) return false;
  mode = 'question';
  setEnabled(false);
  audio.quiet();
  audio.play('ask');
  screens.question(q, (index) => {
    const result = round.desk.answer(q.case, index);
    audio.play(result.tone === 'gut' ? 'stampGood' : 'stamp');
    screens.answer(result, () => {
      screens.close();
      then();
    });
  });
  return true;
}

const resume = () => {
  mode = 'play';
  setEnabled(true);
};

// --- Ende der Runde --------------------------------------------------------
function finish() {
  round.desk.flush();
  finalQuestions = 0;
  setEnabled(false);
  const next = () => {
    if (finalQuestions++ < MAX_FINAL_QUESTIONS && ask(next)) return;
    showReport();
  };
  next();
}

function readBest() {
  try {
    return Number(localStorage.getItem('festhalten.note')) || null;
  } catch {
    return null;
  }
}

function showReport() {
  mode = 'report';
  audio.quiet();
  // Was jetzt noch offen ist, bleibt bis morgen liegen.
  for (const entry of round.desk.state.waiting) entry.outcome = 'Liegt morgen in deinem Fach.';
  round.desk.flush();
  const report = round.report();
  const before = readBest();
  const isBest = before !== null && report.grade > before; // die erste Fahrt ist noch kein Rekord
  const best = Math.max(before ?? 0, report.grade);
  if (best !== before) {
    try {
      localStorage.setItem('festhalten.note', String(best));
    } catch { /* ohne Speicher keine Bestnote */ }
  }
  screens.report({ ...report, best, isBest }, () => {
    newRound();
    begin();
  });
}

// --- Hinweise --------------------------------------------------------------
const KEY = touch
  ? { gas: 'Halte das Gaspedal rechts unten.', steer: 'Lenken: die Pfeile links unten.', brake: 'Bremse', cows: 'Kühe! Sanft bremsen.', horn: 'Tippe aufs Horn!' }
  : { gas: 'Gas geben: W oder Pfeil nach oben halten.', steer: 'Lenken: A und D oder die Pfeiltasten.', brake: 'S oder Pfeil nach unten', cows: 'Kühe! Sanft bremsen. Im Notfall Leertaste.', horn: 'Drück H fürs Posthorn!' };

function hintFor(sim) {
  const { state } = sim;
  const { bus } = state;
  const terminus = state.stats.trainCaught ? 'Endstation. Alle umsteigen!' : 'Endstation. Die nächste S-Bahn fährt in 30 Minuten.';
  if (state.phase === 'stop') {
    if (bus.s > LAST - 60) return state.train.left ? null : 'Endstation. Alle umsteigen!';
    if (state.people.some((p) => p.driver)) return 'Erst putzen, dann fahren.';
    if (state.stopPhase === 'runner') return 'Da rennt noch jemand! Wartest du?';
    if (state.stopPhase === 'ready') return 'Alle drin. Losfahren!';
    return state.stopPhase === 'closing' ? null : 'Türen offen. Warte, bis alle drin sind.';
  }
  if (state.phase !== 'drive') return terminus;
  if (bus.s < 60 && bus.v < 5) return KEY.gas;
  if (bus.s < 130) return KEY.steer;
  if (bus.s < 195 && !honked) return `Kühe und Kinder mögen Musik. ${KEY.horn}`;
  if (sim.cowsAhead()) return bus.v > 6 ? KEY.cows : `Kühe haben Vortritt. ${KEY.horn}`;

  const stop = sim.nextStop();
  const gap = stop ? stop.s - bus.s : Infinity;
  if (gap > 8 && gap < 40 && bus.v < 1) return 'Noch ein Stück vorfahren, bis zur gelben Markierung.';
  if (gap > -26 && gap < (bus.v * bus.v) / 5 + bus.v * 0.8 + 14) return bus.v < 0.5 ? null : `${stop.s === STOPS[1].s || touch ? KEY.brake : 'Bremse'} halten bis ${stop.short}.`;
  for (let x = 8; x < 60; x += 6) {
    const limit = Math.sqrt(4.4 / Math.max(Math.abs(at(bus.s + x).kappa), 1e-4));
    if (bus.v > Math.sqrt(limit * limit + 2 * 3 * x) - 1.5 && bus.v > limit) return 'Enge Kurve. Runter vom Gas!';
  }
  if (sim.mudAhead()) return 'Kuhfladen! Unter 30 km/h spritzt nichts.';
  if (sim.kidsAhead()) return `Die Kinder winken. ${KEY.horn}`;
  if (bus.d < -0.4 && state.cars.some((c) => c.s - bus.s > 0 && c.s - bus.s < 120)) return 'Gegenverkehr! Zurück nach rechts.';
  const tractor = state.tractor && !state.tractor.away && state.tractor.s - bus.s;
  if (tractor > 0 && tractor < 45) return 'Ein Traktor. Der biegt gleich ab.';
  const { wait, left } = state.train;
  if (bus.s > 1780 && !left && wait < 60) return `Die S-Bahn fährt in ${Math.ceil(wait / 5) * 5} Sekunden!`;
  return null;
}

function hudState() {
  const { state } = round.sim;
  const { bus } = state;
  const stop = round.sim.nextStop();
  return {
    clock: clockText(state.time / 10),
    speed: Math.round(bus.v * 3.6),
    coffee: bus.coffee,
    slosh: bus.slosh,
    spilling: bus.spill > 0,
    dirt: bus.dirt,
    next: stop ? { name: stop.name, due: clockText(stop.due), metres: Math.max(0, Math.round((stop.s - bus.s) / 10) * 10) } : null,
    delay: Math.max(0, state.delay),
    progress: along(bus.s),
    plan: along(state.plan),
    stops: state.stops.map(({ short, s, state: status }) => ({ short, p: along(s), state: status })),
  };
}

// --- Ablauf ----------------------------------------------------------------
function newRound() {
  round = createRound({ onEvent });
  askAt = Infinity;
  lastStage = '';
  scene.reset();
}

function begin() {
  audio.start();
  screens.close();
  document.body.classList.add('is-playing');
  resume();
  $('view').focus?.();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000) * (now < slowUntil ? 0.3 : 1);
  last = now;
  if (mode === 'play') {
    // Die ganze Bildzeit in gleiche Schritte teilen, sonst ruckelt es auf Bildschirmen mit mehr als 60 Hz.
    const steps = Math.ceil(dt / STEP);
    for (let i = 0; i < steps && mode === 'play'; i++) {
      round.update(dt / steps, input);
      if (round.sim.state.time >= askAt) {
        askAt = Infinity;
        ask(resume);
      }
    }
    const { bus } = round.sim.state;
    audio.engine(bus.v, bus.gas);
    hud.hint(mode === 'play' ? hintFor(round.sim) : null);
  }
  const { state: desk } = round.desk;
  if (desk.focus && desk.stage === 'stimmung' && lastStage !== desk.focus.id) {
    lastStage = desk.focus.id;
    if (mode === 'play') audio.play(desk.focus.kind === 'lob' ? 'stampGood' : 'stamp');
  }
  hud.update(hudState());
  deskView.render(desk);
  scene.render(round.sim.state, mode === 'play' || mode === 'intro' ? dt : 0, mode === 'intro' ? 'intro' : 'play');
  requestAnimationFrame(frame);
}

hud.setTouch(touch);
setMuteLabel();
newRound();
screens.start({ best: readBest() }, begin);
requestAnimationFrame(frame);

// Für Neugierige und Tests: die laufende Runde in der Konsole.
window.festhalten = { get round() { return round; }, get mode() { return mode; }, input, scene };
