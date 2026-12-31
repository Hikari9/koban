// Runs the website's own files with the app's page.js in place of config.js, against the real supabase-js and a pretend Supabase.
// From a folder with the packages: npm i jsdom ws @supabase/supabase-js@2.49.4 && node <repo>/android/test/page.js
const fs = require('fs'), path = require('path'), http = require('http'), req = require('module').createRequire(process.cwd() + '/');
const { JSDOM } = req('jsdom'), { WebSocketServer } = req('ws');
const repo = path.join(__dirname, '../..'), read = f => fs.readFileSync(path.join(repo, f), 'utf8');
const lib = fs.readFileSync(path.join(path.dirname(req.resolve('@supabase/supabase-js/package.json')), 'dist/umd/supabase.js'), 'utf8');
const html = read('public/index.html'), site = read('public/icons.js') + read('public/app.js'), wait = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const ok = (b, m) => { n++; if (!b) { console.error('FAIL: ' + m); process.exit(1); } };
const today = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
const cfg = { people: { 'me@example.com': 'Sam' }, env: [{ k: 'g', n: 'Groceries', cat: 'g', cap: 2000, w: 'Cash', ws: 'shared' }], cats: [{ n: 'g', l: 'Groceries', grp: 'food', env: 'g' }], other: [], inc: [], plan: [], auto: [], funds: [] };
const row = (id, amount) => ({ id, d: today, cat: 'g', amount, note: id, account: '', cur: 'PHP', orig: amount, by_email: 'me@example.com', source: 'app', created_at: new Date().toISOString() });
let rows = [row('t1', -500)], auth = new Set(), joins = [], down = false, posted = [];

const srv = http.createServer((q, s) => {
  let b = ''; q.on('data', d => b += d).on('end', () => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': '*', 'Content-Type': 'application/json' };
    if (q.method === 'OPTIONS') { s.writeHead(204, { ...cors, 'Access-Control-Allow-Headers': q.headers['access-control-request-headers'] || '*' }); return s.end(); }
    if (down) { s.writeHead(503, cors); return s.end('{}'); }
    auth.add(q.headers.authorization); const u = decodeURIComponent(q.url); let o = {};
    if (u.includes('/auth/')) { ok(false, 'the page must not talk to the sign-in service: ' + u); }
    if (u.includes('/rpc/rm_ok')) o = true;
    else if (u.includes('/rm_config')) o = { data: cfg };
    else if (q.method === 'POST') { o = { ...row('x', 0), ...JSON.parse(b) }; posted.push(o); rows.push(o); }
    else { const since = (u.match(/created_at=gte\.([^&]+)/) || [])[1]; o = rows.filter(r => !since || r.created_at >= since); }
    s.writeHead(200, cors); s.end(JSON.stringify(o));
  });
});
new WebSocketServer({ server: srv }).on('connection', c => c.on('message', m => { const j = JSON.parse(m); if (j.event === 'phx_join') joins.push(j.payload.access_token); c.send(JSON.stringify({ topic: j.topic, event: 'phx_reply', ref: j.ref, payload: { status: 'ok', response: { postgres_changes: [] } } })); }));

async function open(base, opt = {}) {
  const d = new JSDOM(html.replace(/<script[^>]*><\/script>/g, ''), { url: 'https://koban-nu.vercel.app/', runScripts: 'outside-only', pretendToBeVisual: true }), w = d.window, calls = [];
  w.scrollTo = () => {}; w.fetch = fetch; w.Headers = Headers; w.Request = Request; w.Response = Response; w.matchMedia = w.matchMedia || (() => ({ matches: false }));
  if (opt.local) w.KOBAN_LOCAL = true;
  let gen = 0;
  w.KobanApp = { token() { calls.push('token'); if (!opt.mute) setTimeout(() => w.__koban.token({ t: 'T' + ++gen, x: Date.now() + (opt.life || 36e5), e: 'me@example.com' }), 5); }, failed() { calls.push('failed'); }, settings() { calls.push('settings'); }, signOut() { calls.push('signOut'); } };
  Object.defineProperty(w.document, 'currentScript', { value: { tagName: 'SCRIPT', src: 'https://cdn.test/supabase.js' } });
  if (!opt.nolib) w.eval(lib);
  w.eval(read('android/assets/page.js').replace('%URL%', base).replace('%KEY%', 'pub')); try { w.eval(site); } catch (e) { if (!opt.nolib) throw e; }
  await wait(opt.wait || 350); return { w, calls, $: i => w.document.getElementById(i) };
}

