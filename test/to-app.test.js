// Which sign-ins the website hands back to the phone apps. From a folder with jsdom: node <repo>/test/to-app.test.js
const fs = require('fs'), path = require('path'), { JSDOM } = require('module').createRequire(process.cwd() + '/')('jsdom'), pub = f => fs.readFileSync(path.join(__dirname, '../public', f), 'utf8');
const body = pub('index.html').match(/<body>([\s\S]*)<\/body>/)[1].replace(/<script[^>]*><\/script>/g, '');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1', ANDROID = 'Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile', MAC = 'Mozilla/5.0 (Macintosh)';
const go = (q, ua) => {
  const w = new JSDOM('<body></body>', { url: 'https://koban-nu.vercel.app/' + q, runScripts: 'outside-only' }).window; let went = null;
  Object.defineProperty(w.navigator, 'userAgent', { value: ua }); w.KOBAN_GO = u => { went = u; }; w.document.body.innerHTML = body; w.eval(pub('to-app.js')); w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  return { went, stays: !w.KOBAN_TO_APP, button: (w.document.querySelector('main.login .btn.blue.wide') || {}).href, left: w.location.search };
};
let n = 0; const ok = (b, m) => { n++; if (!b) { console.error('FAIL ' + m); process.exitCode = 1; } };
let r = go('?code=abc', IPHONE); ok(r.went === 'koban://auth?code=abc' && r.button === r.went && !r.left, 'the iPhone app gets its code: ' + JSON.stringify(r));
r = go('?error=server_error&error_description=Database+error', IPHONE); ok(r.went === 'koban://auth?error=server_error&error_description=Database+error', 'and its errors: ' + r.went);
r = go('?code=abc', ANDROID); ok(r.went === 'intent://auth?code=abc#Intent;scheme=koban;package=com.hikari9.koban;end', 'the Android app as before: ' + r.went);
for (const ua of [IPHONE, ANDROID, MAC]) { ok(go('?code=abc&web=1', ua).stays, 'the website keeps its own sign-ins'); ok(go('', ua).stays, 'and opens as always'); }
ok(go('?code=abc', MAC).stays, 'no app on a computer'); console.log(n + ' checked');
