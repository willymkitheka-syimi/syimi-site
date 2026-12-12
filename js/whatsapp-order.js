/* ============================================================
   SYIMI ORDER DIALOG

   When someone taps "I’d like to order" on a product page, a compact
   dialog collects the basics (delivery area, delivery day and time, how
   they want to pay), shows what they pay now and what is free, and then
   opens WhatsApp with the order message ready to send. That way you
   don't need a round of questions before you can confirm an order.
   On a phone it slides up from the bottom; on a laptop it sits in the
   middle of the page.

   Setup:   <script src="/js/whatsapp-order.js" defer></script> before </body>
            on every product page.
   Button:  the order button carries  data-whatsapp-order,  data-product
            ("Haven — Beige") and data-price ("KSh 12,500"). Its normal
            WhatsApp link stays in place as the fallback: if this file
            fails to load, or the browser is too old for dialogs, the
            button works exactly as it did before.
   Price:   js/prices.js keeps data-price up to date (offers included), so
            the dialog always quotes the price the customer actually sees.
   Number:  taken from the button's own WhatsApp link, so the number stays
            in one place (js/main.js).

   Delivery days and times: js/delivery-rules.js works out the earliest
   delivery day and the time windows, from the settings in js/availability.js.
   This file only shows the result. If delivery-rules.js is missing, the
   day picker is left out and the earliest date is agreed on WhatsApp.

   The same "earliest delivery" line is shown on the product page, under the
   price, and again in this dialog.

   Edit the sentences in the WORDING block below. Nothing else needs to change.
   ============================================================ */
