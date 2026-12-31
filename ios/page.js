/* Runs in the Koban page before anything else, inside the iPhone app. iOS does not let an app answer the page's request
   for config.js the way Android does, so this waits for config.js to set RM_CONFIG and then runs the Android app's
   page.js, which build.sh puts in at the mark below. The website itself needs no change for this.
   KobanApp is set only at that moment: start.js then loads the config.js the site keeps for days without a signal. */
(() => {
  'use strict';
  if (location.origin !== '%SITE%') return;
  const say = m => webkit.messageHandlers.koban.postMessage(m);
  const nap = ms => new Promise(r => { const t = setTimeout(done, ms); function done() { clearTimeout(t); removeEventListener('online', done); r(); } addEventListener('online', done); });
  const reach = async () => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
    try { return (await fetch(window.RM_CONFIG.url + '/rest/v1/', { cache: 'no-store', signal: c.signal })).status < 500; }
    catch (e) { return false; } finally { clearTimeout(t); }
  };
  let asking = false;
  // The same manners as the website's start.js: while the page shows its own copy, the app is only asked once there is a connection.
  const app = {
    async token() {
      if (!window.KOBAN_LOCAL) return say('token');
      if (asking) return; asking = true;
      for (let ms = 3000; !(await reach()); ms = Math.min(ms * 2, 60000)) await nap(ms);
      asking = false; say('token');
    },
    failed() { if (!window.KOBAN_LOCAL) say('failed'); },
    settings() { say('settings'); },
    signOut() { say('signOut'); }
  };
  const page = () => {
/*PAGE*/
  };
  const plain = value => Object.defineProperty(window, 'RM_CONFIG', { value, writable: true, configurable: true, enumerable: true });
  Object.defineProperty(window, 'RM_CONFIG', { configurable: true, get() {}, set(v) {
    plain(v); window.KobanApp = app;
    page(); // sets RM_CONFIG from its own marks, which only Android fills in
    plain(v);
    const m = document.querySelector('meta[name=viewport]');
    if (m) m.content += ',maximum-scale=1'; // or iOS zooms in on every small text field and stays there
    const css = document.createElement('style'); // the clock and battery sit over the page on an iPhone
    css.textContent = '#appBtn{display:none!important}body{-webkit-touch-callout:none}.ws{top:env(safe-area-inset-top)}'
      + 'body::before{content:"";position:fixed;top:0;left:0;right:0;height:env(safe-area-inset-top);background:var(--bg);z-index:6;pointer-events:none}';
    document.head.append(css);
  } });
  /** Opens the entry sheet, from a long press on the app's icon. Waits for the page to be ready. */
  window.__kobanAdd = (kind, left = 100) => {
    const a = document.getElementById('app'), b = document.querySelector('[data-add="' + kind + '"]');
    if (a && b && !a.hidden) { if (!document.querySelector('.sheet.on')) b.click(); }
    else if (left > 0) setTimeout(() => window.__kobanAdd(kind, left - 1), 100);
  };
})();
