// Der Kundendienst als Schreibtisch: Brief, Ablauf und Regal mit drei Fächern.
import { el, html, KINDS, letterText, stamp } from './dom.js';

const ORDER = ['eingang', 'stimmung', 'thema', 'weiche', 'weg', 'erledigt'];
const TONE = { lob: 'positiv', anregung: 'neutral', beschwerde: 'negativ' };

// Koordinaten je Bildschirmform. Der Weg zum Fahrer führt aussen herum.
const LAYOUTS = {
  tall: {
    size: [316, 286],
    kurz: 'M12 14V272',
    fahrer: 'M12 14V158Q12 174 28 174H142Q158 174 158 190V228Q158 246 142 246H28Q12 246 12 260V272',
    nodes: { eingang: [12, 14], stimmung: [12, 58], thema: [12, 102], weiche: [12, 146], kurz: [12, 206], fahrer: [158, 206], erledigt: [12, 272] },
    label: { dx: 18, dy: 5 },
    result: { x: 316, dy: 5, anchor: 'end' },
    below: { dx: 18, dy: 22 },
    names: { weiche: 'Braucht es dich?', fahrer: 'Rücksprache nötig' },
  },
  wide: {
    size: [360, 86],
    kurz: 'M22 44H338',
    fahrer: 'M22 44H204L226 18H268Q276 18 282 24L304 44H338',
    nodes: { eingang: [22, 44], stimmung: [82, 44], thema: [140, 44], weiche: [203, 44], kurz: [276, 44], fahrer: [250, 18], erledigt: [338, 44] },
    label: { dx: 0, dy: 20, anchor: 'middle' },
    result: { dx: 0, dy: 35, anchor: 'middle' },
    below: null,
    names: { weiche: 'Dich fragen?', fahrer: 'Rücksprache nötig' },
    fahrerLabel: { dx: -20, dy: 4, anchor: 'end' },
  },
  small: {
    size: [214, 166],
    kurz: 'M8 10V156',
    fahrer: 'M8 10V88Q8 100 20 100H102Q114 100 114 110V128Q114 140 102 140H20Q8 140 8 150V156',
    nodes: { eingang: [8, 10], stimmung: [8, 34], thema: [8, 58], weiche: [8, 82], kurz: [8, 120], fahrer: [114, 120], erledigt: [8, 156] },
    label: { dx: 18, dy: 4 },
    result: { x: 214, dy: 4, anchor: 'end' },
    below: null,
    names: { weiche: 'Dich fragen?', fahrer: 'Rücksprache' },
  },
};
const NAMES = { eingang: 'Eingang', stimmung: 'Stimmung', thema: 'Thema', kurz: 'Abkürzung', erledigt: 'Erledigt' };

const portrait = matchMedia('(max-width: 760px) and (orientation: portrait)');
const flat = matchMedia('(max-height: 520px)');

const NS = 'http://www.w3.org/2000/svg';
function shape(tag, attrs, text) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text) node.textContent = text;
  return node;
}
const envelope = (className) => {
  const g = shape('g', { class: `envelope ${className}` });
  g.append(shape('rect', { x: -13, y: -9, width: 26, height: 18, rx: 1.5 }), shape('path', { d: 'M-13-8.5 0 2.5 13-8.5' }));
  return g;
};

