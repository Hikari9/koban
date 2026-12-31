// Who shares the plan, and the workspaces that follow from it, on made-up people: npm i jsdom@26 && node test/people.test.js
const { JSDOM, VirtualConsole } = require('jsdom'), fs = require('fs'), R = __dirname + '/../public/';
const html = fs.readFileSync(R + 'index.html', 'utf8').replace(/<script[^>]*src[^>]*><\/script>/g, '').replace(/<link[^>]*>/g, ''), css = fs.readFileSync(R + 'app.css', 'utf8'), app = fs.readFileSync(R + 'icons.js', 'utf8') + fs.readFileSync(R + 'app.js', 'utf8');
let ok = 0, bad = 0; const errs = [], T = (n, c, x) => { c ? ok++ : (bad++, console.log('FAIL', n, x === undefined ? '' : x)); }, zz = ms => new Promise(r => setTimeout(r, ms));
const SAM = 'sam@example.com', MAYA = 'maya@example.com', KIM = 'kim@example.com';
const plan = o => ({ income: 1000, people: { [SAM]: 'Sam' }, env: [{ k: 'groc', n: 'Groceries', cat: 'Groc', w: 'Cash', ws: 'shared', cap: 1000 }], cats: [{ n: 'Groc', l: 'Groceries', env: 'groc', grp: 'food', ws: 'shared' }, { n: 'Pay', l: 'Pay', env: '', grp: 'other', ws: 'shared' }], inc: ['Pay'], other: [], plan: [], auto: [], funds: [], ...o });
// a plan from before it held a list of workspaces: only the keys, one of them short for a name
const old = () => plan({ people: { [MAYA]: 'Maya', [SAM]: 'Sam' }, env: [{ k: 'groc', n: 'Groceries', cat: 'Groc', w: 'Cash', ws: 'shared', cap: 1000 }, { k: 'n', n: 'Needs', cat: 'Need', w: 'Cash', ws: 'sam', cap: 500 }, { k: 'm', n: 'Hers', cat: 'Hers', w: 'Cash', ws: 'may', cap: 300 }],
  cats: [{ n: 'Groc', l: 'Groceries', env: 'groc', grp: 'food', ws: 'shared' }, { n: 'Need', l: 'Needs', env: 'n', grp: 'food', ws: 'sam' }, { n: 'Hers', l: 'Hers', env: 'm', grp: 'life', ws: 'may' }, { n: 'Send', l: 'Maya send', env: '', grp: 'wife', ws: 'may' }, { n: 'Maya', l: 'Maya', env: '', grp: 'other', ws: 'shared' }, { n: 'Pay', l: 'Pay', env: '', grp: 'other', ws: 'shared' }], auto: [['Rent', 10, 'mo'], ['Gym', 5, 'mo', 'may']] });
