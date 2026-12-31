/* Runs between the Supabase library and app.js.
   In a browser: loads this site's settings. The service worker keeps /config.js?web, so that works with no signal too.
   Inside the Android app: asks for plain /config.js, which the app answers itself with its page.js. The service worker
   never answers that address. */
(() => {
  'use strict';
  const app = window.KobanApp;
  document.write('<script src="/config.js' + (app ? '' : '?web') + '"><\/script>');
  if (!app) return;
  /* When the app cannot renew the sign-in it covers the whole page with "Koban did not load", even though the page can
     show the copy kept on this phone. So it is only asked once Supabase can be reached. */
  let asking = false;
  const reach = async () => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
    try { return (await fetch(window.RM_CONFIG.url + '/rest/v1/', { cache: 'no-store', signal: c.signal })).status < 500; }
    catch (e) { return false; } finally { clearTimeout(t); }
  };
  const nap = ms => new Promise(r => { const t = setTimeout(done, ms); function done() { clearTimeout(t); removeEventListener('online', done); r(); } addEventListener('online', done); });
  const bridge = {
    async token() {
      if (!window.KOBAN_LOCAL) return app.token(); // nothing to show yet: the app's own screens are right
      if (asking) return; asking = true;
      for (let ms = 3000; !(await reach()); ms = Math.min(ms * 2, 60000)) await nap(ms);
      asking = false; app.token();
    },
    failed() { if (!window.KOBAN_LOCAL) app.failed(); },
    settings() { app.settings(); },
    signOut() { app.signOut(); }
  };
  // from version 1.3 on: the widget's unsent entries, and telling the app how many changes wait here
  if (app.waiting) bridge.waiting = () => app.waiting();
  if (app.unsent) bridge.unsent = n => app.unsent(n);
  window.KobanApp = bridge;
})();
