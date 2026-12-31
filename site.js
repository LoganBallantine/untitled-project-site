/* Untitled Project: page behaviour. Curtain, menu, scroll progress, tab title.
   scrollcraft.js drives the [data-sc-*] acts; nothing here touches the engine. */
(function () {
  var root = document.documentElement;
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  if (window.ScrollCraft) ScrollCraft.mount(document.body);

  /* a refresh always starts at the hero: no restored scroll position, no #section left in the address bar */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  /* an instant jump in every browser: scrollcraft.css sets html { scroll-behavior: smooth }, and .is-gliding switches it off */
  function jumpTo(y) {
    root.style.scrollBehavior = 'auto'; void getComputedStyle(root).scrollBehavior; /* applied before the scroll reads it */
    try { scrollTo({ top: y, behavior: 'instant' }); } catch (e) { scrollTo(0, y); } /* older Safari rejects 'instant' */
    root.style.scrollBehavior = '';
  }
  jumpTo(0);

  /* ---------------------------------------------------------- curtain: open on load.
     round 12: no loading line. An orange ring draws one full loop round UP, and the curtain opens once the loop is done and the page is ready. */
  var revealDone, revealedP = new Promise(function (r) { revealDone = r; });
  var ringHost = $('.curtain__ring');
  if (ringHost && !$('svg', ringHost)) ringHost.insertAdjacentHTML('afterbegin', '<svg class="curtain__loop" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" pathLength="100"/></svg>');

  function heroReady() {
    /* every hero plane decoded before the curtain opens, so the scene never assembles in front of the visitor.
       A plane that fails still resolves: the page is never blocked by one image. */
    return Promise.all($$('.hero__l').map(function (img) {
      return (img.decode ? img.decode() : new Promise(function (r) { img.onload = img.onerror = r; })).catch(function () {});
    }).concat($$('.book__frame').map(function (f) { /* /book: the curtain reopens on the loaded calendar */
      return new Promise(function (r) { f.addEventListener('load', r, { once: true }); });
    })));
  }

  function openCurtain() {
    if (!root.classList.contains('cur-on')) { root.classList.add('revealed'); revealDone(); return; }
    var circle = $('.curtain__loop circle');
    /* the ring MUST finish its loop before the curtain opens, on every load: wait for the animation itself */
    var ringDone = reduced || !circle ? Promise.resolve() : new Promise(function (res) {
      if (parseFloat(getComputedStyle(circle).strokeDashoffset) === 0) return res();
      circle.addEventListener('animationend', res, { once: true }); setTimeout(res, 1800);
    }); /* the ring's one loop (site.css .curtain__loop) */
    var ready = Promise.all([document.fonts ? document.fonts.ready : Promise.resolve(), heroReady()]);
    var safety = wait(4500); /* whatever the network does, the page is never held hostage */
    Promise.all([Promise.race([ready, safety]), ringDone]).then(function () {
      root.classList.add('cur-open');
      return wait(reduced ? 150 : 200);
    }).then(function () {
      root.classList.add('revealed');
      revealDone();
      progress.classList.add('is-live');
      return wait(reduced ? 300 : 800);
    }).then(function () {
      root.classList.remove('cur-on', 'cur-open', 'cur-quick');
    });
  }

  /* ---------------------------------------------------------- curtain: close into /book */
  function goThroughCurtain(href) {
    if (reduced) { var ur = new URL(href, location.href); if (ur.hash && ur.pathname !== location.pathname) { try { sessionStorage.setItem('up-goto', ur.hash.slice(1)); } catch (e) {} ur.hash = ''; } location.href = ur.href; return; }
    closeMenu(false);
    root.classList.add('cur-closing');
    void root.offsetWidth; /* commit the apart state so the halves animate in */
    root.classList.add('cur-shut');
    wait(950).then(function () { /* halves meet (1.15s), then the mark fades in (.35s), then a short hold */
      try { sessionStorage.setItem('up-curtain', 'closed'); } catch (e) {}
      /* a link into a section of another page (e.g. /#faq): carry the section across, the page opens on it */
      var u = new URL(href, location.href);
      if (u.hash && u.pathname !== location.pathname) { try { sessionStorage.setItem('up-goto', u.hash.slice(1)); } catch (e) {} u.hash = ''; }
      location.href = u.href;
    });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-curtain]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    goThroughCurtain(a.href);
  });
  /* browser Back from /book restores this page from cache with the curtain shut: slide it open again
     (cur-closing keeps it visible while the halves travel, then it is dropped) */
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted || !root.classList.contains('cur-shut')) return;
    requestAnimationFrame(function () {
      root.classList.remove('cur-shut');
      wait(reduced ? 0 : 1200).then(function () { root.classList.remove('cur-closing'); });
    });
  });

  /* ---------------------------------------------------------- scroll progress */
  var progress = $('.progress'), pFill = $('.progress__fill'), spark = $('.progress__spark'), queued = false;
  function drawProgress() {
    queued = false;
    var max = root.scrollHeight - innerHeight, p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    pFill.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    spark.style.transform = 'translate3d(' + (p * innerWidth).toFixed(1) + 'px,0,0)';
  }
  function queueProgress() { if (!queued) { queued = true; requestAnimationFrame(drawProgress); } }
  addEventListener('scroll', queueProgress, { passive: true });
  addEventListener('resize', queueProgress);
  drawProgress();

  /* ---------------------------------------------------------- menu (designstack panning link menu) */
  var btn = $('.menu-btn'), menu = $('#menu'), links = $('.menu__links'), bar = $('.menu__bar'), label = $('.menu-btn__label');
  var desk = matchMedia('(min-width: 1001px) and (hover: hover) and (pointer: fine)');
  var lastFocus = null, raf = 0, tx = 0, cx = 0, bl = 0, bw = 0, cbl = 0, cbw = 0, barSet = false;

  /* each link becomes two stacked copies of its letters, so hover can roll them (the real text stays as aria-label) */
  if (links) $$('a', links).forEach(function (a, n) {
    var text = a.textContent.trim();
    a.setAttribute('aria-label', text); a.style.setProperty('--n', n); a.textContent = '';
    for (var k = 0; k < 2; k++) {
      var copy = document.createElement('span'); copy.setAttribute('aria-hidden', 'true');
      text.split('').forEach(function (c, i) {
        var s = document.createElement('span'); s.className = 'ch'; s.style.setProperty('--i', i);
        s.textContent = c === ' ' ? ' ' : c; copy.appendChild(s);
      });
      a.appendChild(copy);
    }
  });

  function focusables() { return [btn].concat($$('a, button', menu)); }
  function openMenu() {
    lastFocus = document.activeElement;
    menu.hidden = false;
    root.classList.add('menu-open');
    btn.setAttribute('aria-expanded', 'true'); label.textContent = 'Close';
    requestAnimationFrame(function () { requestAnimationFrame(function () { menu.classList.add('is-open'); }); });
    var first = $('a', links); if (first) first.focus({ preventScroll: true });
    cancelAnimationFrame(raf); if (desk.matches && !reduced) raf = requestAnimationFrame(panTick);
  }
  function closeMenu(restoreFocus) {
    if (!menu || menu.hidden) return;
    menu.classList.remove('is-open');
    root.classList.remove('menu-open');
    btn.setAttribute('aria-expanded', 'false'); label.textContent = 'Menu';
    wait(reduced ? 0 : 800).then(function () { if (!menu.classList.contains('is-open')) { menu.hidden = true; cancelAnimationFrame(raf); } });
    if (restoreFocus !== false) (lastFocus && lastFocus.focus ? lastFocus : btn).focus({ preventScroll: true });
  }
  if (btn && links) btn.addEventListener('click', function () { menu.hidden ? openMenu() : closeMenu(); });
  /* the menu only covers the top of the screen: a click anywhere below it closes it */
  document.addEventListener('pointerdown', function (e) {
    if (menu && btn && !menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) closeMenu(false);
  });
  var wipe = $('.wipe');

  /* in-page links (menu, footer, back to top): one eased glide, slow to start and slow to land. Any wheel, touch or key press takes over. */
  var glideRaf = 0, glideStop = null;
  function glideTo(y) {
    if (glideStop) glideStop(); /* a new glide ends the last one cleanly, listeners and all */
    var from = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    y = Math.max(0, Math.min(y, max));
    if (reduced || Math.abs(y - from) < 4) { scrollTo(0, y); return; }
    var dur = Math.min(4600, 1300 + Math.abs(y - from) * 0.22), t0 = performance.now(), evs = ['wheel', 'touchstart', 'keydown', 'mousedown'];
    root.classList.add('is-gliding');
    function stop() { cancelAnimationFrame(glideRaf); root.classList.remove('is-gliding'); evs.forEach(function (ev) { removeEventListener(ev, stop); }); glideStop = null; }
    glideStop = stop;
    evs.forEach(function (ev) { addEventListener(ev, stop, { passive: true }); });
    (function step(now) {
      var p = Math.min(1, (now - t0) / dur), e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; /* easeInOutCubic */
      scrollTo(0, from + (y - from) * e);
      if (p < 1) glideRaf = requestAnimationFrame(step); else stop();
    })(t0);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a || a.hasAttribute('data-curtain')) return;
    var id = a.getAttribute('href').slice(1), target = id ? document.getElementById(id) : null;
    if (id && !target) return;
    e.preventDefault();
    var inMenu = menu && !menu.hidden && menu.contains(a);
    /* a service link lands on its card (just below the fixed buttons) and opens it, ready to read */
    var isCard = target && (target.classList.contains('cat') || target.id === 'lls');
    var dest = function () { return a.hasAttribute('data-top') || !target ? 0 : target.getBoundingClientRect().top + scrollY - (isCard ? 110 : 0); }; /* Back to top is always the very top (on service pages #top is the heading, which sits lower) */
    function openTarget() {
      var b = target && (target.classList.contains('cat') ? $('.cat__btn', target) : target.id === 'lls' ? $('.lls__btn', target) : null);
      if (b && b.getAttribute('aria-expanded') !== 'true') b.click(); /* opening one closes the rest (svcOnly) */
    }
    /* menu links, footer links and Back to top go through the jump curtain: a panel slides up from below with the UP mark,
       the page jumps the moment it is shut, an orange ring draws once round UP, then the panel carries on up and away.
       Repeat clicks during a jump are ignored. */
    if (inMenu || a.hasAttribute('data-top') || a.closest('.foot')) {
      if (reduced || !wipe) { if (inMenu) closeMenu(false); openTarget(); jumpTo(dest()); }
      else if (!wipe.classList.contains('is-run')) {
        wipe.classList.add('is-run'); void wipe.offsetWidth; wipe.classList.add('is-in');
        wait(470).then(function () {
          if (inMenu) closeMenu(false);
          if (glideStop) glideStop();
          openTarget();
          jumpTo(dest());
          wipe.classList.add('is-ring');
          return wait(380);
        }).then(function () {
          wipe.classList.add('is-out');
          return wait(520);
        }).catch(function () {}).then(function () { /* always reset, so a failed step can never leave the curtain locked */
          wipe.style.transition = 'none';
          wipe.classList.remove('is-in', 'is-out', 'is-run', 'is-ring');
          void wipe.offsetWidth; wipe.style.transition = '';
        });
      }
      return; /* no #hash in the address bar, so a refresh starts at the hero */
    }
    openTarget();
    glideTo(dest());
    history.replaceState(null, '', id ? '#' + id : location.pathname + location.search);
  });

  document.addEventListener('keydown', function (e) {
    if (!menu || menu.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeMenu(); return; }
    if (e.key !== 'Tab') return;
    var f = focusables(), i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  });

  /* round 19: the row sits in a window between the Menu and Let's Talk pills, its ends fading into the panel.
     The row is wider than the window: cursor x across the window maps to how far it is panned, eased (lerp .08) */
  var win = null;
  if (links) { win = document.createElement('div'); win.className = 'menu__win'; links.parentNode.insertBefore(win, links); win.appendChild(links); }
  if (menu) menu.addEventListener('pointermove', function (e) {
    if (!desk.matches || !win) return;
    var r = win.getBoundingClientRect(), over = Math.max(0, links.scrollWidth - r.width);
    tx = -clamp01((e.clientX - r.left) / Math.max(1, r.width)) * over;
  });
  /* the bar targets whichever link is hovered or focused */
  function aimBar(a) {
    if (!a || !desk.matches) return;
    bl = a.offsetLeft; bw = a.offsetWidth;
    if (!barSet) { cbl = bl; cbw = bw; barSet = true; } /* first time: appear in place, don't fly in from 0 */
    bar.classList.add('is-on');
  }
  if (links) {
    links.addEventListener('pointerover', function (e) { aimBar(e.target.closest('a')); });
    links.addEventListener('focusin', function (e) { aimBar(e.target.closest('a')); });
  }
  function panTick() {
    cx += (tx - cx) * 0.08; cbl += (bl - cbl) * 0.14; cbw += (bw - cbw) * 0.14;
    links.style.transform = 'translate3d(' + cx.toFixed(2) + 'px,0,0)';
    if (barSet) bar.style.transform = 'translate3d(' + cbl.toFixed(2) + 'px,0,0) scaleX(' + (cbw / 100).toFixed(4) + ')';
    raf = requestAnimationFrame(panTick);
  }

  /* ---------------------------------------------------------- scroll-linked values (one rAF per frame for all of them) */
  var hero = $('.hero[id="top"]'), faq = $('#faq'), portrait = $('.portrait'), lightOn = null;
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function drawScroll() {
    if (hero) hero.style.setProperty('--hp', clamp01(scrollY / Math.max(1, hero.offsetHeight)).toFixed(4)); /* round 12: no pin, 0..1 as the hero scrolls away */
    /* the ground drifts to paper while the FAQ climbs from the bottom of the screen to 40% of the way up */
    if (faq) {
      var t = clamp01((innerHeight * 1.7 - faq.getBoundingClientRect().top) / (innerHeight * 0.7)); /* fully white by the time the FAQ reaches the bottom of the screen */
      root.style.setProperty('--tone', t.toFixed(4));
      var mainEl = $('main'), light = t > 0.55 && (!mainEl || mainEl.getBoundingClientRect().bottom > 70); /* off again once the dark footer is under the buttons */ if (light !== lightOn) { lightOn = light; root.classList.toggle('on-light', light); }
    }
    if (root.classList.contains('svp-html')) { var mn = $('main'); root.classList.toggle('on-light', !mn || mn.getBoundingClientRect().bottom > 70); } /* service pages are white: light buttons until the dark footer is under them */
    if (portrait) { var r = portrait.getBoundingClientRect(); portrait.style.setProperty('--pp', clamp01((innerHeight - r.top) / (innerHeight + r.height)).toFixed(4)); }
  }

  /* ---------------------------------------------------------- recessed logo strip: drifts a little slower than the page */
  var strip = $('.strip');
  function drawStrip() { if (!strip || reduced) return; var r = strip.getBoundingClientRect(); strip.style.setProperty('--sp', ((r.top + r.height / 2) / innerHeight - 0.5).toFixed(4)); }
  if (strip) { drawStrip(); addEventListener('scroll', function () { requestAnimationFrame(drawStrip); }, { passive: true }); }

  /* ---------------------------------------------------------- tools marquee: seamless loop.
     It only stops when the cursor RESTS on it (still for 90ms); passing over it never interrupts the motion. */
  /* round 18: every marquee (tools strip and the Client Projects title) runs on this, at the same speed */
  $$('.marquee').forEach(function (mq) {
    var track = $('.marquee__track', mq); if (!track) return;
    var set = $('.marquee__set', track), setW = 0, x = 0, speed = 0, full = 46, last = 0, inside = false, lastMove = 0;
    function fillMq() {
      /* enough copies of the set to cover the widest screen twice, so the wrap point is never on screen */
      $$('.marquee__set[data-clone]', track).forEach(function (c) { c.remove(); });
      setW = set.getBoundingClientRect().width;
      var need = Math.ceil((mq.clientWidth * 2) / Math.max(setW, 1)) + 1;
      for (var k = 0; k < need; k++) { var c = set.cloneNode(true); c.setAttribute('data-clone', ''); c.setAttribute('aria-hidden', 'true'); track.appendChild(c); }
    }
    if (!mq.classList.contains('marquee--work')) /* the Client Projects title never pauses */
    mq.addEventListener('pointerenter', function () { inside = true; lastMove = performance.now(); });
    mq.addEventListener('pointerleave', function () { inside = false; });
    mq.addEventListener('pointermove', function () { lastMove = performance.now(); });
    function tickMq(now) {
      var dt = last ? Math.min((now - last) / 1000, 0.05) : 0; last = now;
      var resting = inside && now - lastMove > 90;
      speed += ((resting ? 0 : full) - speed) * Math.min(1, dt * (resting ? 14 : 2.2)); /* stops in ~0.2s, gentle to start again */
      x -= speed * dt; if (setW && x <= -setW) x += setW;
      track.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,0)';
      requestAnimationFrame(tickMq);
    }
    fillMq(); addEventListener('resize', fillMq);
    if (document.fonts) document.fonts.ready.then(fillMq); /* the set width changes once the fonts arrive */
    if (!reduced) requestAnimationFrame(tickMq); else mq.style.overflowX = 'auto';
  });

  /* ---------------------------------------------------------- reveals that replay: on when an element arrives, off again once the
     visitor scrolls back up above it, so every section plays again on the next pass down. Scrolling on past it keeps it shown. */
  function replay(el, on, off, thr) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) return on(el);
    new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) on(el); else if (e.boundingClientRect.top > 0) off(el); });
    }, { threshold: thr || 0.01, rootMargin: '0px 0px -12% 0px' }).observe(el);
  }
  function addCls(cls) { return function (el) { el.classList.add(cls); }; }
  function dropCls(cls) { return function (el) { el.classList.remove(cls); }; }
  replay($('.work__title'), addCls('is-in'), dropCls('is-in'), 0.4);
  replay($('.tl2__head'), addCls('is-in'), dropCls('is-in'), 0.3);
  replay($('.faq__title'), addCls('is-in'), dropCls('is-in'), 0.5);
  replay(portrait, addCls('is-in'), dropCls('is-in'), 0.25);
  /* the engine reveals [data-sc-in] once; this re-arms them (and the children of staggered groups) */
  $$('[data-sc-in]').forEach(function (el) {
    var kids = el.hasAttribute('data-sc-stagger') ? $$(':scope > *', el) : [];
    replay(el, function () { el.classList.add('sc-in'); kids.forEach(function (k) { k.classList.add('sc-in'); }); },
      function () { el.classList.remove('sc-in'); kids.forEach(function (k) { k.classList.remove('sc-in'); }); });
  });

  /* ---------------------------------------------------------- FAQ accordion (several can be open; height via grid rows, no JS maths) */
  $$('.qa button').forEach(function (b) {
    b.addEventListener('click', function () {
      var open = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', String(open));
      b.closest('.qa').classList.toggle('is-open', open);
    });
  });

  /* FAQ questions glide in like the FAQ title (blur, rise, fade), one after another; replays on each pass */
  $$('.qa').forEach(function (q, i) { q.style.setProperty('--n', i); });
  replay($('.faq__list'), addCls('is-in'), dropCls('is-in'), 0.05);

  /* ---------------------------------------------------------- Services (Lead Lifecycle System + the four categories): one open at a time.
     The Lead Lifecycle System starts open; opening anything else (here, or from a menu/footer link) closes the rest. */
  function svcSet(el, btn, on) { btn.setAttribute('aria-expanded', String(on)); el.classList.toggle('is-open', on); }
  function svcOnly(el) {
    $$('.lls, .cat').forEach(function (o) { if (o !== el && o.classList.contains('is-open')) svcSet(o, $('.lls__btn, .cat__btn', o), false); });
  }
  var llsEl = $('.lls'), llsBtn = $('.lls__btn');
  if (llsEl && llsBtn) {
    var llsToggle = function () { var on = llsBtn.getAttribute('aria-expanded') !== 'true'; svcSet(llsEl, llsBtn, on); if (on) svcOnly(llsEl); };
    llsBtn.addEventListener('click', llsToggle);
    $('.lls__top', llsEl).addEventListener('click', function (e) { if (!e.target.closest('a, button')) llsToggle(); });
  }
  $$('.cat__btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var on = b.getAttribute('aria-expanded') !== 'true', c = b.closest('.cat');
      svcSet(c, b, on); if (on) svcOnly(c);
    });
  });

  /* ---------------------------------------------------------- rolling digits (stats band, hero coordinates).
     Every digit becomes a 0-9 column. It rolls to its value once when it arrives, holds, and resets once the visitor scrolls back
     up above it, so the next pass down plays it again. Reduced motion: final values, no roll. */
  /* stats: each column starts on a blank cell (nothing showing, no % either) and rolls up to its digit; the % and dashes fade in after.
     coordinates: three full turns of 0-9 per column, landing left to right like a readout. */
  function buildOdo(el, geo) {
    var txt = el.getAttribute('data-odo'), html = '', cells = geo ? '012345678901234567890123456789'.split('') : [' '].concat('0123456789'.split(''));
    txt.split('').forEach(function (ch) {
      html += /[0-9]/.test(ch)
        ? '<span class="odo__c" data-t="' + (geo ? 20 + +ch : 1 + +ch) + '" data-n="' + cells.length + '">' + cells.map(function (d) { return '<span>' + (d === ' ' ? '&nbsp;' : d) + '</span>'; }).join('') + '</span>'
        : '<span class="odo__s">' + (ch === ' ' ? '&nbsp;' : ch) + '</span>';
    });
    el.innerHTML = '<span class="odo" aria-hidden="true">' + html + '</span><span class="sr">' + txt + '</span>';
    /* each column as wide as its own final digit, so the serif's proportional figures sit together */
    var cols = $$('.odo__c', el);
    function fit() { cols.forEach(function (c) { c.style.width = ''; c.style.width = c.children[+c.getAttribute('data-t')].getBoundingClientRect().width + 'px'; }); }
    fit(); if (document.fonts) document.fonts.ready.then(fit);
    return cols;
  }
  function rollOdo(cols, on, base, step) {
    cols.forEach(function (c, i) {
      if (!on) { c.style.transition = 'none'; c.style.transform = 'translate3d(0,0,0)'; void c.offsetWidth; c.style.transition = ''; return; }
      c.style.transitionDelay = ((base || 0) + i * (step == null ? 70 : step)) + 'ms';
      c.style.transform = 'translate3d(0,' + (-(+c.getAttribute('data-t')) / +c.getAttribute('data-n') * 100).toFixed(3) + '%,0)';
    });
  }
  /* typewriter for the place name: one letter at a time behind a blinking caret, the caret goes once it's typed */
  function typeOut(el) {
    var fin = el.getAttribute('data-type'), i = 0;
    el.textContent = ''; el.classList.add('is-typing');
    (function next() {
      el.textContent = fin.slice(0, ++i);
      if (i < fin.length) setTimeout(next, 55 + Math.random() * 45); else setTimeout(function () { el.classList.remove('is-typing'); }, 900);
    })();
  }
  $$('[data-odo]').forEach(function (el, n) {
    var geo = el.classList.contains('geo'), cols = buildOdo(el, geo), st = el.closest('.st');
    if (reduced) { rollOdo(cols, true); if (st) st.classList.add('is-on'); return; }
    if (geo) { /* the hero's own, once the curtain has opened: the name types out while every digit spins, then all of them lock at once */
      var name = $('[data-type]'); if (name) name.textContent = '';
      revealedP.then(function () { return wait(500); }).then(function () { if (name) typeOut(name); rollOdo(cols, true, 0, 0); el.classList.add('is-on'); });
      return;
    }
    replay(el, function () { rollOdo(cols, true, (n % 3) * 120); if (st) st.classList.add('is-on'); }, function () { rollOdo(cols, false); if (st) st.classList.remove('is-on'); }, 0.6);
  });

  /* ---------------------------------------------------------- hero guarantee: rotating word. The box is as wide as the longest word
     (all words share one grid cell), so swapping never moves the rest of the line. */
  /* round 12: the box eases to each word's own width, so "your" and "by" move just enough to make room */
  var rotWords = $$('.rot__w'), rotBox = $('.rot');
  function sizeRot(w) { if (rotBox && w) rotBox.style.width = Math.ceil(w.getBoundingClientRect().width) + 'px'; }
  if (rotBox) { sizeRot(rotWords[0]); if (document.fonts) document.fonts.ready.then(function () { sizeRot($('.rot__w.is-on')); }); addEventListener('resize', function () { sizeRot($('.rot__w.is-on')); }); }
  if (rotWords.length > 1 && !reduced) {
    var rotI = 0;
    setInterval(function () {
      if (document.hidden) return;
      var cur = rotWords[rotI]; rotI = (rotI + 1) % rotWords.length; var nxt = rotWords[rotI];
      cur.classList.remove('is-on'); cur.classList.add('is-out');
      nxt.classList.remove('is-out'); nxt.classList.add('is-on'); sizeRot(nxt);
      setTimeout(function () { cur.classList.remove('is-out'); }, 800);
    }, 2600);
  }

  /* ---------------------------------------------------------- project timeline: the forest drifts sideways while the stages
     slide in from the left, settle in the middle and leave to the right. Scroll sets the target; a short ease follows it, so it lands soft. */
  var tl2 = $('.tl2'), tlSt = $$('.tl2__st'), tlFill = $('.tl2__fill'), tlNodes = $$('.tl2__bar i'), tlMove = $$('.tl2 [data-rate]');
  var tlT = 0, tlC = 0, tlRaf = 0, tlIn = false;
  function tlTarget() { var r = tl2.getBoundingClientRect(); tlT = clamp01(-r.top / Math.max(1, r.height - innerHeight)); }
  function drawTl2() {
    tlC += (tlT - tlC) * 0.07; if (Math.abs(tlT - tlC) < 0.0004) tlC = tlT;
    var p = tlC, cur = 0, fill = 0;
    tlMove.forEach(function (l) { l.style.transform = 'translate3d(' + (-p * +l.getAttribute('data-rate') * 60).toFixed(2) + 'vw,0,0)'; });
    /* round 13: no in-betweens. Past the halfway point to the next stage, that stage plays in whole (CSS transition),
       the last one leaves to the left and the bar runs to its number. Only the forest still follows the scroll. */
    var n = tlSt.length, raw = clamp01(tlT) * (n - 1);
    cur = Math.min(n - 1, Math.floor(raw + 0.5));
    fill = n > 1 ? cur / (n - 1) : 1;
    tlSt.forEach(function (st, i) { st.classList.toggle('is-on', i === cur); st.classList.toggle('is-past', i < cur); });
    if (tlFill) tlFill.style.transform = 'scaleX(' + fill.toFixed(4) + ')';
    tlNodes.forEach(function (nd, i) { nd.classList.toggle('is-on', i === cur); nd.classList.toggle('is-done', i < cur); });
    tlRaf = tlIn || tlC !== tlT ? requestAnimationFrame(drawTl2) : 0;
  }
  if (tl2) {
    /* load the forest drawings only when the visitor is within a couple of screens of the timeline */
    if ('IntersectionObserver' in window) { var tlNear = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { tl2.classList.add('is-near'); tlNear.disconnect(); } }, { rootMargin: '2000px 0px' }); tlNear.observe(tl2); } else tl2.classList.add('is-near');
    if (reduced) tlSt.forEach(function (st) { st.style.opacity = 1; });
    else {
      addEventListener('scroll', function () { tlTarget(); if (!tlRaf) tlRaf = requestAnimationFrame(drawTl2); }, { passive: true });
      if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { tlIn = es[0].isIntersecting; if (tlIn && !tlRaf) tlRaf = requestAnimationFrame(drawTl2); }).observe(tl2);
      tlTarget(); tlC = tlT; drawTl2();
    }
  }

  /* ---------------------------------------------------------- footer wordmark: water along the bottom of the letters.
     A port of atera.spa's FooterBottom shader (their three.js, here plain WebGL): the word is drawn to a canvas texture, and
     below a split line 16% up from the baseline two layers of value noise push the texture around; a focus point drifts on a
     slow Lissajous path (not the cursor) and warps the area near it, and the strength pulses. Same constants as theirs.
     The DOM text stays for layout and goes transparent only once WebGL is running; no WebGL or reduced motion = plain text. */
  var fw = $('.foot__word');
  if (fw && !reduced) (function () {
    var cv = document.createElement('canvas'), gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: true });
    if (!gl) return;
    var VS = 'attribute vec2 p;varying vec2 vUv;void main(){vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
    var FS = 'precision highp float;uniform sampler2D uTex;uniform float uTime,uIntensity,uSplit,uFreq,uPulse,uAsp;uniform vec2 uFocus;uniform vec4 uRect;varying vec2 vUv;' +
      'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}' +
      'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}' +
      'void main(){vec2 uv=(vUv-uRect.xy)/uRect.zw;float zone=smoothstep(uSplit+.06,uSplit-.06,uv.y);vec2 q=vec2(uv.x*uAsp,uv.y);' + /* uAsp keeps their feature size: their logo is 99:35, our word is wider */
      'float n1=noise(vec2(q.x*uFreq+uTime*.5,q.y*uFreq*.65+uTime*.3));float n2=noise(vec2(q.x*uFreq*.6-uTime*.4,q.y*uFreq*1.3+uTime*.5));' +
      'vec2 bn=vec2((n1-.5)*2.,(n2-.5)*2.);float prox=smoothstep(.6,0.,length(uFocus-uv));vec2 fwp=vec2((uFocus.x-.5)*.8,-(uFocus.y-.5)*.6)*prox;' +
      'vec2 off=(bn*.4+fwp)*uIntensity*uPulse*zone*uRect.zw*vec2(1./uAsp,1.);gl_FragColor=texture2D(uTex,vUv+off);}';
    function sh(t, src) { var o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; }
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var U = {}; ['uTex', 'uTime', 'uIntensity', 'uSplit', 'uFreq', 'uPulse', 'uAsp', 'uFocus', 'uRect'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    gl.uniform1f(U.uIntensity, .27); gl.uniform1f(U.uSplit, .16); gl.uniform1f(U.uFreq, 17);
    var tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    var colour = getComputedStyle(fw).color, txt = fw.textContent.trim();
    var mark = document.createElement('span'); mark.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    cv.className = 'fw__gl'; cv.setAttribute('aria-hidden', 'true'); fw.appendChild(mark); fw.appendChild(cv);
    function build() {
      var cs = getComputedStyle(fw), font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily, dpr = Math.min(devicePixelRatio || 1, 2);
      var c2 = document.createElement('canvas').getContext('2d'); c2.font = font;
      var m = c2.measureText(txt), A = m.actualBoundingBoxAscent, D = m.actualBoundingBoxDescent, L = m.actualBoundingBoxLeft, IW = L + m.actualBoundingBoxRight;
      var pad = A * .16, padB = Math.max(pad, D + A * .12), W = IW + pad * 2, H = A + pad + padB; /* atera pads 12% of the canvas; this keeps the j's tail inside */
      var base = mark.offsetTop, x0 = (fw.clientWidth - IW) / 2 - pad, y0 = base - A - pad;
      cv.style.cssText = 'position:absolute;pointer-events:none;left:' + x0 + 'px;top:' + y0 + 'px;width:' + W + 'px;height:' + H + 'px';
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      var t = document.createElement('canvas'); t.width = cv.width; t.height = cv.height;
      var tc = t.getContext('2d'); tc.scale(dpr, dpr); tc.font = font; tc.fillStyle = colour; tc.textBaseline = 'alphabetic'; tc.fillText(txt, pad + L, pad + A);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t);
      gl.uniform4f(U.uRect, pad / W, padB / H, IW / W, A / H); /* the letters' box (cap height to baseline), y measured up from the bottom */
      gl.uniform1f(U.uAsp, (IW / A) / (99 / 35));
      fw.classList.add('fw-on');
    }
    var time = 0, ln = 0, fx = .5, fy = .5, last = 0, on = false, frame = 0;
    function tick(now) {
      var dt = last ? (now - last) / 1000 : .016; last = now;
      ln += .013; var hx = .5 + .38 * Math.sin(ln), hy = .5 + .22 * Math.cos(.7 * ln), pulse = .65 + .35 * Math.sin(1.4 * ln);
      fx += (hx - fx) * .01; fy += (hy - fy) * .01; time += Math.min(dt, .05) * 2.5;
      gl.uniform1f(U.uTime, time); gl.uniform1f(U.uPulse, pulse); gl.uniform2f(U.uFocus, fx, fy);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      frame = on ? requestAnimationFrame(tick) : 0; if (!on) last = 0;
    }
    function go() { if (on && !frame) frame = requestAnimationFrame(tick); }
    var ready = document.fonts ? document.fonts.ready : Promise.resolve();
    ready.then(function () { build(); go(); });
    addEventListener('resize', function () { build(); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { on = es[0].isIntersecting; go(); }).observe(fw); else { on = true; go(); }
  })();

  /* ---------------------------------------------------------- footer reveal */
  var foot = $('.foot');
  $$('.fx', foot).forEach(function (el, i) { el.style.setProperty('--n', i); });
  function sizeFoot() { if (foot) foot.classList.toggle('is-static', reduced || foot.offsetHeight > innerHeight); } /* taller than the screen (phones): a plain footer */
  function drawFoot() {
    if (!foot) return;
    /* measured from main's bottom edge: a stuck footer's own rect never moves */
    var fp = clamp01((innerHeight - $('main').getBoundingClientRect().bottom) / foot.offsetHeight);
    foot.style.setProperty('--fp', fp.toFixed(4));
    if (fp > 0.2) foot.classList.add('is-in'); else if (fp < 0.02) foot.classList.remove('is-in');
  }
  sizeFoot(); addEventListener('resize', function () { sizeFoot(); drawFoot(); });
  if (document.fonts) document.fonts.ready.then(sizeFoot);

  addEventListener('scroll', function () { requestAnimationFrame(drawFoot); }, { passive: true });
  drawFoot();

  addEventListener('scroll', function () { requestAnimationFrame(drawScroll); }, { passive: true });
  addEventListener('resize', drawScroll);
  drawScroll();

  /* ---------------------------------------------------------- final CTA, played in stages as the pinned section scrolls */
  var cta = $('.cta');
  function drawCta() {
    if (!cta || reduced) return;
    var r = cta.getBoundingClientRect(), run = Math.max(1, r.height - innerHeight), s = -r.top;
    /* "So what happens next?" arrives as the section nears the top; one scroll later it shrinks upward and the headline holds the middle; one more scroll brings the line and the button */
    var st = r.top > innerHeight * 0.55 ? 0 : s < run * 0.3 ? 1 : 3; /* round 9: two beats. The question alone, then it rises (still big) and the headline, line and button arrive together */
    if (cta.getAttribute('data-stage') !== String(st)) cta.setAttribute('data-stage', st);
  }
  if (cta) { if (reduced) cta.setAttribute('data-stage', 3); addEventListener('scroll', function () { requestAnimationFrame(drawCta); }, { passive: true }); drawCta(); }

  /* ---------------------------------------------------------- cursor: a small orange glow dot; white over anything orange
     (the Let's Talk buttons and the open Project's button in Services) */
  var dot = $('.cursor');
  if (dot && finePointer) {
    root.classList.add('has-cursor');
    addEventListener('pointermove', function (e) {
      dot.style.transform = 'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0)';
      dot.classList.add('is-on');
      dot.classList.toggle('is-light', !!(e.target.closest && e.target.closest('.btn-talk, .cat__btn[aria-expanded="true"] .cat__chev')));
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', function () { dot.classList.remove('is-on'); });
  }

  /* ---------------------------------------------------------- "Hey, come back!" */
  var title = document.title;
  document.addEventListener('visibilitychange', function () { document.title = document.hidden ? 'Hey, come back!' : title; });

  /* arriving from another page with a section to open (see goThroughCurtain): jump there while the curtain still covers the page */
  var goto = null; try { goto = sessionStorage.getItem('up-goto'); sessionStorage.removeItem('up-goto'); } catch (e) {}
  if (goto) {
    var gotoEl = document.getElementById(goto);
    if (gotoEl) {
      var gotoBtn = gotoEl.classList.contains('cat') && $('.cat__btn', gotoEl); if (gotoBtn && gotoBtn.getAttribute('aria-expanded') !== 'true') gotoBtn.click();
      var gotoJump = function () { jumpTo(gotoEl.getBoundingClientRect().top + scrollY - (gotoEl.classList.contains('cat') || gotoEl.id === 'lls' ? 110 : 0)); };
      gotoJump(); if (document.fonts) document.fonts.ready.then(gotoJump);
    }
  }

  openCurtain();
})();
