/* WrapSense — site-wide behavior: navigation + first-party lead attribution. No dependencies. */
(function () {
  'use strict';
  var d = document, w = window;
  d.documentElement.classList.add('js');

  /* ───────────── Lead attribution (first-party, localStorage — no cookies) ─────────────
     first touch  : where the visitor originally came from (never overwritten)
     last touch   : most recent campaign / external referral
     journey      : pages viewed this session, machines viewed, finder answers
     Everything stays in the browser until a form is submitted. With Global Privacy Control
     on, data is kept for the current session only. */
  var GPC = !!navigator.globalPrivacyControl;
  var persist = (function () { try { var s = GPC ? sessionStorage : localStorage; s.setItem('_t', '1'); s.removeItem('_t'); return s; } catch (e) { return null; } })();
  var session = (function () { try { return sessionStorage; } catch (e) { return null; } })();
  var get = function (s, k) { try { return JSON.parse(s.getItem('ws_' + k)); } catch (e) { return null; } };
  var set = function (s, k, v) { try { s && s.setItem('ws_' + k, JSON.stringify(v)); } catch (e) {} };

  var params = new URLSearchParams(location.search);
  var CAMPAIGN_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid', 'li_fat_id', 'ttclid'];
  var ref = d.referrer && d.referrer.indexOf(location.host) === -1 ? d.referrer : '';
  var touch = { ts: new Date().toISOString(), landing: location.pathname + location.search, referrer: ref };
  var hasCampaign = false;
  CAMPAIGN_KEYS.forEach(function (k) { var v = params.get(k); if (v) { touch[k] = v.slice(0, 200); hasCampaign = true; } });
  if (!touch.utm_source && !hasCampaign) touch.source = ref ? (function () { try { return new URL(ref).hostname; } catch (e) { return 'referral'; } })() : 'direct';

  if (persist) {
    if (!get(persist, 'ft')) set(persist, 'ft', touch);
    if (hasCampaign || ref || !get(persist, 'lt')) set(persist, 'lt', touch);
    if (session && !get(session, 'sess')) { set(session, 'sess', 1); set(persist, 'visits', (get(persist, 'visits') || 0) + 1); }
  }
  if (session) {
    var pages = get(session, 'pages') || [];
    pages.push(location.pathname);
    set(session, 'pages', pages.slice(-25));
  }

  w.dataLayer = w.dataLayer || [];
  var WS = (w.WS = w.WS || {});
  WS.track = function (event, data) {
    var payload = Object.assign({ event: event }, data || {});
    w.dataLayer.push(payload);
  };
  WS.store = { get: function (k) { return persist && get(persist, k); }, set: function (k, v) { set(persist, k, v); } };
  WS.noteInterest = function (slug) {
    if (!slug || !persist) return;
    var list = (get(persist, 'interest') || []).filter(function (s) { return s !== slug; });
    list.unshift(slug);
    set(persist, 'interest', list.slice(0, 12));
  };
  WS.attribution = function () {
    var ft = (persist && get(persist, 'ft')) || touch, lt = (persist && get(persist, 'lt')) || touch;
    var flat = {};
    Object.keys(ft).forEach(function (k) { flat['ft_' + k] = ft[k]; });
    Object.keys(lt).forEach(function (k) { flat['lt_' + k] = lt[k]; });
    flat.visits = (persist && get(persist, 'visits')) || 1;
    flat.pages = ((session && get(session, 'pages')) || []).join(' > ');
    flat.viewed_machines = ((persist && get(persist, 'interest')) || []).join(',');
    var f = persist && get(persist, 'finder');
    if (f) flat.finder = f.summary || '';
    var fin = persist && get(persist, 'financing');
    if (fin) flat.financing_estimate = 'equipment $' + fin.cost + ', est. monthly benefit $' + fin.monthly_benefit + ', est. payment $' + fin.payment;
    flat.submitted_from = location.pathname;
    flat.gpc = GPC ? '1' : '0';
    return flat;
  };

  // product pages: remember which machines were viewed
  var pm = location.pathname.match(/^\/machines\/[^/]+\/([^/]+)\/$/);
  if (pm) {
    WS.noteInterest(pm[1]);
    // Every quote link on a machine page (header, footer, banners) carries that machine into the form.
    d.querySelectorAll('a[href^="/contact/"]').forEach(function (a) {
      var u = new URL(a.getAttribute('href'), location.origin);
      if (u.searchParams.get('type') === 'service' || u.searchParams.get('interest')) return;
      u.searchParams.set('interest', pm[1]);
      a.setAttribute('href', u.pathname + u.search + u.hash);
    });
  }

  // click tracking: [data-track] plus tel:/mailto:/pdf links
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a, button');
    if (!a) return;
    var name = a.getAttribute('data-track');
    var href = a.getAttribute('href') || '';
    if (!name) {
      if (href.indexOf('tel:') === 0) name = 'phone_click';
      else if (href.indexOf('mailto:') === 0) name = 'email_click';
      else if (/\.pdf(#|$)/i.test(href)) name = 'catalog_download';
    }
    if (name) WS.track(name, { link_url: href, product: a.getAttribute('data-product') || undefined, cta: a.getAttribute('data-cta') || undefined, page: location.pathname });
  });

  /* Home hero contact form: always open on desktop, collapsible (starts closed) on phones/tablets. */
  var heroContact = d.querySelector('[data-hero-contact]');
  if (heroContact) {
    var wide = window.matchMedia('(min-width: 981px)');
    var syncHC = function () { if (wide.matches) heroContact.open = true; };
    syncHC();
    wide.addEventListener ? wide.addEventListener('change', syncHC) : wide.addListener(syncHC);
    heroContact.querySelector('summary').addEventListener('click', function (e) { if (wide.matches) e.preventDefault(); });
  }

  /* Mobile call bar: slide in once the visitor scrolls past the top of the page. */
  var callBar = d.querySelector('[data-call-bar]');
  if (callBar) {
    var onScroll = function () { callBar.classList.toggle('is-visible', window.scrollY > 280); };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }

  /* ───────────── Navigation ───────────── */
  var header = d.getElementById('site-header');
  var toggle = d.querySelector('.nav-toggle');
  var nav = d.getElementById('site-nav');
  var triggers = [].slice.call(d.querySelectorAll('.site-nav__trigger'));
  var mq = w.matchMedia('(max-width: 1080px)');

  function setMega(t, open) {
    triggers.forEach(function (o) {
      var on = o === t && open;
      o.setAttribute('aria-expanded', String(on));
      d.getElementById(o.getAttribute('aria-controls')).hidden = !on;
    });
  }
  var openTrigger = function () { return triggers.filter(function (t) { return t.getAttribute('aria-expanded') === 'true'; })[0]; };
  function setNav(open) {
    if (!toggle) return;
    if (open && header) d.documentElement.style.setProperty('--nav-top', Math.max(0, header.getBoundingClientRect().bottom) + 'px');
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
    d.body.classList.toggle('nav-open', open);
    if (!open) setMega(null, false);
  }
  if (toggle) toggle.addEventListener('click', function () { setNav(toggle.getAttribute('aria-expanded') !== 'true'); });
  triggers.forEach(function (t) { t.addEventListener('click', function () { setMega(t, t.getAttribute('aria-expanded') !== 'true'); }); });

  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var ot = openTrigger();
    if (ot) { setMega(null, false); ot.focus(); }
    else if (toggle && toggle.getAttribute('aria-expanded') === 'true') { setNav(false); toggle.focus(); }
  });
  d.addEventListener('click', function (e) {
    if (!mq.matches && openTrigger() && !e.target.closest('.has-mega')) setMega(null, false);
  });
  // close the desktop mega menu when focus leaves it
  d.addEventListener('focusin', function (e) {
    var ot = openTrigger();
    if (!mq.matches && ot && e.target.closest('.has-mega') !== ot.closest('.has-mega')) setMega(null, false);
  });
  mq.addEventListener && mq.addEventListener('change', function () { setNav(false); });

  var onScroll = function () { header && header.classList.toggle('is-scrolled', w.scrollY > 8); };
  w.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  var y = d.querySelector('[data-year]');
  if (y) y.textContent = new Date().getFullYear();
})();

