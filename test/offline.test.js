// Koban with no signal, in a real browser: the real service worker, storage and supabase-js against a pretend server (fake-supabase.js).
// From a folder with the packages: npm i ws puppeteer-core @sparticuz/chromium && node <repo>/test/offline.test.js [part of a test's name]
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { execFileSync } = require('child_process');
const need = require('module').createRequire(process.cwd() + '/'), pup = need('puppeteer-core'), { WebSocketServer } = need('ws'), crx = need('@sparticuz/chromium').default || need('@sparticuz/chromium');
const REPO = path.join(__dirname, '..'), zz = ms => new Promise(r => setTimeout(r, ms)), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'koban-'));
const day = n => new Date(Date.now() + 8 * 36e5 + n * 864e5).toISOString().slice(0, 10);
const ME = 'r@example.com', HER = 'a@example.com';
const plan = () => ({ income: 1000, people: { [ME]: 'Sam', [HER]: 'Maya' }, env: [{ k: 'g', n: 'Groceries', cat: 'g', cap: 2000, w: 'Cash', ws: 'shared' }, { k: 'c', n: 'Car', cat: 'c', cap: 900, w: 'Cash', ws: 'shared' }], cats: [{ n: 'g', l: 'Groceries', grp: 'food', env: 'g', ws: 'shared' }, { n: 'c', l: 'Car', grp: 'car', env: 'c', ws: 'shared' }, { n: 's', l: 'Salary', grp: 'other', env: '', ws: 'shared' }], other: [], inc: ['s'], plan: [['Needs', 500, 'needs']], auto: [], funds: [] });
const ent = (id, amount, o) => ({ id, d: day(0), cat: 'g', amount, note: id, account: 'Cash', cur: 'PHP', orig: amount, by_email: HER, source: 'app', created_at: new Date(Date.now() - 36e5).toISOString(), ...o });

let ok = 0, bad = 0; const T = (n, c, x) => { c ? ok++ : (bad++, console.log('FAIL', n, x === undefined ? '' : x)); };
const until = async (f, ms = 9000) => { const t = Date.now(); for (;;) { let v; try { v = await f(); } catch (e) {} if (v) return v; if (Date.now() - t > ms) return false; await zz(60); } };

