/* ============================================================
   SYIMI HOME PAGE: the delivery line under each "Lamps to start with"
   card. It reads the same settings as the lamp pages (js/availability.js,
   "SYIMI DELIVERY SETTINGS"), so there is nothing to edit here.

     Penumbra ................ "Made for you in about 3 working days"
     shade on hand ........... "Same or next-day delivery in Nairobi"
     shade to prepare ........ "Made for you, delivery date on the lamp page"

   If the settings can't be read, the card keeps its plain line
   "Free delivery within Nairobi".
   ============================================================ */
(function () {
  function fill() {
    var D = window.SYIMI_DELIVERY;
    if (!D || !D.compute) return;
    document.querySelectorAll('[data-delivery-line]').forEach(function (el) {
      var r;
      try { r = D.compute(el.getAttribute('data-delivery-line')); } catch (e) { return; }
      if (!r || r.safeMode) return;
      var text;
      if (r.status === D.status.madeToOrder) {
        text = 'Made for you in about ' + r.madeToOrderDays + ' working days';
      } else if (r.status === D.status.onHand) {
        text = 'Same or next-day delivery in Nairobi';
      } else {
        text = 'Made for you, delivery date on the lamp page';
      }
      el.textContent = text;
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fill);
  else fill();
})();