// Tabs (home machine-family showcase): click, or arrow keys / Home / End
(function () {
  document.querySelectorAll('[data-tabs]').forEach(function (root) {
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    function select(t, focus) {
      tabs.forEach(function (x) {
        var on = x === t;
        x.setAttribute('aria-selected', on ? 'true' : 'false');
        x.tabIndex = on ? 0 : -1;
        var p = document.getElementById(x.getAttribute('aria-controls'));
        if (p) p.hidden = !on;
      });
      if (focus) t.focus();
      if (t.scrollIntoView && window.matchMedia('(max-width: 900px)').matches) t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        var k = e.key, n = null;
        if (k === 'ArrowDown' || k === 'ArrowRight') n = tabs[(i + 1) % tabs.length];
        else if (k === 'ArrowUp' || k === 'ArrowLeft') n = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (k === 'Home') n = tabs[0];
        else if (k === 'End') n = tabs[tabs.length - 1];
        if (n) { e.preventDefault(); select(n, true); }
      });
    });
  });
})();

// Background videos: load only near the viewport, pause off-screen; poster only for reduced motion / data saver
(function () {
  var vids = document.querySelectorAll('video[data-bg-video]');
  if (!vids.length) return;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);
  if (still || !('IntersectionObserver' in window)) return;
  vids.forEach(function (v) {
    var loaded = false;
    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) {
          if (!loaded) { v.src = window.matchMedia('(max-width: 900px)').matches ? v.getAttribute('data-src-sm') : v.getAttribute('data-src-lg'); loaded = true; }
          var p = v.play(); if (p && p.catch) p.catch(function () {});
        } else if (loaded) v.pause();
      });
    }, { rootMargin: '300px 0px' }).observe(v);
  });
})();

