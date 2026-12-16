/* Internal site review page: filter the page directory by text and section. */
(function () {
  'use strict';
  var root = document.querySelector('[data-sr-filter]');
  if (!root) return;
  var q = root.querySelector('[data-sr-q]'), status = root.querySelector('[data-sr-status]');
  var chips = root.querySelectorAll('[data-sr-sec]'), sec = 'all';
  var items = document.querySelectorAll('[data-sr-item]'), groups = document.querySelectorAll('[data-sr-group]');
  function apply() {
    var term = q.value.trim().toLowerCase(), shown = 0;
    groups.forEach(function (g) {
      var on = sec === 'all' || g.getAttribute('data-sr-group') === sec, any = false;
      g.querySelectorAll('[data-sr-item]').forEach(function (it) {
        var hit = on && (!term || it.getAttribute('data-sr-text').indexOf(term) > -1);
        it.hidden = !hit; if (hit) { any = true; shown++; }
      });
      g.hidden = !any;
    });
    status.textContent = shown + ' of ' + items.length + ' pages shown';
  }
  q.addEventListener('input', apply);
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      sec = c.getAttribute('data-sr-sec');
      chips.forEach(function (x) { x.setAttribute('aria-pressed', String(x === c)); });
      apply();
    });
  });
  apply();
})();
