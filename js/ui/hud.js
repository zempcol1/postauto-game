// Anzeige über der Strasse: ein Bildschirm wie vorne im Bus, dazu Tacho und Kafi.
import { el, html } from './dom.js';

const DIAL_MAX = 80; // km/h am Ende der Skala
const TOAST_MS = 2600;
// Kafi-Glas in Einheiten der Zeichnung: oberer Rand, halbe Breite, Füllhöhe.
const CUP = { rim: 16, half: 23, full: 21.5, floor: 82 };
const DEG = 180 / Math.PI;

const BOARD = `
<div class="board">
  <div class="board__row">
    <strong class="board__stop"></strong>
    <span class="board__metres"></span>
    <span class="board__time"><b></b><i></i></span>
  </div>
  <div class="line" aria-hidden="true"><i class="line__done"></i><b class="line__bus"></b></div>
  <p class="board__message" role="status"><span></span></p>
</div>`;

const ticks = Array.from({ length: 9 }, (_, i) => `<path d="M0-40V-34" transform="rotate(${-120 + i * 30})"/>`).join('');
const DASH = `
<div class="dash">
  <svg class="dial" viewBox="-50 -50 100 100" role="img" aria-label="Tacho">
    <circle r="48"/>
    <g class="dial__ticks">${ticks}</g>
    <path class="dial__needle" d="M-2.2 7 0-36 2.2 7z"/>
    <circle class="dial__cap" r="5"/>
    <text y="31">0</text>
  </svg>
  <svg class="kafi" viewBox="0 0 90 96" role="img" aria-label="Kafi">
    <defs><clipPath id="kafi-glas"><path d="M14 16h46l-4 62a7 7 0 0 1-7 6H25a7 7 0 0 1-7-6z"/></clipPath></defs>
    <path class="kafi__handle" d="M58 30h9a14 14 0 0 1 0 28H56"/>
    <path class="kafi__glass" d="M14 16h46l-4 62a7 7 0 0 1-7 6H25a7 7 0 0 1-7-6z"/>
    <g clip-path="url(#kafi-glas)"><g class="kafi__level"><rect class="kafi__coffee" x="-90" width="180" height="180"/><rect class="kafi__foam" x="-90" width="180" height="6"/></g></g>
    <path class="kafi__rim" d="M14 16h46l-4 62a7 7 0 0 1-7 6H25a7 7 0 0 1-7-6z"/>
    <ellipse class="kafi__saucer" cx="38" cy="89" rx="36" ry="5"/>
    <ellipse class="kafi__puddle" cx="38" cy="88.5" rx="0" ry="3"/>
    <g class="kafi__drops"><circle cx="10" cy="14" r="5"/><circle cx="3" cy="9" r="3.5"/><circle cx="14" cy="6" r="3"/><circle cx="6" cy="18" r="4"/></g>
  </svg>
</div>`;

// Am Computer zeigt der Knopf auch gleich die Taste. Auf dem Handy gibt es eigene Tasten.
const HORN = `
<button type="button" class="honk" data-control="horn" aria-label="Posthorn, Taste H" title="Posthorn">
  <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 9h16a6.5 6.5 0 1 1-6.5 6.5C12.5 11.8 15 9.5 19 9.5c4 0 6-1.5 10-5.5v13c-3-3-5-4-8-4.3"/></svg>
  <kbd>H</kbd>
</button>`;

/** Schreibt nur, wenn sich der Wert ändert. */
function writer(apply) {
  let last;
  return (value) => {
    if (value === last) return;
    last = value;
    apply(value);
  };
}

// Gülle auf der Scheibe: grosse Kleckse mit ein paar Spritzern darum herum.
const SPLAT = `<svg class="splat" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${
  [[16, 16, 7], [44, 9, 5], [78, 20, 9], [31, 38, 8], [62, 44, 6], [90, 48, 5], [8, 50, 5]].map(([x, y, r], n) => `<g>${
    Array.from({ length: 9 }, (_, i) => {
      const a = i * 2.4 + n;
      const far = i ? r * (0.55 + ((i * 7 + n * 3) % 5) * 0.2) : 0;
      return `<circle cx="${(x + Math.cos(a) * far).toFixed(1)}" cy="${(y + Math.sin(a) * far).toFixed(1)}" r="${(i ? r * (0.62 - i * 0.055) : r).toFixed(1)}"/>`;
    }).join('')}</g>`).join('')}</svg>`;

