/* ============================================================
   SYIMI DELIVERY RULES

   Works out the earliest delivery day, the delivery days to offer and the
   time windows on each of them. This file holds the RULES. It is rarely
   touched. The things you change week to week (shade status, time away,
   closed dates, same-day on or off) are in js/availability.js.

   It never blocks an order. If the settings are missing or have a typo,
   it falls back to the safe rules: every colour is treated as "Shade to
   prepare", there is no same-day, and ordering still works on WhatsApp.
   If this whole file is missing, the order dialog skips the day picker
   and asks for the earliest date on WhatsApp instead.

   All times are Nairobi time (East Africa Time, UTC+3, no daylight
   saving), worked out from the real time and not from the time zone set
   on the customer's phone.

   Used by js/whatsapp-order.js (the order dialog and the delivery line on
   the product page). tests/delivery-rules.test.js runs the worked examples
   from the delivery plan against this file:  node tests/delivery-rules.test.js
   ============================================================ */
(function (root) {
  'use strict';

  var HOUR = 3600000, DAY = 86400000;
  var NAIROBI_OFFSET = 3 * HOUR;
  var HORIZON_DAYS = 6;      // customers can pick a day up to 6 days from the day they order...
  var MIN_DAYS_LISTED = 4;   // ...and always see at least this many days, so a holiday or Penumbra never leaves one lonely choice

  var DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
                     'August', 'September', 'October', 'November', 'December'];

  var STATUS = {
    onHand: 'Shade on hand',
    toPrepare: 'Shade to prepare',
    madeToOrder: 'Made to order'
  };

  // Used for anything the settings file leaves out or gets wrong.
  var DEFAULTS = {
    sameDay: false,
    awayUntil: null,
    closedDates: [],
    sameDayAfternoonBefore: 14 * 60,   // ordered before 14:00: today's Afternoon and Evening
    sameDayEveningBefore: 16 * 60,     // ordered before 16:00: today's Evening (4pm is the only cut-off to next day)
    penumbraWorkingDays: 3,
    windows: { morning: [9, 12], afternoon: [12, 16], evening: [16, 19] }
  };
  var WINDOW_IDS = ['morning', 'afternoon', 'evening'];
  var WINDOW_NAMES = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };

  /* ---------------- clock ---------------- */

  // Only used if the phone's own clock is clearly wrong (see syncClock).
  var clockOffset = 0;
  function nowMs() { return Date.now() + clockOffset; }

  // Asks our own website what time it is (the "Date" header of a tiny request)
  // and, only if the phone's clock is more than 30 minutes out, corrects for it.
  // Small differences are ignored, so a slightly old cached reply can never
  // shift the clock. If the request fails, the phone's clock is used as it is.
  function syncClock() {
    try {
      if (typeof fetch !== 'function' || typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return null;
      var sent = Date.now();
      return fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
        var header = r.headers.get('date');
        var server = header ? Date.parse(header) : NaN;
        if (isNaN(server)) return;
        var age = parseInt(r.headers.get('age') || '0', 10) || 0;
        var received = Date.now();
        var diff = (server + age * 1000 + (received - sent) / 2) - received;
        if (Math.abs(diff) > 30 * 60 * 1000) clockOffset = diff;
      }).catch(function () { /* keep the phone's clock */ });
    } catch (e) { return null; }
  }

  /* ---------------- dates (a day is a whole number counted from 1 Jan 1970, in Nairobi) ---------------- */

  function dayNumberOf(ms) { return Math.floor((ms + NAIROBI_OFFSET) / DAY); }
  function minutesOf(ms) { return Math.floor((((ms + NAIROBI_OFFSET) % DAY) + DAY) % DAY / 60000); }
  function weekdayOf(dayNum) { return ((dayNum + 4) % 7 + 7) % 7; }   // 0 = Sunday
  function utcDate(dayNum) { return new Date(dayNum * DAY); }
  function isoOf(dayNum) { return utcDate(dayNum).toISOString().slice(0, 10); }

  // "2026-12-25" -> day number, or null if it is not a real date
  function parseIso(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s == null ? '' : s).trim());
    if (!m) return null;
    var ms = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    var d = new Date(ms);
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return Math.round(ms / DAY);
  }

  // "10:00" -> 600 minutes, or null
  function parseClock(s) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(s == null ? '' : s).trim());
    if (!m || +m[1] > 23 || +m[2] > 59) return null;
    return +m[1] * 60 + +m[2];
  }

  function longDate(dayNum) {
    var d = utcDate(dayNum);
    return DAY_NAMES[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTH_NAMES[d.getUTCMonth()];
  }
  function shortDate(dayNum) {
    var d = utcDate(dayNum);
    return DAY_NAMES[d.getUTCDay()].slice(0, 3) + ' ' + d.getUTCDate() + ' ' + MONTH_NAMES[d.getUTCMonth()].slice(0, 3);
  }
  function clockText(minutes) {
    var h = Math.floor(minutes / 60), m = minutes % 60;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  // 9 -> "9am", 12 -> "12pm", 16 -> "4pm"
  function hourText(h) { return ((h + 11) % 12 + 1) + (h < 12 || h === 24 ? 'am' : 'pm'); }
  // [9, 12] -> "9am to 12pm", [12, 16] -> "12 to 4pm"
  function rangeText(from, to) {
    var a = hourText(from), b = hourText(to);
    var sa = a.slice(-2), sb = b.slice(-2);
    return (sa === sb ? a.slice(0, -2) : a) + ' to ' + b;
  }

  /* ---------------- settings (read carefully, never trusted) ---------------- */

  function readSettings(raw) {
    var problems = [];
    var S = {
      sameDay: DEFAULTS.sameDay,
      awayUntil: null,
      closed: {},
      afternoonCut: DEFAULTS.sameDayAfternoonBefore,
      eveningCut: DEFAULTS.sameDayEveningBefore,
      penumbraDays: DEFAULTS.penumbraWorkingDays,
      windows: DEFAULTS.windows,
      shades: {},
      safeMode: false,
      problems: problems
    };

    if (!raw || typeof raw !== 'object') {
      problems.push('Delivery settings were not found.');
      S.safeMode = true;
      return S;
    }

    S.sameDay = raw.sameDay === true;
    if (raw.sameDay !== undefined && typeof raw.sameDay !== 'boolean') problems.push('sameDay must be true or false.');

    if (raw.awayUntil != null && String(raw.awayUntil).trim() !== '') {
      var away = parseIso(raw.awayUntil);
      if (away == null) problems.push('awayUntil "' + raw.awayUntil + '" is not a date like 2026-12-20.');
      else S.awayUntil = away;
    }

    if (raw.closedDates != null) {
      if (!Array.isArray(raw.closedDates)) {
        problems.push('closedDates must be a list.');
      } else {
        raw.closedDates.forEach(function (c) {
          var n = parseIso(c);
          if (n == null) problems.push('closed date "' + c + '" is not a date like 2026-12-25.');
          else S.closed[n] = true;
        });
      }
    }

    var a = parseClock(raw.sameDayAfternoonBefore), e = parseClock(raw.sameDayEveningBefore);
    if (raw.sameDayAfternoonBefore != null) { if (a == null) problems.push('sameDayAfternoonBefore must look like "10:00".'); else S.afternoonCut = a; }
    if (raw.sameDayEveningBefore != null) { if (e == null) problems.push('sameDayEveningBefore must look like "16:00".'); else S.eveningCut = e; }

    if (raw.penumbraWorkingDays != null) {
      var p = raw.penumbraWorkingDays;
      if (typeof p === 'number' && isFinite(p) && p >= 1 && p <= 30 && Math.floor(p) === p) S.penumbraDays = p;
      else problems.push('penumbraWorkingDays must be a whole number such as 3.');
    }

    if (raw.windows != null) {
      var ok = typeof raw.windows === 'object';
      var w = {};
      if (ok) WINDOW_IDS.forEach(function (id) {
        var r = raw.windows[id];
        if (Array.isArray(r) && r.length === 2 && typeof r[0] === 'number' && typeof r[1] === 'number' &&
            r[0] >= 0 && r[1] <= 24 && r[0] < r[1]) w[id] = [r[0], r[1]];
        else ok = false;
      });
      if (ok) S.windows = w; else problems.push('windows must give morning, afternoon and evening as [start, end] hours, such as [9, 12].');
    }

    if (raw.shades != null) {
      if (typeof raw.shades === 'object') S.shades = raw.shades;
      else problems.push('shades must be a list of lamp colours.');
    }

    if (problems.length) S.safeMode = true;
    return S;
  }

  /* ---------------- the rules ---------------- */

  function statusOf(lampId, S) {
    if (String(lampId).split('-')[0] === 'penumbra') return STATUS.madeToOrder;
    if (S.safeMode) return STATUS.toPrepare;           // never promise more than we can deliver
    var v = String(S.shades[lampId] == null ? '' : S.shades[lampId]).trim().toLowerCase();
    return v === STATUS.onHand.toLowerCase() ? STATUS.onHand : STATUS.toPrepare;   // not marked = to prepare
  }

  // opts (all optional): zone 'in' | 'out', nowMs, settings (for tests)
  function compute(lampId, opts) {
    opts = opts || {};
    var S = readSettings(opts.settings !== undefined ? opts.settings : root.SYIMI_DELIVERY_SETTINGS);
    if (S.problems.length && typeof console !== 'undefined' && console.warn) {
      console.warn('SYIMI delivery settings: ' + S.problems.join(' ') + ' Using the safe rules until this is fixed.');
    }

    var ms = opts.nowMs != null ? opts.nowMs : nowMs();
    var today = dayNumberOf(ms);
    var minutes = minutesOf(ms);
    var inside = opts.zone !== 'out';
    var status = statusOf(lampId, S);

    function working(n) {
      if (weekdayOf(n) === 0) return false;              // closed on Sundays
      if (S.closed[n]) return false;                     // closed dates
      if (S.awayUntil != null && n <= S.awayUntil) return false;   // founder away
      return true;
    }
    function nextWorking(n) { var d = n + 1, guard = 0; while (!working(d) && guard++ < 400) d++; return d; }

    function windowObj(id) {
      var r = S.windows[id];
      return { id: id, name: WINDOW_NAMES[id], from: r[0], to: r[1],
               label: WINDOW_NAMES[id] + ' (' + rangeText(r[0], r[1]) + ')' };
    }
    var all = WINDOW_IDS.map(windowObj);
    var afternoonOn = all.filter(function (w) { return w.id !== 'morning'; });   // first day: no Morning

    // Same-day: only Shade on hand, inside the delivery area, switched on, on a working day.
    var sameDayWindows = [];
    if (inside && status === STATUS.onHand && S.sameDay && working(today)) {
      var cuts = { afternoon: S.afternoonCut, evening: S.eveningCut };   // Morning is never same-day
      sameDayWindows = all.filter(function (w) {
        return cuts[w.id] != null && minutes < cuts[w.id] && minutes < w.to * 60;
      }).map(function (w) {
        // A window that has already begun (Afternoon, 12:00 to 14:00) is shown as "Now to 4pm", not "12 to 4pm".
        if (minutes < w.from * 60) return w;
        return { id: w.id, name: w.name, from: w.from, to: w.to, startedNow: true,
                 label: w.name + ' (Now to ' + hourText(w.to) + ')' };
      });
    }

    // The first regular delivery day, and the windows that day.
    var earliest, firstWindows;
    if (status === STATUS.madeToOrder) {
      earliest = today;
      for (var i = 0; i < S.penumbraDays; i++) earliest = nextWorking(earliest);   // Sundays, closed and away days do not count
      firstWindows = afternoonOn;
    } else if (status === STATUS.toPrepare) {
      earliest = nextWorking(today);
      firstWindows = afternoonOn;
    } else {
      earliest = nextWorking(today);
      firstWindows = all;
    }

    // Build the list: today (if same-day), then every working day from the
    // earliest one up to 6 days after the order day, and at least a few days.
    var days = [];
    function add(n, windows) {
      days.push({
        iso: isoOf(n), dayNum: n, label: longDate(n), short: shortDate(n),
        relative: n === today ? 'today' : (n === today + 1 ? 'tomorrow' : ''),
        windows: windows
      });
    }
    if (sameDayWindows.length) add(today, sameDayWindows);
    var horizon = today + HORIZON_DAYS, d = earliest, guard = 0;
    while ((d <= horizon || days.length < MIN_DAYS_LISTED) && guard++ < 120) {
      if (working(d)) add(d, d === earliest ? firstWindows : all);
      d++;
    }

    return {
      lampId: lampId,
      status: status,
      madeToOrderDays: S.penumbraDays,
      safeMode: S.safeMode,
      sameDay: sameDayWindows.length > 0,
      days: days,
      earliest: days[sameDayWindows.length ? 1 : 0],   // the earliest regular day (not today's same-day request)
      now: { iso: isoOf(today), time: clockText(minutes), stamp: shortDate(today) + ', ' + clockText(minutes) + ' (Nairobi time)' }
    };
  }

  var api = {
    compute: compute,
    longDate: longDate,
    status: STATUS,
    syncClock: syncClock,
    clockReady: null,
    _readSettings: readSettings
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined' && root === window) {
    root.SYIMI_DELIVERY = api;
    api.clockReady = syncClock();
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
