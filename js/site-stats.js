/* ============================================================
   SYIMI SITE STATS — numbers shown on the site, in one place.

   HOMES LIT BY SYIMI:  change the number below (for example 15 to 17),
   save, and upload this file. The "Homes with a SYIMI lamp" item in the
   strip under the home page hero updates by itself.
   ============================================================ */
window.SYIMI_STATS = {
  homesDelivered: 17
};

/* ------------------------------------------------------------
   Everything below puts the numbers on the page.
   You shouldn't need to edit anything past this line.
   ------------------------------------------------------------ */
(function () {
  function apply() {
    var stats = window.SYIMI_STATS || {};
    document.querySelectorAll('[data-stat]').forEach(function (el) {
      var key = el.getAttribute('data-stat');
      var value = stats[key];
      if (value == null || value === '') return;           // no number: the item stays hidden
      el.textContent = Number(value).toLocaleString('en-KE');
      var item = el.closest('[data-stat-item]');
      if (item) item.hidden = false;
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  } else {
    apply();
  }
})();
