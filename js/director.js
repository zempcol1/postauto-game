// Regie: verbindet Fahrt und Kundendienst. Hier steht, welches Ereignis auf
// der Strasse welche Meldung auslöst.
import { createSim } from './sim.js';
import { createDesk } from './desk.js';
import { createReport } from './report.js';

// Diese Ereignisse werden eins zu eins zu einer Meldung.
const DIRECT = new Set([
  'brake', 'curve', 'offroad', 'cowHit', 'crash', 'tractorHit', 'missed', 'left', 'runnerLeft',
  'overshoot', 'horn', 'idle', 'kids', 'cowWait', 'waited',
]);
// Anregungen kommen unabhängig von der Fahrweise.
const IDEAS_AT = [40, 1010];

export function createRound({ random = Math.random, onEvent = () => {} } = {}) {
  let praiseTurn = random() < 0.5;
  let cleaningOrdered = false;
  let ideas = 0;

  const desk = createDesk({
    random,
    onDone: (entry) => {
      if (entry.type === 'dirty') sim.sendCleaners();
      onEvent('caseDone', entry);
    },
  });
  const sim = createSim({
    random,
    emit: (name, data = {}) => {
      if (DIRECT.has(name)) desk.post(name, data);
      if (name === 'cleaners') cleaningOrdered = false;
      if (name === 'depart') afterStop(data);
      if (name === 'terminus') afterTerminus(data);
      onEvent(name, data);
    },
  });

  function complain(dirt) {
    if (dirt < 0.5 || cleaningOrdered) return false;
    cleaningOrdered = true;
    desk.post('dirty');
    return true;
  }

  // Pro Halt höchstens eine Beschwerde und ein Lob, sonst wird es zu viel.
  function afterStop({ stop, delay, ahead, smooth, dirt, complete }) {
    if (!complain(dirt)) {
      if (delay > 1) desk.post('late', { stop, minutes: Math.round(delay) });
      else if (ahead > 0.9) desk.post('early', { stop });
    }
    if (!complete) return;
    const punctual = Math.abs(delay) < 0.6;
    if (smooth && (praiseTurn || !punctual)) desk.post('smooth', { stop });
    else if (punctual) desk.post('onTime', { stop });
    praiseTurn = !praiseTurn;
  }

  function afterTerminus({ caught, dirt, ...context }) {
    desk.post(caught ? 'trainCaught' : 'trainMissed', context);
    if (dirt < 0.15) desk.post('clean');
    else complain(dirt);
  }

  function update(dt, input) {
    sim.update(dt, input);
    desk.update(dt * (sim.state.phase === 'arrived' ? 1.6 : 1));
    if (ideas < IDEAS_AT.length && sim.state.bus.s > IDEAS_AT[ideas]) {
      ideas++;
      desk.post('idea');
    }
  }

  const report = () =>
    createReport({
      stats: sim.state.stats,
      coffee: sim.state.bus.coffee,
      cases: desk.cases,
      counts: desk.state.counts,
      handled: desk.state.handled,
    });

  return { sim, desk, update, report };
}
