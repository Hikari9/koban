// The app's sums against the website's own code, on made-up plans: leftovers, changed caps, moved money, paused envelopes, repeats and doubles.
// Run test.sh first. Then, from a folder with jsdom: node <repo>/android/test/parity.js [how many plans] [first seed]
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const { JSDOM, VirtualConsole } = require('module').createRequire(process.cwd() + '/')('jsdom');
const A = path.join(__dirname, '..'), R = A + '/../public/', N = +process.argv[2] || 60, S0 = +process.argv[3] || 1;
const html = fs.readFileSync(R + 'index.html', 'utf8').replace(/<script[^>]*src[^>]*><\/script>/g, '').replace(/<link[^>]*>/g, ''), app = fs.readFileSync(R + 'icons.js', 'utf8') + fs.readFileSync(R + 'app.js', 'utf8');
const wait = ms => new Promise(r => setTimeout(r, ms)), DAY = 864e5, day = s => Date.parse(s + 'T00:00:00Z') / DAY, iso = d => new Date(d * DAY).toISOString().slice(0, 10), r2 = x => Math.round(x * 100) / 100;
let s = 1; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }, int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[int(0, a.length - 1)], maybe = p => rnd() < p;

const ENV = [['groc', 'shared'], ['car', 'shared'], ['date', 'shared'], ['fun', 'sam'], ['need', 'sam'], ['her', 'may']];
const CATS = [['Groc', 'groc', 'shared'], ['Soap', 'groc', 'shared'], ['Car', 'car', 'shared'], ['Date', 'date', 'shared'], ['Coffee', 'fun', 'sam'], ['Games', 'fun', 'sam'], ['Taxi', 'need', 'sam'], ['Hers', 'her', 'may'], ['Gift', 'fun', 'shared'], ['Bills', '', 'shared'], ['Tithe', '', 'shared'], ['Pay', '', 'sam']];
const NAMES = ['Rent', 'Net', 'Netflix', 'Gym', 'Tithe', 'Allowance', 'Café Olé', 'Load'];
function make(seed) {
  s = seed * 7919 + 13; for (let i = 0; i < 5; i++) rnd();
  const today = day('2027-02-01') + int(0, 120), mon = today - (today + 3) % 7, cfg = { people: { 'r@example.com': 'Sam' }, inc: ['Pay'], other: ['Bills', 'Tithe'], plan: [], auto: [], funds: [] };
  cfg.cats = CATS.map(([n, env, ws]) => ({ n, l: n, env, grp: 'life', ws }));
  if (maybe(.7)) cfg.order = CATS.map(c => c[0]).sort(() => rnd() - .5).slice(0, int(0, 12));
  const from = mon - 7 * int(0, 9), roll = maybe(.88);
  cfg.env = ENV.map(([k, ws]) => {
    const e = { k, n: k, cat: CATS.find(c => c[1] === k)[0], w: 'Cash', ws, cap: maybe(.15) ? 0 : int(2, 30) * 100 };
    if (maybe(.5)) { e.caps = []; for (let q = mon - 7 * int(3, 10); q <= mon; q += 7 * int(1, 4)) e.caps.push([iso(q), maybe(.15) ? 0 : int(2, 30) * 100]); }
    if (maybe(.5)) { e.adj = {}; for (let q = mon - 63; q <= mon; q += 7) if (maybe(.3)) e.adj[iso(q)] = int(-400, 400) + pick([0, .25, .5]); }
    return e;
  });
  if (roll) { cfg.roll = { from: iso(from), c: {} }; cfg.env.forEach(e => { if (maybe(.6)) cfg.roll.c[e.k] = int(-900, 900) + pick([0, .1, .75]); }); }
  const rows = []; let n = 0; const add = (d, cat, amount, note, o) => { const r = { id: pick('bmtz'.split('')) + (n++) + 'x', d: iso(d), cat, amount, note: note || '', account: 'Cash', cur: 'PHP', orig: amount, by_email: '', source: maybe(.5) ? 'monefy' : 'app', created_at: iso(d) + 'T01:00:00Z', ...o }; rows.push(r); return r; };
  for (let i = int(60, 260); i--;) add(today - int(0, 150) + (maybe(.06) ? int(0, 200) : 0), pick(CATS)[0], (maybe(.05) ? 1 : -1) * int(1, 60) * 10 + (maybe(.2) ? .35 : 0), maybe(.3) ? pick(NAMES.concat('lunch', 'x')) : '', maybe(.04) ? { cur: 'JPY' } : {});
  if (maybe(.9)) cfg.rep = Array.from({ length: int(1, 9) }, (_, i) => {
    const every = pick(['wk', 'wk', '2wk', 'mo', 'mo', 'yr']), on = today - int(-20, 130), r = { k: 'k' + i, n: pick(NAMES), cat: pick(CATS)[0], a: -int(1, 60) * 10, every, on: iso(on) };
    if (maybe(.3)) r.note = pick(NAMES); if (maybe(.3) && every === 'mo') r.day = int(1, 31); if (maybe(.25)) r.vary = 1; if (maybe(.2)) r.split = 1; if (maybe(.12)) r.off = 1; if (maybe(.25)) r.sure = 0; if (maybe(.2)) r.end = iso(on + int(0, 150));
    const step = { wk: 7, '2wk': 14, mo: 30, yr: 365 }[every];
    for (let d = on; d <= today + 25; d += step) { // entries for its dates: right, early or late, a bit off, twice, or none
      const at = every === 'mo' || every === 'yr' ? (() => { const x = new Date(d * DAY), y = x.getUTCFullYear(), m = x.getUTCMonth(); return day(iso(Date.UTC(y, m, Math.min(r.day || new Date(on * DAY).getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate())) / DAY)); })() : d, key = iso(at), own = 'r_' + r.k + '_' + key.replace(/-/g, '');
      for (let c = pick([0, 0, 1, 1, 1, 2]); c--;) { const e = add(at + pick([0, 0, 0, 1, -1, 2, -3, 5, -6, 9]), maybe(.8) ? r.cat : pick(CATS)[0], maybe(.7) ? r.a : r.a - 10, maybe(.5) ? r.note || r.n : maybe(.5) ? '' : 'lunch');
        if (maybe(.08)) (r.link = r.link || {})[key] = e.id; if (maybe(.08)) (r.same = r.same || {})[key] = e.id; if (maybe(.08)) (r.two = r.two || {})[e.id] = 1; }
      if (at <= today && maybe(.45)) add(maybe(.9) ? at : at + 1, r.cat, r.a, r.note || r.n, { id: own, source: 'app' });
      if (maybe(.06)) (r.skip = r.skip || {})[key] = 1; if (maybe(.08)) (r.one = r.one || {})[key] = -int(1, 60) * 10;
    }
    return r;
  });
  // who shares it, and which workspaces the plan names itself
  if (maybe(.7)) cfg.people['a@example.com'] = pick(['Maya', 'Maya Cruz', 'Émile', '4']); if (maybe(.2)) cfg.people['k@example.com'] = pick(['Sam', 'Kim']);
  if (maybe(.3)) cfg.spaces = [{ k: 'shared', n: 'Ours' }, { k: 'may', n: 'Maya', of: 'a@example.com' }, { k: 'kim', n: 'Kim', of: 'k@example.com' }].slice(int(0, 2)).reverse();
  if (maybe(.3)) cfg.cats.push({ n: 'Name', l: pick(['Maya send', 'Maya', 'Kim and Sam', 'Emile']), env: '', grp: 'other', ws: 'shared' });
  return { cfg, rows: [...new Map(rows.map(r => [r.id, r])).values()], today: iso(today) };
}
async function site(c) {
  const vc = new VirtualConsole(), w = new JSDOM(html, { url: 'https://koban.test/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc }).window;
  w.scrollTo = () => {}; w.matchMedia = () => ({ matches: true }); w.Element.prototype.scrollIntoView = () => {};
  w.__NOW = c.today + 'T04:00:00Z'; w.RM_MOCK = { email: 'r@example.com', config: JSON.parse(JSON.stringify(c.cfg)), entries: JSON.parse(JSON.stringify(c.rows)) }; w.eval(app);
  for (let i = 0; i < 100 && w.document.getElementById('app').hidden; i++) await wait(10); await wait(60); return w;
}
const num = t => (/−|over/.test(t) ? -1 : 1) * +t.replace(/[^\d.]/g, '');
(async () => {
  const cases = [], want = []; let over = 0, dups = 0, bills = 0, moved = 0;
  for (let i = 0; i < N; i++) {
    const c = make(S0 + i); let w = await site(c), c2; // the website logs what is due and may move the start of carrying over: open it until nothing changes
    do { c2 = { cfg: JSON.parse(JSON.stringify(w.KOBAN_TEST.cfg())), rows: JSON.parse(JSON.stringify(w.KOBAN_TEST.rows())), today: c.today }; w.close(); w = await site(c2); } while (w.KOBAN_TEST.rows().length !== c2.rows.length);
    const x = w.KOBAN_TEST.x(), X = x.RX(), txt = {}, who = x.spacesOf(c2.cfg).map(s => [s.k, s.n, s.of, x.orderOf(c2.cfg).findIndex(p => p.e === s.of)]);
    for (const ws of ['shared', 'sam', 'may']) { w.document.querySelector('#wsBar [data-ws="' + ws + '"]').click(); await wait(40); txt['ws ' + ws] = num(w.document.getElementById('left').textContent); w.document.querySelectorAll('#envs .tile').forEach(t => { txt[t.dataset.goto.slice(4)] = [t.querySelector('.l').textContent, [...t.querySelectorAll('.s .num')].map(b => b.textContent).join(', ')]; }); }
    const cards = {}, $ = i => w.document.getElementById(i), click = e => e.click(); click($('addBtn')); for (const k of ['exp', 'inc']) {
      if (k === 'inc') { click($('eAmt')); click($('tInc')); } else '100'.split('').forEach(n => click($('keys').querySelector('[data-k="' + n + '"]')));
      click($('eSave')); const pc = b => b ? Math.round(parseFloat(b.style.width)) : 0;
      cards[k] = [...$('eGrid').querySelectorAll('.cd')].map(b => [b.dataset.c, b.querySelector('.mo').textContent.trim(), b.querySelector('.mt') ? pc(b.querySelector('.mt i')) : -100, pc(b.querySelector('.mt .ad')), b.style.getPropertyValue('--c')]);
      if (k === 'exp') cards.latest = [...$('eQuick').querySelectorAll('.qb')].map(b => b.dataset.c);
    }
    const weeks = {}; for (let q = x.W0 - 56; q <= x.W0; q += 7) { weeks[x.iso(q)] = Object.fromEntries(c2.cfg.env.filter(e => e.cap > 0).map(e => [e.k, [x.fund(e, q), x.carry(e, q)]])); }
    want.push({ who, others: x.othersOf(c2.cfg), txt, cards, weeks, dup: [...X.dup.keys()].sort(), bill: [...X.bill].sort(), seed: S0 + i, old: false }); cases.push(c2);
    if (JSON.stringify(c2.cfg.roll) !== JSON.stringify(c.cfg.roll)) { moved++; want.push({ ...want.at(-1), weeks: { [x.iso(x.W0)]: weeks[x.iso(x.W0)] }, old: true }); cases.push({ ...c2, cfg: { ...c2.cfg, roll: c.cfg.roll } }); } // a phone that has not seen the new start yet
    w.close();
  }
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'koban-')), 'cases'), J = process.env.JSON_JAR || '/usr/share/java/json-android.jar'; fs.writeFileSync(f, cases.map(c => JSON.stringify(c)).join('\n') + '\n');
  const env = { ...process.env }; delete env.JAVA_TOOL_OPTIONS;
  const got = execFileSync('java', ['-Xverify:none', '-cp', [A + '/build/t/c', J, A + '/build/t/android.jar'].join(':'), 'com.hikari9.koban.Parity', f], { env, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 }).toString().trim().split('\n').map(l => JSON.parse(l));
  let ok = 0, bad = 0; const T = (c, seed, what, a, b) => { if (c) ok++; else if (++bad < 12) console.log('FAIL plan ' + seed + ' ' + what + ': website ' + JSON.stringify(a) + ', app ' + JSON.stringify(b)); }, near = (a, b, e = .006) => Math.abs(a - b) <= e;
  want.forEach((v, i) => {
    const g = got[i], c = cases[i], lo = Math.min(day(c.today) - 60, c.cfg.roll ? day(c.cfg.roll.from) : 1e9), L = a => a.filter(id => { const r = c.rows.find(r => r.id === id); return r.d >= iso(lo) && r.d <= c.today; });
    T(L(v.dup).join() === L(g.dup).join(), v.seed, 'doubles', L(v.dup), L(g.dup)); T(L(v.bill).join() === L(g.bill).join(), v.seed, 'bills', L(v.bill), L(g.bill)); dups += L(v.dup).length; bills += L(v.bill).length;
    for (const [q, es] of Object.entries(v.weeks)) for (const [k, [fund, carry]] of Object.entries(es)) { const e = g.weeks[q][k]; T(near(fund, e[0]), v.seed, k + ' has in ' + q, fund, e[0]); if (e[0] || fund) T(near(carry, e[1]), v.seed, k + ' carried into ' + q, carry, e[1]); }
    if (!v.old) { for (const k of ['exp', 'inc']) { T(v.cards[k].map(x => x[0]).join() === g[k].map(x => x[0]).join(), v.seed, k + ' cards in order', v.cards[k].map(x => x[0]), g[k].map(x => x[0])); v.cards[k].forEach((x, j) => { const y = g[k][j]; T(x[1] === y[1] && Math.abs(x[2] - y[2]) <= 1 && Math.abs(x[3] - y[3]) <= 1 && x[4] === y[4], v.seed, 'card ' + x[0], x, y); }); } T(v.cards.latest.join() === g.latest.join(), v.seed, 'latest', v.cards.latest, g.latest); }
    T(JSON.stringify(v.who) === JSON.stringify(g.who), v.seed, 'workspaces', v.who, g.who); T(v.others.join('/') === g.others.join('/'), v.seed, 'other names', v.others, g.others);
    const now = g.weeks[iso(day(c.today) - (day(c.today) + 3) % 7)];
    for (const ws of ['shared', 'sam', 'may']) T(near(v.txt['ws ' + ws], now['ws ' + ws], .51), v.seed, ws + ' left', v.txt['ws ' + ws], now['ws ' + ws]);
    for (const e of c.cfg.env) if (e.cap > 0) { const m = now[e.k], left = m[0] - m[3], t = v.txt[e.k]; T(near(num(t[0]), left, .51), v.seed, e.k + ' left', t[0], left); if (left < 0) over++; }
  });
  console.log(ok + ' numbers match' + (bad ? ', ' + bad + ' DO NOT' : '') + ' (' + N + ' plans, ' + over + ' envelopes over, ' + dups + ' doubles, ' + bills + ' bills, ' + moved + ' with a later start)'); process.exit(bad ? 1 : 0);
})();
