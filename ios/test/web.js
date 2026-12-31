// The website inside the iPhone app, in real WebKit (the Linux build of Safari's engine): the app's own page.js, the site's
// own files and service worker, and a pretend Supabase. Ubuntu: apt install gir1.2-webkit-6.0 python3-gi xvfb.
// From a folder with ws: npm i ws && xvfb-run -a node <repo>/ios/test/web.js [folder for pictures]
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { execFileSync, spawn } = require('child_process');
const { WebSocketServer } = require('module').createRequire(process.cwd() + '/')('ws'), repo = path.join(__dirname, '../..'), shots = process.argv[2];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'koban-ios-')), site = 8900, sup = 8901, URL_ = 'http://localhost:' + site, ME = 'r@example.com';
const zz = ms => new Promise(r => setTimeout(r, ms)), until = async (f, ms = 12000) => { const t = Date.now(); for (;;) { let v; try { v = await f(); } catch (e) {} if (v) return v; if (Date.now() - t > ms) return false; await zz(80); } };
let ok = 0, bad = 0; const T = (n, c, x) => { c ? ok++ : (bad++, console.log('FAIL', n, x === undefined ? '' : x)); };
const today = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10), ent = (id, amount) => ({ id, d: today, cat: 'g', amount, note: id, account: 'Cash', cur: 'PHP', orig: amount, by_email: ME, source: 'app', created_at: new Date(Date.now() - 36e5).toISOString() });
const plan = { income: 1000, people: { [ME]: 'Sam' }, env: [{ k: 'g', n: 'Groceries', cat: 'g', cap: 2000, w: 'Cash', ws: 'shared' }], cats: [{ n: 'g', l: 'Groceries', grp: 'food', env: 'g', ws: 'shared' }, { n: 's', l: 'Salary', grp: 'other', env: '', ws: 'shared' }], other: [], inc: ['s'], plan: [['Needs', 500, 'needs']], auto: [], funds: [] };

