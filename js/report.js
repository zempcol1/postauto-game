// Rechnet eine Fahrt in Schulnoten um (6 = sehr gut, 1 = sehr schlecht).
const half = (n) => Math.round(Math.max(1, Math.min(6, n)) * 2) / 2;
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
const count = (n, one, many) => `${n === 0 ? 'keine' : n} ${n === 1 ? one : many}`;

const tally = (cases, field, values) =>
  Object.fromEntries(values.map((v) => [v, cases.filter((c) => c[field] === v).length]));

const VERDICTS = [
  [5.75, 'Die Fahrgäste möchten dich adoptieren.'],
  [5, 'Sehr gut. Der Kundendienst kennt dich fast nur vom Lob.'],
  [4.25, 'Gut gefahren. Der Kafi hat Verständnis.'],
  [4, 'Genügend. Du darfst morgen wieder fahren.'],
  [3, 'Ungenügend. Der Kundendienst hatte heute einen langen Tag.'],
  [0, 'Bitte melde dich in der Garage. Lass die Schlüssel stecken.'],
];

// Eine geklärte Beschwerde zählt nicht, eine ehrliche halb, eine Ausrede stärker.
const WEIGHT = { geklaert: 0, ehrlich: 0.5, ausrede: 1.4 };

export function createReport({ stats, coffee, cases }) {
  const weight = (types, base) =>
    cases.filter((c) => types.includes(c.type)).reduce((n, c) => n + base * (WEIGHT[c.verdict] ?? 1), 0);

  const lateness = mean(stats.delays);
  let time = 6 - Math.max(0, lateness - 0.25) * 1.3;
  if (!stats.trainCaught) time = Math.min(3.5, time) - 0.5 * weight(['trainMissed'], 1);
  const driving = 6 - weight(['brake'], 0.7) - weight(['curve', 'offroad'], 0.5) - weight(['cowHit', 'crash', 'tractorHit'], 1.4);
  const dirt = mean(stats.dirtAtStops);
  const stopping = 6 - weight(['missed'], 1.4) - weight(['left'], 1) - weight(['runnerLeft'], 0.7) - stats.overshoot * 0.4;

  const subjects = [
    {
      name: 'Pünktlichkeit',
      grade: half(time),
      note: stats.trainCaught ? 'Anschluss erreicht' : 'Anschluss verpasst',
    },
    {
      name: 'Fahrstil',
      grade: half(driving),
      note: `${count(stats.brakes, 'Notbremsung', 'Notbremsungen')}, Kafi noch ${Math.round(coffee * 100)} % voll`,
    },
    {
      name: 'Haltestellen',
      grade: half(stopping),
      note: `${stats.boarded} von ${stats.expected} Leuten mitgenommen`,
    },
    {
      name: 'Sauberkeit',
      grade: half(6 - dirt * 4.5),
      note: dirt < 0.15 ? 'Der Bus ist noch gelb' : dirt < 0.5 ? 'Etwas Matsch' : 'Gelb nur noch auf dem Papier',
    },
  ];

  const asked = cases.filter((c) => c.verdict);
  if (asked.length) {
    const lies = asked.filter((c) => c.verdict === 'ausrede').length;
    subjects.push({
      name: 'Betragen',
      grade: half(6 - lies * 1.5),
      note: lies ? `${count(lies, 'Ausrede', 'Ausreden')} im Kundendienst` : 'Ehrliche Antworten im Kundendienst',
    });
  }

  // Der Bus soll gelb sein. Wichtiger ist, dass alle heil und rechtzeitig ankommen.
  const share = { Sauberkeit: 0.6, Betragen: 0.6 };
  const sum = subjects.reduce((n, s) => n + s.grade * (share[s.name] ?? 1), 0);
  const parts = subjects.reduce((n, s) => n + (share[s.name] ?? 1), 0);
  const grade = half(Math.min(stats.trainCaught ? 6 : 4.5, sum / parts));
  return {
    grade,
    subjects,
    verdict: VERDICTS.find(([min]) => grade >= min)[1],
    trainCaught: stats.trainCaught,
    // Direkt aus den Fällen gezählt, damit auch noch offene Rückfragen dabei sind.
    counts: tally(cases, 'kind', ['lob', 'anregung', 'beschwerde']),
    handled: tally(cases, 'route', ['kurz', 'fahrer']),
    cases: cases.map(({ kind, topic, route, target, text, outcome }) => ({ kind, topic, route, target, text, outcome })),
  };
}
