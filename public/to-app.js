/* Sends a Google sign-in that began in the Android or iPhone app back to it. Supabase returns those here, to the site's own
   address. The website's own sign-ins come back with web=1, so anything else on a phone belongs to the app.
   The code is useless on its own: only the app that started the sign-in holds the secret that goes with it. */
(() => {
  'use strict';
  const q = new URLSearchParams(location.search), android = /Android/i.test(navigator.userAgent);
  if (q.has('web') || !(q.has('code') || q.has('error')) || !(android || /iPhone|iPod/.test(navigator.userAgent))) return;
  window.KOBAN_TO_APP = true; // app.js stays out of the way
  const keep = new URLSearchParams();
  ['code', 'error', 'error_description'].forEach(k => { if (q.has(k)) keep.set(k, q.get(k)); });
  const back = android ? 'intent://auth?' + keep + '#Intent;scheme=koban;package=com.hikari9.koban;end' : 'koban://auth?' + keep; // iOS's sign-in window waits for koban://
  window.KOBAN_BACK = back;
  history.replaceState(null, '', '/');
  document.addEventListener('DOMContentLoaded', () => {
    const boot = document.getElementById('boot'), a = document.createElement('a'), m = document.createElement('main');
    m.className = 'login';
    m.innerHTML = '<div class="logo big">' + boot.querySelector('.logo').innerHTML + '</div><h1>Almost done</h1><p class="lead">Go back to the Koban app to finish signing in.</p>';
    a.className = 'btn blue wide'; a.href = back; a.textContent = 'Back to the Koban app'; a.style.textDecoration = 'none';
    m.append(a); boot.replaceWith(m);
    (window.KOBAN_GO || (u => { location.href = u; }))(back); // some browsers only allow this from a tap, hence the button
  }, { once: true });
})();