srv.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + srv.address().port;
  let p = await open(base);
  ok(!p.$('app').hidden && p.$('login').hidden, 'opens straight on the week, no sign-in screen'); ok(p.$('left').textContent === '₱1,500', 'live numbers: ' + p.$('left').textContent); ok(p.$('hello').textContent === 'Hi, Sam!', 'knows who it is');
  ok([...auth].join() === 'Bearer T1', 'every call carries the app\'s sign-in: ' + [...auth]); ok(p.calls.join() === 'token', 'asked for once: ' + p.calls); ok(joins.length && joins.every(t => t === 'T1'), 'live updates signed in too: ' + joins);
  p.$('addBtn').click(); ok(p.$('sheet').classList.contains('on'), 'add sheet'); ok(p.w.__koban.back() === true && !p.$('sheet').classList.contains('on'), 'Back closes it');
  p.w.location.hash = '#plan'; await wait(30); ok(p.w.__koban.back() === true, 'Back goes to the week'); await wait(30); ok(p.w.location.hash === '#week' && p.w.__koban.back() === false, 'then leaves');
  p.$('addBtn').click(); for (const k of ['2', '5', '0', 'go']) [...p.$('keys').children].find(b => b.dataset.k === k).click(); ok(p.w.__koban.back() === true && !p.$('eOne').hidden && p.$('sheet').classList.contains('on'), 'Back returns to the amount'); p.$('eSave').click(); p.$('eGrid').querySelector('[data-c=g]').click(); await wait(80); p.$('eOut').click(); await wait(30); ok(posted.length === 1 && posted[0].amount === -250 && p.$('left').textContent === '₱1,250', 'an entry made here is saved');
  rows.push(row('fromwidget', -100)); await p.w.__koban.resume(5000); await wait(60); ok(p.$('left').textContent === '₱1,150', 'coming back shows what the widget added: ' + p.$('left').textContent); await p.w.__koban.resume(5000); await wait(60); ok(p.$('left').textContent === '₱1,150', 'and never twice');
  p.$('meBtn').click(); p.$('appBtn').click(); ok(p.calls.at(-1) === 'settings', 'Widgets button'); p.$('outBtn').click(); await wait(20); ok(p.calls.at(-1) === 'signOut', 'Sign out goes to the app'); ok(!p.calls.includes('failed'), 'no false alarm'); p.w.close();

  p = await open(base, { life: 30000 }); ok(p.calls.filter(c => c === 'token').length > 1, 'a sign-in about to end is asked for again'); p.w.close();
  p = await open(base, { mute: true }); ok(p.$('login').hidden && p.$('app').hidden, 'waits quietly while the app deals with a bad connection'); p.w.close();
  p = await open(base, { nolib: true }); ok(p.calls.join() === 'failed', 'library blocked'); p.w.close();
  down = true; p = await open(base, { wait: 2600 }); ok(p.calls.includes('failed') && !p.calls.includes('signOut'), 'a server problem never signs anyone out: ' + p.calls); p.w.close();
  down = false;
  p = await open(base, { mute: true }); ok(p.w.__koban.offline() === false && p.$('app').hidden, 'no copy on the phone: the app shows its retry screen'); p.w.close();
  p = await open(base, { mute: true, local: true }); let why = ''; const asked = p.w.eval("supabase.createClient('" + base + "','pub').auth.getSession()").catch(e => { why = e.message; }); await wait(20);
  let k = p.calls.length; ok(p.w.__koban.offline() === true, 'with a copy, the page stays'); await asked; ok(why === 'offline', 'whoever waits is told'); p.$('login').hidden = true; await wait(20); p.$('login').hidden = false; await wait(20); ok(!p.calls.includes('failed'), 'and the copy is not covered: ' + p.calls);
  const later = p.w.eval("supabase.createClient('" + base + "','pub').auth.getSession()"); await wait(20); ok(p.calls.slice(k).filter(c => c === 'token').length === 1, 'the next request asks again'); p.w.__koban.token({ t: 'T9', x: Date.now() + 36e5, e: 'me@example.com' }); ok((await later).data.session.user.email === 'me@example.com', 'and gets in once online'); p.w.close();
  console.log(n + ' page checks passed'); process.exit(0);
});
