// Alle Geräusche entstehen im Browser, es gibt keine Audiodateien.
export function createAudio() {
  let ctx = null;
  let master;
  let noise;
  let engine;
  let muted = false;
  try {
    muted = localStorage.getItem('festhalten.stumm') === '1';
  } catch { /* privater Modus: dann eben ohne Gedächtnis */ }

  function start() {
    if (ctx) return ctx.resume();
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!Context) return undefined;
    ctx = new Context();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.7;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // Motor: zwei verstimmte Sägezähne durch einen Tiefpass, dazu Fahrtwind.
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    filter.connect(gain).connect(master);
    const voices = [1, 1.51].map((ratio) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 40 * ratio;
      osc.connect(filter);
      osc.start();
      return { osc, ratio };
    });
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 500;
    const wind = ctx.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    wind.connect(windFilter).connect(windGain).connect(master);
    wind.start();
    engine = { gain, filter, voices, windGain };
    return undefined;
  }

  function tone(freq, at, length, { type = 'sine', volume = 0.2, slide = freq, attack = 0.012, cutoff = 6000 } = {}) {
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + attack);
    gain.gain.setValueAtTime(volume, t + length * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(filter).connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  function hiss(at, length, { from = 2000, to = from, volume = 0.2, q = 1 } = {}) {
    const t = ctx.currentTime + at;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(filter).connect(gain).connect(master);
    source.start(t);
    source.stop(t + length);
  }

  const brass = (freq, at, length) => {
    tone(freq, at, length, { type: 'sawtooth', volume: 0.16, attack: 0.04, cutoff: 1500 });
    tone(freq * 1.004, at, length, { type: 'square', volume: 0.06, attack: 0.05, cutoff: 1100 });
  };

  const SOUNDS = {
    // Eigenes kleines Signal, nicht das Original.
    horn: () => [[392, 0, 0.2], [523, 0.2, 0.2], [392, 0.4, 0.18], [659, 0.58, 0.55]].forEach((n) => brass(...n)),
    moo: () => {
      tone(170, 0, 0.35, { type: 'sawtooth', slide: 150, volume: 0.15, cutoff: 500, attack: 0.1 });
      tone(150, 0.3, 0.9, { type: 'sawtooth', slide: 105, volume: 0.22, cutoff: 700, attack: 0.1 });
    },
    bells: () => [0, 0.22, 0.5, 0.63, 0.95].forEach((t, i) => tone(720 + (i % 3) * 130, t, 0.35, { type: 'triangle', volume: 0.07 })),
    screech: () => {
      hiss(0, 0.55, { from: 2600, to: 1500, volume: 0.22, q: 6 });
      tone(1500, 0, 0.45, { type: 'sawtooth', slide: 900, volume: 0.04 });
    },
    spill: () => hiss(0.1, 0.3, { from: 900, to: 300, volume: 0.3, q: 2 }),
    splash: () => hiss(0, 0.4, { from: 700, to: 180, volume: 0.5, q: 0.8 }),
    bump: () => {
      tone(110, 0, 0.3, { type: 'square', slide: 40, volume: 0.35, cutoff: 500 });
      hiss(0, 0.25, { from: 1200, to: 300, volume: 0.4 });
    },
    doors: () => hiss(0, 0.5, { from: 3500, to: 1800, volume: 0.12, q: 0.7 }),
    chime: () => [[660, 0], [880, 0.16]].forEach(([f, t]) => tone(f, t, 0.4, { volume: 0.12 })),
    stampGood: () => {
      tone(150, 0, 0.09, { type: 'square', slide: 70, volume: 0.2, cutoff: 700 });
      tone(784, 0.06, 0.25, { type: 'triangle', volume: 0.07 });
    },
    stamp: () => tone(140, 0, 0.1, { type: 'square', slide: 60, volume: 0.24, cutoff: 700 }),
    cheer: () => [880, 1046, 1175, 1318].forEach((f, i) => tone(f, i * 0.07, 0.3, { type: 'triangle', slide: f * 1.2, volume: 0.06 })),
    ask: () => [[587, 0], [587, 0.18], [784, 0.36]].forEach(([f, t]) => tone(f, t, 0.22, { type: 'triangle', volume: 0.13 })),
    train: () => [[311, 0], [415, 0.28], [523, 0.56]].forEach(([f, t]) => tone(f, t, 0.5, { type: 'square', volume: 0.07, cutoff: 1300 })),
    fanfare: () => [[523, 0, 0.18], [659, 0.18, 0.18], [784, 0.36, 0.18], [1046, 0.54, 0.6]].forEach((n) => brass(...n)),
  };

  return {
    start,
    play(name) {
      if (ctx && !muted) SOUNDS[name]?.();
    },
    engine(speed, gas) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const gear = speed < 6 ? speed / 6 : speed < 13 ? (speed - 3) / 10 : (speed - 7) / 16;
      const rpm = 34 + gear * 42 + gas * 5;
      for (const { osc, ratio } of engine.voices) osc.frequency.setTargetAtTime(rpm * ratio, t, 0.08);
      engine.filter.frequency.setTargetAtTime(170 + gas * 160 + speed * 8, t, 0.1);
      engine.gain.gain.setTargetAtTime(0.1 + gas * 0.07, t, 0.1);
      engine.windGain.gain.setTargetAtTime((speed / 23) ** 2 * 0.06, t, 0.2);
    },
    quiet() {
      if (!ctx) return;
      engine.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      engine.windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
    },
    get muted() {
      return muted;
    },
    toggle() {
      muted = !muted;
      if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.02);
      try {
        localStorage.setItem('festhalten.stumm', muted ? '1' : '0');
      } catch { /* siehe oben */ }
      return muted;
    },
  };
}
