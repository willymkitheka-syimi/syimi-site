/* Runs the worked examples from the SYIMI delivery plan (section 7) against
   js/delivery-rules.js.   From the site folder:   node tests/delivery-rules.test.js
   It prints one line per example and stops with an error if any fail. */
'use strict';
const path = require('path');
const D = require(path.join(__dirname, '..', 'js', 'delivery-rules.js'));

const ON = 'Shade on hand', PREP = 'Shade to prepare';
const base = {
  shades: { 'haven-beige': PREP, 'subira-beige': PREP, 'haven-oatmeal': ON },
  awayUntil: '', closedDates: [], sameDay: true,
  sameDayAfternoonBefore: '14:00', sameDayEveningBefore: '16:00', penumbraWorkingDays: 3,
  windows: { morning: [9, 12], afternoon: [12, 16], evening: [16, 19] }
};
const settings = (o) => Object.assign({}, base, o || {});

// "2026-12-09 10:30" in Nairobi time -> milliseconds
function at(s) {
  const [d, t] = s.split(' ');
  const [y, mo, da] = d.split('-').map(Number), [h, mi] = t.split(':').map(Number);
  return Date.UTC(y, mo - 1, da, h - 3, mi);
}
const ids = (w) => w.map((x) => x.id).join('+');
const summary = (r) => r.days.map((d) => d.short + '[' + ids(d.windows) + ']').join(' ');

let failed = 0, n = 0;
function check(name, got, want) {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '\n       got  ' + JSON.stringify(got) + '\n       want ' + JSON.stringify(want)));
}
// what the customer is offered first: earliest regular day, its windows, and whether a same-day request is shown
function first(lamp, when, s) {
  const r = D.compute(lamp, { nowMs: at(when), settings: settings(s) });
  return { sameDay: r.sameDay, earliest: r.earliest.short, windows: ids(r.earliest.windows), todayWindows: r.sameDay ? ids(r.days[0].windows) : '' };
}

const ONHAND = { shades: { 'haven-beige': ON } };

// ---- section 7 ----
check('on hand, Wed 9 Dec 10:30 -> today Afternoon and Evening request; all windows Thu 10 Dec',
  first('haven-beige', '2026-12-09 10:30', ONHAND),
  { sameDay: true, earliest: 'Thu 10 Dec', windows: 'morning+afternoon+evening', todayWindows: 'afternoon+evening' });
check('on hand, Wed 9 Dec 15:00 -> today Evening request; all windows Thu 10 Dec',
  first('haven-beige', '2026-12-09 15:00', ONHAND),
  { sameDay: true, earliest: 'Thu 10 Dec', windows: 'morning+afternoon+evening', todayWindows: 'evening' });
check('on hand, Wed 9 Dec 16:00 -> Thu 10 Dec, any window, no same-day',
  first('haven-beige', '2026-12-09 16:00', ONHAND),
  { sameDay: false, earliest: 'Thu 10 Dec', windows: 'morning+afternoon+evening', todayWindows: '' });
check('on hand, Sat 19 Dec 09:00 -> Saturday Afternoon and Evening as a request',
  first('haven-beige', '2026-12-19 09:00', ONHAND),
  { sameDay: true, earliest: 'Mon 21 Dec', windows: 'morning+afternoon+evening', todayWindows: 'afternoon+evening' });
check('on hand, Sat 19 Dec 14:00 -> Saturday Evening request; Mon 21 Dec next (Sunday skipped)',
  first('haven-beige', '2026-12-19 14:00', ONHAND),
  { sameDay: true, earliest: 'Mon 21 Dec', windows: 'morning+afternoon+evening', todayWindows: 'evening' });
check('on hand, Sun 20 Dec, any time -> Mon 21 Dec, no same-day',
  [first('haven-beige', '2026-12-20 08:00', ONHAND), first('haven-beige', '2026-12-20 15:00', ONHAND)].map((x) => x.earliest + '/' + x.sameDay),
  ['Mon 21 Dec/false', 'Mon 21 Dec/false']);
check('prepare, Thu 10 Dec 11:00 -> Fri 11 Dec, Afternoon or Evening',
  first('haven-beige', '2026-12-10 11:00'), { sameDay: false, earliest: 'Fri 11 Dec', windows: 'afternoon+evening', todayWindows: '' });
check('prepare, Sat 19 Dec 16:00 -> Mon 21 Dec, Afternoon or Evening',
  first('subira-beige', '2026-12-19 16:00'), { sameDay: false, earliest: 'Mon 21 Dec', windows: 'afternoon+evening', todayWindows: '' });
check('Penumbra, Fri 18 Dec -> Tue 22 Dec, Afternoon first',
  first('penumbra-beige', '2026-12-18 12:00'), { sameDay: false, earliest: 'Tue 22 Dec', windows: 'afternoon+evening', todayWindows: '' });
check('Penumbra, Mon 21 Dec -> Thu 24 Dec, Afternoon first',
  first('penumbra-beige', '2026-12-21 12:00').earliest, 'Thu 24 Dec');
check('on hand, Thu 24 Dec 14:00, 25 and 26 Dec closed -> Mon 28 Dec',
  first('haven-beige', '2026-12-24 14:00', Object.assign({ closedDates: ['2026-12-25', '2026-12-26'] }, ONHAND)).earliest, 'Mon 28 Dec');
check('on hand, Wed 16 Dec, away until Sun 20 Dec -> Mon 21 Dec, no same-day',
  first('haven-beige', '2026-12-16 09:00', Object.assign({ awayUntil: '2026-12-20' }, ONHAND)),
  { sameDay: false, earliest: 'Mon 21 Dec', windows: 'morning+afternoon+evening', todayWindows: '' });

