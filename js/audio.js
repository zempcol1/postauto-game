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

    engine = createEngine();
    return undefined;
  }

  // Ein Linienbus: gedämpftes, gleichmässiges Brummen, darüber leises Nageln
  // des Diesels, ein feines Surren vom Getriebe und das Rollen der Reifen.
  function createEngine() {
    const node = (type, frequency, q = 0.7) => {
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      return filter;
    };
    const osc = (type, frequency) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = frequency;
      o.start();
      return o;
    };
    const silent = () => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(master);
      return g;
    };
    const hiss = () => {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      source.start();
      return source;
    };

    const hum = silent();
    const base = osc('triangle', 58);
    const upper = osc('sine', 116);
    base.connect(node('lowpass', 420)).connect(hum);
    upper.connect(hum);

    // Nageln: Rauschen, das im Takt der Zündungen an- und abschwillt.
    const clatter = silent();
    const beat = ctx.createGain();
    beat.gain.value = 0.5;
    const pulse = osc('sine', 29);
    const depth = ctx.createGain();
    depth.gain.value = 0.45;
    pulse.connect(depth).connect(beat.gain);
    hiss().connect(node('bandpass', 620, 0.9)).connect(beat).connect(clatter);

    const whine = silent();
    const gear = osc('sine', 240);
    gear.connect(whine);

    const tyres = silent();
    hiss().connect(node('lowpass', 380)).connect(tyres);
    return { base, upper, pulse, gear, hum, clatter, whine, tyres };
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
    scrub: () => {
      for (let i = 0; i < 9; i++) hiss(i * 0.21, 0.15, i % 2 ? { from: 1500, to: 2600, volume: 0.13 } : { from: 2600, to: 1500, volume: 0.13 });
    },
    bump: () => {
      tone(110, 0, 0.3, { type: 'square', slide: 40, volume: 0.35, cutoff: 500 });
      hiss(0, 0.25, { from: 1200, to: 300, volume: 0.4 });
    },
    // Blech, Glas und eine Radkappe, die davonrollt.
    krach: () => {
      tone(95, 0, 0.45, { type: 'square', slide: 32, volume: 0.5, cutoff: 420 });
      hiss(0, 0.5, { from: 3200, to: 400, volume: 0.6, q: 0.5 });
      for (const [f, t] of [[523, 0.02], [741, 0.05], [1187, 0.09], [1663, 0.15]]) tone(f, t, 0.5, { type: 'triangle', slide: f * 0.96, volume: 0.1 });
      for (let i = 0, t = 0.8; i < 11; i++, t += 0.17 * 0.86 ** i) tone(1900 + (i % 2) * 260, t, 0.09, { type: 'triangle', volume: 0.05 });
    },
    hupe: () => [[415, 0.35], [523, 0.35]].forEach(([f, t]) => tone(f, t, 1.1, { type: 'square', slide: f * 0.72, volume: 0.09, cutoff: 1500 })),
    boing: () => {
      tone(140, 0, 0.3, { type: 'triangle', slide: 620, volume: 0.3 });
      tone(640, 0.28, 1.1, { type: 'sine', slide: 180, volume: 0.12 });
      tone(180, 1.45, 0.25, { type: 'triangle', slide: 90, volume: 0.35 });
    },
    // Druckluft: kurzes Zischen, dann die Türen.
    doors: () => {
      hiss(0, 0.28, { from: 5200, to: 3800, volume: 0.16, q: 0.6 });
      hiss(0.35, 0.5, { from: 2600, to: 1500, volume: 0.09, q: 0.7 });
    },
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
      const set = (param, value, time = 0.25) => param.setTargetAtTime(value, t, time);
      const ratio = Math.min(1, speed / 17);
      // Automatikgetriebe: die Drehzahl ändert sich nur wenig und weich.
      const rpm = 1 + gas * 0.28 + ratio * 0.22;
      set(engine.base.frequency, 58 * rpm);
      set(engine.upper.frequency, 116 * rpm);
      set(engine.pulse.frequency, 29 * rpm);
      set(engine.gear.frequency, 230 + speed * 26);
      set(engine.hum.gain, 0.1 + gas * 0.05);
      set(engine.clatter.gain, 0.1 + gas * 0.07);
      set(engine.whine.gain, 0.012 * ratio);
      set(engine.tyres.gain, 0.16 * ratio * ratio);
    },
    quiet() {
      if (!ctx) return;
      for (const part of [engine.hum, engine.clatter, engine.whine, engine.tyres]) part.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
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
