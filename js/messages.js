// Alle Texte und Regeln des Kundendienstes an einem Ort.
//
// Markierungen im Meldungstext:
//   [[Name]]      wird im Eingang geschwärzt
//   {{Signal}}    Worte, an denen die Stimmung erkannt wird
//   %stop% %n%    werden mit dem Zusammenhang gefüllt

export const CHANNELS = ['Kontaktformular', 'App', 'E-Mail', 'Postkarte', 'Telefonnotiz'];

const DRIVER = 'Fahrpersonal';
const AUTO = 'Automatische Antwort';

/**
 * Wohin geht eine Meldung? nth: der wievielte Fall dieser Art, open: liegt
 * schon ein gleicher Fall beim Fahrpersonal.
 */
const always = (route, target, reason, outcome) => () => ({ route, target, reason, outcome });

const onlyDriverKnows = () => ({
  route: 'fahrer',
  target: DRIVER,
  reason: 'Was hier passiert ist, weiss nur, wer am Steuer sass.',
});

const repeatOffence = ({ nth, open }) => {
  if (open) {
    return {
      route: 'kurz',
      target: 'Bestehender Fall',
      reason: 'Dazu läuft schon eine Rückfrage. Einmal fragen reicht.',
      outcome: 'Zum offenen Fall gelegt.',
    };
  }
  if (nth > 1) {
    return {
      route: 'fahrer',
      target: DRIVER,
      reason: `Schon der ${nth}. Fall dieser Art. Das klären wir mit dir.`,
    };
  }
  return {
    route: 'kurz',
    target: AUTO,
    reason: 'Erster Fall, niemand verletzt. Dafür stören wir dich nicht.',
    outcome: 'Entschuldigung ist verschickt.',
  };
};

const praise = always(
  'kurz',
  'Dank und Info ans Team',
  'Lob braucht keine Abklärung.',
  'Dank ist verschickt, das Team weiss Bescheid.',
);
const idea = always(
  'kurz',
  'Angebotsplanung',
  'Eine Idee fürs Angebot. Mit deiner Fahrt hat sie nichts zu tun.',
  'Liegt bei der Angebotsplanung.',
);

