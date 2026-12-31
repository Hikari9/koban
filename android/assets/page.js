/* Served to the Koban page in place of its config.js when it runs inside the Android app. The page keeps its own code;
   only its sign-in comes from the app, because Google refuses to sign in inside another app's page, and because two
   holders of one sign-in would end each other's. Depends on: supabase.createClient, #login, #acct and #outBtn. */
window.RM_CONFIG = { url: '%URL%', key: '%KEY%' };
(() => {
  'use strict';
  const app = window.KobanApp, $ = id => document.getElementById(id);
  if (!window.supabase) { app.failed(); return; } // the library did not load
  let have = null, asking = null, got = null, no = null, sb = null, onEntry = null, outAt = 0;
  const token = () => have && have.x > Date.now() + 60000 ? Promise.resolve(have)
    : asking || (asking = new Promise((r, j) => { got = r; no = j; app.token(); })); // no answer means the app shows its own screen

  const make = window.supabase.createClient;
  window.supabase = Object.assign({}, window.supabase, {
    createClient(url, key) {
      sb = make(url, key, { accessToken: async () => (await token()).t });
      sb.auth = {
        async getSession() { const k = await token(); await sb.realtime.setAuth(k.t); return { data: { session: { user: { email: k.e } } }, error: null }; },
        onAuthStateChange() {},
        async signInWithOAuth() { app.settings(); return {}; },
        async signInWithOtp() { app.settings(); return {}; },
        // the page also signs out by itself when it cannot check the account, as on a bad connection: that is nobody's wish
        signOut() { Date.now() - outAt < 3000 ? app.signOut() : window.KOBAN_LOCAL || app.failed(); return new Promise(() => {}); }
      };
      const channel = sb.channel.bind(sb);
      sb.channel = (...a) => {
        const c = channel(...a), on = c.on.bind(c);
        c.on = (type, f, cb) => { if (f && f.table === 'rm_entries') onEntry = cb; return on(type, f, cb); };
        return c;
      };
      return sb;
    }
  });

  window.__koban = {
    token(k) { have = k; asking = null; if (got) got(k); },
    /** The app has no connection. True when the page shows the copy kept on the phone (KOBAN_LOCAL): whoever waits for the
        sign-in gets an error, and the next request asks again. False leaves them waiting under the app's retry screen. */
    offline() {
      if (!window.KOBAN_LOCAL) return false;
      const j = no; asking = got = no = null;
      if (j) j(new Error('offline'));
      return true;
    },
    /** True when Back had something to do inside the page. */
    back() {
      if (document.querySelector('.sheet.on')) { document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')); return true; }
      if (!$('app').hidden && !['', '#week'].includes(location.hash)) { location.hash = '#week'; return true; }
      return false;
    },
    /** Back on screen after ms away: fetch what was added meanwhile, or start over after a long time. */
    async resume(ms) {
      if (ms > 18e5) { location.reload(); return; }
      if (!sb || !onEntry) return;
      const { data } = await sb.from('rm_entries').select('id,d,cat,amount,note,account,cur,orig,by_email,source,created_at')
        .gte('created_at', new Date(Date.now() - ms - 60000).toISOString()).limit(1000);
      (data || []).forEach(r => onEntry({ eventType: 'INSERT', new: r, old: {} }));
    }
  };

  const css = document.createElement('style');
  css.textContent = 'body{-webkit-user-select:none;user-select:none}input{-webkit-user-select:text;user-select:text}html{overscroll-behavior:none}::-webkit-scrollbar{display:none}';
  document.head.append(css);
  $('outBtn').addEventListener('click', () => { outAt = Date.now(); }, true);
  const w = document.createElement('button');
  w.className = 'btn wide'; w.id = 'appBtn'; w.textContent = 'Widgets'; w.style.cssText = 'background:#fff;margin-bottom:12px';
  w.onclick = () => app.settings();
  $('outBtn').before(w);
  // the page's own sign-in screen has no use here: it only shows when loading went wrong
  new MutationObserver(() => { if (!$('login').hidden && !window.KOBAN_LOCAL) app.failed(); }).observe($('login'), { attributes: true, attributeFilter: ['hidden'] });
})();