const dir = path.join(tmp, 'site'); fs.cpSync(path.join(repo, 'public'), dir, { recursive: true });
execFileSync('node', [path.join(repo, 'build.js')], { env: { PATH: process.env.PATH, KOBAN_PUBLIC: dir, SUPABASE_URL: 'http://127.0.0.1:' + sup, SUPABASE_PUBLISHABLE_KEY: 'pub' } });
const built = fs.readFileSync(path.join(__dirname, '../build/Payload/Koban.app/page.js'), 'utf8'), js = path.join(tmp, 'page.js');
T('made for the live site only', built.includes("'https://koban-nu.vercel.app'")); fs.writeFileSync(js, built.replace('https://koban-nu.vercel.app', URL_));
const S = require(repo + '/test/fake-supabase.js')(WebSocketServer, { port: sup, config: plan, entries: [ent('eggs', -100), ent('rice', -200)] });
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }; let web, socks = new Set(), asked = [];
const siteUp = () => new Promise(r => { web = http.createServer((q, s) => { asked.push(q.url); const p = q.url.split('?')[0], f = path.join(dir, p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': type[path.extname(f)] }); s.end(fs.readFileSync(f)); }).on('connection', c => { socks.add(c); c.on('close', () => socks.delete(c)); }).listen(site, '127.0.0.1', r); });
const siteDown = () => new Promise(r => { web.close(r); socks.forEach(c => c.destroy()); });

/** What Koban.m does, in short: token() gives a sign-in, or says there is no connection. */
function phone(name, how = {}) {
  const home = path.join(tmp, name), A = { got: [], fails: [], how }; let n = 0, wait = {};
  A.open = async () => {
    A.p = spawn(process.env.KOBAN_PYTHON || 'python3', [path.join(__dirname, 'webkit.py'), home, js], { env: { ...process.env, GDK_BACKEND: 'x11', GALLIUM_OVERRIDE_CPU_CAPS: 'avx', WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1', LIBGL_ALWAYS_SOFTWARE: '1', NO_AT_BRIDGE: '1' }, stdio: ['pipe', 'pipe', 'pipe'] });
    let b = ''; A.p.stderr.on('data', d => { A.err = (A.err || '') + d; });
    A.p.stdout.on('data', d => { b += d; let i; while ((i = b.indexOf('\n')) >= 0) { const l = b.slice(0, i); b = b.slice(i + 1); let o; try { o = JSON.parse(l); } catch (e) { (A.log = A.log || []).push(l); continue; }
      if (o.id) { wait[o.id](o); delete wait[o.id]; } else if (o.msg) { A.got.push(o.msg); if (o.msg === 'token') give(); } else if (o.fail) A.fails.push(o.fail); } });
    A.p.stdin.write(JSON.stringify({ go: URL_ + '/' }) + '\n');
  };
  const ask = o => new Promise(r => { wait[++n] = r; A.p.stdin.write(JSON.stringify({ id: n, ...o }) + '\n'); });
  A.js = async s => { const o = await ask({ js: s }); if (o.err) throw new Error(o.err); return o.v; };
  A.shot = f => shots ? ask({ shot: path.join(shots, f + '.png') }) : null;
  A.offline = async again => { if (await A.js('return !!(window.__koban&&__koban.offline())') === 'true') return; if (again) { await zz(1000); return A.offline(false); } A.got.push('RETRY SCREEN'); };
  const give = async () => { if (A.how.mute) return; if (A.how.offline) return A.offline(true); const k = S.session(ME, A.how.life || 3600); A.js('window.__koban&&__koban.token(' + JSON.stringify({ t: k.access_token, x: k.expires_at * 1000, e: ME }) + ')'); };
  A.txt = s => A.js(`return [...document.querySelectorAll(${JSON.stringify(s)})].filter(e=>!e.closest('[hidden]')).map(e=>e.innerText).join(' | ')`);
  A.tap = s => A.js(`document.querySelector(${JSON.stringify(s)}).click()`);
  A.close = () => new Promise(r => { A.p.on('exit', r); A.p.stdin.end(); setTimeout(() => A.p.kill('SIGKILL'), 3000); });
  return A;
}

setTimeout(() => { console.log('took too long, after ' + ok + ' passed'); process.exit(1); }, 80000);
(async () => {
  await S.up(); await siteUp();
  const A = phone('a'); await A.open();
  T('opens on the week, signed in by the app', await until(async () => /₱1,700/.test(await A.txt('#envs'))), [await A.txt('body').catch(String), A.got, A.fails, A.log, A.err]);
  T('says who it is', await A.txt('#hello') === 'Hi, Sam!', await A.txt('#hello')); T('asked once, no false alarm', A.got.join() === 'token', A.got);
  T('takes the settings the site keeps', asked.includes('/config.js?web') && !asked.includes('/config.js'), asked); T('page keeps the site\'s settings', await A.js('return RM_CONFIG.key') === 'pub');
  T('no zoom on small fields', /maximum-scale=1/.test(await A.js("return document.querySelector('meta[name=viewport]').content")));
  await A.shot('week');
  await A.js("__kobanAdd('exp')"); T('Expense from the icon', await until(async () => await A.js("return document.getElementById('sheet').classList.contains('on')+' '+document.getElementById('tExp').getAttribute('aria-pressed')") === 'true true')); await zz(300); await A.shot('entry');
  await A.js("__kobanAdd('inc')"); T('an open sheet is left alone', await A.js("return document.getElementById('tExp').getAttribute('aria-pressed')") === 'true');
  for (const k of '250') await A.tap('[data-k="' + k + '"]'); await A.tap('#eSave'); await zz(300); await A.shot('cards'); await A.tap('#eGrid [data-c=g]'); await zz(300); await A.shot('saved'); await A.tap('#eOut');
  T('an entry reaches Koban', await until(() => [...S.rows.values()].some(r => r.amount === -250 && r.by_email === ME)) && await until(async () => /₱1,450/.test(await A.txt('#envs'))), await A.txt('#envs'));
  await until(async () => await A.js("return document.querySelectorAll('.sheet.on').length") === '0'); await A.js("__kobanAdd('inc')"); T('Income from the icon', await until(async () => await A.js("return document.getElementById('sheet').classList.contains('on')+' '+document.getElementById('tInc').getAttribute('aria-pressed')") === 'true true'));
  await A.js('history.back()'); T('swiping back closes the sheet', await until(async () => await A.js("return document.querySelectorAll('.sheet.on').length") === '0'));
  S.put('fish', { ...ent('fish', -50), created_at: new Date().toISOString() }); await A.js('void __koban.resume(5000)'); T('coming back catches up', await until(async () => /₱1,400/.test(await A.txt('#envs'))), await A.txt('#envs'));
  await A.tap('#meBtn'); await zz(300); T('no Widgets button', !/Widgets/.test(await A.txt('#acct')), await A.txt('#acct')); await A.shot('account');
  T('the site keeps itself', await until(async () => await A.js("return (async()=>String(!!navigator.serviceWorker.controller&&(await caches.keys()).some(k=>k.startsWith('koban-'))))()") === 'true', 15000));
  await A.close();

  // no signal at all: neither the site nor Supabase answers
  await S.down(); await siteDown(); A.got.length = 0; A.how = { offline: true }; await A.open();
  T('opens with no signal', await until(async () => /₱1,400/.test(await A.txt('#envs'))), [await A.txt('body').catch(String), A.got, A.fails]);
  T('says so', await until(async () => /reach Koban/.test(await A.txt('#net'))), await A.txt('#net')); T('never covered', !A.got.some(x => x !== 'token'), A.got); await A.shot('offline');
  await A.js("__kobanAdd('exp')"); await until(async () => await A.js("return document.getElementById('sheet').classList.contains('on')") === 'true'); for (const k of '40') await A.tap('[data-k="' + k + '"]'); await A.tap('#eSave'); await A.tap('#eGrid [data-c=g]'); await A.tap('#eOut');
  T('an entry waits', await until(async () => /1 change waiting/.test(await A.txt('#net'))), await A.txt('#net')); const n = S.rows.size;
  await S.up(); await siteUp(); A.how = {}; await A.js("dispatchEvent(new Event('online'))");
  T('and goes by itself, once', await until(() => S.rows.size === n + 1, 25000), S.rows.size - n); await zz(500); T('still once', S.rows.size === n + 1);
  await A.tap('#meBtn'); await A.tap('#outBtn'); T('Sign out reaches the app', await until(() => A.got.at(-1) === 'signOut'), A.got); await A.close();

  await S.down(); const B = phone('b', { offline: true }); await B.open(); T('first time with no signal: the retry screen', await until(() => B.got.includes('RETRY SCREEN'), 15000), B.got); await B.close(); await S.up();
  const C = phone('c', { life: 50 }); await C.open(); T('a sign-in about to end is asked for again', await until(() => C.got.filter(x => x === 'token').length > 1), C.got); await C.close();
  console.log(ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
