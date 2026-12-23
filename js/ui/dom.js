// Kleine Helfer und die Briefteile, die Kundendienst und Bildschirme teilen.
export const KINDS = { lob: 'Lob', anregung: 'Anregung', beschwerde: 'Beschwerde' };

export function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** Festes Markup ohne fremde Inhalte. */
export function html(markup) {
  const template = document.createElement('template');
  template.innerHTML = markup.trim();
  return template.content.firstElementChild;
}

/** Meldungstext, Signalwörter als <mark>. */
export function letterText(parts) {
  const p = el('p', 'letter__text');
  for (const part of parts) p.append(part.mark ? el('mark', '', part.text) : part.text);
  return p;
}

export const stamp = (kind) => el('span', `stamp stamp--${kind}`, KINDS[kind]);
