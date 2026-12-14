/* ============================================================
   SYIMI HOME PAGE SLIDER

   One lamp per slide. Slides live in index.html (one <div class="hero-slide">
   per lamp, with its photo and a caption linking to that lamp's page).
   To add, swap or remove a lamp, edit its slide there (up to 5 is best).

   - Arrows on both sides, dots at the bottom, swipe on touch screens,
     left/right arrow keys when the slider has focus.
   - Computers (wider than 900px): fades to the next lamp every few seconds
     (change DELAY below). It pauses while the mouse is over the slider,
     and stops for good once someone clicks an arrow or a dot, or swipes.
   - Phones and tablets (900px and narrower): no autoplay, you move it yourself.
   - No autoplay either for visitors who asked their device to reduce motion,
     while the tab is in the background, or when the slider is scrolled out of view.
   - Without JavaScript the first photo simply shows.
   ============================================================ */
(function () {
  'use strict';

  var DELAY = 5000; // milliseconds each photo stays up (computers only)

  var root = document.querySelector('[data-hero-slider]');
  if (!root) return;
  var slides = Array.prototype.slice.call(root.querySelectorAll('.hero-slide'));
  if (slides.length < 2) return;

  var index = 0;
  var timer = null;
  var offscreen = false;
  var hovering = false;
  var hasFocus = false;
  var stopped = false; // true once a person has used the arrows, dots or swipe

  var wide = window.matchMedia('(min-width: 901px)');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // The other photos load quietly once the page is ready.
  window.addEventListener('load', function () {
    slides.forEach(function (s) {
      var img = s.querySelector('img');
      if (img) img.loading = 'eager';
    });
  });

  /* ---------- controls (built here, so they only exist when they work) ---------- */
  var ARROW_LEFT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var ARROW_RIGHT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';

  function button(cls, label, html) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.setAttribute('aria-label', label);
    if (html) b.innerHTML = html;
    return b;
  }

  var prev = button('hero-arrow hero-arrow--prev', 'Previous lamp', ARROW_LEFT);
  var next = button('hero-arrow hero-arrow--next', 'Next lamp', ARROW_RIGHT);
  var dotsWrap = document.createElement('div');
  dotsWrap.className = 'hero-dots';

  var dots = slides.map(function (s, n) {
    var cap = s.querySelector('.hero-caption');
    var name = cap ? cap.textContent.trim() : 'slide ' + (n + 1);
    var d = button('hero-dot', 'Show ' + name);
    d.addEventListener('click', function () { go(n, true); });
    dotsWrap.appendChild(d);
    return d;
  });

  root.appendChild(prev);
  root.appendChild(next);
  root.appendChild(dotsWrap);

  /* ---------- showing a slide ---------- */
  function show(i) {
    index = (i + slides.length) % slides.length;
    slides.forEach(function (s, n) {
      var on = n === index;
      s.classList.toggle('is-active', on);
      s.setAttribute('aria-hidden', on ? 'false' : 'true');
      if (on) s.removeAttribute('inert'); else s.setAttribute('inert', '');
    });
    dots.forEach(function (d, n) {
      var on = n === index;
      d.classList.toggle('is-active', on);
      if (on) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current');
    });
  }

  // byPerson = true when someone clicked, tapped, swiped or used the keys:
  // from then on the slider no longer moves by itself.
  function go(i, byPerson) {
    if (byPerson) stopped = true;
    show(i);
    restart();
  }

  /* ---------- autoplay (computers only) ---------- */
  function canAutoplay() {
    return wide.matches && !calm.matches && !stopped && !hovering && !hasFocus && !offscreen && !document.hidden;
  }

  function restart() {
    if (timer) { clearInterval(timer); timer = null; }
    if (canAutoplay()) {
      timer = setInterval(function () { show(index + 1); }, DELAY);
    }
  }

  prev.addEventListener('click', function () { go(index - 1, true); });
  next.addEventListener('click', function () { go(index + 1, true); });

  root.addEventListener('mouseenter', function () { hovering = true; restart(); });
  root.addEventListener('mouseleave', function () { hovering = false; restart(); });
  root.addEventListener('focusin', function () { hasFocus = true; restart(); });
  root.addEventListener('focusout', function () { hasFocus = false; restart(); });

  root.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { go(index - 1, true); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { go(index + 1, true); e.preventDefault(); }
  });

  /* ---------- swipe ---------- */
  var startX = 0, startY = 0, tracking = false;
  root.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) { tracking = false; return; }
    tracking = true;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });
  root.addEventListener('touchend', function (e) {
    if (!tracking) return;
    tracking = false;
    var t = e.changedTouches[0];
    var dx = t.clientX - startX;
    var dy = t.clientY - startY;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      go(dx < 0 ? index + 1 : index - 1, true);
    }
  }, { passive: true });
  root.addEventListener('touchcancel', function () { tracking = false; }, { passive: true });

  /* ---------- start / stop rules ---------- */
  document.addEventListener('visibilitychange', restart);
  function onChange() { restart(); }
  if (wide.addEventListener) { wide.addEventListener('change', onChange); calm.addEventListener('change', onChange); }
  else if (wide.addListener) { wide.addListener(onChange); calm.addListener(onChange); }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      offscreen = !entries[0].isIntersecting;
      restart();
    }, { threshold: 0.2 }).observe(root);
  }

  show(0);
  restart();
})();