// Scroll reveal for [data-reveal] sections (armed by JS so no-JS / reduced-motion visitors see everything)
(function () {
  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('[data-reveal]').forEach(function (el) {
    el.classList.add('reveal-armed');
    var io = new IntersectionObserver(function (es) {
      if (es[0].isIntersecting) { el.classList.add('is-revealed'); io.disconnect(); }
    }, { threshold: 0, rootMargin: '0px 0px -20% 0px' }); // top past 80% of the viewport (works for tall sections too)
    io.observe(el);
  });
})();

// Phones: Toyota cards carousel — snaps to the next card every few seconds (loops); tap a card or a dot to switch
(function () {
  var list = document.querySelector('[data-qvs-carousel]');
  if (!list) return;
  var dotsWrap = list.parentNode.querySelector('.qvs-dots');
  var dots = dotsWrap ? Array.prototype.slice.call(dotsWrap.querySelectorAll('[data-qvs-dot]')) : [];
  var cards = Array.prototype.slice.call(list.children);
  var mq = window.matchMedia('(max-width: 700px)');
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var idx = 0, timer = null, holdUntil = 0, visible = false;
  function go(i, user) {
    idx = (i + cards.length) % cards.length;
    list.scrollTo({ left: cards[idx].offsetLeft - list.offsetLeft, behavior: still ? 'auto' : 'smooth' });
    mark();
    if (user) holdUntil = Date.now() + 9000; // let them read after a manual switch
  }
  function mark() { dots.forEach(function (d, k) { if (k === idx) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); }); }
  function tick() { if (!mq.matches || !visible || document.hidden || Date.now() < holdUntil) return; go(idx + 1); }
  function start() { stop(); if (!still) timer = setInterval(tick, 3800); }
  function stop() { if (timer) clearInterval(timer); timer = null; }
  function setup() {
    if (dotsWrap) dotsWrap.hidden = !mq.matches;
    if (mq.matches) start(); else stop();
  }
  // keep dots in sync with manual swipes
  var st;
  list.addEventListener('scroll', function () {
    clearTimeout(st);
    st = setTimeout(function () {
      var x = list.scrollLeft, best = 0, bd = Infinity;
      cards.forEach(function (c, k) { var d = Math.abs(c.offsetLeft - list.offsetLeft - x); if (d < bd) { bd = d; best = k; } });
      idx = best; mark();
    }, 80);
  }, { passive: true });
  list.addEventListener('touchstart', function () { holdUntil = Date.now() + 9000; }, { passive: true });
  list.addEventListener('click', function (e) { if (!mq.matches || e.target.closest('a')) return; go(idx + 1, true); });
  dots.forEach(function (d, k) { d.addEventListener('click', function () { go(k, true); }); });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }, { threshold: 0.4 }).observe(list); else visible = true;
  if (mq.addEventListener) mq.addEventListener('change', setup);
  setup();
})();

