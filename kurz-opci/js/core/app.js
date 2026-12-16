/*
 * Kurz opcí — router (location.hash, prosté názvy), start aplikace, hot reload, service worker.
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var h = K.h;

  var root = null;
  var current = null;           // {name, r, screen}
  var started = false;

  function routeName() { return String(location.hash || '').replace(/^#/, ''); }

  function applyPrefs() {
    var p = K.store.get();
    document.documentElement.setAttribute('data-size', p.prefs.size || 'm');
  }

  function errorScreen() {
    var main = h('main', { id: 'main', class: 'page' },
      h('h1', { tabindex: '-1', text: 'Tady se něco pokazilo' }),
      h('p', { class: 'lead', text: 'Tuhle obrazovku se nepodařilo zobrazit. Tvůj postup je v pořádku.' }),
      K.v.btn('#prehled', 'Zpět na mapu kurzu', 'btn-primary'));
    return { el: K.v.screen('scr-error', null, main), title: 'Chyba' };
  }

  /**
   * Smí stránka teď programově přesunout fokus? V sandboxovaném iframu (artefakt na claude.ai)
   * prohlížeč fokus bez gesta uživatele zablokuje a do konzole zapíše chybu
   * „focus-without-user-activation“. Po klepnutí nebo klávese (aktivní gesto) je fokus vždy v pořádku.
   */
  function canMoveFocus() {
    try {
      var ua = navigator.userActivation;
      if (ua && ua.isActive) return true;
      var fp = document.featurePolicy;
      if (fp && typeof fp.allowsFeature === 'function') return fp.allowsFeature('focus-without-user-activation');
    } catch (e) { /* neznámé API: zkus fokus */ }
    return true;
  }
  function focusEl(el) {
    if (!el || !canMoveFocus()) return;
    try { el.focus({ preventScroll: true }); } catch (e) { /* ignoruj */ }
  }
  function focusScreen(screen) {
    var el = screen.focus || K.v.focusHeading(screen.el);
    if (!el) return;
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    focusEl(el);
  }

  /** Vykreslí obrazovku podle location.hash. opts: {keepScroll, noFocus} */
  function render(opts) {
    opts = opts || {};
    var name = routeName();
    var r = K.prog.parseRoute(name);
    K.ui.closeAll();
    if (current && current.screen && current.screen.destroy) {
      try { current.screen.destroy(); } catch (e) { console.warn('[Kurz] úklid obrazovky', e); }
    }
    var view = K.views[r.view] || K.views.home;
    var screen;
    try { screen = view(r) || errorScreen(); }
    catch (e) { console.error('[Kurz] obrazovka „' + r.view + '“ selhala', e); screen = errorScreen(); }
    current = { name: name, r: r, screen: screen };
    var y = window.scrollY;
    root.replaceChildren(screen.el);
    K.ui.swapped();
    K.blocks.enhanceTerms(screen.el);
    if (screen.mount) {
      try { screen.mount(); } catch (e) { console.error('[Kurz] připojení obrazovky selhalo', e); }
    }
    if (opts.keepScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
    document.title = screen.title ? screen.title + ' – Kurz opcí' : 'Kurz obchodování s opcemi';
    if (!opts.noFocus) focusScreen(screen);
    document.documentElement.setAttribute('data-view', r.view);
    K.emit('route', r);
  }

  /** Překreslí „pasivní“ obrazovku po změně postupu odjinud (sync, jiná karta). */
  function refresh() {
    if (!current || !current.screen || !current.screen.refreshable) return;
    if (document.documentElement.classList.contains('has-dialog')) return;
    // fokus vrátíme na odpovídající prvek nové obrazovky (stejné id nebo odkaz)
    var active = document.activeElement;
    var had = !!(active && active !== document.body && root.contains(active));
    var sel = null;
    if (had) {
      var href = active.getAttribute && active.getAttribute('href');
      if (active.id) sel = '[id="' + active.id.replace(/["\\]/g, '') + '"]';
      else if (href) sel = 'a[href="' + href.replace(/["\\]/g, '') + '"]';
    }
    render({ keepScroll: true, noFocus: true });
    if (!had) return;
    var el = null;
    if (sel) { try { el = root.querySelector(sel); } catch (e) { el = null; } }
    if (el) focusEl(el);
    else focusScreen(current.screen);
  }

  /* Šipky ←/→ v krocích lekce (ne ve formulářích, widgetech a dialozích). */
  function onKey(e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (document.documentElement.classList.contains('has-dialog')) return;
    var t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], .widget, [role=slider], [role=tablist], [role=radiogroup], .q-opts, .seg, .chips, details')) return;
    if (current && current.screen && current.screen.onArrow) {
      e.preventDefault();
      current.screen.onArrow(e.key === 'ArrowLeft' ? -1 : 1);
    }
  }

  function registerSW() {
    try {
      if (document.documentElement.getAttribute('data-build') === 'single') return;
      if (!('serviceWorker' in navigator)) return;
      var host = location.hostname;
      var local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
      if (!(location.protocol === 'https:' || (location.protocol === 'http:' && local))) return;
      var framed;
      try { framed = window.self !== window.top; } catch (e) { framed = true; }
      if (framed) return;
      var go = function () { navigator.serviceWorker.register('sw.js').catch(function () { /* bez offline režimu */ }); };
      if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
    } catch (e) { /* ignoruj */ }
  }

  function start(data) {
    if (started) return;
    started = true;
    data = data && typeof data === 'object' ? data : {};
    root = document.getElementById('app');
    applyPrefs();
    if (typeof data.route === 'string' && /^[a-z0-9-]*$/.test(data.route) && !routeName() && data.route) {
      try { history.replaceState(null, '', '#' + data.route); } catch (e) { location.hash = data.route; }
    }
    if (data.quiz && K.quizState) K.quizState.restore(data.quiz);
    window.addEventListener('hashchange', function () { render(); });
    document.addEventListener('keydown', onKey);
    K.store.on(function (evt) {
      applyPrefs();
      if (evt && (evt.source === 'remote' || evt.source === 'tab')) refresh();
    });
    // první obraz po načtení: fokus nikam nepřesouváme (stránka začíná nahoře sama)
    render({ noFocus: true });
    try { K.sync.start(); } catch (e) { console.warn('[Kurz] sync', e); }
    registerSW();
  }

  K.app = {
    render: render,
    refresh: refresh,
    route: routeName,
    current: function () { return current; },
    go: function (name) { location.hash = name; }
  };
  K.debug = K.debug || {};
  K.debug.route = routeName;
  K.debug.render = render;

  /* Hot reload v artefaktu: stav = {route, quiz} (čisté JSON). */
  try {
    window.claude?.hot?.snapshot(() => ({ route: routeName(), quiz: K.quizState ? K.quizState.snapshot() : null }));
  } catch (e) { /* bez hot reloadu */ }

  window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
})();