export function createDeskView(root) {
  const pad = el('div', 'pad');
  const title = el('h2', 'pad__title', 'Kundendienst');
  const sheet = el('div', 'letter');
  const caption = el('p', 'caption');
  caption.setAttribute('role', 'status');
  const flowBox = el('div', 'flow');
  pad.append(title, sheet, caption, flowBox);

  const shelf = el('div', 'shelf');
  const bins = {};
  for (const [kind, name] of Object.entries(KINDS)) {
    const bin = html(`<div class="bin bin--${kind}"><div class="bin__letters"></div><p><span></span><b>0</b></p></div>`);
    bin.querySelector('span').textContent = name;
    shelf.append(bin);
    bins[kind] = { stack: bin.firstElementChild, number: bin.querySelector('b'), count: 0 };
  }
  root.replaceChildren(pad, shelf);

  let layout;
  let flow; // SVG-Teile des aktuellen Layouts
  let version = -1;
  let shownCase = null;
  let desk = null;
  // Brief auf der Linie: Weg, Ist- und Zielposition in Pixeln entlang des Wegs.
  const token = { route: 'kurz', at: 0, goal: 0 };
  let last = performance.now();

  function buildFlow() {
    layout = portrait.matches ? LAYOUTS.wide : flat.matches ? LAYOUTS.small : LAYOUTS.tall;
    const [w, h] = layout.size;
    const svg = shape('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': 'Weg der Meldung durch den Kundendienst' });
    flow = { svg, routes: {}, nodes: {}, results: {} };
    for (const route of ['fahrer', 'kurz']) svg.append(shape('path', { class: 'track', d: layout[route] }));
    for (const route of ['fahrer', 'kurz']) {
      const trail = shape('path', { class: 'trail', d: layout[route] });
      svg.append(trail);
      const total = trail.getTotalLength();
      const stops = {};
      for (const [name, [x, y]] of Object.entries(layout.nodes)) {
        // Nächster Punkt auf dem Weg. Die Fahrer-Station liegt nur auf ihrem eigenen Weg.
        let best = Infinity;
        for (let i = 0; i <= 300; i++) {
          const p = trail.getPointAtLength((total * i) / 300);
          const d = (p.x - x) ** 2 + (p.y - y) ** 2;
          if (d < best - 0.01) {
            best = d;
            stops[name] = (total * i) / 300;
          }
        }
      }
      trail.style.strokeDasharray = `0 ${total + 10}`;
      flow.routes[route] = { trail, total, stops };
    }
    for (const [name, [x, y]] of Object.entries(layout.nodes)) {
      const node = name === 'weiche'
        ? shape('path', { class: 'node', d: `M${x} ${y - 9}l9 9-9 9-9-9z` })
        : shape('circle', { class: 'node', cx: x, cy: y, r: 6 });
      const place = name === 'fahrer' && layout.fahrerLabel ? layout.fahrerLabel : layout.label;
      const label = shape('text', { class: 'name', x: x + place.dx, y: y + place.dy, 'text-anchor': place.anchor ?? 'start' }, layout.names[name] ?? NAMES[name]);
      svg.append(node, label);
      flow.nodes[name] = { node, label };
      const spot = name === 'kurz' ? null : name === 'fahrer' ? layout.below : layout.result;
      if (!spot) continue;
      const result = shape('text', { class: 'result', x: spot.x ?? x + spot.dx, y: y + spot.dy, 'text-anchor': spot.anchor ?? 'start' });
      svg.append(result);
      flow.results[name] = result;
    }
    flow.waiting = envelope('envelope--waiting');
    flow.waiting.setAttribute('transform', `translate(${layout.nodes.fahrer})`);
    flow.queue = envelope('envelope--queue');
    flow.queue.setAttribute('transform', `translate(${layout.nodes.eingang[0] - 3} ${layout.nodes.eingang[1] - 3})`);
    flow.token = envelope('envelope--token');
    svg.append(flow.waiting, flow.queue, flow.token);
    flowBox.replaceChildren(svg);
    version = -1;
  }

  function showLetter(entry) {
    sheet.replaceChildren();
    sheet.className = 'letter';
    if (!entry) {
      sheet.classList.add('is-empty');
      return;
    }
    sheet.classList.add(`letter--${entry.kind}`);
    sheet.append(letterText(entry.parts), stamp(entry.kind));
    sheet.getBoundingClientRect(); // damit der Brief jedes Mal neu hereinrutscht
    sheet.classList.add('is-in');
  }

  const setResult = (name, text) => {
    if (flow.results[name]) flow.results[name].textContent = text;
  };

  const handled = () => Object.values(desk.counts).some((n) => n > 0);

  function sync() {
    const { focus, stage } = desk;
    const fresh = focus !== shownCase;
    if (fresh) {
      shownCase = focus;
      showLetter(focus);
    }
    const step = focus ? ORDER.indexOf(stage === 'kurz' || stage === 'fahrer' ? 'weg' : stage) : -1;
    sheet.classList.toggle('is-read', step >= 1);
    root.dataset.kind = focus && step >= 1 ? focus.kind : '';
    caption.textContent = focus ? desk.caption : desk.waiting.length ? 'Das klären wir mit dir am nächsten Halt.' : handled() ? 'Alles erledigt.' : 'Noch keine Meldungen.';

    const decided = step >= 3;
    const route = focus?.route ?? 'kurz';
    setResult('stimmung', step >= 1 ? TONE[focus.kind] : '');
    setResult('thema', step >= 2 ? focus.topic : '');
    setResult('weiche', decided ? (route === 'fahrer' ? 'ja' : 'nein') : '');
    setResult('fahrer', desk.waiting.length ? 'am nächsten Halt' : '');
    for (const [name, { node, label }] of Object.entries(flow.nodes)) {
      const index = ORDER.indexOf(name === 'kurz' || name === 'fahrer' ? 'weg' : name);
      const onRoute = name !== 'kurz' && name !== 'fahrer' ? true : name === route;
      const passed = focus && onRoute && index <= step;
      node.classList.toggle('is-passed', !!passed);
      label.classList.toggle('is-current', !!focus && onRoute && index === step);
    }

    // Der Brief springt nur zurück, wenn ein neuer kommt oder der Weg wechselt.
    if (focus) {
      const lane = decided ? route : 'kurz';
      const { stops } = flow.routes[lane];
      if (fresh) token.at = stage === 'erledigt' ? stops[route] : 0;
      token.route = lane;
      token.goal = stops[stage];
    }
    flow.token.classList.toggle('is-hidden', !focus);
    flow.token.classList.toggle('is-sorted', step >= 1);
    const parked = desk.waiting.some((c) => c !== focus);
    flow.waiting.classList.toggle('is-hidden', !parked);
    flow.nodes.fahrer.label.classList.toggle('is-waiting', desk.waiting.length > 0);
    flow.queue.classList.toggle('is-hidden', desk.queue === 0);

    for (const [kind, bin] of Object.entries(bins)) {
      const count = desk.counts[kind];
      if (count === bin.count) continue;
      if (count < bin.count) bin.stack.replaceChildren();
      while (bin.stack.children.length < count) bin.stack.append(el('i'));
      bin.count = count;
      bin.number.textContent = count;
    }
  }

  function draw() {
    const { trail, total } = flow.routes[token.route];
    const p = trail.getPointAtLength(token.at);
    flow.token.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
    for (const route of Object.values(flow.routes)) {
      const length = route.trail === trail && shownCase ? token.at : 0;
      route.trail.style.strokeDasharray = `${length.toFixed(1)} ${total + 400}`;
    }
  }

  buildFlow();
  portrait.addEventListener('change', buildFlow);
  flat.addEventListener('change', buildFlow);

  return {
    render(next) {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (next !== desk) version = -1; // neue Runde
      desk = next;
      const changed = desk.version !== version;
      if (changed) {
        version = desk.version;
        sync();
      }
      const gap = token.goal - token.at;
      if (Math.abs(gap) > 0.2) token.at += gap * Math.min(1, dt * 7);
      else if (!changed) return;
      draw();
    },
  };
}