// Phones: auto-scrolling strips you can also swipe. The row is natively scrollable; we advance scrollLeft
// each frame, loop seamlessly at the duplicate copy, pause while touched/scrolled by the user and resume shortly after.
(function () {
  var strips = document.querySelectorAll('[data-mq-auto]');
  if (!strips.length || !window.requestAnimationFrame) return;
  var mq = window.matchMedia('(max-width: 700px)');
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  strips.forEach(function (vp) {
    var speed = parseFloat(vp.getAttribute('data-mq-auto')) || 40; // px per second
    var bar = vp.closest('.ind-marquee, [data-mq]');
    var track = vp.firstElementChild;
    var pos = 0, last = 0, touching = false, resumeAt = 0, visible = false, raf = 0, expected = -1;
    function half() { return track.scrollWidth / 2; }
    function wrap() {
      var h = half();
      if (h <= 0) return;
      if (vp.scrollLeft >= h) vp.scrollLeft -= h;
      else if (vp.scrollLeft <= 0) vp.scrollLeft += h;
      pos = expected = vp.scrollLeft;
    }
    function frame(t) {
      raf = 0;
      if (!mq.matches || still || !visible) { last = 0; return; }
      var dt = last ? Math.min(64, t - last) : 0; last = t;
      var paused = touching || t < resumeAt || (bar && bar.classList.contains('is-paused')) || document.hidden;
      if (!paused) {
        pos += speed * dt / 1000;
        vp.scrollLeft = pos;
        expected = vp.scrollLeft;
        if (vp.scrollLeft >= half()) wrap();
      }
      raf = requestAnimationFrame(frame);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }
    function hold(ms) { resumeAt = performance.now() + ms; }
    vp.addEventListener('touchstart', function () { touching = true; }, { passive: true });
    vp.addEventListener('touchend', function () { touching = false; hold(1200); }, { passive: true });
    vp.addEventListener('touchcancel', function () { touching = false; hold(1200); }, { passive: true });
    vp.addEventListener('scroll', function () {
      if (Math.abs(vp.scrollLeft - expected) < 2) return; // our own movement
      // user drag or momentum: follow it, keep the loop seamless, and wait before resuming
      wrap();
      if (!touching) hold(1200);
    }, { passive: true });
    vp.addEventListener('focusin', function () { hold(4000); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) kick(); }).observe(vp); else visible = true;
    if (mq.addEventListener) mq.addEventListener('change', function () { if (mq.matches) { pos = vp.scrollLeft; kick(); } });
    if (bar) bar.addEventListener('click', function (e) { if (e.target.closest('[data-marquee-toggle]')) { pos = vp.scrollLeft; last = 0; kick(); } });
    pos = vp.scrollLeft;
    kick();
  });
})();