export const TYPES = {
  // --- Beschwerden -------------------------------------------------------
  brake: {
    kind: 'beschwerde',
    topic: 'Fahrstil',
    route: repeatOffence,
    texts: [
      'Bei der {{Vollbremsung}} ist mein Kafi {{auf der Hose gelandet}}. Es war die gute Hose. [[Beat Kummer, Sitz 14]]',
      'Ich stand, dann {{flog ich}}, dann sass ich. Geplant war nur das Letzte. [[Trudi Wenger, Oberchäswil]]',
      'Meine Einkaufstasche ist beim Bremsen {{ohne mich weitergefahren}}. Die Eier sind {{hinüber}}. [[Margrit Aeschlimann]]',
    ],
    prompt: 'Mehrere Fahrgäste melden harte Bremsungen. Was war da los?',
    options: [
      { text: 'Ich habe zu spät gebremst. Das tut mir leid.', honest: true },
      { text: 'Kühe auf der Strasse. Ich musste.', check: 'cow', yes: 'Die Fahrdaten zeigen Kühe auf der Strasse.', no: 'Laut Fahrdaten war die Strasse leer. Auch die Kühe streiten es ab.' },
      { text: 'Ich wollte nur die Bremsen testen.', no: 'Das macht die Werkstatt, und zwar ohne Fahrgäste.' },
    ],
  },
  curve: {
    kind: 'beschwerde',
    topic: 'Fahrstil',
    route: repeatOffence,
    texts: [
      'In der Kurve {{klebte ich am Fenster}}. Aussicht schön, Tempo {{daneben}}. [[Familie Rüegg]]',
      'Mein Gipfeli ist in der Kurve {{auf die andere Seite gerutscht}}. Dort hat es jemand gegessen. {{Zu schnell!}} [[Urs Lüthi]]',
      'Kurven sind schön, aber {{bitte nicht so}}. Mir ist jetzt noch {{schlecht}}. [[Corinne F., Klasse 4b]]',
    ],
    prompt: 'Es heisst, du seist zu schnell in die Kurven gefahren. Stimmt das?',
    options: [
      { text: 'Ja, das war zu schnell. Ich nehme es ruhiger.', honest: true },
      { text: 'Ich war spät dran und wollte den Zug erreichen.', check: 'late', yes: 'Die Verspätung ist belegt. Zu schnell war es trotzdem.', no: 'Laut Betriebsdaten warst du pünktlich.' },
      { text: 'Die Kurve war enger als gestern.', no: 'Die Kurve wurde 1961 gebaut und seither nicht bewegt.' },
    ],
  },
  offroad: {
    kind: 'beschwerde',
    topic: 'Fahrstil',
    route: repeatOffence,
    texts: [
      'Seit wann führt die Linie {{durch meine Wiese}}? Das Gras war {{noch nicht gemäht}}. [[Ueli Stucki, Landwirt]]',
      'Rechts war die Strasse, wir waren {{noch weiter rechts}}. Es hat {{furchtbar gerumpelt}}. [[Heidi Zbinden]]',
    ],
    prompt: 'Der Bus war neben der Fahrbahn. Wie kam es dazu?',
    options: [
      { text: 'Ich war unkonzentriert. Kommt nicht mehr vor.', honest: true },
      { text: 'Ich bin einem Auto ausgewichen.', check: 'traffic', yes: 'Die Fahrdaten zeigen Gegenverkehr an dieser Stelle.', no: 'Laut Fahrdaten kam dir niemand entgegen.' },
      { text: 'Das war eine Abkürzung.', no: 'Abkürzungen gibt es nur im Kundendienst.' },
    ],
  },
  cowHit: {
    kind: 'beschwerde',
    topic: 'Fahrstil',
    route: onlyDriverKnows,
    texts: [
      'Ihr Bus hat das Flöckli {{angestupst}}! Es geht ihr gut, aber sie ist {{beleidigt}} und gibt heute {{keine Milch}}. [[Hansueli Gfeller, Landwirt]]',
    ],
    prompt: 'Flöckli ist unverletzt, aber beleidigt. Was sagst du dazu?',
    options: [
      { text: 'Ich war zu schnell für die Weide. Entschuldigung an Flöckli.', honest: true },
      { text: 'Ich habe das Posthorn benutzt, sie ging nicht weg.', check: 'horn', yes: 'Das Posthorn ist im ganzen Tal gehört worden.', no: 'Im Tal hat niemand ein Posthorn gehört.' },
      { text: 'Flöckli hatte keinen Vortritt.', no: 'Flöckli hat immer Vortritt.' },
    ],
  },
  crash: {
    kind: 'beschwerde',
    topic: 'Fahrstil',
    route: onlyDriverKnows,
    texts: [
      'Ihr Bus kam mir {{auf meiner Spur}} entgegen. Mein Aussenspiegel {{liegt jetzt im Bach}}. [[Sandra Brunner, BE 48 213]]',
    ],
    prompt: 'Du bist mit einem Auto zusammengestossen. Wie ist das passiert?',
    options: [
      { text: 'Ich war auf der Gegenspur. Mein Fehler.', honest: true },
      { text: 'Ich habe einen Traktor überholt.', check: 'tractor', yes: 'Der Traktor ist belegt. Überholen bei Gegenverkehr war trotzdem keine gute Idee.', no: 'Weit und breit war kein Traktor unterwegs.' },
      { text: 'In England wäre das richtig gewesen.', no: 'Die Linie 42 fährt nicht bis England.' },
    ],
  },
  tractorHit: {
    kind: 'beschwerde',
    topic: 'Fahrstil',
    route: onlyDriverKnows,
    texts: [
      '{{Von hinten angefahren!}} Mein Fass ist {{voll Gülle}}. Das hätte für alle {{anders ausgehen}} können. [[Res Wüthrich]]',
    ],
    prompt: 'Du bist auf einen Traktor aufgefahren. Was ist passiert?',
    options: [
      { text: 'Zu wenig Abstand. Das war mein Fehler.', honest: true },
      { text: 'Ich war spät dran.', check: 'late', yes: 'Die Verspätung ist belegt. Der Abstand war trotzdem zu klein.', no: 'Laut Betriebsdaten warst du pünktlich.' },
      { text: 'Ich wollte ihn anschieben.', no: 'Er hatte nicht darum gebeten.' },
    ],
  },
  missed: {
    kind: 'beschwerde',
    topic: 'Haltestelle',
    route: onlyDriverKnows,
    texts: [
      'Ich stand bei «%stop%» und habe {{gewunken}}. Der Bus hat {{nicht einmal gezögert}}. [[Rosmarie Blaser]]',
      'Bei «%stop%» {{durchgefahren}}! Wir waren zu {{fünft}} und gut sichtbar, ich trage Orange. [[Peter Kohler]]',
    ],
    prompt: 'Du hast bei «%stop%» nicht gehalten. Warum?',
    options: [
      { text: 'Ich habe die Haltestelle verpasst. Tut mir leid.', honest: true },
      { text: 'Ich hatte viel Verspätung und wollte aufholen.', check: 'late', yes: 'Die Verspätung ist belegt. Halten muss man trotzdem.', no: 'Laut Betriebsdaten warst du pünktlich.' },
      { text: 'Die haben nicht nett genug gewunken.', no: 'Winken ist freiwillig, Halten nicht.' },
    ],
  },
  left: {
    kind: 'beschwerde',
    topic: 'Haltestelle',
    route: onlyDriverKnows,
    texts: [
      '{{Türe zu, direkt vor meiner Nase.}} Ein Fuss war schon drin, der Rest {{steht noch bei}} «%stop%». [[Kurt Schneider]]',
    ],
    prompt: 'Bei «%stop%» sind Leute stehen geblieben. Was war los?',
    options: [
      { text: 'Ich bin zu früh losgefahren. Mein Fehler.', honest: true },
      { text: 'Ich war zu spät dran, um zu warten.', check: 'late', yes: 'Die Verspätung ist belegt. Schön ist es trotzdem nicht.', no: 'Laut Betriebsdaten hattest du genug Zeit.' },
      { text: 'Der Bus war voll.', no: 'Laut Zählung waren noch 31 Sitze frei.' },
    ],
  },
  runnerLeft: {
    kind: 'beschwerde',
    topic: 'Haltestelle',
    route: onlyDriverKnows,
    texts: [
      'Ich bin {{gerannt}}, ich habe {{gerufen}}, und der Bus {{fuhr einfach los}}. Dabei hasse ich Rennen. [[Noah Baumann, 16]]',
    ],
    prompt: 'Bei «%stop%» ist noch jemand gerannt. Hast du das gesehen?',
    options: [
      { text: 'Ja. Ich hätte warten können.', honest: true },
      { text: 'Ich hatte Verspätung, sonst wäre der Zug weg gewesen.', check: 'late', yes: 'Die Verspätung ist belegt. Der Entscheid ist nachvollziehbar.', no: 'Laut Betriebsdaten hattest du genug Zeit.' },
      { text: 'Rennen ist gesund.', no: 'Das sehen wir auch so. Er nicht.' },
    ],
  },
  trainMissed: {
    kind: 'beschwerde',
    topic: 'Pünktlichkeit',
    route: onlyDriverKnows,
    texts: [
      '{{Zug weg, Termin weg, Laune weg.}} In dieser Reihenfolge. [[Dr. Simone Keller]]',
    ],
    prompt: 'Der Zug ist ohne deine Fahrgäste abgefahren. Woran lag es?',
    options: [
      { text: 'Ich habe unterwegs zu viel Zeit verloren.', honest: true },
      { text: 'Ich steckte hinter einem Traktor fest.', check: 'tractorDelay', yes: 'Der Traktor ist belegt. Dagegen hilft kein Fahrplan.', no: 'Der Traktor hat dich laut Fahrdaten kaum aufgehalten.' },
      { text: 'Der Zug war zu früh.', no: 'Der Zug war auf die Sekunde pünktlich. Leider.' },
    ],
  },
  late: {
    kind: 'beschwerde',
    topic: 'Pünktlichkeit',
    route: always('kurz', AUTO, 'Die Verspätung steht schon in den Betriebsdaten.', 'Antwort mit Fahrdaten ist verschickt.'),
    texts: [
      'Bei «%stop%» {{%n% zu spät}}. Mein Znüni ist {{kalt}}, meine Laune auch. [[Ruth Ammann]]',
      'Der Bus kommt bei «%stop%» {{%n% zu spät}}. Ich habe {{gewartet und gewartet}} und die Kühe gezählt. Es sind elf. [[Fritz Moser]]',
    ],
  },
  early: {
    kind: 'beschwerde',
    topic: 'Pünktlichkeit',
    route: always('kurz', AUTO, 'Die Abfahrtszeit steht in den Betriebsdaten.', 'Antwort mit Fahrdaten ist verschickt.'),
    texts: [
      'Ich war pünktlich bei «%stop%». Der Bus war {{schon weg}}. Zu früh ist {{auch nicht pünktlich}}! [[Vreni Hugentobler]]',
    ],
  },
  dirty: {
    kind: 'beschwerde',
    topic: 'Sauberkeit',
    route: always('kurz', 'Reinigungsteam', 'Hier hilft ein Lappen, keine Stellungnahme.', 'Das Reinigungsteam kommt zum nächsten Halt.'),
    texts: [
      'War der Bus einmal gelb? Man sieht es {{vor lauter Dreck}} nicht mehr. [[Annelies Burri]]',
      'Durch mein Fenster sah man {{nur Matsch}}. Die Alpen sollen auch schön sein. {{Schade ums Billett.}} [[Kenji T., Tourist]]',
    ],
  },
  overshoot: {
    kind: 'beschwerde',
    topic: 'Haltestelle',
    route: always('kurz', AUTO, 'Alle sind eingestiegen. Ein Hinweis genügt.', 'Entschuldigung ist verschickt.'),
    texts: [
      'Gehalten hat der Bus schon, aber {{zwanzig Meter zu weit}}. Mit Rollator ist das {{ein Ausflug}}. [[Elsbeth Frei, 84]]',
    ],
  },
  horn: {
    kind: 'beschwerde',
    topic: 'Lärm',
    route: always('kurz', AUTO, 'Häufige Frage. Dafür gibt es eine Standardantwort.', 'Antwort zum Posthorn ist verschickt.'),
    texts: [
      'Posthorn, {{schon wieder}}, um sieben Uhr früh! Schöne Melodie, {{falsche Uhrzeit}}. [[Anwohner, Haus Edelweiss]]',
    ],
  },
  idle: {
    kind: 'beschwerde',
    topic: 'Pünktlichkeit',
    route: always('kurz', AUTO, 'Der Standort des Busses ist bekannt.', 'Antwort mit Fahrdaten ist verschickt.'),
    texts: ['Stehen wir {{absichtlich}} hier? Falls das eine Pause ist: {{Mir hat niemand etwas gesagt.}} [[Reto, hinterste Reihe]]'],
  },

  // --- Lob ---------------------------------------------------------------
  smooth: {
    kind: 'lob',
    topic: 'Fahrstil',
    route: praise,
    texts: [
      '{{Butterweich}} angehalten bei «%stop%». Mein Kafi hat es {{nicht einmal gemerkt}}. [[Silvia Hofer]]',
      'Ich bin eingeschlafen, {{so ruhig}} war die Fahrt. Wer sitzt da am Steuer? {{Bravo!}} [[Werner Zaugg]]',
      'Meine Grossmutter hat unterwegs {{fehlerfrei gestrickt}}. Mehr Lob geht nicht. {{Danke!}} [[Lea Marti]]',
    ],
  },
  onTime: {
    kind: 'lob',
    topic: 'Pünktlichkeit',
    route: praise,
    texts: [
      '{{Auf die Minute}} bei «%stop%». Ich habe meine Uhr {{nach dem Bus gestellt}}. [[Alfred Nyffenegger]]',
      'Bus da, ich da, Sonne da. {{So macht der Morgen Freude.}} [[Pia Kunz]]',
      '{{Pünktlich}} wie die Bahnhofsuhr, nur {{schöner gelb}}. [[Claudio Ferrari]]',
    ],
  },
  waited: {
    kind: 'lob',
    topic: 'Freundlichkeit',
    route: praise,
    texts: ['Ich war zu spät, und der Bus {{hat gewartet}}. {{Merci vielmal}} an die Person am Steuer! [[Noah Baumann, 16]]'],
  },
  kids: {
    kind: 'lob',
    topic: 'Freundlichkeit',
    route: praise,
    texts: ['Das Posthorn hat {{extra für uns}} gespielt! {{Bester Schulweg}} vom ganzen Jahr. [[Klasse 2a, Schulhaus]]'],
  },
  cowWait: {
    kind: 'lob',
    topic: 'Freundlichkeit',
    route: praise,
    texts: ['{{Merci fürs Warten.}} Flöckli und die anderen Damen {{lassen grüssen}}. [[Hansueli Gfeller, Landwirt]]'],
  },
  trainCaught: {
    kind: 'lob',
    topic: 'Pünktlichkeit',
    route: praise,
    texts: ['{{Anschluss erwischt}}, und das Gipfeli hat auch noch gereicht. {{Merci vielmal!}} [[Dr. Simone Keller]]'],
  },
  clean: {
    kind: 'lob',
    topic: 'Sauberkeit',
    route: praise,
    texts: ['Ein {{blitzblanker}} Bus, und das bei diesen Strassen. {{Kompliment!}} [[Annelies Burri]]'],
  },

  // --- Anregungen --------------------------------------------------------
  idea: {
    kind: 'anregung',
    topic: 'Angebot',
    route: idea,
    texts: [
      '{{Wäre es möglich}}, bei der Chueweid eine zweite Bank aufzustellen? Auf der ersten liegt meistens eine Katze. [[Dora Wyss]]',
      '{{Vorschlag:}} am Freitag ein späterer Kurs. Der Jassabend endet nie um neun. [[Jassclub Unterchäswil]]',
      '{{Könnte man}} im Bus Steckdosen einbauen? Mein Telefon ist immer bei drei Prozent. [[Luca, 19]]',
      '{{Idee:}} Skihalter auch im Sommer montieren, für Wanderstöcke. [[Ernst und Vreni Graf]]',
    ],
  },
};

