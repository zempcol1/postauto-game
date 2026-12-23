// Tastatur und Touch-Tasten. input wird von der Simulation gelesen.
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'stop',
};
const TAPS = { KeyH: 'horn', KeyM: 'mute' };

export function createInput({ onTap }) {
  const input = { left: false, right: false, gas: false, brake: false, stop: false };
  const holders = {}; // control → Menge der Tasten und Finger, die gerade drücken
  let enabled = false;

  const set = (control, source, down) => {
    const held = (holders[control] ??= new Set());
    if (down) held.add(source);
    else held.delete(source);
    input[control] = enabled && held.size > 0;
  };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const control = KEYS[e.code];
    if (control) {
      if (!enabled) return; // in Dialogen gehören die Tasten den Knöpfen
      e.preventDefault();
      set(control, e.code, true);
    } else if (TAPS[e.code] && !e.repeat) onTap(TAPS[e.code]);
  });
  addEventListener('keyup', (e) => {
    if (KEYS[e.code]) set(KEYS[e.code], e.code, false);
  });

  for (const button of document.querySelectorAll('[data-control]')) {
    const { control } = button.dataset;
    if (!(control in input)) {
      button.addEventListener('click', () => {
        onTap(control);
        button.blur(); // sonst löst die Leertaste den Knopf gleich nochmals aus
      });
      continue;
    }
    const release = (e) => {
      set(control, e.pointerId, false);
      button.classList.remove('is-down');
    };
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      set(control, e.pointerId, true);
      button.classList.add('is-down');
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, release);
    button.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  const releaseAll = () => {
    for (const control of Object.keys(input)) {
      holders[control]?.clear();
      input[control] = false;
    }
  };
  addEventListener('blur', releaseAll);

  return {
    input,
    setEnabled(on) {
      enabled = on;
      releaseAll();
    },
  };
}