const ent = (id, cat, amount, by) => ({ id, d: '2027-01-05', cat, amount, note: id, account: 'Cash', cur: 'PHP', orig: amount, by_email: by || '', source: 'app', created_at: '2027-01-05T01:00:00Z' });
async function open(email, config, entries = [ent('eggs', 'Groc', -100, SAM)], ws) {
  const vc = new VirtualConsole(); vc.on('jsdomError', x => { if (!/Not implemented/.test(x.message)) errs.push(x.stack || x.message); }); vc.on('error', (...a) => errs.push(a.join(' ')));
  const w = new JSDOM(html.replace('</head>', '<style>' + css + '</style></head>'), { url: 'https://koban.test/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc }).window, d = w.document;
  w.scrollTo = () => {}; w.matchMedia = q => ({ matches: /reduced/.test(q) }); w.Element.prototype.scrollIntoView = () => {}; if (ws) w.localStorage.setItem('rm_ws', ws);
  w.__NOW = '2027-01-06T04:00:00Z'; w.RM_MOCK = { email, config, entries }; w.eval(app);
  const $ = i => d.getElementById(i), q = s => d.querySelector(s), qa = s => [...d.querySelectorAll(s)]; for (let i = 0; i < 100 && $('app').hidden && $('setup').hidden; i++) await zz(20); await zz(120);
  const tap = async (x, ms = 40) => { if (!x) throw Error('nothing there ' + new Error().stack.split('\n')[2]); x.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })); await zz(ms); };
  return { w, $, q, qa, tap, txt: i => $(i).textContent, api: () => w.KOBAN_TEST, bar: () => $('wsBar').hidden ? 'none' : qa('#wsBar button').map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join(),
    faces: () => qa('#meBtn .av').map(a => a.textContent + ' ' + a.className.replace('av ', '')).join(),
    name: async n => { $('nameIn').value = n; $('nameForm').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); await zz(200); } };
}
const tests = {
  async 'two people, from the keys in use'() {
    const P = await open(SAM, old()); T('bar', P.bar() === 'Shared*,Sam,Maya', P.bar()); T('hello', P.txt('hello') === 'Hi, Sam!'); T('faces: second left and pink, first right and blue', P.faces() === 'M p1,S p0 me', P.faces()); T('label', P.txt('wkLbl') === 'Shared safe to spend', P.txt('wkLbl'));
    T('who logged it', P.q('#wkTx .by').className === 'by p0' && P.q('#wkTx .by').textContent === 'S'); await P.tap(P.q('[data-ws=may]')); T('her envelopes', P.txt('wkLbl') === 'Maya\'s safe to spend' && /Hers/.test(P.txt('envs')) && !/Groceries/.test(P.txt('envs')), P.txt('wkLbl'));
    await P.tap(P.q('nav [data-go=plan]')); T('plan says whose', /^Safe to spend for Maya,/.test(P.txt('jHero')), P.txt('jHero')); await P.tap(P.q('[data-pv=plan]')); T('her auto-sent line', /Gym/.test(P.txt('auto')) && !/Rent/.test(P.txt('auto'))); await P.tap(P.q('[data-goto=cats]')); T('categories by workspace', P.qa('#dBody h2').map(h => h.textContent).join() === 'Shared,Sam,Maya'); T('no bar on a detail', P.$('wsBar').hidden);
    await P.tap(P.q('[data-edit=cat-new]')); const S = P.q('#edForm [name=ws]'); T('picks a workspace', [...S.options].map(o => o.value + '=' + o.text).join() === 'shared=Shared,sam=Sam,may=Maya' && S.value === 'may', S.value); T('group named after her', [...P.q('#edForm [name=grp]').options].some(o => o.text === 'Maya send'));
    const x = P.api().x(); T('others', x.othersOf(old()).join() === 'maya'); T('plan untouched', JSON.stringify(P.api().cfg()) === JSON.stringify(old()));
  },
  async 'the workspace of last time'() { let P = await open(MAYA, old(), undefined, 'may'); T('kept', P.bar() === 'Shared,Sam,Maya*', P.bar()); P = await open(MAYA, old(), undefined, 'gone'); T('gone, so Shared', P.bar() === 'Shared*,Sam,Maya', P.bar()); },
  // January, everyone together: in 5,000 + 700, out 100 + 40 + 300 sent to Maya
  async 'Trends is everyone together'() {
    const e = (id, cat, amount, d) => ({ ...ent(id, cat, amount, SAM), ...(d ? { d } : {}) }), c = old(); c.cats.push({ n: 'SamPay', l: 'Sam pay', env: '', grp: 'other', ws: 'sam' }, { n: 'Class', l: 'Class', env: '', grp: 'life', ws: 'may' }); c.inc.push('SamPay');
    const L = [e('pay', 'Pay', 5000), e('his', 'SamPay', 700), e('eggs', 'Groc', -100), e('need', 'Need', -40), e('send', 'Send', -300), e('dec', 'Send', -200, '2026-12-10'), e('dec2', 'Need', -30, '2026-12-11'), e('trip', 'Need', -9, '2026-12-12')]; L[7].cur = 'JPY';
    const row = P => P.qa('#where .hb').map(b => b.textContent).join('|'), jan = P => P.q('#cols [aria-pressed=true]').getAttribute('aria-label'), trends = async P => P.tap(P.q('nav [data-go=trends]'));
    let P = await open(SAM, c, L, 'may'); T('hers before', P.bar() === 'Shared,Sam,Maya*'); await trends(P); T('no switcher', P.bar() === 'none', P.bar());
    T('all in and out, a send once', jan(P) === 'January 2027, ₱5,700 in, ₱440 out', jan(P)); T('heading', P.txt('trHead') === 'January is ₱5,260 ahead so far', P.txt('trHead')); T('total', P.txt('decTot') === '₱440 out', P.txt('decTot')); T('where', row(P) === 'Maya send₱300|Food₱140', row(P));
    T('december', P.qa('#cols button')[10].getAttribute('aria-label') === 'December 2026, ₱0 in, ₱230 out', P.qa('#cols button')[10].getAttribute('aria-label')); T('everyone\'s envelopes', P.qa('#vs .hb').map(b => b.dataset.goto).join() === 'env/groc,env/n,env/m', P.qa('#vs .hb').length);
    await P.tap(P.q('[data-goto="grp/food"]')); T('a group is everyone\'s', P.qa('#dBody .row').map(r => r.dataset.t).sort().join() === 'eggs,need' && /₱140/.test(P.q('#dBody .big').textContent) && P.bar() === 'none'); P.w.history.back(); await zz(80);
    await P.tap(P.q('#where [data-goto=month]')); T('all of january', P.qa('#dBody .row').length === 5 && /^₱440 out₱5,700 in · 5 entries$/.test(P.q('#dBody .card').textContent), P.q('#dBody .card').textContent); P.w.history.back(); await zz(80); T('back, still none', P.bar() === 'none');
    await P.tap(P.q('nav [data-go=history]')); T('the others keep theirs', P.bar() === 'Shared,Sam,Maya*' && P.w.localStorage.getItem('rm_ws') === 'may' && P.qa('#act .row').map(r => r.dataset.t).join() === 'send', P.bar());
    // she logs from what was sent, and a class that nobody sent money for
    P = await open(SAM, c, [...L, e('nails', 'Hers', -60), e('class', 'Class', -25)]); await trends(P); T('what she logs is not counted again', jan(P) === 'January 2027, ₱5,700 in, ₱465 out', jan(P)); T('it moves to where it went', row(P) === 'Maya send₱240|Food₱140|Lifestyle₱85', row(P)); T('and adds up', P.txt('decTot') === '₱465 out', P.txt('decTot'));
    await P.tap(P.q('[data-goto="grp/wife"]')); T('the send says so', P.q('#dBody .card').textContent === '₱240out in January 2027₱60 more was sent and is in what was logged from it', P.q('#dBody .card').textContent); P.w.history.back(); await zz(80); await P.tap(P.q('#where [data-goto=month]')); T('so does the month', /^₱465 out₱5,700 in · 7 entries₱60 more/.test(P.q('#dBody .card').textContent), P.q('#dBody .card').textContent);
    P = await open(SAM, c, [...L, e('nails', 'Hers', -900)]); await trends(P); T('more than was sent', row(P) === 'Lifestyle₱900|Food₱140' && P.txt('decTot') === '₱1,040 out', row(P));
    P = await open(SAM, plan()); await trends(P); T('one person: as before', P.bar() === 'none' && P.txt('decTot') === '₱100 out', P.txt('decTot'));
  },
  async 'one person'() {
    const P = await open(SAM, plan()); T('no bar', P.bar() === 'none', P.bar()); T('label', P.txt('wkLbl') === 'Safe to spend', P.txt('wkLbl')); T('one face', P.faces() === 'S p0 me', P.faces());
    await P.tap(P.q('nav [data-go=plan]')); await P.tap(P.q('[data-pv=plan]')); T('still no bar', P.bar() === 'none'); T('no word of workspaces', !/workspace/i.test(P.txt('planCats'))); await P.tap(P.q('[data-goto=cats]')); T('one plain list', !P.q('#dBody h2')); await P.tap(P.q('[data-edit=cat-new]')); T('nothing to pick', P.q('#edForm [name=ws]').type === 'hidden' && P.q('#edForm [name=ws]').value === 'shared');
    P.q('#edForm [name=l]').value = 'Books'; P.q('#edForm').dispatchEvent(new P.w.Event('submit', { cancelable: true })); await zz(80); T('saved to the one there is', P.api().cfg().cats.at(-1).ws === 'shared');
    await P.tap(P.q('nav [data-go=week]')); await P.tap(P.q('[data-t=eggs]')); await P.tap(P.$('eDel')); T('delete says where', /every phone/.test(P.txt('askWhy')), P.txt('askWhy'));
  },
  async 'a second person signs in'() {
    const cfg = plan(), P = await open(MAYA, cfg); T('asks for a name first', !P.$('setup').hidden && P.$('app').hidden && P.$('setFile').hidden && P.$('nav').hidden); await P.name('   '); T('needs one', !P.$('setup').hidden);
    await P.name(' Maya '); const c = P.api().cfg(); T('in', P.$('setup').hidden && !P.$('app').hidden && P.txt('hello') === 'Hi, Maya!', P.txt('hello')); T('everyone has a workspace', P.bar() === 'Shared*,Sam,Maya', P.bar()); T('people', JSON.stringify(c.people) === JSON.stringify({ [SAM]: 'Sam', [MAYA]: 'Maya' }));
    T('spaces', JSON.stringify(c.spaces) === JSON.stringify([{ k: 'shared', n: 'Shared', of: '' }, { k: 'sam', n: 'Sam', of: SAM }, { k: 'maya', n: 'Maya', of: MAYA }]), JSON.stringify(c.spaces)); const { people, spaces, ops, ...rest } = c, { people: _, ...was } = cfg; T('nothing else moved', JSON.stringify(rest) === JSON.stringify(was)); T('entries as they were', P.api().rows().length === 1 && P.txt('left') === '₱900', P.txt('left'));
    const Q = await open(MAYA, JSON.parse(JSON.stringify(c))); T('asked once', Q.$('setup').hidden && Q.bar() === 'Shared*,Sam,Maya');
  },
  async 'a third, on a plan from before'() {
    const P = await open(KIM, old()); await P.name('Kim'); T('the first three as they were', P.bar() === 'Shared*,Sam,Maya,Kim' && P.api().cfg().spaces.map(s => s.k).join() === 'shared,sam,may,kim', P.bar()); T('faces', P.faces() === 'K p2 me,M p1,S p0', P.faces());
    const j = P.api().x().applyPlan, c = plan(); j(c, { do: 'join', e: MAYA, n: 'Sam' }); j(c, { do: 'join', e: MAYA, n: 'Again' }); j(c, { do: 'join', e: KIM, n: 'Shared' }); j(c, { do: 'join', e: 'x@example.com', n: '李' }); T('keys never clash', c.spaces.map(s => s.k + '=' + s.n).join() === 'shared=Shared,sam=Sam,sam2=Sam,shared2=Shared,person=李', c.spaces.map(s => s.k + '=' + s.n).join());
  },
  async 'the very first person'() {
    const P = await open(SAM, null, []); T('welcome', !P.$('setup').hidden && !P.$('setFile').hidden && /four envelopes/.test(P.txt('setL'))); await P.name('Sam'); T('in', !P.$('app').hidden && P.txt('hello') === 'Hi, Sam!' && P.bar() === 'none', P.txt('hello')); T('four envelopes', P.qa('#envs .tile').length === 4 && P.txt('left') === '₱4,000', P.txt('left'));
    await P.tap(P.$('addBtn')); for (const k of '250') await P.tap(P.q('#keys [data-k="' + k + '"]'), 2); await P.tap(P.$('eSave')); await P.tap(P.q('#eGrid [data-c="Groceries"]'), 120); T('first entry', P.api().rows().length === 1 && P.api().rows()[0].amount === -250 && P.txt('left') === '₱3,750', P.txt('left')); await P.tap(P.$('eOut'), 100);
    for (const t of ['history', 'plan', 'trends', 'week']) await P.tap(P.q('nav [data-go=' + t + ']')); await P.tap(P.q('nav [data-go=plan]')); for (const v of ['bills', 'plan', 'env']) await P.tap(P.q('[data-pv=' + v + ']')); T('every screen opens', P.qa('#jars .jar').length === 4);
  },
  async 'a name is only ever text'() {
    const c = plan({ people: { [SAM]: '<i id=x1>Sam</i>', [MAYA]: 'M"a\'y' } }), P = await open(SAM, c); await P.tap(P.qa('#wsBar button')[2]); await P.tap(P.q('nav [data-go=plan]')); await P.tap(P.q('[data-pv=plan]')); await P.tap(P.q('[data-goto=cats]')); await P.tap(P.q('[data-edit=cat-new]')); await P.tap(P.$('edCancel')); await P.tap(P.q('nav [data-go=trends]')); T('no markup from a name', !P.q('#x1'), P.q('#x1') && P.q('#x1').parentElement.outerHTML);
  }
};
(async () => {
  for (const [name, f] of Object.entries(tests).filter(([x]) => !process.argv[2] || x.includes(process.argv[2]))) try { await f(); } catch (x) { bad++; console.log('FAIL', name, x.message, (x.stack || '').split('\n').slice(1, 4).join(' ')); }
  T('no errors', !errs.length, errs.slice(0, 3).join('\n')); console.log(ok, 'ok', bad, 'bad'); process.exit(bad ? 1 : 0);
})();
