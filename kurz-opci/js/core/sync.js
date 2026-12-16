/*
 * Kurz opcí — synchronizace postupu s databází artefaktu na claude.ai (SPEC §7).
 * Běží jen tam, kde existuje window.claude.use. Nikdy neblokuje UI; každá chyba = zůstaň lokálně.
 * Dokument: data/users/<id>/progress = { v: 1, updated: ms, json: '<postup jako JSON řetězec>' }.
 */
(function () {
  'use strict';
  var K = window.Kurz;

  var WRITE_DELAY = 1500;
  var FIRST_ANSWER_TIMEOUT = 10000;
  var TERMINAL = { revoked: 1, not_granted: 1, capability_disabled: 1, capability_removed: 1, invalid_argument: 1, transform_error: 1, resource_exhausted: 1, quota_exceeded: 1 };

  var status = 'local';          // 'local' | 'connecting' | 'synced'
  var started = false;
  var ref = null;
  var gotRemote = false;         // viděli jsme skutečnou (ne-cache) odpověď serveru
  var remoteCanon = null;        // co je podle posledního snímku uloženo na serveru (kanonický JSON)
  var firstTimer = null, writeTimer = null;
  var writing = false, again = false, readOnly = false;
  var retries = 0, writeFails = 0;
  var listening = false;

  function setStatus(s) {
    if (s === status) return;
    status = s;
    K.emit('sync', s);
  }
  function text() {
    if (status === 'synced') return 'Synchronizováno s účtem Claude';
    if (!K.store.isPersistent()) return 'Postup se ukládá jen do zavření stránky';
    return 'Uloženo v tomto zařízení';
  }

  function available() { return !!(window.claude && typeof window.claude.use === 'function'); }
  function use(name) {
    try { return Promise.resolve(window.claude.use(name)).catch(function () { return null; }); }
    catch (e) { return Promise.resolve(null); }
  }

  function start() {
    if (started || !available()) return;
    started = true;
    setStatus('connecting');
    connect().catch(function (e) { console.warn('[Kurz] sync: připojení selhalo', e); setStatus('local'); });
  }

  async function connect() {
    var both = await Promise.all([use('db'), use('user')]);
    var db = both[0], user = both[1];
    if (!db || !user || typeof db.doc !== 'function' || typeof user.id !== 'function') { setStatus('local'); return; }
    var id = null;
    try { id = await user.id(); } catch (e) { id = null; }
    if (!id || typeof id !== 'string') { setStatus('local'); return; }
    try { ref = db.doc('data/users/' + id + '/progress'); }
    catch (e) { console.warn('[Kurz] sync: neplatná cesta dokumentu', e); setStatus('local'); return; }
    K.store.on(onLocalChange);
    subscribe();
  }

  function subscribe() {
    if (!ref || listening) return;
    clearTimeout(firstTimer);
    firstTimer = setTimeout(function () { if (!gotRemote) setStatus('local'); }, FIRST_ANSWER_TIMEOUT);
    listening = true;
    try { ref.onSnapshot(onSnap, onError); }
    catch (e) { onError(e); }
  }

  function onSnap(snap) {
    try {
      if (!snap) return;
      var meta = snap.metadata || {};
      var exists = typeof snap.exists === 'function' ? !!snap.exists() : !!snap.exists;
      if (meta.fromCache && !exists) return;            // „nic v cache“ neznamená „nic na serveru“
      var data = exists && typeof snap.data === 'function' ? snap.data() : null;
      var remote = null;
      if (data && typeof data.json === 'string') {
        try { remote = JSON.parse(data.json); } catch (e) { remote = null; }
      }
      if (remote) K.store.mergeIn(remote, 'remote');
      if (!meta.fromCache) {
        gotRemote = true;
        retries = 0;
        clearTimeout(firstTimer);
        remoteCanon = remote ? K.store.canon(remote) : null;
        setStatus('synced');
        scheduleWrite();
      }
    } catch (e) { console.warn('[Kurz] sync: snímek', e); }
  }

  function onError(e) {
    listening = false;
    gotRemote = false;
    clearTimeout(firstTimer);
    setStatus('local');
    var code = e && e.code;
    if (TERMINAL[code]) return;
    // „unavailable“ nebo neznámý kód: tiše zkus znovu později
    if (retries < 5) {
      retries++;
      setTimeout(subscribe, 15000 * retries);
    }
  }

  function onLocalChange(evt) {
    if (evt && evt.source === 'remote') return;
    scheduleWrite();
  }

  function scheduleWrite() {
    if (!ref || !gotRemote || readOnly) return;
    clearTimeout(writeTimer);
    writeTimer = setTimeout(doWrite, WRITE_DELAY);
  }

  async function doWrite() {
    if (!ref || !gotRemote || readOnly) return;
    if (writing) { again = true; return; }
    var p = K.store.get();
    if (K.store.isEmpty(p)) return;                     // nikdy nezapisuj prázdný startovní postup
    var c = K.store.canon(p);
    if (c === remoteCanon) return;                      // na serveru už je totéž
    writing = true;
    try {
      await ref.set({ v: 1, updated: p.updated, json: c });
      remoteCanon = c;
      writeFails = 0;
    } catch (e) {
      var code = e && e.code;
      console.warn('[Kurz] sync: zápis selhal', code || e);
      remoteCanon = null;
      if (code === 'invalid_argument' || TERMINAL[code]) readOnly = true;   // např. jen pro čtení
      else if (++writeFails <= 3) setTimeout(scheduleWrite, 4000 * writeFails + Math.random() * 3000);   // později znovu
    } finally {
      writing = false;
      if (again) { again = false; scheduleWrite(); }
    }
  }

  K.sync = {
    start: start,
    status: function () { return status; },
    text: text,
    available: available,
    isSynced: function () { return status === 'synced'; }
  };
})();
