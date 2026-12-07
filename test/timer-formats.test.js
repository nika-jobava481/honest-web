// Run: node test/timer-formats.test.js — checks content.js's parseTime against every timer format it should read.
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'content.js'), 'utf8');
const code = src.slice(src.indexOf('const UNITS = ['), src.indexOf('const secs = el'));
const parseTime = new Function(code + 'return parseTime;')();

const D = 86400, H = 3600, M = 60;
const cases = [
  // colons
  ['09:59', 9 * M + 59], ['00:09:59', 9 * M + 59], ['1:02:03:04', D + 2 * H + 3 * M + 4], ['00:09:59.3', 9 * M + 59],
  ['0 2 : 1 5', NaN], // digits split by spaces aren't a time
  ['Deal ends in 02 : 15 : 33', 2 * H + 15 * M + 33],
  // units
  ['2h 15m 30s', 2 * H + 15 * M + 30], ['2 hrs 15 mins', 2 * H + 15 * M], ['15 min 30 sec', 15 * M + 30],
  ['1 hour, 2 minutes', H + 2 * M], ['3 days 4 hours', 3 * D + 4 * H], ['09m 59s', 9 * M + 59], ['1d 2h', D + 2 * H],
  // separate boxes (textContent glues them together)
  ['02Hours15Minutes33Seconds', 2 * H + 15 * M + 33], ['02\n  Hours\n  15\n  Minutes', 2 * H + 15 * M],
  ['2 Days 03 Hrs 15 Mins 33 Secs', 2 * D + 3 * H + 15 * M + 33],
  // mixed
  ['2 days 03:15:33', 2 * D + 3 * H + 15 * M + 33], ['2d 03:15:33', 2 * D + 3 * H + 15 * M + 33],
  // other languages
  ['2 Tage 3 Stunden 15 Minuten', 2 * D + 3 * H + 15 * M], ['2 jours 3 heures', 2 * D + 3 * H],
  ['2 días 3 horas 15 minutos 30 segundos', 2 * D + 3 * H + 15 * M + 30], ['3 ore 15 minuti', 3 * H + 15 * M],
  ['2 dni 3 godz 15 minut', 2 * D + 3 * H + 15 * M],
  // not timers
  ['Only 2 left', NaN], ['$12.99', NaN], ['5 more items', NaN], ['Size M', NaN], ['500 users', NaN],
];

let bad = 0;
for (const [text, want] of cases) {
  const got = parseTime(text);
  if (!(got === want || (isNaN(got) && isNaN(want)))) { bad++; console.log('FAIL', JSON.stringify(text), 'got', got, 'want', want); }
}
console.log(bad ? `${bad} of ${cases.length} failed` : `all ${cases.length} timer formats pass`);
process.exit(bad ? 1 : 0);