export function createHud(root) {
  const board = html(BOARD);
  const dash = html(DASH);
  const splat = html(SPLAT);
  root.replaceChildren(splat, board, dash, html(HORN));
  const $ = (selector) => root.querySelector(selector);

  const line = $('.line');
  const dots = [];
  const message = $('.board__message');
  const drops = $('.kafi__drops');

  const setStop = writer((v) => { $('.board__stop').textContent = v; });
  const setMetres = writer((v) => { $('.board__metres').textContent = v; });
  const setClock = writer((v) => { $('.board__time b').textContent = v; });
  const setDelay = writer((v) => {
    const node = $('.board__time i');
    node.textContent = v ? `${v} min zu spät` : 'pünktlich';
    node.classList.toggle('is-late', v > 0);
  });
  const setNear = writer((v) => board.classList.toggle('is-near', v));
  const setProgress = writer((v) => {
    line.style.setProperty('--p', v);
  });
  const setSpeed = writer((v) => {
    $('.dial text').textContent = v;
    $('.dial__needle').setAttribute('transform', `rotate(${-120 + Math.min(1, v / DIAL_MAX) * 240})`);
  });
  const setLevel = writer((v) => $('.kafi__level').setAttribute('transform', v));
  const setKafi = writer((v) => {
    $('.kafi').setAttribute('aria-label', `Kafi, noch ${v} % voll`);
    $('.kafi').classList.toggle('is-low', v < 35);
    $('.kafi__puddle').setAttribute('rx', (Math.sqrt(1 - v / 100) * 32).toFixed(1));
  });
  let tilt = 0; // Grad, positiv = rechts hoch
  let dropsAt = -1e6; // wann zuletzt Tropfen geflogen sind
  let lastUpdate = performance.now();

  let hintText = null;
  let toastUntil = 0;
  let shown = '';
  function show(text, tone) {
    const key = `${tone}|${text}`;
    if (key === shown) return;
    shown = key;
    board.classList.toggle('has-message', !!text);
    if (!text) return; // Text stehen lassen, bis die Zeile zugeklappt ist
    message.dataset.tone = tone;
    message.firstElementChild.textContent = text;
  }

  // Der Kafi läuft genau dann aus, wenn er auch im Bild über den Rand kommt.
  function moveCoffee({ coffee, slosh, spilling }) {
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastUpdate) / 1000);
    lastUpdate = now;
    const top = CUP.floor - coffee * (CUP.floor - CUP.full);
    const brim = Math.atan((top - CUP.rim) / CUP.half) * DEG; // ab hier läuft es über
    const side = slosh < 0 ? -1 : 1;
    const goal = spilling ? side * (brim + 7) : Math.max(1.5 - brim, Math.min(brim - 1.5, slosh * 40));
    tilt += (goal - tilt) * Math.min(1, dt * (spilling ? 30 : 14));
    setLevel(`translate(38 ${top.toFixed(1)}) rotate(${(-tilt).toFixed(1)})`);
    setKafi(Math.round(coffee * 100));
    if (spilling && now - dropsAt > 450) {
      dropsAt = now;
      drops.setAttribute('transform', side < 0 ? '' : 'translate(74 0) scale(-1 1)');
      drops.classList.remove('is-flying');
      drops.getBoundingClientRect(); // Animation neu starten
      drops.classList.add('is-flying');
    }
  }

  return {
    update(state) {
      setStop(state.next?.name ?? 'Hauptbahnhof');
      setMetres(state.next ? (state.next.metres < 10 ? 'hier' : `${state.next.metres} m`) : '');
      setClock(state.clock);
      setDelay(Math.floor(state.delay + 0.2));
      setNear(!!state.next && state.next.metres < 120);
      setProgress(state.progress.toFixed(3));
      state.stops.forEach((stop, i) => {
        if (!dots[i]) {
          const dot = el('i', 'line__stop');
          dot.style.setProperty('--p', stop.p);
          line.insertBefore(dot, line.lastElementChild);
          dots[i] = { dot, write: writer((v) => { dot.dataset.state = v; }) };
        }
        dots[i].write(stop.state);
      });
      setSpeed(state.speed);
      moveCoffee(state);
      if (performance.now() > toastUntil) show(hintText, 'hinweis');
    },
    hint(text) {
      hintText = text;
    },
    toast(text, tone = 'gut') {
      toastUntil = performance.now() + TOAST_MS;
      show(text, tone);
    },
    splat() {
      splat.classList.remove('is-on');
      splat.getBoundingClientRect(); // Animation neu starten
      splat.classList.add('is-on');
    },
    setTouch(on) {
      document.body.classList.toggle('is-touch', on);
    },
  };
}
