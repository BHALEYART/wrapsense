/* Quick contact form (home page): name, email, phone, optional product.
   "Give more details" hands what's been typed to the full quote form (via sessionStorage,
   never the URL) and opens it. Submits to the same endpoint as the full form. */
(function () {
  'use strict';
  var d = document;
  d.querySelectorAll('[data-lead-mini]').forEach(function (form) {
    var alertBox = form.querySelector('[data-form-alert]');
    var submitBtn = form.querySelector('[data-submit]');
    var more = form.querySelector('[data-mini-details]');
    var attempted = false, started = false;
    var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var KEYS = ['first_name', 'last_name', 'email', 'phone', 'product', 'machine_model', 'message'];
    var quickType = form.getAttribute('data-quick-type') || '';
    var quickInterest = form.getAttribute('data-quick-interest') || '';

    more.addEventListener('change', function () {
      if (!more.checked) return;
      var draft = {};
      KEYS.forEach(function (k) { var el = form.elements[k]; var v = el ? (el.value || '').trim() : ''; if (v) draft[k] = v; });
      try { sessionStorage.setItem('ws_lead_draft', JSON.stringify(draft)); } catch (x) {}
      window.WS && WS.track('form_details_toggle', { on: true, form: form.elements.form_location.value });
      location.href = '/contact/?details=1' + (quickType ? '&type=' + encodeURIComponent(quickType) : '') + (quickInterest ? '&interest=' + encodeURIComponent(quickInterest) : '');
    });

    var rules = {
      email: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Enter an email address like name@company.com.'; },
      phone: function (v) { return v.replace(/\D/g, '').length >= 7 ? '' : 'Enter a phone number we can reach you on.'; },
    };
    var labelOf = function (el) { var l = form.querySelector('label[for="' + el.id + '"]'); return l ? l.childNodes[0].textContent.trim() : el.name; };
    function check(el) {
      var v = (el.value || '').trim(), msg = '';
      if (el.required && !v) msg = labelOf(el) + ' is required.';
      else if (v && rules[el.name]) msg = rules[el.name](v);
      var err = d.getElementById(el.id + '-err');
      if (err) { err.textContent = msg; err.hidden = !msg; }
      if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
      return msg;
    }
    var visible = function () { return [].slice.call(form.querySelectorAll('.field input')); };
    form.addEventListener('blur', function (e) { if (attempted && e.target.matches('.field input')) check(e.target); }, true);
    form.addEventListener('input', function (e) { if (e.target.getAttribute('aria-invalid') === 'true') check(e.target); });
    form.addEventListener('focusin', function () { if (!started) { started = true; window.WS && WS.track('form_start', { form: form.elements.form_location.value + '_quick' }); } });

    function showAlert(type, html) {
      alertBox.className = 'form-alert form-alert--' + type;
      alertBox.innerHTML = html;
      alertBox.hidden = false;
      alertBox.focus();
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (submitBtn.getAttribute('aria-disabled') === 'true') return; // already sending
      attempted = true;
      var errors = visible().map(function (el) { return { el: el, msg: check(el) }; }).filter(function (x) { return x.msg; });
      if (errors.length) {
        showAlert('error', '<strong>Please fix ' + (errors.length === 1 ? 'this field' : 'these ' + errors.length + ' fields') + ':</strong><ul>' +
          errors.map(function (x) { return '<li><a href="#' + x.el.id + '">' + esc(x.msg) + '</a></li>'; }).join('') + '</ul>');
        alertBox.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function (ev) { ev.preventDefault(); d.getElementById(a.getAttribute('href').slice(1)).focus(); }); });
        return;
      }
      var data = {};
      new FormData(form).forEach(function (v, k) { data[k] = typeof v === 'string' ? v.trim() : v; });
      var attr = window.WS ? WS.attribution() : {};
      data.attribution = attr;
      data.page = location.pathname + location.search;
      var hutk = d.cookie.match(/(?:^|; )hubspotutk=([^;]+)/);
      if (hutk) data.hutk = decodeURIComponent(hutk[1]);

      submitBtn.classList.add('is-loading');
      submitBtn.setAttribute('aria-disabled', 'true');
      alertBox.hidden = true;
      // Server rejects sends within 3 s of page load (bot protection); a fast human just waits it out.
      setTimeout(send, Math.max(0, 3150 - performance.now()));
      function send() {
      data._e = String(Math.round(performance.now()));
      fetch(form.action, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, body: j }; }); })
        .then(function (res) {
          if (!res.ok) throw res.body;
          if (window.WS) WS.track('generate_lead', { lead_type: quickType || 'quick', form: form.elements.form_location.value, source: attr.ft_utm_source || attr.ft_source || '', medium: attr.ft_utm_medium || '' });
          try { sessionStorage.setItem('ws_lead_sent', '1'); } catch (x) {}
          showAlert('success', 'Thanks — your details were sent. Taking you to the confirmation page…');
          setTimeout(function () { location.href = '/thank-you/'; }, 600);
        })
        .catch(function (err) {
          submitBtn.classList.remove('is-loading');
          submitBtn.removeAttribute('aria-disabled');
          var fieldErrs = err && err.fields;
          if (fieldErrs) Object.keys(fieldErrs).forEach(function (k) { var el = form.elements[k]; if (el && el.id) { var er = d.getElementById(el.id + '-err'); if (er) { er.textContent = fieldErrs[k]; er.hidden = false; } el.setAttribute('aria-invalid', 'true'); } });
          showAlert('error', (err && err.error ? esc(err.error) + ' ' : '') + 'Sorry — we couldn’t send that just now. Please try again, or email <a href="mailto:sales@wrapsensepackaging.com">sales@wrapsensepackaging.com</a>.');
          window.WS && WS.track('form_error', { form: form.elements.form_location.value + '_quick' });
        });
      }
    });
  });
})();
