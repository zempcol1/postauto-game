// Startplakat, Rückfrage, Antwort und Zeugnis. Immer nur ein Bild gleichzeitig.
import { el, html, KINDS, letterText, stamp } from './dom.js';

const ANSWER_MS = 7000; // danach geht es ohne Klick weiter
const GUARD_MS = 350; // Tasten aus dem Fahren nicht als Antwort werten

const mark = (n) => n.toFixed(1).replace('.0', '');

export function createScreens(root) {
  let leave = null; // räumt das aktuelle Bild auf

  /** name steuert die Gestaltung und steht als data-screen am body. */
  function show(name, screen, onKey) {
    close();
    screen.classList.add('screen', `screen--${name}`);
    screen.setAttribute('role', 'dialog');
    screen.setAttribute('aria-modal', 'true');
    screen.setAttribute('aria-labelledby', 'screen-title');
    screen.tabIndex = -1;
    root.append(screen);
    document.body.dataset.screen = name;

    const behind = ['controls', 'hud'].map((id) => document.getElementById(id));
    for (const node of behind) node.inert = true;
    const opened = performance.now();
    const keydown = (event) => {
      if (!event.repeat && performance.now() - opened > GUARD_MS) onKey?.(event);
    };
    addEventListener('keydown', keydown);
    // Fokus aufs Bild statt auf einen Knopf: Wer gerade die Leertaste drückt
    // (Notbremse), soll damit nichts auswählen.
    screen.focus({ preventScroll: true });

    leave = () => {
      removeEventListener('keydown', keydown);
      for (const node of behind) node.inert = false;
      screen.remove();
    };
  }

  function close() {
    const run = leave;
    leave = null;
    run?.();
    delete document.body.dataset.screen;
  }

  const heading = (tag, className, text) => {
    const node = el(tag, className, text);
    node.id = 'screen-title';
    return node;
  };
  const button = (className, text, onClick) => {
    const node = el('button', className, text);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  };

  function start({ best } = {}, onStart) {
    const screen = el('section');
    const title = heading('h1', 'poster__title', '');
    title.append(el('span', '', 'Bitte'), ' ', el('span', '', 'festhalten!'));
    const text = el('div');
    text.append(el('p', 'poster__text', 'Bring alle rechtzeitig zur S-Bahn. Und verschütte den Kafi nicht.'));
    if (best) text.append(el('small', 'poster__note', `Deine Bestnote: ${mark(best)}`));
    const foot = el('div', 'poster__foot');
    foot.append(text, button('button', 'Losfahren', onStart));
    screen.append(title, foot);
    show('start', screen, (event) => {
      if (event.key === 'Enter' && event.target.tagName !== 'BUTTON') onStart();
    });
  }

  function question(q, onPick) {
    const screen = el('section');
    const form = el('div', 'form');
    const quote = el('blockquote', `form__letter letter--${q.case.kind} is-read`);
    quote.append(letterText(q.case.parts));
    const answers = el('ol', 'form__answers');
    q.options.forEach((text, i) => {
      const item = el('li');
      item.append(button('answer', text, () => onPick(i)));
      answers.append(item);
    });
    form.append(el('p', 'form__from', 'Rücksprache mit dem Kundendienst'), quote, heading('h2', 'form__prompt', q.prompt), answers);
    screen.append(form);
    show('question', screen, (event) => {
      const i = ['1', '2', '3'].indexOf(event.key);
      if (i >= 0 && i < q.options.length) onPick(i);
    });
  }

  function answer(result, onClose) {
    const screen = el('section');
    const form = el('div', 'form form--answer');
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      onClose();
    };
    const timer = setTimeout(finish, ANSWER_MS);
    form.append(heading('h2', `form__verdict form__verdict--${result.tone}`, result.title), el('p', 'form__text', result.text), button('button', 'Weiterfahren', finish));
    screen.append(form);
    show('answer', screen, (event) => {
      if (event.key === 'Enter' && event.target.tagName !== 'BUTTON') finish();
    });
  }

  function report(r, onAgain) {
    const screen = el('section');
    const paper = el('div', 'zeugnis');
    const rows = el('dl', 'zeugnis__rows');
    for (const s of r.subjects) {
      const row = el('div', s.grade < 4 ? 'is-low' : '');
      const name = el('dt', '', s.name);
      name.append(el('small', '', s.note));
      row.append(name, el('dd', '', mark(s.grade)));
      rows.append(row);
    }
    paper.append(
      heading('h1', 'zeugnis__title', 'Zeugnis'),
      el('p', `zeugnis__grade${r.grade < 4 ? ' is-low' : ''}`, mark(r.grade)),
      el('p', 'zeugnis__verdict', r.verdict),
      rows,
      button('button', 'Nochmals fahren', onAgain),
      el('p', 'zeugnis__best', r.isBest ? 'Neue Bestnote!' : `Bestnote ${mark(r.best)}. Die 6 ist die beste Note.`),
    );

    const post = el('div', 'post');
    const total = r.handled.kurz + r.handled.fahrer;
    const n = r.handled.fahrer;
    const asked = n === 0 ? 'Rücksprache mit dir brauchte es nie.' : `${n === 1 ? 'Eine brauchte' : `${n} brauchten`} Rücksprache mit dir, weil es schwer war oder sich wiederholt hat.`;
    post.append(
      el('h2', 'post__title', `${total} Meldungen, ${n ? r.handled.kurz : 'alle'} über die Abkürzung`),
      el('p', 'post__text', `Was ein Team oder eine Standardantwort lösen kann, geht über die Abkürzung und stört niemanden am Steuer. ${asked}`),
    );
    const list = el('ul', 'post__list');
    for (const c of r.cases) {
      const item = el('li', `post__item post__item--${c.kind}`);
      const way = el('p', 'post__way');
      way.append(el('b', '', KINDS[c.kind]), ` ${c.topic}`, html('<span aria-hidden="true">→</span>'), c.route === 'fahrer' ? 'Rücksprache mit dir' : c.target);
      item.append(way, el('p', 'post__quote', c.text), el('p', 'post__outcome', c.outcome));
      list.append(item);
    }
    post.append(list);
    screen.append(paper, post);
    show('report', screen, (event) => {
      if (event.key === 'Enter' && event.target.tagName !== 'BUTTON') onAgain();
    });
    screen.scrollTop = 0;
  }

  return { start, question, answer, report, close };
}