// ---- the other rules in the plan ----
check('Morning is offered from the day after on prepare lamps',
  summary(D.compute('haven-beige', { nowMs: at('2026-12-10 11:00'), settings: settings() })),
  'Fri 11 Dec[afternoon+evening] Sat 12 Dec[morning+afternoon+evening] Mon 14 Dec[morning+afternoon+evening] Tue 15 Dec[morning+afternoon+evening] Wed 16 Dec[morning+afternoon+evening]');
check('Monday order: last choice is Saturday (not Sunday)',
  D.compute('haven-beige', { nowMs: at('2026-12-07 11:00'), settings: settings() }).days.map((d) => d.short).join(', '),
  'Tue 8 Dec, Wed 9 Dec, Thu 10 Dec, Fri 11 Dec, Sat 12 Dec');
check('Friday order: last choice is Thursday of the next week',
  D.compute('haven-beige', { nowMs: at('2026-12-11 11:00'), settings: settings() }).days.map((d) => d.short).join(', '),
  'Sat 12 Dec, Mon 14 Dec, Tue 15 Dec, Wed 16 Dec, Thu 17 Dec');
check('Penumbra later than the week: list starts at the earliest date and shows a few more days',
  D.compute('penumbra-beige', { nowMs: at('2026-12-21 12:00'), settings: settings({ closedDates: ['2026-12-25', '2026-12-26'] }) }).days.map((d) => d.short).join(', '),
  'Thu 24 Dec, Mon 28 Dec, Tue 29 Dec, Wed 30 Dec');
check('same-day: before 14:00 -> Afternoon+Evening; 14:00 to 15:59 -> Evening only; at 16:00 -> none (next day)',
  [first('haven-beige', '2026-12-09 09:59', ONHAND).todayWindows, first('haven-beige', '2026-12-09 13:59', ONHAND).todayWindows,
   first('haven-beige', '2026-12-09 14:00', ONHAND).todayWindows, first('haven-beige', '2026-12-09 15:59', ONHAND).todayWindows,
   first('haven-beige', '2026-12-09 16:00', ONHAND).sameDay],
  ['afternoon+evening', 'afternoon+evening', 'evening', 'evening', false]);
const todayLabels = (when) => D.compute('haven-beige', { nowMs: at(when), settings: settings(ONHAND) }).days[0].windows.map((w) => w.label);
check('before 12:00 the Afternoon reads "12 to 4pm"; from 12:00 to 13:59 it reads "Now to 4pm"; Evening is always "4 to 7pm"',
  [todayLabels('2026-12-09 11:59'), todayLabels('2026-12-09 12:00'), todayLabels('2026-12-09 13:59'), todayLabels('2026-12-09 14:00')],
  [['Afternoon (12 to 4pm)', 'Evening (4 to 7pm)'], ['Afternoon (Now to 4pm)', 'Evening (4 to 7pm)'],
   ['Afternoon (Now to 4pm)', 'Evening (4 to 7pm)'], ['Evening (4 to 7pm)']]);
check('"Now to 4pm" is only for today: tomorrow still reads "12 to 4pm"',
  D.compute('haven-beige', { nowMs: at('2026-12-09 12:30'), settings: settings(ONHAND) }).days[1].windows.map((w) => w.label),
  ['Morning (9am to 12pm)', 'Afternoon (12 to 4pm)', 'Evening (4 to 7pm)']);
check('same-day is never offered outside Nairobi',
  D.compute('haven-beige', { zone: 'out', nowMs: at('2026-12-09 09:00'), settings: settings(ONHAND) }).sameDay, false);
check('same-day switched off',
  first('haven-beige', '2026-12-09 09:00', Object.assign({ sameDay: false }, ONHAND)).sameDay, false);
check('same-day is never offered on a closed date',
  first('haven-beige', '2026-12-25 09:00', Object.assign({ closedDates: ['2026-12-25'] }, ONHAND)).sameDay, false);
check('an unmarked colour counts as Shade to prepare',
  D.compute('haven-offwhite', { nowMs: at('2026-12-09 09:00'), settings: settings() }).status, PREP);
check('Penumbra is always made to order, even if listed as on hand',
  D.compute('penumbra-beige', { nowMs: at('2026-12-09 09:00'), settings: settings({ shades: { 'penumbra-beige': ON } }) }).status, 'Made to order');
check('status is read ignoring capitals and spaces',
  D.compute('haven-beige', { nowMs: at('2026-12-09 09:00'), settings: settings({ shades: { 'haven-beige': '  shade ON hand ' } }) }).status, ON);
check('Nairobi time, not the computer\'s: 21:30 UTC on 9 Dec is already Thu 10 Dec 00:30 in Nairobi',
  D.compute('haven-beige', { nowMs: Date.UTC(2026, 11, 9, 21, 30), settings: settings() }).now.stamp, 'Thu 10 Dec, 00:30 (Nairobi time)');

// ---- safe fallback: a typo or missing file never blocks an order ----
const silent = console.warn; console.warn = () => {};
for (const [label, bad] of [['settings missing', null], ['mistyped away date', settings({ awayUntil: '2026-13-45' })],
                            ['closed date typo', settings({ closedDates: ['2026-12-25', 'xmas'] })], ['same-day typo', settings({ sameDay: 'yes' })]]) {
  const r = D.compute('haven-oatmeal', { nowMs: at('2026-12-09 09:00'), settings: bad });
  check('fallback: ' + label + ' -> Shade to prepare, no same-day, still has days',
    [r.status, r.sameDay, r.days.length > 0, r.safeMode], [PREP, false, true, true]);
}
console.warn = silent;

console.log('\n' + (n - failed) + ' of ' + n + ' passed');
if (failed) process.exit(1);