(function () {
  'use strict';

  // Already running, or a browser without <dialog> (very old phones and
  // in-app browsers): leave the normal link alone.
  if (window.__syOrderDialog) return;
  if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;
  window.__syOrderDialog = true;

  var FREE_DELIVERY_AREA = 'Nairobi';  // free delivery applies here
  var DEPOSIT_PERCENT = 50;
  // The WhatsApp logo, shown on the Send button (same logo as the order buttons on the page)
  var WA_MARK = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>';
  var FALLBACK_PHONE = '254726796860'; // only used if the button has no wa.me link

  var D = window.SYIMI_DELIVERY;       // the delivery rules (js/delivery-rules.js); may be missing

  /* ---------------- WORDING — edit the sentences here ---------------- */
  var W = {
    title: 'Delivery and payment',
    close: 'Close',
    zoneLegend: 'Delivery location',
    zoneIn: 'Within ' + FREE_DELIVERY_AREA,
    zoneOut: 'Outside ' + FREE_DELIVERY_AREA,
    areaLabel: 'Area or estate',
    areaPlaceholder: 'For example, Kilimani',
    areaError: 'Enter your area or estate so we can confirm delivery.',
    dayLabel: 'Preferred delivery day',
    today: 'Today',
    tomorrow: 'Tomorrow',
    dayError: 'Choose the day you would like your lamp delivered.',
    timeError: 'Choose a time of day.',
    dayChanged: 'The times have been updated. Please check your day and time.',
    timeLabel: 'Time of day',
    payLegend: 'Payment',
    payFull: 'Pay in full',
    payFullSub: 'by M-Pesa',
    payDeposit: DEPOSIT_PERCENT + '% deposit',
    payDepositSub: 'Balance on delivery',
    sumDeliveryIn: 'Free delivery',
    sumDeliveryOut: 'Small delivery cost, agreed on WhatsApp',
    sumPayNow: 'Pay now',
    sumPayNowFull: 'in full',
    sumPayNowDeposit: DEPOSIT_PERCENT + '% deposit',
    sumBalance: 'On delivery',
    submit: 'Send my order',
    reassure: 'Nothing is charged here. We confirm on WhatsApp.',

    // The delivery line, on the product page and in the dialog.
    // Never mention how long anything takes to make, and never use words like
    // quick, fast, ready now or in stock.
    //   sameDay:    we may be able to deliver today
    //   madeToOrder: Penumbra
    // Returns { lead: the bold start, rest: the sentences after it }.
    line: function (o) {
      var confirm = 'We confirm your day and time on WhatsApp.';
      if (o.sameDay) {
        return { lead: 'We may be able to deliver today.',
                 rest: 'We will confirm the time with you on WhatsApp. Otherwise, earliest delivery: ' + o.earliest + '.' };
      }
      if (o.madeToOrder) {
        return { lead: 'Made to order.',
                 rest: 'Please allow about ' + o.madeToOrderDays + ' working days. Earliest delivery: ' + o.earliest + '. ' + confirm };
      }
      return { lead: 'Earliest delivery: ' + o.earliest + '.', rest: confirm };
    },
    // Outside Nairobi there is no day to pick.
    lineOut: 'Outside Nairobi, delivery is organized at a small cost, agreed on WhatsApp because it depends on distance. We confirm the exact location and the earliest date with you there.',
    // If the delivery rules could not load.
    lineNoRules: 'We confirm your delivery day and time with you on WhatsApp.',

    // The message that opens in WhatsApp. The last lines are for SYIMI to read at a glance.
    message: function (o) {
      var lines = [
        'Hi SYIMI, I would like to order the ' + o.name + (o.price ? ', ' + o.price : '') + '.',
        'Delivery area: ' + o.place + (o.inside ? ' (free delivery).' : '.')
      ];
      if (o.deposit) {
        lines.push(o.total
          ? 'Payment: ' + DEPOSIT_PERCENT + '% deposit of ' + o.depositAmount + ' now, and ' + o.balanceAmount + ' on delivery.'
          : 'Payment: ' + DEPOSIT_PERCENT + '% deposit now, and the balance on delivery.');
      } else {
        lines.push(o.total ? 'Payment: ' + o.price + ' in full by M-Pesa.' : 'Payment: in full by M-Pesa.');
      }
      if (o.inside && o.when) {
        lines.push('Preferred delivery: ' + o.when + '.');
        if (o.sameDay) lines.push('This is a same-day request.');
      } else if (o.inside) {
        lines.push('Please confirm the earliest delivery date and time.');
      } else {
        lines.push('Please send the delivery cost and the earliest delivery date.');
      }
      if (o.stamp) lines.push('Order placed: ' + o.stamp + '.');
      if (o.status) lines.push('Lamp: ' + o.status + '.');
      return lines.join('\n');
    }
  };

  /* ---------------- styles (the site's own colors, fonts and buttons) ---------------- */
  var css =
    // the box: centered on a laptop, a sheet from the bottom on a phone
    '.sy-dialog{border:0;padding:0;background:var(--paper,#f1ece1);color:var(--ink,#1c1613);' +
      'width:min(92vw,392px);max-width:none;max-height:min(88vh,620px);overflow:hidden;' +
      'border-radius:2px 18px 2px 18px;font-family:var(--font-body,inherit);box-shadow:0 22px 60px rgba(28,22,19,.4)}' +
    '.sy-dialog[open]{display:flex;flex-direction:column;animation:sy-in .2s ease-out}' +
    '.sy-dialog::backdrop{background:rgba(28,22,19,.55)}' +
    '@keyframes sy-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}' +
    '@keyframes sy-up{from{transform:translateY(40px);opacity:.4}to{transform:none;opacity:1}}' +
    '@media (max-width:560px){' +
      '.sy-dialog{width:100%;margin:auto 0 0 0;max-height:90vh;max-height:90dvh;border-radius:18px 18px 0 0}' +
      '.sy-dialog[open]{animation:sy-up .24s ease-out}' +
    '}' +
    '@media (prefers-reduced-motion:reduce){.sy-dialog[open]{animation:none}}' +
    '.sy-form{display:flex;flex-direction:column;min-height:0;flex:1 1 auto;margin:0}' +

    // header: lamp photo, title, lamp name and price, close
    '.sy-head{display:flex;align-items:center;gap:12px;padding:14px 14px 12px 20px;border-bottom:1px solid var(--line,rgba(28,22,19,.14))}' +
    '.sy-thumb{width:40px;height:56px;flex:0 0 auto;object-fit:cover;border-radius:2px 8px 2px 8px;background:var(--paper-dim,#e8dfd0)}' +
    '.sy-head-text{flex:1 1 auto;min-width:0}' +
    '.sy-title{margin:0;font-family:var(--font-display,Georgia,serif);font-size:1.12rem;font-weight:500;line-height:1.2}' +
    '.sy-sub{margin:3px 0 0;font-size:.8rem;color:rgba(28,22,19,.68);line-height:1.3}' +
    '.sy-x{flex:0 0 auto;width:34px;height:34px;display:grid;place-items:center;border:0;border-radius:50%;background:transparent;' +
      'color:var(--ink,#1c1613);cursor:pointer;padding:0}' +
    '.sy-x:hover{background:rgba(28,22,19,.07)}' +
    '.sy-x svg{width:16px;height:16px}' +

    // body (scrolls on a short screen) and the sticky footer
    '.sy-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:14px 20px 14px;display:grid;gap:11px;align-content:start}' +
    '.sy-foot{padding:10px 20px 14px;border-top:1px solid var(--line,rgba(28,22,19,.14));background:var(--paper,#f1ece1);display:grid;gap:8px}' +
    '.sy-foot .btn{width:100%;justify-content:center;font:inherit;font-size:.92rem;font-weight:600;padding:12px 20px}' +
    '.sy-foot .btn svg{width:20px;height:20px;flex:0 0 auto}' +
    '.sy-reassure{margin:0;text-align:center;font-size:.72rem;line-height:1.4;color:rgba(28,22,19,.6)}' +

    // fields
    '.sy-field{display:grid;gap:6px;border:0;padding:0;margin:0;min-width:0}' +
    '.sy-field[hidden]{display:none}' +
    '.sy-lab,.sy-legend{font-size:.78rem;font-weight:600;padding:0;color:rgba(28,22,19,.78)}' +
    '.sy-visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +
    '.sy-input{font:inherit;font-size:.9rem;padding:0 12px;border:1px solid var(--line,rgba(28,22,19,.14));border-radius:2px;' +
      'background:#fff;color:inherit;width:100%;box-sizing:border-box;height:40px}' +
    '.sy-input::placeholder{color:rgba(28,22,19,.45)}' +
    '.sy-input[aria-invalid="true"]{border-color:#a12a1a}' +
    'select.sy-input{padding-right:8px}' +
    // day and time one under the other: the time windows are too long to share a line on a phone
    '.sy-row{display:grid;grid-template-columns:1fr;gap:10px}' +
    '.sy-row>div{display:grid;gap:6px;min-width:0}' +
    '.sy-error{margin:0;font-size:.76rem;color:#a12a1a;line-height:1.3}' +
    '.sy-error:empty{display:none}' +

    // the two-choice cards (location, payment)
    '.sy-opts{display:grid;grid-template-columns:1fr 1fr;gap:8px}' +
    '.sy-opt{position:relative;display:flex;align-items:center;gap:9px;padding:8px 11px;min-height:40px;box-sizing:border-box;' +
      'border:1px solid var(--line,rgba(28,22,19,.14));border-radius:2px;background:#fff;cursor:pointer;font-size:.84rem;line-height:1.25}' +
    '.sy-opt input{position:absolute;opacity:0;pointer-events:none}' +
    '.sy-dot{flex:0 0 auto;width:14px;height:14px;border-radius:50%;border:1.5px solid rgba(28,22,19,.35);box-sizing:border-box;background:#fff}' +
    '.sy-opt.is-on{border-color:var(--mahogany,#6e3126);background:rgba(110,49,38,.06)}' +
    '.sy-opt.is-on .sy-dot{border-color:var(--mahogany,#6e3126);background:radial-gradient(circle,var(--mahogany,#6e3126) 0 38%,#fff 42%)}' +
    '.sy-opt:focus-within{outline:2px solid var(--mahogany,#6e3126);outline-offset:2px}' +
    '.sy-opt-text{display:grid;gap:1px;min-width:0}' +
    '.sy-opt-text strong{font-weight:600}' +
    '.sy-opt-text small{font-size:.72rem;color:rgba(28,22,19,.62)}' +

    // the delivery line under the day and time
    '.sy-note{margin:0;font-size:.78rem;line-height:1.45;color:rgba(28,22,19,.7)}' +
    '.sy-note strong{font-weight:600;color:var(--ink,#1c1613)}' +

    // what you pay: one short line of facts
    '.sy-sum{background:var(--paper-dim,#e8dfd0);border-radius:2px 12px 2px 12px;padding:9px 13px;margin:0;' +
      'display:flex;flex-wrap:wrap;gap:3px 16px;font-size:.8rem;line-height:1.35;color:rgba(28,22,19,.72)}' +
    '.sy-sum span{white-space:nowrap}' +
    '.sy-sum span b{font-weight:600;color:var(--ink,#1c1613)}' +
    '.sy-sum .is-free b{color:var(--mahogany,#6e3126)}' +
    '.sy-sum .is-pay b{color:var(--mahogany,#6e3126);font-size:.92rem}' +

    '.sy-dialog :focus-visible{outline:2px solid var(--mahogany,#6e3126);outline-offset:2px}' +
    // phones that zoom the page when a field smaller than 16px is tapped (iPhone)
    '@supports (-webkit-touch-callout:none){.sy-input{font-size:16px}}' +
    'html.sy-locked{overflow:hidden}';

  /* ---------------- helpers ---------------- */
  function safeGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* private mode: skip */ } }

  // "KSh 11,500" -> 11500   (null if there is no number)
  function amountOf(price) {
    var m = String(price || '').match(/[\d][\d,]*/);
    return m ? parseInt(m[0].replace(/,/g, ''), 10) : null;
  }
  function ksh(n) { return 'KSh ' + Number(n).toLocaleString('en-KE'); }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  /* ---------------- the dialog (built the first time it is needed) ---------------- */
  var dlg, form, areaInput, dayInput, timeInput, dayField, noteEl, errorEl, dayErrorEl, sumEl, thumbEl, titleSubEl;
  var current = null;   // the lamp being ordered
  var plan = null;      // its delivery days and windows (null if the rules could not load)
  var opener = null;    // the button that opened the dialog

  function build() {
    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    dlg = document.createElement('dialog');
    dlg.className = 'sy-dialog';
    dlg.tabIndex = -1;
    dlg.setAttribute('aria-labelledby', 'sy-title');
    dlg.innerHTML =
      '<form class="sy-form" method="dialog" novalidate>' +
        '<div class="sy-head">' +
          '<img class="sy-thumb" alt="" hidden>' +
          '<div class="sy-head-text"><h2 class="sy-title" id="sy-title">' + W.title + '</h2><p class="sy-sub" id="sy-product"></p></div>' +
          '<button type="button" class="sy-x" data-close aria-label="' + W.close + '">' +
            '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg>' +
          '</button>' +
        '</div>' +
        '<div class="sy-body">' +
          '<fieldset class="sy-field"><legend class="sy-visually-hidden">' + W.zoneLegend + '</legend>' +
            '<div class="sy-opts">' +
              '<label class="sy-opt"><input type="radio" name="zone" value="in" checked><span class="sy-dot"></span><span class="sy-opt-text"><strong>' + W.zoneIn + '</strong></span></label>' +
              '<label class="sy-opt"><input type="radio" name="zone" value="out"><span class="sy-dot"></span><span class="sy-opt-text"><strong>' + W.zoneOut + '</strong></span></label>' +
            '</div></fieldset>' +
          '<div class="sy-field"><label class="sy-lab" for="sy-area">' + W.areaLabel + '</label>' +
            '<input class="sy-input" id="sy-area" name="area" type="text" maxlength="80" autocomplete="address-level2" ' +
              'aria-describedby="sy-error" placeholder="' + W.areaPlaceholder + '">' +
            '<p class="sy-error" id="sy-error" role="alert"></p></div>' +
          '<div class="sy-field" id="sy-day-field">' +
            '<div class="sy-row">' +
              '<div><label class="sy-lab" for="sy-day">' + W.dayLabel + '</label>' +
                '<select class="sy-input" id="sy-day" name="day" aria-describedby="sy-day-error"></select></div>' +
              '<div><label class="sy-lab" for="sy-time">' + W.timeLabel + '</label>' +
                '<select class="sy-input" id="sy-time" name="time"></select></div>' +
            '</div>' +
            '<p class="sy-error" id="sy-day-error" role="alert"></p></div>' +
          '<p class="sy-note" id="sy-note" aria-live="polite"></p>' +
          '<fieldset class="sy-field"><legend class="sy-legend">' + W.payLegend + '</legend>' +
            '<div class="sy-opts">' +
              '<label class="sy-opt"><input type="radio" name="pay" value="full" checked><span class="sy-dot"></span><span class="sy-opt-text"><strong>' + W.payFull + '</strong><small>' + W.payFullSub + '</small></span></label>' +
              '<label class="sy-opt"><input type="radio" name="pay" value="deposit"><span class="sy-dot"></span><span class="sy-opt-text"><strong>' + W.payDeposit + '</strong><small>' + W.payDepositSub + '</small></span></label>' +
            '</div></fieldset>' +
          '<p class="sy-sum" id="sy-sum" aria-live="polite"></p>' +
        '</div>' +
        '<div class="sy-foot">' +
          '<button type="submit" class="btn btn-primary" aria-label="' + W.submit + ' on WhatsApp">' + WA_MARK + W.submit + '</button>' +
          '<p class="sy-reassure">' + W.reassure + '</p>' +
        '</div>' +
      '</form>';
    document.body.appendChild(dlg);

    form = dlg.querySelector('form');
    areaInput = dlg.querySelector('#sy-area');
    dayInput = dlg.querySelector('#sy-day');
    timeInput = dlg.querySelector('#sy-time');
    noteEl = dlg.querySelector('#sy-note');
    dayField = dlg.querySelector('#sy-day-field');
    errorEl = dlg.querySelector('#sy-error');
    dayErrorEl = dlg.querySelector('#sy-day-error');
    sumEl = dlg.querySelector('#sy-sum');
    thumbEl = dlg.querySelector('.sy-thumb');
    titleSubEl = dlg.querySelector('#sy-product');

    form.addEventListener('change', refresh);
    // an error goes away as soon as the person fixes the field
    areaInput.addEventListener('input', function () { errorEl.textContent = ''; areaInput.removeAttribute('aria-invalid'); });
    dayInput.addEventListener('change', function () {
      dayErrorEl.textContent = '';
      dayInput.removeAttribute('aria-invalid');
      fillTimes();
    });
    timeInput.addEventListener('change', function () { dayErrorEl.textContent = ''; timeInput.removeAttribute('aria-invalid'); });
    dlg.querySelector('[data-close]').addEventListener('click', function () { dlg.close(); });

    // Close on a click on the dim background, but not when a text selection
    // that started inside the dialog happens to end outside it.
    var downOnBackdrop = false;
    dlg.addEventListener('pointerdown', function (e) { downOnBackdrop = (e.target === dlg); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg && downOnBackdrop) dlg.close(); });

    dlg.addEventListener('close', function () {
      document.documentElement.classList.remove('sy-locked');
      if (opener && typeof opener.focus === 'function') opener.focus();
    });

    form.addEventListener('submit', onSubmit);
  }

  // The delivery rules for this lamp, or null if they cannot be used. Whatever
  // goes wrong here, ordering still works: the dialog just asks for the date on WhatsApp.
  function planFor(info) {
    try { return D && info.lampId ? D.compute(info.lampId) : null; } catch (e) { return null; }
  }

  // "Today, Wed 9 Dec" / "Tomorrow, Thu 10 Dec" / "Fri 11 Dec"
  function dayText(d) {
    return (d.relative === 'today' ? W.today + ', ' : d.relative === 'tomorrow' ? W.tomorrow + ', ' : '') + d.short;
  }

  // Only valid days are listed, and the earliest one is already chosen.
  function fillDays(keep) {
    var html = '';
    if (plan) plan.days.forEach(function (d) {
      html += '<option value="' + esc(d.iso) + '">' + esc(dayText(d)) + '</option>';
    });
    dayInput.innerHTML = html;
    pick(dayInput, keep);
    fillTimes();
  }

  // Chooses the option with this value, or the first one (the earliest).
  function pick(select, value) {
    select.selectedIndex = 0;
    if (!value) return;
    for (var i = 0; i < select.options.length; i++) {
      if (select.options[i].value === value) { select.selectedIndex = i; return; }
    }
  }

  function dayFor(iso) {
    if (!plan) return null;
    for (var i = 0; i < plan.days.length; i++) if (plan.days[i].iso === iso) return plan.days[i];
    return null;
  }

  // The windows still possible on the chosen day. Keeps the person's choice if
  // it is still there, otherwise the earliest one.
  function fillTimes(keep) {
    var d = dayFor(dayInput.value);
    var was = keep || timeInput.value;
    var html = '';
    if (d) d.windows.forEach(function (w) {
      html += '<option value="' + esc(w.id) + '">' + esc(w.label) + '</option>';
    });
    timeInput.innerHTML = html;
    pick(timeInput, was);
    refresh();
  }

  // The earliest-delivery line for the current lamp, as HTML for the dialog.
  function lineHtml(p) {
    var l = W.line(lineData(p));
    return '<strong>' + esc(l.lead) + '</strong> ' + esc(l.rest);
  }
  // "tomorrow, Friday 11 December" (a near date feels closer in words than in numbers)
  function whenText(d) {
    return (d.relative ? d.relative + ', ' : '') + d.label;
  }
  function lineData(p) {
    return {
      sameDay: p.sameDay,
      madeToOrder: p.status === D.status.madeToOrder,
      madeToOrderDays: p.madeToOrderDays,
      earliest: whenText(p.earliest)
    };
  }

  function zone() { return form.elements.zone.value; }
  function paysDeposit() { return form.elements.pay.value === 'deposit'; }

  // Keeps the highlighted cards, the day field and the "what you pay" box
  // in step with the answers. Outside Nairobi there is no day to pick: we
  // send the earliest date together with the delivery quote.
  function refresh() {
    Array.prototype.forEach.call(form.querySelectorAll('.sy-opt'), function (l) {
      l.classList.toggle('is-on', l.querySelector('input').checked);
    });
    var inside = zone() === 'in';
    dayField.hidden = !inside || !plan;
    noteEl.innerHTML = !inside ? esc(W.lineOut) : plan ? lineHtml(plan) : esc(W.lineNoRules);

    var total = current && amountOf(current.price);
    var dep = total ? Math.round(total * DEPOSIT_PERCENT / 100) : 0;
    var rows = '<span class="' + (inside ? 'is-free' : '') + '"><b>' + (inside ? W.sumDeliveryIn : W.sumDeliveryOut) + '</b></span>';
    if (paysDeposit()) {
      rows += '<span class="is-pay">' + W.sumPayNow + ' <b>' + (total ? ksh(dep) : W.sumPayNowDeposit) + '</b></span>';
      if (total) rows += '<span>' + W.sumBalance + ' <b>' + ksh(total - dep) + '</b></span>';
    } else {
      rows += '<span class="is-pay">' + W.sumPayNow + ' <b>' + (total ? ksh(total) : '') + '</b>' + (total ? '' : W.sumPayNowFull) + '</span>';
    }
    sumEl.innerHTML = rows;
  }

  function openWhatsApp(url) {
    // A real link click (not window.open with "noopener", which always
    // returns null and would also navigate this page): opens WhatsApp in a
    // new tab, or the app on a phone, and leaves the product page where it is.
    var a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function fail(input, errEl, text) {
    errEl.textContent = text;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  }

  function onSubmit(e) {
    e.preventDefault();
    errorEl.textContent = '';
    dayErrorEl.textContent = '';
    areaInput.removeAttribute('aria-invalid');
    dayInput.removeAttribute('aria-invalid');

    var inside = zone() === 'in';
    var area = areaInput.value.trim().replace(/\s+/g, ' ');
    if (area.length < 2) return fail(areaInput, errorEl, W.areaError);

    // delivery day and time window (Nairobi orders only). The rules are run
    // again now, because the dialog may have been open a while: a window that
    // has just passed is never sent.
    var when = '', sameDay = false;
    if (inside && plan) {
      var chosenDay = dayInput.value, chosenTime = timeInput.value;
      var fresh = planFor(current);
      var stillOk = false;
      if (fresh) fresh.days.forEach(function (d) {
        if (d.iso === chosenDay) d.windows.forEach(function (w) { if (w.id === chosenTime) stillOk = true; });
      });
      if (!fresh || !stillOk) {
        plan = fresh;
        fillDays();
        return fail(dayInput, dayErrorEl, plan ? W.dayChanged : W.dayError);
      }
      plan = fresh;
      var day = dayFor(chosenDay), win = null;
      day.windows.forEach(function (w) { if (w.id === chosenTime) win = w; });
      when = whenText(day) + ', ' + win.label;
      sameDay = day.relative === 'today';
    }

    var deposit = paysDeposit();
    var total = amountOf(current.price);
    var dep = total ? Math.round(total * DEPOSIT_PERCENT / 100) : 0;
    var place = inside && !/nairobi/i.test(area) ? area + ', ' + FREE_DELIVERY_AREA : area;

    // remember the answers for the next order on this phone or computer
    safeSet('syimi-order-area', area);
    safeSet('syimi-order-zone', inside ? 'in' : 'out');
    safeSet('syimi-order-pay', deposit ? 'deposit' : 'full');

    var text = W.message({
      name: current.name.replace(/\s*[—–]\s*/g, ' '),   // "Haven — Beige" -> "Haven Beige"
      price: current.price,
      total: total,
      place: place,
      inside: inside,
      when: when,
      sameDay: sameDay,
      stamp: plan ? plan.now.stamp : '',
      status: plan ? plan.status : '',
      deposit: deposit,
      depositAmount: total ? ksh(dep) : '',
      balanceAmount: total ? ksh(total - dep) : ''
    });
    var url = 'https://wa.me/' + current.phone + '?text=' + encodeURIComponent(text);
    dlg.close();
    openWhatsApp(url);
  }

  /* ---------------- the delivery line on the product page ---------------- */
  // One extra row in the panel under the price: "Earliest delivery: ...".
  // It is added here, so the product pages only need the script tags. It is
  // worked out again every minute and when the page comes back into view, so
  // it never goes out of date while the page is open. On a Sold lamp there is
  // no order button, so nothing is added.
  var CALENDAR_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';

  function showProductLine() {
    if (!D) return;
    var terms = document.querySelector('.product-meta .order-terms');
    var btn = document.querySelector('.product-meta .hero-actions [data-whatsapp-order]');
    if (!terms || !btn || terms.hidden) return;
    var info = productInfo(btn);
    var p = planFor(info);
    var row = terms.querySelector('.order-terms-when');
    if (!p) { if (row) row.remove(); return; }
    var l = W.line(lineData(p));
    if (!row) {
      row = document.createElement('li');
      row.className = 'order-terms-when';
      row.innerHTML = '<span class="order-terms-icon">' + CALENDAR_ICON + '</span><span></span>';
      // after the delivery cost row, before the payment row
      terms.insertBefore(row, terms.children[1] || null);
    }
    row.lastChild.innerHTML = '<strong>' + esc(l.lead) + '</strong> ' + esc(l.rest);
  }
  function startProductLine() {
    showProductLine();
    setInterval(showProductLine, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) showProductLine(); });
    // if the phone's clock was found to be wrong, show the corrected line
    if (D && D.clockReady && D.clockReady.then) D.clockReady.then(showProductLine);
  }
  // Wait for the page to finish, so a Sold lamp (which availability.js sets up then) is left alone.
  if (document.readyState === 'complete') startProductLine();
  else document.addEventListener('DOMContentLoaded', startProductLine);

  /* ---------------- take over the order button ---------------- */
  function productInfo(btn) {
    var scope = btn.closest('main, article, .product, section') || document;
    var name = btn.getAttribute('data-product');
    if (!name) {
      var h1 = scope.querySelector('h1') || document.querySelector('h1');
      name = h1 ? h1.textContent : '';
    }
    // data-price is kept current by js/prices.js. Otherwise read the price on
    // the page, preferring the discounted one (".price-now") over a crossed-out one.
    var price = btn.getAttribute('data-price');
    if (!price) {
      var el = scope.querySelector('.price-now, [data-price], .price, .product-price');
      var m = el && el.textContent.match(/KSh\s?[\d,]+/i);
      price = m ? m[0] : '';
    }
    var link = btn.getAttribute('href') || '';
    var phone = (link.match(/wa\.me\/(\d+)/) || [])[1] || FALLBACK_PHONE;
    var img = document.querySelector('.main-photo img, .product-detail img');
    // "haven-beige": from the button, or from the page's file name
    var lampId = btn.getAttribute('data-price-key') ||
      ((location.pathname.match(/([^\/]+)\.html?$/) || [])[1] || '');
    return {
      lampId: lampId,
      name: (name || '').replace(/\s+/g, ' ').trim(),
      price: (price || '').trim(),
      phone: phone,
      photo: img ? (img.currentSrc || img.src) : ''
    };
  }

  // Capture phase, so this runs before any other click handler on the button.
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // keep "open in new tab" working
    var btn = e.target.closest && e.target.closest('a[href*="wa.me"], a[href*="whatsapp.com"], [data-whatsapp-order]');
    if (!btn) return;

    var marked = btn.hasAttribute('data-whatsapp-order');
    var isOrderButton = marked || /order/i.test(btn.textContent);
    var onProductPage = marked || location.pathname.indexOf('/products/') !== -1;
    var disabled = btn.getAttribute('aria-disabled') === 'true' || btn.hasAttribute('disabled') || btn.classList.contains('is-sold');
    if (!isOrderButton || !onProductPage || disabled) return;

    var info = productInfo(btn);
    if (!info.name) return; // cannot build a message, so let the normal link run

    e.preventDefault();
    e.stopPropagation();
    if (!dlg) build();
    current = info;
    opener = btn;

    titleSubEl.textContent = info.name + (info.price ? ' · ' + info.price : '');
    if (info.photo) { thumbEl.src = info.photo; thumbEl.hidden = false; } else { thumbEl.hidden = true; }
    errorEl.textContent = '';
    dayErrorEl.textContent = '';
    areaInput.removeAttribute('aria-invalid');
    dayInput.removeAttribute('aria-invalid');
    plan = planFor(info);                        // the days and times are worked out fresh for each order
    fillDays();

    // earlier answers on this device
    var savedArea = safeGet('syimi-order-area');
    var savedZone = safeGet('syimi-order-zone');
    var savedPay = safeGet('syimi-order-pay');
    areaInput.value = savedArea || '';
    form.elements.zone.value = savedZone === 'out' ? 'out' : 'in';
    form.elements.pay.value = savedPay === 'deposit' ? 'deposit' : 'full';

    refresh();
    document.documentElement.classList.add('sy-locked');
    dlg.showModal();
    // On a laptop, start typing the area straight away. On a phone, don't pop
    // the keyboard over the sheet before the person has seen it.
    if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
      areaInput.focus();
      if (areaInput.value) areaInput.select();
    } else {
      dlg.focus();
    }
  }, true);
})();
