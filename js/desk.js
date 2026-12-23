// Der Kundendienst: nimmt Meldungen entgegen und führt sie Schritt für Schritt
// durch den Ablauf. Reine Logik, die Anzeige steckt in ui/deskView.js.
import { TYPES, CHANNELS, CAPTIONS, parseText, fill } from './messages.js';

// Sekunden pro Station. Bei Stau wird schneller sortiert.
const STAGE_TIME = { eingang: 1.7, stimmung: 2, thema: 1.5, weiche: 2.1, kurz: 1.9, fahrer: 2.1, erledigt: 1.1 };

export function createDesk({ random = Math.random, onDone = () => {} } = {}) {
  const queue = [];
  const answered = [];
  const cases = [];
  const seen = {}; // wie oft kam welche Art von Meldung
  const used = {}; // welche Textvarianten sind schon weg
  let nextId = 1;
  let left = 0;

  const state = {
    version: 0,
    focus: null,
    stage: 'eingang',
    caption: '',
    queue: 0,
    waiting: [],
    counts: { lob: 0, anregung: 0, beschwerde: 0 },
    handled: { kurz: 0, fahrer: 0 },
  };
  const touch = () => {
    state.queue = queue.length;
    state.version++;
  };

  function pickText(type) {
    const { texts } = TYPES[type];
    const free = texts.map((_, i) => i).filter((i) => !(used[type] ?? []).includes(i));
    const pool = free.length ? free : texts.map((_, i) => i);
    const i = pool[Math.floor(random() * pool.length)];
    used[type] = free.length ? [...(used[type] ?? []), i] : [i];
    return texts[i];
  }

  /** Neue Meldung. ctx hält fest, was wirklich passiert ist. */
  function post(type, ctx = {}) {
    const def = TYPES[type];
    seen[type] = (seen[type] ?? 0) + 1;
    const open = cases.some((c) => c.type === type && c.route === 'fahrer' && !c.outcome);
    const parts = parseText(pickText(type), ctx);
    const entry = {
      id: nextId++,
      type,
      ctx,
      kind: def.kind,
      topic: def.topic,
      channel: CHANNELS[Math.floor(random() * CHANNELS.length)],
      parts,
      text: parts.map((p) => (p.mark === 'name' ? '█████' : p.text)).join(''),
      confidence: 0.84 + random() * 0.14,
      outcome: '',
      verdict: null,
      ...def.route({ nth: seen[type], open }),
    };
    cases.push(entry);
    queue.push(entry);
    touch();
    return entry;
  }

  function enter(stage) {
    state.stage = stage;
    state.caption = CAPTIONS[stage](state.focus);
    left = STAGE_TIME[stage];
    if (stage === 'stimmung') state.counts[state.focus.kind]++;
    touch();
  }

  function finish(entry) {
    state.handled[entry.route]++;
    onDone(entry);
  }

  function advance() {
    const c = state.focus;
    switch (state.stage) {
      case 'eingang': return enter('stimmung');
      case 'stimmung': return enter('thema');
      case 'thema': return enter('weiche');
      case 'weiche':
        enter(c.route);
        if (c.route === 'fahrer') state.waiting.push(c);
        return touch();
      case 'kurz':
        finish(c);
        return enter('erledigt');
      default: // fahrer (Brief bleibt liegen) oder erledigt
        state.focus = null;
        state.caption = '';
        return touch();
    }
  }

  function update(dt) {
    if (!state.focus) {
      if (answered.length) {
        state.focus = answered.shift();
        enter('erledigt');
        left = 2;
      } else if (queue.length) {
        state.focus = queue.shift();
        enter('eingang');
      }
      return;
    }
    left -= dt * Math.min(2, 1 + queue.length * 0.3);
    if (left <= 0) advance();
  }

  /** Offene Rückfrage an die Person am Steuer, sonst null. */
  function question() {
    const c = state.waiting[0];
    if (!c) return null;
    const def = TYPES[c.type];
    return { case: c, prompt: fill(def.prompt, c.ctx), options: def.options.map((o) => o.text) };
  }

  /** Antwort auf eine Rückfrage. verdict: 'geklaert' | 'ehrlich' | 'ausrede' */
  function answer(entry, index) {
    const option = TYPES[entry.type].options[index];
    let result;
    if (option.honest) {
      entry.verdict = 'ehrlich';
      entry.outcome = 'Mit deiner Entschuldigung beantwortet.';
      result = { tone: 'ok', title: 'Danke für die Ehrlichkeit', text: 'Deine Entschuldigung geht so raus. Der Fall zählt nur noch halb.' };
    } else if (option.check && entry.ctx[option.check]) {
      entry.verdict = 'geklaert';
      entry.outcome = 'Mit deiner Erklärung geklärt.';
      result = { tone: 'gut', title: 'Das erklärt es', text: `${option.yes} Der Fall ist geklärt. Ohne dich hätten wir das nicht gewusst.` };
    } else {
      entry.verdict = 'ausrede';
      entry.outcome = 'Deine Erklärung hat nicht überzeugt.';
      result = { tone: 'schlecht', title: 'Das überzeugt nicht', text: `${option.no} Der Fall zählt jetzt mehr.` };
    }
    state.waiting.splice(state.waiting.indexOf(entry), 1);
    finish(entry);
    answered.push(entry);
    touch();
    return result;
  }

  /** Alles, was noch unterwegs ist, sofort bis zur Weiche bringen (Feierabend). */
  function flush() {
    let guard = 1000;
    while ((state.focus || queue.length || answered.length) && guard--) update(1);
  }

  return { state, cases, post, update, question, answer, flush };
}