export const SENTIMENT = { lob: 'positiv', anregung: 'neutral', beschwerde: 'negativ' };

/** Satz unter dem Brief, je nach Station. */
export const CAPTIONS = {
  eingang: () => 'Neue Meldung. Als Erstes werden Namen geschwärzt.',
  stimmung: (c) => `Die KI liest den Ton: ${SENTIMENT[c.kind]}.`,
  thema: (c) => `Dann das Thema: ${c.topic}.`,
  weiche: (c) => c.reason,
  kurz: (c) => `Abkürzung: ${c.target}. Du fährst einfach weiter.`,
  fahrer: () => 'Hier braucht es einen Menschen. Wir fragen dich am nächsten Halt.',
  erledigt: (c) => c.outcome,
};

/** Zerlegt einen Meldungstext in Teile mit Markierung. */
export function parseText(text, ctx = {}) {
  const filled = text
    .replaceAll('%stop%', ctx.stop ?? 'Haltestelle')
    .replaceAll('%n%', ctx.minutes === 1 ? 'eine Minute' : `${ctx.minutes ?? 2} Minuten`);
  const parts = [];
  for (const piece of filled.split(/(\[\[.+?\]\]|\{\{.+?\}\})/)) {
    if (!piece) continue;
    if (piece.startsWith('[[')) parts.push({ text: piece.slice(2, -2), mark: 'name' });
    else if (piece.startsWith('{{')) parts.push({ text: piece.slice(2, -2), mark: 'signal' });
    else parts.push({ text: piece });
  }
  return parts;
}

export const fill = (text, ctx = {}) => text.replaceAll('%stop%', ctx.stop ?? 'der Haltestelle');