let ports = 8300 + Math.floor(Math.random() * 500), browser;
async function world(opt = {}) {
  const site = ports++, sup = ports++, dir = path.join(tmp, 's' + site), W = { S: null, errs: [] };
  W.deploy = change => { // what Vercel does: copy, then build.js
    fs.rmSync(dir, { recursive: true, force: true }); fs.cpSync(path.join(REPO, 'public'), dir, { recursive: true }); if (change) change(dir);
    execFileSync('node', [path.join(REPO, 'build.js')], { env: { PATH: process.env.PATH, KOBAN_PUBLIC: dir, SUPABASE_URL: 'http://127.0.0.1:' + sup, SUPABASE_PUBLISHABLE_KEY: 'pub' } });
  };
  W.deploy(); W.dir = dir;
  W.S = require('./fake-supabase.js')(WebSocketServer, { port: sup, config: { ...plan(), ...opt.plan }, entries: opt.entries || [ent('eggs', -100), ent('rice', -200), ent('old', -50, { d: day(-9) })], timed: opt.timed });
  const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }, socks = new Set(); let web;
  const siteUp = () => new Promise(r => { web = http.createServer((q, s) => { const p = q.url.split('?')[0], f = path.join(dir, p === '/' ? 'index.html' : p); W.asked = (W.asked || []).concat(q.url); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': type[path.extname(f)], 'Cache-Control': 'public, max-age=0, must-revalidate' }); s.end(fs.readFileSync(f)); }).on('connection', c => { socks.add(c); c.on('close', () => socks.delete(c)); }).listen(site, '127.0.0.1', r); });
  W.up = async () => { await W.S.up(); await siteUp(); }; W.down = async () => { const a = [W.S.down(), new Promise(r => web.close(r))]; socks.forEach(c => c.destroy()); await Promise.all(a); };
  await W.up(); W.url = 'http://localhost:' + site + '/';
  W.phone = async (email = ME, o = {}) => {
    const c = o.ctx || await (o.browser || browser).createBrowserContext(), F = { c, email };
    F.open = async (sel = '#wkTx .row') => {
      const p = F.p = await c.newPage(); await p.setViewport({ width: 390, height: 844 });
      p.on('pageerror', e => W.errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/Failed to load|net::|WebSocket|^TypeError: Failed to fetch|^AuthApiError: Invalid Refresh/.test(m.text())) W.errs.push(m.text()); });
      if (o.before) await p.evaluateOnNewDocument(o.before, o.arg);
      if (o.session !== 0 && !F.seeded) { F.seeded = 1; await p.evaluateOnNewDocument((s, k) => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', 1); localStorage.setItem(k, s); } }, JSON.stringify(W.S.session(email, o.life)), 'sb-127-auth-token'); }
      await p.goto(W.url).catch(e => { W.errs.push('open: ' + e.message); }); if (sel) T('opens ' + (F.what || ''), await until(() => F.see(sel)), await F.txt('body')); return p;
    };
    F.see = s => F.p.evaluate(s => { const e = document.querySelector(s); return !!e && !e.closest('[hidden]'); }, s);
    F.txt = s => F.p.evaluate(s => [...document.querySelectorAll(s)].filter(e => !e.closest('[hidden]')).map(e => e.innerText).join(' | '), s).catch(e => String(e));
    F.tap = s => F.p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('nothing at ' + s); e.click(); }, s);
    F.keys = async n => { for (const k of String(n)) await F.tap('[data-k="' + k + '"]'); };
    F.settled = () => until(async () => /^Synced/.test(await F.txt('#sync')) && !(await F.see('#net')) && !(await F.txt('.wait')), 20000);
    F.ready = () => until(() => F.p.evaluate(async () => !!navigator.serviceWorker.controller && (await caches.keys()).some(k => k.startsWith('koban-'))));
    F.start = async () => { await F.open(); T('first time ready', await F.ready() && await F.settled(), await F.txt('#net,#sync')); };
    F.add = async (n, note, cat = 'g') => { await F.tap('#addBtn'); await zz(60); await F.keys(n); await F.tap('#eSave'); await F.tap('#eGrid [data-c="' + cat + '"]'); await F.tap('[data-s=note]'); await F.p.evaluate(v => { document.getElementById('eNote').value = v; }, note); await F.tap('[data-s=noteok]'); await zz(120); const said = await F.txt('#eSaved'); await F.tap('#eOut'); await zz(60); return said; }; // a tap on Groceries saves it, the note comes after
    F.edit = async (id, n, note) => { await F.tap('[data-t="' + id + '"]'); await zz(60); if (n) await F.keys(n); if (note) await F.p.evaluate(v => { document.getElementById('memo').value = v; }, note); await F.tap('#eSave'); await zz(120); };
    F.del = async id => { await F.tap('[data-t="' + id + '"]'); await zz(60); await F.tap('#eDel'); await F.tap('#askYes'); await zz(120); };
    F.close = async () => { await F.p.close(); };
    F.again = async () => { if (await F.see('#netGo')) await F.tap('#netGo'); };
    return F;
  };
  W.notes = r => [...W.S.rows.values()].filter(x => x.note === r);
  return W;
}

const tests = {
  async 'opens and works with no signal, and nothing doubles'() {
    const W = await world(), A = await W.phone(); await A.start(); const n0 = W.S.rows.size;
    await A.close(); await W.down(); A.what = 'offline'; const t = Date.now(); await A.open();
    T('opens fast', Date.now() - t < 4000, Date.now() - t); T('shows the numbers', /₱1,700/.test(await A.txt('#envs')) && /eggs/.test(await A.txt('#wkTx')), await A.txt('#envs'));
    T('says it is offline', await until(async () => /reach Koban/.test(await A.txt('#net')) && /copy from/.test(await A.txt('#net'))), await A.txt('#net'));
    T('fonts and logo too', await A.p.evaluate(async () => { await document.fonts.ready; return document.fonts.check('800 20px "Bricolage Grotesque"') && [...document.fonts].some(f => f.status === 'loaded' && /DM Sans/.test(f.family)); }));
    const said = await A.add(70, 'offline milk'); T('says it waits', /Saved ₱70 to Groceries/.test(said) && /Sends when there is signal/.test(said), said); await A.edit('eggs', 150, 'more eggs'); await A.del('rice');
    T('counts them', /3 changes waiting/.test(await A.txt('#net')), await A.txt('#net')); T('shows them', await until(async () => /offline milk/.test(await A.txt('#wkTx')) && /more eggs/.test(await A.txt('#wkTx')) && !/rice/.test(await A.txt('#wkTx')) && (await A.txt('.wait')).split('|').length === 2 && /₱1,780/.test(await A.txt('#envs'))), await A.txt('#envs'));
    await A.close(); A.what = 'offline again'; await A.open(); T('still there after closing', /offline milk/.test(await A.txt('#wkTx')) && /more eggs/.test(await A.txt('#wkTx')) && !/rice/.test(await A.txt('#wkTx')) && await until(async () => /3 changes waiting/.test(await A.txt('#net'))), await A.txt('#net,#wkTx'));
    await A.edit((await A.p.evaluate(() => [...document.querySelectorAll('[data-t]')].find(x => /offline milk/.test(x.innerText)).dataset.t)), 75);
    T('nothing sent yet', W.S.rows.size === n0 && W.S.rows.get('eggs').amount === -100);
    await W.up(); T('sends by itself', await A.settled(), await A.txt('#net'));
    const milk = W.notes('offline milk'); T('once each', milk.length === 1 && milk[0].amount === -75 && milk[0].by_email === ME && W.S.rows.size === n0 && !W.S.rows.has('rice') && W.S.rows.get('eggs').amount === -150 && W.S.rows.get('eggs').note === 'more eggs', JSON.stringify([...W.S.rows.values()]));
    T('no notes', !(await A.txt('#notes')), await A.txt('#notes')); return W;
  },
  async 'an answer lost mid-save'() {
    const W = await world(), A = await W.phone(); await A.start(); const n0 = W.S.rows.size;
    W.S.fault = 'after'; await A.add(40, 'lost answer'); T('went once', await until(async () => W.notes('lost answer').length && await A.settled()) && W.S.rows.size === n0 + 1, W.S.rows.size);
    W.S.fault = 'before'; await A.add(41, 'lost request'); T('goes later', await until(async () => W.notes('lost request').length && await A.settled()) && W.S.rows.size === n0 + 2);
    W.S.fault = 'after'; await A.edit('eggs', 111); T('edit', await until(async () => W.S.rows.get('eggs').amount === -111 && await A.settled()) && !(await A.txt('#notes')), await A.txt('#notes'));
    W.S.fault = 'after'; await A.edit('eggs', 112); await A.edit('eggs', 113); T('two edits, first answer lost', await until(async () => W.S.rows.get('eggs').amount === -113 && await A.settled()) && !(await A.txt('#notes')), await A.txt('#notes'));
    W.S.fault = 'after'; await A.del('rice'); T('delete', await until(async () => !W.S.rows.has('rice') && await A.settled()) && !(await A.txt('#notes')), await A.txt('#notes'));
    W.S.fault = 'after'; await A.add(42, 'then closed'); await A.close(); await A.open(); T('closed mid-save', await A.settled() && W.notes('then closed').length === 1, W.notes('then closed').length); return W;
  },
  async 'two phones'() {
    const W = await world({ entries: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((k, i) => ent('x' + k, -100 - i)) }), A = await W.phone(), B = await W.phone(HER); await Promise.all([A.start(), B.start()]);
    await B.add(33, 'from her'); T('live', await until(async () => /from her/.test(await A.txt('#wkTx')))); T('counted once', (await A.txt('#wkTx .row')).split('from her').length === 2);
    // Sam loses signal; he changes things, then she changes some of the same after him
    await A.p.setOfflineMode(true); T('offline', await until(async () => /^Offline/.test(await A.txt('#net'))), await A.txt('#net'));
    W.S.put('xc', { amount: -900, orig: -900 }); await zz(20); // hers first, his later
    await A.edit('xa', 501); await A.edit('xb', 502); await A.edit('xc', 503); await A.del('xd'); await A.edit('xe', 505); await A.del('xf'); await A.edit('xg', 506);
    W.S.put('xf', { note: 'xf new note' }, Date.now() - 6e4); // she changed it before he deleted it, but he had not seen that
    await zz(30); await B.edit('xa', 601); await B.edit('xb', '', 'her note'); W.S.put('xd', { amount: -700, orig: -700 }); W.S.drop('xe'); W.S.drop('xg'); W.S.put('hers', ent('hers', -9));
    await until(() => W.S.rows.get('xa').amount === -601 && W.S.rows.get('xb').note === 'her note');
    await A.p.setOfflineMode(false); T('caught up', await A.settled(), await A.txt('#net')); const g = k => W.S.rows.get(k), N = await A.txt('#notes'), nt = k => N.split('|').find(x => x.includes(k)) || '';
    T('later edit wins: hers', g('xa').amount === -601 && /kept the later change, from the other phone: ₱601.00. Yours was ₱501.00/.test(N), N);
    T('different parts both stay', g('xb').amount === -502 && g('xb').note === 'her note' && !/her note/.test(N), JSON.stringify(g('xb')));
    T('later edit wins: his', g('xc').amount === -503 && /kept yours, the later one: ₱503.00. The other phone had ₱900.00/.test(N), N);
    T('her later edit beats his delete', g('xd').amount === -700 && /changed on another phone after you deleted it/.test(N), N);
    T('his edit of what she deleted', !g('xe') && /xe” was deleted on another phone, so your change/.test(N), N); T('his later delete stands', !g('xf') && /You deleted “xf new note”/.test(N), N);
    T('sees what she added', /hers/.test(await A.txt('#wkTx'))); T('notes stay after closing', await (async () => { await A.close(); await A.open(); return /Yours was ₱501/.test(await A.txt('#notes')); })());
    const press = async (k, label) => A.p.evaluate((k, l) => { const c = [...document.querySelectorAll('.nt')].find(x => x.innerText.includes(k)); [...c.querySelectorAll('button')].find(b => b.innerText === l).click(); }, k, label);
    await A.settled(); await press('xa”', 'Use mine'); T('use mine', await until(() => g('xa').amount === -501)); await press('xe”', 'Put it back'); T('put back', await until(() => g('xe') && g('xe').amount === -505), JSON.stringify(g('xe'))); await press('xg”', 'OK'); T('OK clears', !/xg/.test(await A.txt('#notes')) && !g('xg'));
    await A.tap('[data-t="hers"]'); await A.keys(77); W.S.put('hers', { amount: -88, orig: -88 }); await until(async () => /88\.00/.test(await A.txt('#wkTx'))); await A.tap('#eSave'); T('changed under an open sheet', await until(async () => W.S.rows.get('hers').amount === -77 && /hers” was changed on two phones.*The other phone had ₱88/.test(await A.txt('#notes'))), await A.txt('#notes'));
    T('both phones agree', await until(async () => await A.txt('#left') === await B.txt('#left') && await A.txt('#wkCount') === await B.txt('#wkCount')), await A.txt('#left,#wkCount') + ' / ' + await B.txt('#left,#wkCount')); return W;
  },
  async 'plan changes'() {
    const W = await world(), A = await W.phone(); await A.start(); await A.p.setOfflineMode(true); await until(async () => /^Offline/.test(await A.txt('#net'))); await A.tap('[data-go=plan]'); await zz(80);
    const form = (o) => A.p.evaluate(o => { const f = document.getElementById('edForm'); for (const [k, v] of Object.entries(o)) f.querySelector('[name=' + k + ']').value = v; f.requestSubmit(); }, o);
    await A.tap('[data-edit=env][data-i="0"]'); await form({ cap: '2500' }); await zz(150); await A.tap('[data-edit=env-new]'); await form({ n: 'Pets', cap: '300' }); await zz(150); await A.tap('[data-edit=plan][data-i="0"]'); await form({ amt: '600' }); await zz(150);
    T('shows', await until(async () => /₱2,500/.test(await A.txt('#jars')) && /Pets/.test(await A.txt('#jars')) && /3 changes/.test(await A.txt('#net')), 2000), await A.txt('#jars,#net'));
    W.S.plan(c => { c.income = 7777; c.plan[0][1] = 555; }); await A.close(); W.S.fault = 'after'; await A.open(); T('sent', await A.settled()); const c = W.S.cfg.data;
    T('merged, once', c.income === 7777 && c.env[0].cap === 2500 && c.env.filter(e => e.n === 'Pets').length === 1 && c.cats.filter(e => e.l === 'Pets').length === 1, JSON.stringify(c.env)); T('clash told', c.plan[0][1] === 555 && /You had: Needs: Needs, 600/.test(await A.txt('#notes')), await A.txt('#notes')); return W;
  },
  async 'repeats on two phones'() {
    const rep = [{ k: 'rent', n: 'Rent', cat: 'c', a: -5000, every: 'mo', on: day(0) }, { k: 'net', n: 'Net', cat: 'c', a: -90, every: 'wk', on: day(1) }, { k: 'pow', n: 'Power', cat: 'c', a: -200, every: 'mo', on: day(0), vary: 1 }];
    const W = await world({ plan: { rep } }), A = await W.phone(), B = await W.phone(HER), of = k => [...W.S.rows.values()].filter(r => r.id.startsWith('r_' + k)); W.S.fault = 'after'; await Promise.all([A.start(), B.start()]);
    T('both open: logged once', await until(() => of('rent').length === 1) && await A.settled() && await B.settled() && of('rent').length === 1 && of('rent')[0].amount === -5000, JSON.stringify(of('rent')));
    const answer = (F, v) => F.p.evaluate(v => { const f = document.querySelector('.askr'); f.querySelector('input').value = v; f.requestSubmit(); }, v), bills = async F => { await F.tap('nav [data-go=plan]'); await F.tap('[data-pv=bills]'); await zz(150); }; await bills(A); await bills(B);
    await A.p.setOfflineMode(true); await until(async () => /^Offline/.test(await A.txt('#net'))); T('asks offline', /How much was Power/.test(await A.txt('#asks')), await A.txt('#asks')); await answer(A, '210'); await zz(300); T('answered offline', !(await A.txt('#asks')) && !of('pow').length, await A.txt('#asks'));
    await answer(B, '222'); await until(() => of('pow').length === 1); // she answers too
    const later = F => F.p.evaluate(() => { window.__NOW = Date.now() + 864e5; }); await Promise.all([later(A), later(B)]); await B.p.evaluate(() => dispatchEvent(new Event('online'))); T('she logs tomorrow', await until(() => of('net').length === 1)); await A.p.evaluate(() => dispatchEvent(new Event('online'))); await zz(400);
    await A.p.setOfflineMode(false); T('back', await A.settled()); await zz(300); T('one of each', of('rent').length === 1 && of('net').length === 1 && of('pow').length === 1 && of('pow')[0].amount === -222, JSON.stringify([...W.S.rows.values()].filter(r => /^r_/.test(r.id)))); T('told', /Power” was logged on two phones. Koban kept ₱222.00. This one had ₱210.00/.test(await A.txt('#notes')), await A.txt('#notes'));
    // Monefy brings the rent on both phones at once, and she skips next week while he is offline
    W.S.put('mm', ent('mm', -5000, { cat: 'c', note: 'Rent', source: 'monefy', d: day(1) })); const dup = F => until(async () => /1 double/.test(await F.txt('#bDup'))); await Promise.all([A, B].map(F => F.p.evaluate(() => dispatchEvent(new Event('online'))))); await bills(A); await bills(B); T('double stays, not counted, on both', await dup(A) && await dup(B) && W.S.rows.has('mm') && of('rent').length === 1 && await A.settled() && await B.settled(), await B.txt('#bDup'));
    const out = async F => { await F.tap('nav [data-go=trends]'); await zz(150); const x = await F.txt('#where'); await bills(F); return x; }, w0 = await out(A); T('same totals on both', w0 === await out(B), w0);
    await A.close(); await W.down(); await A.open(); await later(A); await A.p.evaluate(() => dispatchEvent(new Event('online'))); await bills(A); T('still so after a reopen with no signal', await dup(A) && await out(A) === w0, await A.txt('#bDup'));
    await A.tap('[data-dup=rm]'); await zz(150); T('asks first', /Remove this double/.test(await A.txt('#repAsk')) && W.S.rows.has('mm')); await A.tap('#repYes'); await zz(200); await W.up(); await A.p.evaluate(() => dispatchEvent(new Event('online'))); T('removed after a yes', await until(() => !W.S.rows.has('mm')) && await A.settled() && await B.settled() && of('rent').length === 1);
    // a stop with no signal, and its undo
    [8, 15].forEach(n => W.S.put('mn' + n, ent('mn' + n, -90, { cat: 'c', note: 'Net', source: 'monefy', d: day(n) }))); await A.p.evaluate(() => dispatchEvent(new Event('online'))); await zz(500); await A.p.setOfflineMode(true); await until(async () => /^Offline/.test(await A.txt('#net'))); const stop = async () => { await A.tap('#bAll [data-rk=net]'); await zz(250); await A.tap('[data-ra=stop]'); await zz(100); };
    await stop(); T('stop names the entries', /2 entries dated ahead by Monefy/.test(await A.txt('#repAsk')), await A.txt('#repAsk')); await A.tap('#repYes'); await zz(300); await A.tap('#toast button'); await zz(300); await A.p.setOfflineMode(false); const net = () => W.S.cfg.data.rep.find(r => r.k === 'net');
    T('undone before it was sent: as it was', await A.settled() && W.S.rows.has('mn8') && W.S.rows.has('mn15') && !net().end, JSON.stringify(net())); await bills(A); await stop(); await A.tap('#repYes'); T('stopped', await until(() => !W.S.rows.has('mn8') && !W.S.rows.has('mn15') && !!net().end) && await A.settled() && await B.settled());
    T('nothing to say about it', !/Rent/.test(await A.txt('#notes')) && !(await B.txt('#notes')), await B.txt('#notes')); return W;
  },
  async 'sign-in ends, and signing out'() {
    const W = await world(), A = await W.phone(ME, { life: 30 }); W.S.life = 30; await A.start(); await A.close(); await W.down(); await A.open(); await A.add(12, 'after the sign-in'); await zz(500);
    T('offline does not sign out', await A.see('#app') && !(await A.see('#login')) && /reach/.test(await A.txt('#net')), await A.txt('#net'));
    W.S.refresh = false; await W.up(); await A.again(); T('says the sign-in ended', await until(async () => /Your sign-in ended/.test(await A.txt('#net')) && /1 change/.test(await A.txt('#net')), 15000), await A.txt('#net,body')); T('still shows', /after the sign-in/.test(await A.txt('#wkTx')));
    await A.tap('#netIn'); T('sign-in screen', await A.see('#login') && /1 change will send/.test(await A.txt('#loginMsg')), await A.txt('#loginMsg')); T('not sent', !W.notes('after the sign-in').length);
    W.S.refresh = true; W.S.life = 3600; await A.p.evaluate(() => localStorage.setItem('sb-127-auth-token-code-verifier', '"v"')); await A.p.goto(W.url + '?web=1&code=good'); T('back from Google', await A.settled() && W.notes('after the sign-in').length === 1, await A.txt('#net'));
    await A.p.setOfflineMode(true); await until(async () => /^Offline/.test(await A.txt('#net'))); await A.add(13, 'unsent'); await A.tap('#meBtn'); await A.tap('#outBtn'); T('warns', /has not been sent/.test(await A.txt('#outWarn')) && await A.see('#app'), await A.txt('#outWarn'));
    await A.tap('#outBtn'); await until(() => A.see('#login')); T('signed out offline', await A.see('#login') && !(await A.see('#app')));
    const left = await A.p.evaluate(async () => { const d = await new Promise(r => { const q = indexedDB.open('koban', 1); q.onsuccess = () => r(q.result); }); const n = await Promise.all(['rows', 'ops', 'kv'].map(s => new Promise(r => { const q = d.transaction(s).objectStore(s).count(); q.onsuccess = () => r(q.result); }))); return n.join() + Object.keys(localStorage).filter(k => /auth/.test(k)).join(); });
    T('money data gone', left === '0,0,0', left); const inCache = await A.p.evaluate(async () => { let s = ''; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) s += r.url + ' '; return s; }); T('no money data in the offline files', !/rest\/v1|127\.0/.test(inCache)); return W;
  },
  async 'a new version arrives'() {
    const W = await world(), A = await W.phone(); await A.start(); await A.close(); const next = t => W.deploy(d => fs.appendFileSync(d + '/app.js', '\nwindow.V=' + t + ';'));
    next(2); await A.open(); T('on the next open', await until(() => A.p.evaluate(() => window.V === 2)), await A.p.evaluate(() => window.V)); T('still works', await until(() => A.see('#wkTx .row')));
    await zz(15500 - await A.p.evaluate(() => performance.now())); await A.tap('#addBtn'); await A.keys(5); next(3); await A.p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); await zz(1200);
    T('never while typing', await A.p.evaluate(() => window.V) === 2 && /₱5/.test(await A.txt('#disp'))); await A.close(); await W.down(); await A.open(); T('new one works offline', await A.p.evaluate(() => window.V) === 3);
    T('only one version kept', await A.p.evaluate(async () => (await caches.keys()).length) === 1); await W.up();
    W.deploy(d => fs.appendFileSync(d + '/app.js', '\nwindow.V=4;')); const f = W.dir + '/app.js', full = fs.readFileSync(f); fs.writeFileSync(f, 'half of another version'); await A.close(); await A.open(); await zz(900); T('a mixed-up download is refused', await A.p.evaluate(() => window.V) === 3 && await A.see('#app')); fs.writeFileSync(f, full); await A.close(); await A.open(); T('and tried again', await until(() => A.p.evaluate(() => window.V === 4))); return W;
  },
  async 'before the database change'() {
    const W = await world({ timed: false }), A = await W.phone(); await A.start(); await A.p.setOfflineMode(true); await until(async () => /^Offline/.test(await A.txt('#net'))); await A.add(5, 'plain'); await A.edit('eggs', 150); await A.del('rice'); W.S.put('eggs', { amount: -1, orig: -1 }); await A.p.setOfflineMode(false);
    T('works without the two times', await A.settled() && W.notes('plain').length === 1 && W.S.rows.get('eggs').amount === -150 && !W.S.rows.has('rice') && /Koban kept yours: ₱150.00/.test(await A.txt('#notes')), await A.txt('#net,#notes')); return W;
  },
  async 'the server refuses, and two tabs'() {
    const W = await world(), A = await W.phone(); await A.start(); W.S.fault = 'refuse'; await A.add(8, 'refused'); T('told', await until(async () => /refused “(refused|Groceries)”/.test(await A.txt('#notes'))), await A.txt('#notes')); T('still here', await until(async () => /refused/.test(await A.txt('#wkTx'))), await A.txt('#wkTx')); // the refusal can be told before the note is typed, and the list is drawn a moment after that
    W.S.fault = null; await A.add(9, 'after it'); T('others still go', await until(() => W.notes('after it').length === 1)); await A.p.evaluate(() => [...document.querySelectorAll('.nt button')].find(b => b.innerText === 'Try again').click()); T('goes on trying again', await until(() => W.notes('refused').length === 1) && await A.settled());
    const B = await W.phone(ME, { ctx: A.c, session: 0 }); await B.open(); await B.settled(); await Promise.all([A.p, B.p].map(p => p.setOfflineMode(true))); await zz(100); await A.add(21, 'tab one'); await B.add(22, 'tab two'); await Promise.all([A.p, B.p].map(p => p.setOfflineMode(false)));
    T('both tabs, once each', await until(() => W.notes('tab one').length === 1 && W.notes('tab two').length === 1) && await A.settled() && await B.settled(), await A.txt('#net') + (await B.txt('#net'))); return W;
  },
  async 'inside the Android app'() {
    for (const [name, dir, v13] of [['1.2', path.join(REPO, 'android/assets/page.js'), false], ['next', process.env.KOBAN_PAGE_JS, true]]) {
      if (!dir) continue; const W = await world(), sup = 'http://127.0.0.1:' + (+W.url.match(/:(\d+)/)[1] + 1);
      const A = await W.phone(ME, { session: 0, before: v13 => { // stands in for the app's bridge: AppActivity.java
        const c = window.__calls = [], pend = () => localStorage.getItem('pend') || '[]'; let gen = 0;
        window.KobanApp = { token() { c.push('token'); setTimeout(async () => { let up = false; try { up = (await fetch(window.RM_CONFIG.url + '/rest/v1/')).status < 500; } catch (e) {} if (up) { const b = o => btoa(JSON.stringify(o)).replace(/=/g, ''); __koban.token({ t: b({ alg: 'none' }) + '.' + b({ email: 'r@example.com', exp: Date.now() / 1000 + (window.__life || 3600), gen: ++gen }) + '.x', x: Date.now() + (window.__life || 3600) * 1000, e: 'r@example.com' }); } else { const y = () => v13 && __koban.offline(); if (!y()) setTimeout(() => y() || c.push('COVER'), 1000); } }, 20); }, failed() { c.push('COVER'); }, settings() { c.push('settings'); }, signOut() { c.push('signOut'); }, ...(v13 ? { waiting() { return pend(); }, unsent(n) { c.push('unsent' + n); } } : {}) };
      }, arg: v13 }); A.what = 'in app ' + name;
      // the app answers plain /config.js itself, never the site and never the offline files
      const js = fs.readFileSync(dir, 'utf8').replace('%URL%', sup).replace('%KEY%', 'pub'), go = async () => { const np = A.c.newPage.bind(A.c); A.c.newPage = async () => { const p = await np(), s = await p.createCDPSession(); await s.send('Fetch.enable', { patterns: [{ urlPattern: '*/config.js' }] }); s.on('Fetch.requestPaused', e => s.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/javascript' }], body: Buffer.from(js).toString('base64') }).catch(() => {})); return p; }; };
      await go(); await A.start(); const calls = () => A.p.evaluate(() => window.__calls.join()); T(name + ' signed in by the app', /^(unsent0,)*token/.test(await calls()) && !W.asked.includes('/config.js'), await calls() + W.asked);
      await A.close(); await W.down(); await A.open(); await zz(2500); T(name + ' no cover offline', !/COVER/.test(await calls()) && await A.see('#app'), await calls()); await A.add(31, 'in the app'); await A.p.evaluate(() => __koban.resume(5000)); await zz(1500); T(name + ' coming back offline', !/COVER/.test(await calls()) && /1 change/.test(await A.txt('#net')), await calls());
      if (v13) { T('app knows how many', /unsent1/.test(await calls()), await calls()); await A.p.evaluate(d => { localStorage.setItem('pend', JSON.stringify([{ id: 'w1', d, cat: 'g', amount: -77, note: 'from the widget', account: '', cur: 'PHP', orig: -77, source: 'app' }])); }, day(0)); await A.p.evaluate(() => __koban.resume(10)); T('widget entry shows', await until(async () => /from the widget/.test(await A.txt('#wkTx')) && /2 changes/.test(await A.txt('#net'))), await A.txt('#net')); await A.tap('[data-t=w1]'); T('view only', !(await A.see('.sheet.on')) && /not sent yet/.test(await A.txt('#toast')), await A.txt('#toast')); }
      await W.up(); if (v13) { W.S.put('w1', ent('w1', -77, { note: 'from the widget' })); await A.p.evaluate(() => localStorage.setItem('pend', '[]')); } await A.p.evaluate(() => { __koban.resume(5000); }); T(name + ' sends', await A.settled() && W.notes('in the app').length === 1 && (await A.txt('#wkTx')).split('from the widget').length === (v13 ? 2 : 1), await A.txt('#net'));
      await A.tap('#meBtn'); await A.tap('#outBtn'); T(name + ' signs out in the app', await until(async () => /signOut$/.test(await calls())) && !/COVER/.test(await calls()), await calls()); await A.c.close(); await W.down();
    }
  },
  async 'late news'() { // the server's live news about an entry can come after the answer to a newer change
    const W = await world(), A = await W.phone(); await A.start(); const was = { ...W.S.rows.get('eggs') }; await A.edit('eggs', 0, 'brown eggs'); T('changed', await until(() => W.S.rows.get('eggs').note === 'brown eggs') && await A.settled());
    W.S.news(was); await zz(500); T('old news changes nothing', /brown eggs/.test(await A.txt('#wkTx')), await A.txt('#wkTx')); W.S.put('eggs', { note: 'white eggs' }); T('newer news does', await until(async () => /white eggs/.test(await A.txt('#wkTx')))); return W;
  },
  async 'a new person signs in'() {
    const W = await world(), before = JSON.stringify([...W.S.rows.values()]), A = await W.phone(), N = await W.phone('new@example.com'); await A.start();
    const name = async n => { await N.p.evaluate(v => { document.getElementById('nameIn').value = v; }, n); await N.tap('#nameGo'); }; await N.open('#nameForm'); W.S.fault = 'after'; await name('Noa'); // the plan was saved, but the answer got lost
    const how = await until(async () => /Try again/.test(await N.txt('#setupMsg')) ? 'asks' : await N.see('#app') && 'in'); // a browser may send it again by itself, and Koban then sees that it did arrive
    T('asks again, or is in', how, await N.txt('#setup')); if (how === 'asks') await name('Noa'); T('in, once', await N.settled() && (await N.txt('#wsBar button')) === 'Shared | Maya | Sam | Noa' && Object.keys(W.S.cfg.data.people).length === 3, await N.txt('body'));
    T('no entry changed', JSON.stringify([...W.S.rows.values()]) === before); T('the others see it', await until(async () => /Noa/.test(await A.txt('#wsBar')))); await N.close(); await W.down(); await N.open(); T('offline too', /Hi, Noa/.test(await N.txt('#hello')), await N.txt('#hello')); return W;
  },
  async 'the first person of all'() {
    const W = await world({ entries: [] }); W.S.cfg.data = null; const A = await W.phone(), B = await W.phone(HER); await A.open('#nameForm'); await B.open('#nameForm'); const name = (F, n) => F.p.evaluate(v => { document.getElementById('nameIn').value = v; document.getElementById('nameGo').click(); }, n);
    await name(A, 'Sam'); T('starts', await A.settled() && (await A.txt('#left')) === '₱4,000', await A.txt('body')); await A.add(50, 'first', 'Groceries'); await until(() => W.notes('first').length); await name(B, 'Maya'); await until(() => B.see('#nameForm') || B.see('#app')); await zz(600); if (await B.see('#nameForm')) await name(B, 'Maya');
    T('the second joins that plan, not a new one', await B.settled() && (await B.txt('#wsBar button')) === 'Shared | Sam | Maya' && /₱3,950/.test(await B.txt('#left')), await B.txt('body')); return W;
  },
  async 'the app and the offline files disagree'() {
    const W = await world(), A = await W.phone(ME, { before: () => { sessionStorage.setItem('opens', 1 + +(sessionStorage.getItem('opens') || 0)); window.KobanApp = { token() {}, failed() {}, settings() {}, signOut() {} }; } }); // plain config.js from the site: the app did not answer
    await A.open(''); await zz(2500); const [n, on, regs] = await A.p.evaluate(async () => [sessionStorage.getItem('opens'), localStorage.getItem('rm_nosw'), (await navigator.serviceWorker.getRegistrations()).length]); T('starts over once, without them', n === '2' && on === '1' && regs === 0, [n, on, regs].join()); return W;
  },
  async 'ten thousand entries, and a hard stop'() {
    const many = []; for (let i = 0; i < 10450; i++) many.push(ent('m' + i, -(10 + i % 90), { d: day(-Math.floor(i / 4)), source: 'monefy', note: 'n' + i }));
    const W = await world({ entries: many }), exe = await crx.executablePath(), dir = path.join(tmp, 'profile'), launch = () => pup.launch({ executablePath: exe, args: [...crx.args, '--no-sandbox'], headless: 'shell', userDataDir: dir });
    let b = await launch(); let A = await W.phone(ME, { browser: b, ctx: b.defaultBrowserContext() }); await A.start(); const asked = W.S.asked; await A.close(); await A.open(); await A.settled(); T('little to fetch next time', W.S.asked - asked < 8, W.S.asked - asked);
    await A.close(); await W.down(); let t = Date.now(); await A.open(); console.log('  10,450 entries open offline in', Date.now() - t, 'ms'); await A.add(64, 'just before'); b.process().kill('SIGKILL'); await zz(500); // the phone dies
    for (const f of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) fs.rmSync(path.join(dir, f), { force: true }); b = await launch(); A = await W.phone(ME, { browser: b, ctx: b.defaultBrowserContext() }); await A.open(); T('kept through a hard stop', /just before/.test(await A.txt('#wkTx')) && await until(async () => /1 change/.test(await A.txt('#net'))), await A.txt('#net')); await W.up(); await A.again(); T('then sent', await A.settled() && W.notes('just before').length === 1, await A.txt('#net')); await b.close(); return W;
  }
};
(async () => {
  browser = await pup.launch({ executablePath: await crx.executablePath(), args: [...crx.args, '--no-sandbox'], headless: 'shell' });
  const all = Object.entries(tests).filter(([n]) => !process.argv[2] || n.includes(process.argv[2]));
  await Promise.all(all.map(async ([n, f], i) => { await zz(i * 150); const t = Date.now(); try { const W = await f(); if (W) T(n + ': no errors', !W.errs.length, W.errs.slice(0, 3)); } catch (e) { bad++; console.log('FAIL', n, e.message, (e.stack || '').split('\n').find(x => /offline.test/.test(x))); } console.log('·', n, Math.round((Date.now() - t) / 100) / 10 + 's'); }));
  await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); console.log(ok, 'ok', bad, 'bad'); process.exit(bad ? 1 : 0);
})();
