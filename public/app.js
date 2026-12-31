(() => {
'use strict';
if (window.KOBAN_TO_APP) return; // to-app.js is handing this sign-in to the Android app
/* Inside the Android app the settings must come from the app itself. If they ever came from the offline files instead,
   turn those off on this phone and start over: better no offline than no Koban. */
if (window.KobanApp && window.supabase && !window.__koban && !window.RM_MOCK) {
  let was = 1; try { was = localStorage.getItem('rm_nosw'); localStorage.setItem('rm_nosw', '1'); } catch (e) {}
  if (!was && navigator.serviceWorker) { navigator.serviceWorker.getRegistrations().then(a => Promise.all(a.map(x => x.unregister()))).then(() => caches.keys()).then(a => Promise.all(a.map(x => caches.delete(x)))).then(() => location.reload()); return; }
}
const $ = id => document.getElementById(id);
const EP = Date.UTC(2018, 0, 1), DAY = 864e5;
const di = s => Math.round((Date.parse(s + 'T00:00:00Z') - EP) / DAY);
const iso = i => new Date(EP + i * DAY).toISOString().slice(0, 10);
const dd = i => new Date(EP + i * DAY);
const fmt = (i, o) => dd(i).toLocaleDateString('en-US', Object.assign({ timeZone: 'UTC' }, o));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = (n, d) => '₱' + Math.abs(n).toLocaleString('en-PH', { minimumFractionDigits: d ? 2 : 0, maximumFractionDigits: d ? 2 : 0 });
const nowD = () => window.__NOW ? new Date(window.__NOW) : new Date();
function manilaDay(t) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(t);
  const g = k => p.find(x => x.type === k).value;
  return di(`${g('year')}-${g('month')}-${g('day')}`);
}
const GC = { home: '#c9e4ff', food: '#ffc433', car: '#9fb0ff', life: '#ffc9dd', give: '#ffe9a8', save: '#19c58b', wife: '#ff9fbf', subs: '#d9d2e6', travel: '#8fdcff', big: '#ff8a70', other: '#ece6d6' };
const GN = { home: 'Home & bills', food: 'Food', car: 'Car & commute', life: 'Lifestyle', give: 'Giving', save: 'Savings & insurance', wife: 'Partner send', subs: 'Phone & subscriptions', travel: 'Travel', big: 'Wedding', other: 'Other' };
const PC = { give: '#ffc433', needs: '#15121f', wants: '#ff9fbf', save: '#19c58b', debt: '#b9b2c4' };

/* ---------------- Koban's server ----------------
   Every call either gives an answer or throws with why: 'net' (no answer, try again later), 'auth' (the sign-in is over)
   or 'no' (the server refused it). An entry has two times: edited_at is when a person changed it, on any phone, signal or
   not; updated_at is when the server got it. */
const api = window.RM_MOCK ? mockApi(window.RM_MOCK) : supaApi(window.RM_CONFIG || {});
const fail = (why, m) => Object.assign(new Error(m || why), { why });
function mockApi(M) {
  let cfg = JSON.parse(JSON.stringify(M.config)), rows = M.entries.slice(), v = 1;
  const up = () => { if (M.fail) throw fail('net'); }, copy = r => r && Object.assign({}, r);
  return {
    mock: true,
    async reach() { return !M.fail; }, async ready() { return true; },
    async session() { return M.email && !window.RM_MOCK_NOSESSION ? { email: M.email } : null; },
    async loadPlan() { up(); return cfg && { data: JSON.parse(JSON.stringify(cfg)), v }; },
    async savePlan(c, seen) { up(); if (cfg ? seen !== v : seen !== undefined) return null; cfg = JSON.parse(JSON.stringify(c)); return ++v; },
    async all(onPage) { up(); onPage && onPage(rows.length); return rows.map(copy); }, async since() { return null; }, async count() { return rows.length; },
    async get(id) { up(); return copy(rows.find(x => x.id === id)) || null; },
    async add(r) { up(); r = Object.assign({ by_email: M.email, created_at: new Date().toISOString() }, r); rows.push(r); return copy(r); },
    async upd(id, ch) { up(); const r = rows.find(x => x.id === id); return r ? copy(Object.assign(r, ch)) : null; },
    async del(id) { up(); rows = rows.filter(r => r.id !== id); return true; },
    rows: () => rows, cfg: () => cfg, x: () => ({ spacesOf, orderOf, othersOf, applyPlan, RX, dates, amtOn, fund, carry, needs, logDue, rid, di, iso, T, W0, E }),
    subscribe() {}, async google() {}, async magic() { return { ok: true }; }, async signOut() { location.reload(); }, onAuth() {}
  };
}
function supaApi(C) {
  const sb = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });
  const T0 = 'id,d,cat,amount,note,account,cur,orig,by_email,source,created_at', N = 1000, E_ = () => sb.from('rm_entries');
  let timed = true; const cols = () => timed ? T0 + ',edited_at,updated_at' : T0; // db/002_offline.sql adds the two times
  const lim = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(fail('net', 'no answer')), ms); })]).finally(() => clearTimeout(t)); };
  async function run(q) {
    const c = new AbortController(); let r;
    try { r = await lim(q.abortSignal(c.signal), 25000); } catch (e) { c.abort(); throw e.why ? e : fail('net', e.message); }
    const e = r.error, s = r.status; if (!e) return r;
    throw Object.assign(fail(!s || s >= 500 || s === 408 || s === 429 ? 'net' : s === 401 || e.code === '42501' || /^PGRST30/.test(e.code || '') ? 'auth' : 'no', e.message), { code: e.code });
  }
  const one = r => [].concat(r.data || [])[0] || null;
  return {
    async reach() {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
      try { return (await fetch(C.url + '/rest/v1/', { cache: 'no-store', signal: c.signal })).status < 500; } catch (e) { return false; } finally { clearTimeout(t); }
    },
    // null when there is no sign-in any more. A sign-in that could not be renewed for lack of signal is not over.
    async session() {
      let a; try { a = await lim(sb.auth.getSession(), 40000); } catch (e) { throw fail('net', e.message); } // inside the app: no signal
      const { data, error } = a;
      if (data.session) { const u = data.session.user, g = u.user_metadata || {}; return { email: (u.email || '').toLowerCase(), name: String(g.given_name || g.full_name || g.name || '').trim().split(/\s+/)[0] }; }
      if (error && (/Retryable/.test(error.name || '') || !error.status || error.status >= 500)) throw fail('net', error.message);
      return null;
    },
    // Is this account allowed in? Also notices whether the server keeps the two times yet.
    async ready() {
      const ok = (await run(sb.rpc('rm_ok'))).data === true;
      if (ok) try { timed = true; await run(E_().select(cols()).limit(1)); } catch (e) { if (e.code !== '42703') throw e; timed = false; }
      return ok;
    },
    async loadPlan() { const { data } = await run(sb.from('rm_config').select('data,updated_at').eq('id', 'main').maybeSingle()); return data ? { data: data.data, v: data.updated_at } : null; },
    // null when another phone saved the plan since version v
    async savePlan(c, v) {
      const now = new Date().toISOString(), row = { data: c, updated_at: now, updated_by: me };
      if (v === undefined) { await run(sb.from('rm_config').insert({ id: 'main', ...row })); return now; } // the first plan: never over one that is there
      const { data } = await run(sb.from('rm_config').update(row).eq('id', 'main').eq('updated_at', v).select('updated_at')); return data[0] ? data[0].updated_at : null;
    },
    async all(onPage) {
      const out = [];
      for (;;) { // page by id: entries added or removed meanwhile cannot shift a page
        let q = E_().select(cols()).order('id').limit(N); if (out.length) q = q.gt('id', out[out.length - 1].id);
        const { data } = await run(q); out.push(...data); onPage && onPage(out.length);
        if (data.length < N) return out;
      }
    },
    async since(t) { if (!timed) return null; const { data } = await run(E_().select(cols()).gt('updated_at', t).limit(N)); return data.length < N ? data : null; },
    async count() { return (await run(E_().select('id', { count: 'exact', head: true }))).count; },
    async get(id) { return one(await run(E_().select(cols()).eq('id', id).limit(1))); },
    // Safe to repeat: the id is made on the phone. If it is there already, the first try did arrive and only its answer got lost.
    async add(r) {
      const { edited_at, updated_at, ...row } = r;
      try { return one(await run(E_().insert(row).select(cols()))); } catch (e) { if (e.code !== '23505') throw e; return this.get(r.id); }
    },
    // Both only touch the entry as it was when `cur` was read. null or false: it changed in between, so look again.
    async upd(id, ch, cur, at) {
      let q = E_().update(timed && at > Date.parse(cur.edited_at) ? { ...ch, edited_at: new Date(at).toISOString() } : ch).eq('id', id); if (timed) q = q.eq('updated_at', cur.updated_at);
      return one(await run(q.select(cols())));
    },
    async del(id, cur) { let q = E_().delete().eq('id', id); if (timed) q = q.eq('updated_at', cur.updated_at); return (await run(q.select('id'))).data.length > 0; },
    // onBack: live updates came back after a gap, so something may have been missed
    subscribe(onEntry, onPlan, onBack) {
      let n = 0;
      sb.channel('rm').on('postgres_changes', { event: '*', schema: 'public', table: 'rm_entries' }, p => onEntry(p.eventType, p.new, p.old))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rm_config' }, p => p.new && p.new.data && (!p.new.id || p.new.id === 'main') && onPlan({ data: p.new.data, v: p.new.updated_at })).subscribe(s => { if (s === 'SUBSCRIBED' && n++) onBack(); });
    },
    async google() { const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/?web=1' } }); if (error) throw error; },
    async magic(email) {
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + '/?web=1' } });
      return error ? { ok: false, error } : { ok: true };
    },
    async signOut() { // this phone only. With no signal supabase-js keeps the sign-in, so it is dropped here.
      const { error } = await sb.auth.signOut({ scope: 'local' }) || {};
      if (error) try { Object.keys(localStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => localStorage.removeItem(k)); } catch (e) {}
      location.replace('/');
    },
    async importAll(pack, onP) {
      const rows = pack.entries, N = 500;
      for (let i = 0; i < rows.length; i += N) {
        const { error } = await sb.from('rm_entries').upsert(rows.slice(i, i + N), { onConflict: 'id' });
        if (error) throw error; onP && onP(Math.min(rows.length, i + N), rows.length);
      }
      await this.savePlan(pack.config);
    },
    onAuth(cb) { sb.auth.onAuthStateChange((ev) => cb(ev)); }
  };
}

/* ---------------- state ---------------- */
let me = '', cfg = null, CAT = {}, ENV = [], E = [], T = 0, W0 = 0;
/* Who shares this Koban comes from the plan, never from the code: people is { email: name }, spaces is the list of workspaces
   as { k: the key its envelopes and categories carry in ws, n: name, of: whose it is }. A plan from before spaces existed
   has only the keys, so its workspaces are worked out: Shared, then each key in use, named after the person whose name starts
   with it. One person alone has just the first one, and nothing to switch. People.java does the same, so change both. */
const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const peopleOf = c => Object.entries(c.people || {}).map(([e, n]) => ({ e, n: String(n || '').trim() })).filter(p => p.n).sort((a, b) => a.e < b.e ? -1 : 1);
function spaceKey(n, L) { const s = slug(n) || 'person'; let k = s, i = 2; while (k === 'shared' || L.some(x => x.k === k)) k = s + i++; return k; }
function spacesOf(c) {
  const L = [{ k: 'shared', n: 'Shared', of: '' }], P = peopleOf(c), has = k => L.some(s => s.k === k), free = p => !L.some(s => s.of === p.e);
  (c.spaces || []).forEach(s => { if (!s || !s.k) return; if (s.k === 'shared') L[0].n = s.n || 'Shared'; else if (!has(s.k)) L.push({ k: s.k, n: s.n || s.k, of: s.of || '' }); });
  (c.env || []).concat(c.cats || []).map(x => x.ws).concat((c.auto || []).map(a => a[3])).forEach(k => {
    if (!k || has(k)) return; const p = slug(k) && P.find(q => free(q) && slug(q.n).startsWith(slug(k)));
    L.push({ k, n: p ? p.n : k[0].toUpperCase() + k.slice(1), of: p ? p.e : '' });
  });
  if (P.length > 1) P.forEach(p => { if (free(p)) L.push({ k: spaceKey(p.n, L), n: p.n, of: p.e }); });
  return L;
}
// Everyone in the order of their workspaces. The first is blue, the second pink, on the phone widgets too.
const orderOf = c => { const L = spacesOf(c), at = p => { const i = L.findIndex(s => s.of === p.e); return i < 0 ? L.length : i; }; return peopleOf(c).sort((a, b) => at(a) - at(b)); };
// The other people's names as plain words: a category called after one of them gets the heart and the pink
const othersOf = c => orderOf(c).slice(1).map(p => p.n.toLowerCase().replace(/[^a-z]+/g, ' ').trim()).filter(Boolean);
let WSN = { shared: 'Shared' }, SP = [], PPL = [], OTH = [];
let WS = 'shared'; try { WS = localStorage.getItem('rm_ws') || 'shared'; } catch (e) {}
const many = () => SP.length > 1, inWsN = k => many() ? ' · ' + esc(WSN[k]) : '', phones = () => PPL.length === 2 ? 'both phones' : 'every phone';
const isIn = () => PPL.some(p => p.e.toLowerCase() === me);
const wsOf = x => (x && x.ws) || 'shared';
const inWs = t => wsOf(catOf(t.cat)) === WS;
const envW = () => ENV.map((e, i) => [e, i]).filter(([e]) => wsOf(e) === WS);
function setWs(w) { WS = w; try { localStorage.setItem('rm_ws', w); } catch (e) {} document.querySelectorAll('#wsBar [data-ws]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ws === w)); soon(); }
const byId = new Map();
function setCfg(c) {
  rv++;
  cfg = c; ENV = cfg.env || []; CAT = {};
  (cfg.cats || []).forEach(x => CAT[x.n] = x);
  SP = spacesOf(cfg); PPL = orderOf(cfg); OTH = othersOf(cfg); WSN = Object.fromEntries(SP.map(s => [s.k, s.n])); if (!WSN[WS]) WS = 'shared';
  const w = (cfg.cats || []).find(x => x.grp === 'wife'); GN.wife = ((w && wsOf(w) !== 'shared' && WSN[wsOf(w)]) || (PPL[1] || {}).n || 'Partner') + ' send';
  wsBar(); if (me) hello();
}
let wsSig = '';
function wsBar() {
  const el = $('wsBar'), h = SP.map(s => '<button data-ws="' + esc(s.k) + '" aria-pressed="' + (s.k === WS) + '">' + esc(s.n) + '</button>').join('');
  el.hidden = !many() || ['trends', 'detail'].some(v => !document.querySelector('[data-v=' + v + ']').hidden); if (h === wsSig) return; wsSig = h; el.innerHTML = h;
  el.querySelectorAll('[data-ws]').forEach(b => b.onclick = () => setWs(b.dataset.ws));
}
const catOf = n => CAT[n] || { n, l: n, env: '', grp: 'other' };
// A category's icon as 24 x 24 path data, from its stored name. The rules are in icons.js. A page opened just as a new
// version installs can lack that file until it reloads, so the square is empty then and the rows still show.
const iconOf = n => { const K = window.KobanIcons, c = catOf(n); return K ? K.path(K.pick(c.l, c.n, c.grp, (cfg.inc || []).includes(n), OTH)) : ''; };
const envOf = t => /^r_/.test(t.id) || cfg.rep ? (cfg.rep && RX().bill.has(t.id) ? '' : catOf(t.cat).env) : catOf(t.cat).env; // monthly bills stay out of the weekly envelopes
function toE(r) { return { id: r.id, d: di(r.d), cat: r.cat, a: +r.amount, note: r.note || '', acct: r.account || '', cur: r.cur || 'PHP', orig: r.orig == null ? +r.amount : +r.orig, by: (r.by_email || '').toLowerCase(), src: r.source, at: r.created_at || '' }; }
function putE(r) { rv++; const t = toE(r); if (byId.has(t.id)) E[E.indexOf(byId.get(t.id))] = t; else E.push(t); byId.set(t.id, t); }
function dropE(id) { const t = byId.get(id); if (!t) return; rv++; byId.delete(id); E.splice(E.indexOf(t), 1); }
const rowOf = t => ({ id: t.id, d: iso(t.d), cat: t.cat, amount: t.a, note: t.note, account: t.acct, cur: t.cur, orig: t.orig, by_email: t.by, source: t.src, ...(t.at ? { created_at: t.at } : {}) });
const who = e => (cfg.people || {})[e] || (e ? e.split('@')[0] : '');
const ini = e => (who(e) || '?')[0].toUpperCase();
const tint = e => 'p' + (PPL.findIndex(p => p.e === e) % 4); // p-1, for someone not in the plan, has no colour
const php = t => t.cur === 'PHP';

/* ---------------- the copy on this phone ----------------
   base and plan are what the server last said. ops are changes made here that it has not taken yet, in order. The screen
   always shows base with ops on top, so it reads the same with or without signal. All of it is kept in the browser's own
   database (IndexedDB): a change is written there before anything is sent, and leaves only once the server has it.
   There, 'all' holds every entry as of the last full fetch, in one piece because ten thousand small writes take a phone
   many seconds, and rows holds what changed since: { id, r }, with r null for one that was deleted.

   To change something, call enq() with one of:
     { op: 'add', id, row }        a new entry. The same id twice is one entry.
     { op: 'upd', id, ch, base }   some fields of an entry; base is the entry as it was when its sheet opened
     { op: 'del', id, base }
     { op: 'plan', m, what }       a change to the plan, as data for applyPlan(), so it can be made again on a newer plan  */
const base = new Map(), wid = new Map(); // wid: the Android widget's own unsent entries, only to show
let plan = null, ops = [], notes = [], fullAt = 0, syncAt = 0, net = 'new'; // net: new, on, off, end (signed out)
const APP = window.KobanApp || {};
const io = new WeakMap(); // per change: saved (written on this phone) and done (the server took it, or never will)

const box = (() => {
  let db = null, shut = false; const S3 = ['rows', 'ops', 'kv'];
  const open = () => db || (db = new Promise((ok, no) => {
    if (!window.indexedDB || (api.mock && !window.RM_MOCK.keep)) throw new Error('no storage here');
    const q = indexedDB.open('koban', 1);
    q.onupgradeneeded = () => { const d = q.result; d.createObjectStore('rows', { keyPath: 'id' }); d.createObjectStore('ops', { keyPath: 'n', autoIncrement: true }); d.createObjectStore('kv'); };
    q.onsuccess = () => { q.result.onclose = q.result.onversionchange = () => { q.result.close(); db = null; }; ok(q.result); };
    q.onerror = () => no(q.error);
  }).catch(e => { db = null; throw e; }));
  const tx = (mode, fn, sure) => open().then(d => new Promise((ok, no) => {
    if (shut) return no(new Error('signed out'));
    const t = d.transaction(S3, mode, sure ? { durability: 'strict' } : {}), out = fn(...S3.map(x => t.objectStore(x)));
    t.oncomplete = () => ok(out); t.onabort = t.onerror = () => no(t.error || new Error('not kept'));
  }));
  return {
    works: true, // false once something could not be kept
    async write(fn, sure) { try { await tx('readwrite', fn, sure); this.works = true; return true; } catch (e) { if (!shut) this.works = false; return false; } }, // everything fn does, or nothing
    async read() {
      try { const o = await tx('readonly', (r, q, k) => ({ rows: r.getAll(), ops: q.getAll(), kv: k.getAll(), keys: k.getAllKeys() })); return { changed: o.rows.result, ops: o.ops.result, ...Object.fromEntries(o.keys.result.map((k, i) => [k, o.kv.result[i]])) }; }
      catch (e) { this.works = false; return null; }
    },
    async ops() { try { return (await tx('readonly', (r, q) => q.getAll())).result; } catch (e) { return null; } },
    async wipe() { await this.write((...s) => s.forEach(x => x.clear()), true); shut = true; }
  };
})();
const kv = o => box.write((r, q, k) => Object.entries(o).forEach(([a, b]) => k.put(b, a)));

/* what the screen shows */
let unsent = new Set();
function rowNow(id) {
  let r = base.get(id) || wid.get(id) || null;
  for (const o of ops) if (o.id === id && o.op !== 'plan') r = o.op === 'add' ? r || o.row : o.op === 'del' ? null : r && { ...r, ...o.ch };
  return r;
}
function see(id) { const r = rowNow(id); if (r) putE(r); else dropE(id); }
function seePlan() { let c = plan && JSON.parse(JSON.stringify(plan.data)); for (const o of ops) if (o.op === 'plan') { const n = JSON.parse(JSON.stringify(c)); try { applyPlan(n, o.m); c = n; } catch (e) {} } if (c) setCfg(c); }
function seeAll() {
  rv++; E = []; byId.clear(); [...base.values()].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.id < b.id ? -1 : 1).forEach(r => { const t = toE(r); E.push(t); byId.set(t.id, t); });
  wid.forEach((_, id) => see(id)); ops.forEach(o => o.op !== 'plan' && see(o.id)); seePlan();
}
function mark() { // after any change to ops or wid
  unsent = new Set(ops.map(o => o.id)); wid.forEach((_, id) => unsent.add(id));
  if (APP.unsent) APP.unsent(ops.length); // the app asks before it signs out
  bar();
}
function fromWidget() {
  if (!APP.waiting) return; let a = []; try { a = JSON.parse(APP.waiting() || '[]'); } catch (e) {}
  const was = [...wid.keys()]; wid.clear(); a.forEach(r => { if (r && r.id && !base.has(r.id)) wid.set(r.id, { by_email: me, ...r }); });
  new Set([...was, ...wid.keys()]).forEach(see); mark(); soon();
}
let during = null; // ids that changed while everything was being fetched
function setBase(id, row) { if (row) { base.set(id, row); if (wid.delete(id)) unsent.delete(id); } else base.delete(id); if (during) during.add(id); see(id); }

/* a change made here */
async function enq(o) {
  o.at = Date.now();
  if (o.op === 'upd' || o.op === 'del') { const { edited_at, updated_at, ...b } = o.base || rowNow(o.id) || {}; o.base = b; } // the entry as the person saw it
  const last = o.op === 'upd' && ops.filter(x => x.id === o.id).pop();
  const first = net !== 'on' && ops.filter(x => x.id === o.id).pop(); // with signal it is already on its way
  if (first && first.op === 'add' && !first.tried && !first.bad && (o.op === 'del' || o.op === 'upd')) { // the server never saw this entry: change it here, or take it back
    const p = io.get(first);
    if (o.op === 'upd') { first.row = { ...first.row, ...o.ch }; see(o.id); mark(); soon(); p.saved = p.saved.then(() => keep(first)); await p.saved; return first; }
    ops.splice(ops.indexOf(first), 1); see(o.id); mark(); soon(); await p.saved; await box.write((_, q) => q.delete(first.n), true); p.fin('sent'); io.set(o, { done: Promise.resolve('sent') }); return o;
  }
  if (last && last.op === 'upd' && !last.tried && !last.bad) { Object.assign(last.ch, o.ch); last.at = o.at; o = last; } // still here untouched: one change, not two
  else { ops.push(o); let fin; const done = new Promise(r => { fin = r; }); io.set(o, { done, fin }); }
  if (o.op === 'plan') seePlan(); else see(o.id);
  mark(); soon();
  const p = io.get(o); p.saved = (p.saved || Promise.resolve()).then(() => keep(o)); await p.saved;
  if (net !== 'end') { nap = 0; catchUp(net === 'on'); }
  return o;
}
function keep(o) {
  let r; return box.write((_, q) => { r = o.n === undefined ? q.add(o) : q.put(o); }, true).then(ok => { if (ok) o.n = r.result; else if (o.n === undefined) o.n = 'mem' + Math.random(); return ok; });
}
// 'sent', 'waits' or 'no', for telling the person. Waits for the server only when there is one to wait for.
const fate = o => Promise.race([io.get(o).done, new Promise(r => setTimeout(() => r('waits'), net === 'on' || net === 'new' ? 6000 : 0))]);
const LATER = () => box.works ? 'Saved on this phone. It sends when you are back online.' : 'Not sent yet. Keep Koban open until you are back online.';

function settle(o, row, how) { // the server has decided about o
  ops.splice(ops.indexOf(o), 1);
  if (o.op !== 'plan') setBase(o.id, row);
  box.write((r, q, k) => { q.delete(o.n); if (o.op === 'plan') { if (plan) k.put(plan, 'plan'); } else r.put({ id: o.id, r: row }); });
  if (o.op === 'plan') seePlan();
  mark(); soon(); io.get(o).fin(how || 'sent');
}

/* sending. Before an entry is changed or deleted, its newest copy is compared with what this phone had seen. */
const PARTS = [['amount', 'orig'], ['cat'], ['d'], ['note'], ['account']];
const bit = (r, k) => k === 'amount' || k === 'orig' ? (r[k] == null ? '' : (+r[k]).toFixed(2)) : r[k] || '';
const alike = (a, b, g) => g.every(k => bit(a, k) === bit(b, k));
const nameOf = r => '“' + (r.note || catOf(r.cat).l) + '”';
const tell = (r, gs) => gs.map(g => g[0] === 'amount' ? P(r.amount, 1) + (r.amount > 0 ? ' in' : '') : g[0] === 'cat' ? catOf(r.cat).l : g[0] === 'd' ? fmt(di(r.d), { weekday: 'short', month: 'short', day: 'numeric' }) : g[0] === 'note' ? (r.note ? '“' + r.note + '”' : 'no note') : r.account || 'no wallet').join(', ');
const only = (r, gs) => Object.fromEntries(gs.flat().filter(k => k in r).map(k => [k, r[k]]));
async function send(o) {
  if (o.op === 'plan') return sendPlan(o);
  if (o.op === 'add') {
    const r = await api.add(o.row); // two phones can log the same repeat: the first to arrive is the entry
    if (r && /^r_/.test(o.id) && !alike(r, o.row, ['amount'])) note({ id: o.id, text: nameOf(r) + ' was logged on two phones. Koban kept ' + P(r.amount, 1) + '. This one had ' + P(o.row.amount, 1) + '.', act: 'Use mine', op: { op: 'upd', id: o.id, ch: only(o.row, [['amount', 'orig']]) } });
    return r;
  }
  for (let i = 0; i < 5; i++) {
    const cur = await api.get(o.id), theirs = cur ? PARTS.filter(g => !alike(cur, o.base, g)) : [];
    const later = theirs.length && cur.edited_at && Date.parse(cur.edited_at) > o.at;
    if (o.op === 'del') {
      if (!cur) return null;
      if (later) { note({ id: o.id, text: nameOf(cur) + ' was changed on another phone after you deleted it here, so it is still in Koban: ' + tell(cur, theirs) + '.', open: 1 }); return cur; }
      if (!await api.del(o.id, cur)) continue;
      if (theirs.length) note({ id: o.id, text: 'You deleted ' + nameOf(cur) + '. Another phone had changed it first: ' + tell(cur, theirs) + '.', act: 'Put it back', op: { op: 'add', id: o.id, row: cur } });
      return null;
    }
    if (!cur) { const row = { ...o.base, ...o.ch }; note({ id: o.id, text: nameOf(row) + ' was deleted on another phone, so your change to it was not saved.', act: 'Put it back', op: { op: 'add', id: o.id, row } }); return null; }
    const mine = { ...o.base, ...o.ch }, ch = {}, clash = [];
    for (const g of PARTS) {
      if (!g.some(k => k in o.ch) || alike(cur, mine, g)) continue; // not touched here, or it already says so
      if (theirs.includes(g)) { clash.push(g); if (later) continue; }
      Object.assign(ch, only(o.ch, [g]));
    }
    const row = Object.keys(ch).length ? await api.upd(o.id, ch, cur, o.at) : cur;
    if (!row) continue;
    if (clash.length) note({ id: o.id, text: nameOf(row) + ' was changed on two phones. Koban kept ' + (later ? 'the later change, from the other phone: ' : cur.edited_at ? 'yours, the later one: ' : 'yours: ') + tell(row, clash) + '. ' + (later ? 'Yours was ' + tell(mine, clash) : 'The other phone had ' + tell(cur, clash)) + '.',
      act: later ? 'Use mine' : 'Use the other one', op: { op: 'upd', id: o.id, ch: only(later ? mine : cur, clash) } });
    return row;
  }
  throw fail('net', 'the entry kept changing');
}
async function sendPlan(o) {
  for (let i = 0; i < 5; i++) {
    const p = await api.loadPlan(); if (!p) throw fail('net', 'no plan');
    plan = p; const c = JSON.parse(JSON.stringify(p.data));
    if ((c.ops || []).includes(o.uid)) return; // it did arrive the first time
    try { applyPlan(c, o.m); } catch (e) { if (!e.gone) throw fail('no', e.message); note({ id: o.uid, text: 'Another phone changed that part of the plan first, so your change was not saved. You had: ' + o.what + '.' }); toast('The other phone changed that just now. Open it again.'); return; }
    c.ops = (c.ops || []).slice(-39).concat(o.uid);
    const v = await api.savePlan(c, p.v); if (v) { plan = { data: c, v }; return; }
  }
  throw fail('net', 'the plan kept changing');
}
const alone = fn => navigator.locks && !api.mock ? navigator.locks.request('koban', fn) : fn(); // two tabs must not send the same change
async function drain() {
  const knew = ops.filter(o => typeof o.n === 'number'), kept = await box.ops(); // another tab may have sent some, or left some
  if (kept) {
    const n = new Set(kept.map(o => o.n)); knew.filter(o => ops.includes(o) && !n.has(o.n)).forEach(o => { ops.splice(ops.indexOf(o), 1); io.get(o).fin('sent'); });
    const have = new Set(ops.map(o => o.n)); kept.filter(o => !have.has(o.n) && !ops.some(x => x.n === undefined)).forEach(o => { ours(o); ops.push(o); if (o.op !== 'plan') see(o.id); });
    mark();
  }
  for (;;) {
    const stuck = new Set(); let o = null;
    for (const x of ops) { if (x.bad) stuck.add(x.id); else if (!stuck.has(x.id) || x.op === 'plan') { o = x; break; } }
    if (!o) return;
    await io.get(o).saved; if (!ops.includes(o)) continue; // taken back meanwhile
    if (!o.tried) { o.tried = 1; await keep(o); } // from here on it may have arrived, even if the answer never does
    let row; const told = notes.length && notes[notes.length - 1];
    try { row = await send(o); } catch (e) {
      if (e.why !== 'no') throw e;
      o.bad = 1; await keep(o); mark(); io.get(o).fin('no');
      note({ id: o.id || o.uid, text: 'Koban’s server refused ' + (o.op === 'plan' ? 'a change to the plan: ' + o.what : nameOf(rowNow(o.id) || o.row || o.base)) + '. It is still on this phone.', act: 'Try again', again: o.n }); continue;
    }
    settle(o, row, notes.length && notes[notes.length - 1] !== told ? 'noted' : 'sent');
  }
}
const ours = o => { let fin; const done = new Promise(r => { fin = r; }); io.set(o, { done, fin, saved: Promise.resolve() }); };

/* fetching: only what changed since last time when the server can tell, everything otherwise */
async function pull(onPage) {
  const p = await api.loadPlan(); if (!p) return false;
  plan = p; seePlan();
  let top = ''; base.forEach(r => { if ((r.updated_at || '') > top) top = r.updated_at; });
  if (top && Date.now() - fullAt < DAY) {
    const near = new Date(Date.parse(top) - 12e4).toISOString(); let k = 0; base.forEach(r => { if (r.updated_at > near) k++; });
    const L = await api.since(k > 900 ? top : near); // two minutes over, for changes the server was still writing; not after a bulk load
    if (L) {
      const N = L.filter(r => JSON.stringify(r) !== JSON.stringify(base.get(r.id))); N.forEach(r => setBase(r.id, r));
      if (await api.count() === base.size) { syncAt = Date.now(); box.write((r, q, k) => { N.forEach(x => r.put({ id: x.id, r: x })); k.put(plan, 'plan'); k.put(syncAt, 'syncAt'); }); soon(); return true; }
    } // the count is off: something was deleted
  }
  during = new Set(); let L; try { L = await api.all(onPage); } catch (e) { during = null; throw e; }
  const was = new Map(base), late = during; during = null; base.clear();
  L.forEach(r => { if (!late.has(r.id)) base.set(r.id, r); }); late.forEach(id => { if (was.has(id)) base.set(id, was.get(id)); });
  fullAt = syncAt = Date.now(); [...wid.keys()].forEach(id => base.has(id) && wid.delete(id)); seeAll(); mark(); soon();
  box.write((r, q, k) => { r.clear(); k.put([...base.values()], 'all'); k.put(plan, 'plan'); k.put(fullAt, 'fullAt'); k.put(syncAt, 'syncAt'); k.put(me, 'me'); });
  return true;
}

/* staying in step: send what waits, then fetch. Runs when there is a change, when signal or the app comes back, and on a timer while something waits. */
let busy = null, more = 0, nap = 0, timer = 0, live = false, checked = false, lastRun = 0;
function catchUp(quick) {
  if (naming) return; // the sign-in screen is still asking for a name
  clearTimeout(timer); more = Math.max(more, quick ? 1 : 2);
  return busy || (busy = (async () => {
    while (more) { const k = more; more = 0; await round(k === 1 && net === 'on'); }
  })().finally(() => { busy = null; }));
}
async function round(quick) {
  try {
    if (!quick) {
      if (!(navigator.onLine !== false && await api.reach())) throw fail('net');
      const s = await api.session(); if (!s) throw fail('auth');
      if (!checked) { if (!await api.ready()) { toast('That account cannot open Koban.'); api.signOut(); return; } checked = true; }
      if (s.email !== me) { me = s.email; kv({ me }); hello(); }
          }
    await alone(drain);
    if (!quick) { await pull(); lastRun = Date.now(); if (!live) { live = true; listen(); } }
    nap = 0; net = 'on'; if (!quick) { logDue(); if (!isIn()) joinLater(); }
  } catch (e) {
    if (!e.why) console.error(e);
    if (e.why === 'auth' && quick) more = 2; // ask for a fresh sign-in once before calling it over
    else net = e.why === 'auth' ? 'end' : 'off';
  }
  bar();
  if (net === 'off' || (net === 'on' && ops.some(o => !o.bad))) { nap = Math.min(30000, nap * 2 || 4000); clearTimeout(timer); timer = setTimeout(() => catchUp(), nap); }
}
// Live news can arrive after a newer answer from the server. What this phone holds is then the later one, so the news is left out.
const older = n => { const b = base.get(n.id); return !!(b && b.updated_at && n.updated_at && n.updated_at < b.updated_at); };
function listen() {
  api.subscribe((ev, n, o) => { if (ev === 'DELETE') { setBase(o.id, null); box.write(r => r.put({ id: o.id, r: null })); } else if (!older(n)) { setBase(n.id, n); box.write(r => r.put({ id: n.id, r: n })); } soon(); },
    p => { plan = p; seePlan(); kv({ plan }); soon(); }, () => catchUp());
}
addEventListener('online', () => { if (cfg) { nap = 0; catchUp(); } });
addEventListener('offline', () => { if (cfg && net !== 'end') { net = 'off'; bar(); } });
function woke() { if (!cfg) return; fromWidget(); if (Date.now() - lastRun > 15000 || net !== 'on') { nap = 0; catchUp(); } if (reg) reg.update().catch(() => {}); newer(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) woke(); });

/* saying so */
const when = t => { const d = manilaDay(new Date(t)), h = new Date(t).toLocaleTimeString('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' }); return d === T ? h : fmt(d, { month: 'short', day: 'numeric' }) + ', ' + h; };
let slow = 0;
function bar() {
  const el = $('net'), n = ops.length + wid.size, w = n ? cnt(n, 'change') + ' waiting to send' : ''; clearTimeout(slow);
  let c = '', h = '';
  if (net === 'off') h = '<span><b>' + (navigator.onLine === false ? 'Offline' : 'Can’t reach Koban') + '</b> · ' + (w || (syncAt ? 'showing your copy from ' + when(syncAt) : 'showing the copy on this phone')) + '</span>' + (navigator.onLine === false ? '' : '<button class="ed" id="netGo">Try now</button>');
  else if (net === 'end') { c = ' end'; h = '<span><b>Your sign-in ended.</b> ' + (n ? 'Sign in again to send ' + cnt(n, 'change') + '. Nothing is lost.' : 'Sign in again to update.') + '</span><button class="ed" id="netIn">Sign in</button>'; }
  else if (n) { // on: only worth saying when it takes a while
    c = ' send'; h = '<span>' + w + '</span>'; if (el.hidden || el.className !== 'net send') { slow = setTimeout(() => { if (net === 'on' && ops.length + wid.size) { el.className = 'net send'; el.innerHTML = '<span>' + cnt(ops.length + wid.size, 'change') + ' waiting to send</span>'; el.hidden = false; } }, 2500); el.hidden = true; return; }
  }
  if (h && ops.length && !box.works) h = h.replace('</span>', '. Keep Koban open: this browser cannot hold them for you.</span>');
  el.className = 'net' + c; el.hidden = !h; el.innerHTML = h;
  if ($('netGo')) $('netGo').onclick = () => { $('netGo').textContent = 'Trying…'; nap = 0; catchUp(); };
  if ($('netIn')) $('netIn').onclick = signInAgain;
  if (cfg) $('sync').textContent = api.mock ? '' : net === 'on' ? 'Synced' + (PPL.length > 1 ? ' for ' + PPL.map(p => p.n).join(', ').replace(/, ([^,]*)$/, ' and $1') : '') + '. Changes show on ' + phones() + '.' : syncAt ? 'Last synced ' + when(syncAt) + '.' : '';
}
function signInAgain() { if (APP.settings) return APP.settings(); show('login'); loginMsg('Sign in again to keep Koban up to date. ' + (ops.length ? cnt(ops.length, 'change') + ' will send after that.' : '')); }
function note(x) { x.k = Date.now() + Math.random(); notes = notes.filter(y => y.id !== x.id).concat(x); kv({ notes }); showNotes(); }
function showNotes() {
  $('notes').innerHTML = notes.map((x, i) => '<div class="nt">' + esc(x.text) + '<div><button class="ed" data-n="' + i + '" data-ok="1">OK</button>' + (x.act ? '<button class="ed" data-n="' + i + '">' + esc(x.act) + '</button>' : '') + (x.open ? '<button class="ed" data-t="' + esc(x.id) + '">Open it</button>' : '') + '</div></div>').join('');
  $('notes').querySelectorAll('[data-n]').forEach(b => b.onclick = () => {
    const x = notes[+b.dataset.n]; notes = notes.filter(y => y !== x); kv({ notes }); showNotes(); if (b.dataset.ok) return;
    if (x.again !== undefined) { const o = ops.find(y => y.n === x.again); if (o) { ours(o); delete o.bad; keep(o).then(() => catchUp()); } return; }
    if (x.op.op === 'upd' && !rowNow(x.id)) return toast('That entry is not in Koban any more.');
    enq(JSON.parse(JSON.stringify(x.op))).then(async o => toast(await fate(o) === 'sent' ? 'Changes saved' : LATER()));
  });
}

/* a newer version of Koban itself. sw.js has already fetched it; opening again shows it. Never while something is open. */
let reg = null, stale = false;
function newer() { if (stale && !document.querySelector('.sheet.on') && (box.works || !ops.length)) { stale = false; location.reload(); } }
if ('serviceWorker' in navigator && !api.mock && !noWorker()) {
  let first = !navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (first) { first = false; return; } stale = true; if (performance.now() < 15000) newer(); });
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(r => { reg = r; }, () => {});
}
function noWorker() { try { return !!localStorage.getItem('rm_nosw'); } catch (e) { return false; } }

/* ---------------- shared pieces ---------------- */
const dow = d => (dd(d).getUTCDay() + 6) % 7; // Monday is 0
const newest = (a, b) => b.d - a.d || b.at.localeCompare(a.at);
const outOf = L => L.filter(t => counts(t) && t.a < 0).reduce((s, t) => s - t.a, 0);
const inOf = L => L.filter(t => counts(t) && t.a > 0).reduce((s, t) => s + t.a, 0);
const cnt = (n, w) => n.toLocaleString() + ' ' + (n === 1 ? w : w === 'entry' ? 'entries' : w + 's');
const REPI = '<svg class="ri" viewBox="0 0 24 24" role="img" aria-label="repeat"><path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/></svg>';
function rowH(t) {
  const c = catOf(t.cat);
  const en = ENV.find(e => e.k === envOf(t)), two = cfg.rep && RX().dup.get(t.id);
  const sub = (two ? '<i class="wait">not counted, ' + (twinAsks(two) ? 'may be a double' : 'a double') + '</i>' : '') + (/^r_/.test(t.id) ? REPI : '') + (unsent.has(t.id) ? '<i class="wait">not sent yet</i>' : '') + (t.src === 'app' && t.by && !/^r_/.test(t.id) ? '<span class="by ' + tint(t.by) + '">' + esc(ini(t.by)) + '</span>' : '') + esc((t.note ? c.l + ' · ' : '') + (en && en.cap && en.n !== c.l ? en.n + ' · ' : '') + (t.d > T ? fmt(t.d, { weekday: 'short', month: 'short', day: 'numeric' }) : fmt(t.d, { weekday: 'short' })) + (!php(t) ? ' · ' + t.cur + ' ' + Math.abs(t.orig).toLocaleString() : ''));
  return '<button class="row" data-t="' + esc(t.id) + '"><span class="ci" style="background:' + (GC[c.grp] || GC.other) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + iconOf(t.cat) + '"/></svg></span><span class="m"><span class="a">' + esc(t.note || c.l) + '</span><span class="b">' + sub + '</span></span><span class="v num' + (t.a > 0 ? ' in' : '') + '">' + (t.a > 0 ? '+' : '−') + P(t.a, 1) + '</span></button>';
}
// Entries under a heading per day. L is already in order.
function daysH(L) {
  let h = '', cd = null, buf = [];
  const flush = () => { if (cd === null) return; const tot = outOf(buf); h += '<div class="day"><span>' + fmt(cd, Object.assign({ weekday: 'long', month: 'short', day: 'numeric' }, dd(cd).getUTCFullYear() !== dd(T).getUTCFullYear() ? { year: 'numeric' } : {})) + '</span><span class="num">' + (tot ? P(tot, 1) : '') + '</span></div><div class="card">' + buf.map(rowH).join('') + '</div>'; };
  L.forEach(t => { if (t.d !== cd) { flush(); cd = t.d; buf = []; } buf.push(t); }); flush();
  return h;
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-t]'); if (t) return openEntry(t.dataset.t);
  const g = e.target.closest('[data-goto]'); if (g) { e.preventDefault(); return go(g.dataset.goto); }
  const b = e.target.closest('[data-edit]'); if (b) openEdit(b.dataset.edit, b.dataset.i == null ? null : +b.dataset.i);
});

/* Moving sideways: a swipe or an arrow slides the screen out and the next one in. Up and down stays with the browser
   (touch-action: pan-y in app.css), so a swipe never fights scrolling. */
let sliding = 0;
function slide(el, dir, fn) {
  if (sliding || matchMedia('(prefers-reduced-motion:reduce)').matches) { fn(); return; }
  sliding = 1; el.style.transition = 'transform .13s ease-in,opacity .13s'; el.style.transform = 'translateX(' + (-dir * 45) + '%)'; el.style.opacity = 0;
  setTimeout(() => {
    try { fn(); } finally {
      el.style.transition = 'none'; el.style.transform = 'translateX(' + (dir * 30) + '%)'; void el.offsetWidth;
      el.style.transition = 'transform .17s ease-out,opacity .17s'; el.style.transform = ''; el.style.opacity = '';
      setTimeout(() => { el.style.transition = ''; sliding = 0; }, 180);
    }
  }, 130);
}
function swiper(el, move, can, step) {
  let x = 0, y = 0, dx = 0, on = -1, ate = 0;
  el.addEventListener('touchstart', e => { on = e.touches.length > 1 || sliding || e.target.closest('.chips,input,select') ? -1 : 0; x = e.touches[0].clientX; y = e.touches[0].clientY; dx = 0; }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (on < 0) return; dx = e.touches[0].clientX - x; const dy = e.touches[0].clientY - y;
    if (!on) { if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return; on = Math.abs(dx) > Math.abs(dy) * 1.3 ? 1 : -1; if (on < 0) return; move.style.transition = 'none'; }
    move.style.transform = 'translateX(' + Math.round(dx * (can(dx < 0 ? 1 : -1) ? .7 : .15)) + 'px)';
  }, { passive: true });
  const end = ok => { if (on !== 1) return; on = -1; ate = Date.now(); const dir = dx < 0 ? 1 : -1; if (ok && Math.abs(dx) > 55 && can(dir)) slide(move, dir, () => step(dir)); else { move.style.transition = 'transform .15s'; move.style.transform = ''; } };
  el.addEventListener('touchend', () => end(true)); el.addEventListener('touchcancel', () => end(false));
  el.addEventListener('click', e => { if (Date.now() - ate < 350) { e.stopPropagation(); e.preventDefault(); } }, true); // the finger lifting after a swipe is not a tap
}
// ‹ This week, Dec 28 to Jan 3 ›. Tapping the middle opens the phone's own calendar.
const ARR = l => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (l ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7') + '"/></svg>';
function stepper(el, o) {
  el.innerHTML = '<button type="button" class="ar" aria-label="' + o.what[0] + '"' + (o.can(-1) ? '' : ' disabled') + '>' + ARR(1) + '</button><label class="when"><b>' + esc(o.name) + '</b><span>' + esc(o.sub) + '</span><input type="' + o.type + '" value="' + o.val + '" aria-label="' + o.what[2] + '"></label><button type="button" class="ar" aria-label="' + o.what[1] + '"' + (o.can(1) ? '' : ' disabled') + '>' + ARR(0) + '</button>';
  const [a, b] = el.querySelectorAll('.ar'), i = el.querySelector('input');
  a.onclick = () => o.can(-1) && slide(o.move, -1, () => o.step(-1)); b.onclick = () => o.can(1) && slide(o.move, 1, () => o.step(1));
  picker(i); i.onchange = () => { if (i.value) o.pick(i.value); };
}
const picker = i => { i.onclick = () => { if (matchMedia('(pointer:fine)').matches && i.showPicker) try { i.showPicker(); } catch (e) {} }; };

/* ---------------- which week, which month ---------------- */
let wOff = 0, dSel = null, lo = 0, hi = 0; // weeks from this one; a chosen day; first and last day with an entry
const V0 = () => W0 + 7 * wOff;
function tick() {
  T = manilaDay(nowD()); W0 = T - dow(T); lo = hi = T;
  for (const t of E) { if (t.d < lo) lo = t.d; if (t.d > hi) hi = t.d; }
}
const weekEnd = () => wOff ? V0() + 6 : T; // this week counts up to today; what is still planned sits in Coming up
const canWeek = dir => dir < 0 ? V0() > lo : wOff < 0 || V0() + 7 <= hi;
const stepWeek = dir => { wOff += dir; dSel = null; hN = 15; dN = 40; render(); };
const weekName = () => wOff === 0 ? 'This week' : wOff === -1 ? 'Last week' : wOff === 1 ? 'Next week' : wOff < 0 ? -wOff + ' weeks ago' : 'In ' + wOff + ' weeks';
const span = (a, b) => fmt(a, Object.assign({ month: 'short', day: 'numeric' }, dd(a).getUTCFullYear() !== dd(T).getUTCFullYear() && dd(b).getUTCFullYear() !== dd(T).getUTCFullYear() ? { year: 'numeric' } : {})) + ' to ' + fmt(b, { month: 'short', day: 'numeric' });
const weekStep = (el, move) => stepper(el, { name: weekName(), sub: span(V0(), V0() + 6), type: 'date', val: iso(wOff ? V0() : T), can: canWeek, step: stepWeek, move, what: ['Previous week', 'Next week', 'Go to the week of'], pick: v => { const d = Math.max(lo, Math.min(Math.max(hi, W0 + 6), di(v))); wOff = Math.round((d - dow(d) - W0) / 7); dSel = null; render(); } });

const mk = d => dd(d).getUTCFullYear() * 12 + dd(d).getUTCMonth(), M1 = m => di(Math.floor(m / 12) + '-' + String(m % 12 + 1).padStart(2, '0') + '-01');
const mName = (m, o) => fmt(M1(m), o || { month: 'long', year: 'numeric' });
const inMon = (t, m) => t.d >= M1(m) && t.d < M1(m + 1);
let tMon = null; // the month Trends is on, null for the current one
const TM = () => tMon == null ? mk(T) : tMon;
const canMon = dir => dir < 0 ? TM() > mk(lo) : TM() < mk(T);
const stepMon = dir => { tMon = TM() + dir; if (tMon >= mk(T)) tMon = null; dN = 40; render(); };
const monStep = (el, move) => stepper(el, { name: mName(TM(), { month: 'long' }), sub: String(Math.floor(TM() / 12)), type: 'month', val: iso(M1(TM())).slice(0, 7), can: canMon, step: stepMon, move, what: ['Previous month', 'Next month', 'Go to the month of'], pick: v => { const m = mk(di(v + '-01')); tMon = Math.max(mk(lo), Math.min(mk(T), m)); if (tMon === mk(T)) tMon = null; render(); } });

/* ---------------- repeats ----------------
   cfg.rep holds one rule per repeat, as plain data:
     k key · n name · cat · a amount (minus for an expense) · w wallet · note what its entries say, when not the name
     every 'wk' '2wk' 'mo' 'yr' · on its first date · day the day of a monthly one (31 is the last day) · end its last date
     vary the amount changes, so Koban asks · split a monthly total shared by that month's weekly dates · off paused
     sure 0 while nobody has said it still runs
     by date: skip{} · one{} an amount for that date only · link{} the entry that is that payment · same{} the
     entry that is a double of the one Koban logged · two{} entries that are not
   Changing a rule ends it the day before and starts a new one, so dates already past never change.

   Never twice: the entry a rule logs has an id made from the rule and the date, so whichever phone logs it, and however
   often, the server keeps one. A date that already has its payment, from Monefy or typed by hand, is never logged.
   A double that turns up later stays in the data and is not counted. Koban never removes an entry without a person's yes. */
const RP = () => cfg.rep || [];
const r2 = x => Math.round(x * 100) / 100, isBillR = r => r.every === 'mo' || r.every === 'yr';
const rid = (r, d) => 'r_' + r.k + '_' + iso(d).replace(/-/g, '');
const monthDay = (m, day) => M1(m) + Math.min(day, M1(m + 1) - M1(m)) - 1;
const dayOfR = r => r.day || dd(di(r.on)).getUTCDate();
function dates(r, a, b) { // the rule's dates from a to b
  const on = di(r.on), out = []; a = Math.max(a, on); if (r.end) b = Math.min(b, di(r.end));
  if (r.every === 'wk' || r.every === '2wk') { const s = r.every === 'wk' ? 7 : 14; for (let d = on + Math.ceil((a - on) / s) * s; d <= b; d += s) out.push(d); }
  else for (let m = mk(on), s = r.every === 'yr' ? 12 : 1; M1(m) <= b; m += s) { const d = monthDay(m, dayOfR(r)); if (d >= a && d <= b) out.push(d); }
  return out;
}
const nextDate = (r, a) => dates({ ...r, end: null }, a, a + 370)[0];
function amtOn(r, d) {
  const x = (r.one || {})[iso(d)]; if (x != null) return x;
  if (r.split && r.every === 'wk') { let n = 0; for (let q = M1(mk(d)) + ((dow(d) - dow(M1(mk(d))) + 7) % 7); mk(q) === mk(d); q += 7) n++; return r2(r.a / n); }
  return r.a;
}
/* Is entry t the payment that rule r expects on day d, for amount x? 2 yes, 1 ask, 0 no. */
const words = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function fits(r, d, x, t, typed) {
  if (!php(t) || t.a * x <= 0 || (r.two || {})[t.id]) return 0;
  const gap = Math.abs(t.d - d), wk = !isBillR(r), n = words(t.note), my = [words(r.note), words(r.n)].filter(Boolean);
  const named = !!n && my.includes(n), other = !!n && !my.some(y => y.includes(n) || n.includes(y)), cat = t.cat === r.cat, exact = Math.abs(t.a - x) < .005;
  if (gap <= 3 && (named || (cat && !other)) && (exact || (r.vary && named && !typed))) return 2;
  if (named && gap <= (wk ? 3 : r.vary ? 14 : 7)) return 1;
  if (cat && exact && gap <= (wk || other ? 3 : 7)) return 1;
  return 0;
}
/* Every date of rules L from day a to b, with the entry that is its payment (t), or one that might be (maybe).
   twin: a second entry for a payment Koban logged itself, twinSure when it is surely the same one, said when a person said so. */
function matchUp(L, a, b) {
  const out = [], took = new Map(), pool = new Map(), names = new Map(); let min = Infinity; L.forEach(r => { min = Math.min(min, di(r.on)); });
  min = Math.max(a, min) - 20; const put = (m, k, t) => { const l = m.get(k); if (l) l.push(t); else m.set(k, [t]); };
  for (const t of E) if (t.d >= min && t.d <= b + 20) { put(pool, t.cat, t); const n = words(t.note); if (n) put(names, n, t); }
  for (const r of L) for (const d of dates(r, a, b)) {
    const key = iso(d); const id = rid(r, d);
    if ((r.skip || {})[key] && !byId.has(id)) continue; // logged on the other phone before the skip got there: it shows
    const o = { r, d, key, id, x: amtOn(r, d), t: byId.get(id) || byId.get((r.link || {})[key]) || null }; o.own = !!o.t && o.t.id === id;
    if (o.t) took.set(o.t.id, o); out.push(o);
  }
  out.forEach(o => { const t = o.own && byId.get((o.r.same || {})[o.key]); if (t && !took.has(t.id) && !(o.r.two || {})[t.id]) { o.twin = t; o.twinSure = o.said = true; took.set(t.id, o); } });
  const near = [];
  out.forEach(o => {
    if (o.t && !o.own) return;
    const x = o.own ? o.t.a : o.x, my = [words(o.r.note), words(o.r.n)], c = new Set([...(pool.get(o.r.cat) || []), ...my.flatMap(n => names.get(n) || [])]);
    c.forEach(t => { if (took.has(t.id) || /^r_/.test(t.id)) return; const f = fits(o.r, o.d, x, t, o.own); if (f) near.push([f, Math.abs(t.d - o.d), o, t]); });
  });
  near.sort((p, q) => q[0] - p[0] || p[1] - q[1]).forEach(([f, , o, t]) => {
    if (took.has(t.id) || o.twin || o.maybe || (o.t && !o.own)) return;
    if (o.own) { o.twin = t; o.twinSure = f === 2; } else if (f === 2) o.t = t; else { o.maybe = t; }
    took.set(t.id, o);
  });
  out.forEach(o => { o.st = o.r.off ? 'off' : o.t ? (o.t.d > T ? 'next' : 'done') : o.r.sure === 0 ? 'check' : o.maybe && Math.min(o.d, o.maybe.d) <= T ? 'same' : o.d > T ? 'next' : o.r.vary || o.d < T - 45 ? 'ask' : 'due'; }); // after a long time away Koban asks instead of filling in months
  return { list: out.sort((p, q) => p.d - q.d), took };
}
let rv = 1, rx = null; // rv goes up with every change to what the screen shows
function RX() {
  const key = rv + '/' + T + '/' + bMon; if (rx && rx.key === key) return rx;
  const L = RP(), on = L.map(r => di(r.on)), m = matchUp(L, L.length ? Math.min(...on) : T, Math.max(T + 62, M1(BM() + 1)));
  rx = { key, ...m, dup: new Map(), bill: new Set() };
  m.took.forEach((o, id) => { if (isBillR(o.r) && (o.t && o.t.id === id || o.twin && o.twin.id === id)) rx.bill.add(id); if (o.twin && o.twin.id === id) rx.dup.set(id, o); });
  return rx;
}
const occOf = id => { const o = cfg.rep && RX().took.get(id); return o && o.t && o.t.id === id ? o : null; };
const counts = t => php(t) && !(cfg.rep && RX().dup.has(t.id)); // the second copy of one payment is left out of every total
const twinAsks = o => o.twin && !o.said && !(o.twinSure && o.twin.src === 'monefy') && !wid.has(o.twin.id);
const doubles = () => cfg.rep ? RX().list.filter(o => o.twin && !twinAsks(o) && !wid.has(o.twin.id)) : []; // settled: nothing to answer, only to tidy up
const needs = () => cfg.rep ? RX().list.filter(o => o.st === 'ask' || o.st === 'same' || twinAsks(o)) : [];
const unsure = () => RP().filter(r => r.sure === 0);
const plain = (m, what) => enq({ op: 'plan', uid: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), m, what });
const repRow = (r, d, x, day) => ({ op: 'add', id: rid(r, d), row: { id: rid(r, d), d: iso(day == null ? d : day), cat: r.cat, amount: x, note: r.note || r.n, account: r.w || '', cur: 'PHP', orig: x, source: 'app', by_email: me, created_at: new Date().toISOString() } });
/* Logs what is due. Only right after a full catch-up with the server, so this phone knows what the other one and Monefy have. */
function logDue() {
  if (!cfg || net !== 'on') return; tick(); const L = cfg.rep ? RX().list : [], did = [];
  L.forEach(o => {
    if (o.st === 'due') { did.push(o); enq(repRow(o.r, o.d, o.x)); }
  });
  if (did.length) toast('Logged ' + (did.length > 2 ? cnt(did.length, 'repeat') : did.map(o => o.r.n + ', ' + P(o.x, o.x % 1)).join(' and ')));
  const f = cfg.roll && di(cfg.roll.from);
  if (f != null && W0 - f > 35) { const w = W0 - 28, c = {}; ENV.forEach(e => { c[e.k] = carry(e, w); }); plain({ do: 'roll', from: iso(w), c }, 'what envelopes carried over'); } // keeps the sums short, for the widget too
}

/* ---------------- money left over ----------------
   cfg.roll = { from, c }: from that Monday on, what an envelope had left on Sunday, or was over, goes into its next week.
   c is what each envelope carried into that Monday. e.caps remembers earlier budgets as [Monday, cap], so changing one does
   not change past weeks. e.adj is money moved in or out for one week. */
const rolls = w => !!cfg.roll && w >= di(cfg.roll.from) && w <= W0;
function capAt(e, w) { if (w >= W0 || !e.caps) return +e.cap || 0; const h = e.caps.filter(x => x[0] <= iso(w)); return h.length ? +h[h.length - 1][1] || 0 : 0; }
const adjAt = (e, w) => rolls(w) ? +(e.adj || {})[iso(w)] || 0 : 0;
let wkSum = null;
function spentW(k, w) { // everything an envelope used in the week of Monday w
  if (!wkSum || wkSum.rv !== rv) { wkSum = { rv }; const f = cfg.roll ? di(cfg.roll.from) : T; for (const t of E) if (t.d >= f && t.d < W0 && t.a < 0 && counts(t)) { const q = envOf(t) + '/' + (t.d - dow(t.d)); wkSum[q] = (wkSum[q] || 0) - t.a; } }
  return wkSum[k + '/' + w] || 0;
}
function carry(e, w) {
  if (!rolls(w)) return 0; const f = di(cfg.roll.from); let c = +(cfg.roll.c || {})[e.k] || 0;
  for (let q = f; q < w; q += 7) { const p = capAt(e, q); c = p ? r2(c + p + adjAt(e, q) - spentW(e.k, q)) : 0; } // a paused week starts over
  return c;
}
const fund = (e, w) => { const c = capAt(e, w); return c ? r2(c + carry(e, w) + adjAt(e, w)) : 0; }; // what an envelope has for a week
const sg = n => (n < 0 ? '−' : '+') + P(n);
const carryT = (e, w) => { const c = capAt(e, w) ? carry(e, w) : 0, a = adjAt(e, w); return [Math.abs(c) >= .5 ? sg(c) + ' last week' : '', Math.abs(a) >= .5 ? sg(a) + ' moved' : ''].filter(Boolean); };

/* ---------------- week ---------------- */
let hN = 15;
function renderWeek() {
  const now = !wOff, past = wOff < 0, v0 = V0(), end = weekEnd();
  $('today').textContent = fmt(T, { weekday: 'long', month: 'long', day: 'numeric' });
  weekStep($('wkStep'), document.querySelector('[data-v=week]'));
  const all = E.filter(t => t.d >= v0 && t.d <= end && inWs(t)), wk = all.filter(counts), EW = envW().map(x => x[0]);
  const spent = {}; ENV.forEach(e => spent[e.k] = 0);
  wk.forEach(t => { const e = envOf(t); if (e && t.a < 0 && e in spent) spent[e] += -t.a; });
  const fd = {}; EW.forEach(e => fd[e.k] = fund(e, v0));
  const cap = EW.reduce((s, e) => s + fd[e.k], 0), sp = EW.reduce((s, e) => s + spent[e.k], 0), left = cap - sp, dl = W0 + 6 - T + 1;
  $('left').textContent = (left < 0 ? '−' : '') + P(left);
  $('perDay').textContent = left < 0 ? 'Over for the week' : now ? P(left / dl) + ' a day' : past ? 'Left over' : 'Left after what is planned';
  $('leftSub').innerHTML = 'of <b class="num">' + P(cap) + '</b> ' + (now || rolls(v0) ? 'in envelopes' : 'at today’s caps') + ' · <b class="num">' + P(sp) + '</b> ' + (wOff > 0 ? 'planned' : 'used');
  $('wkLbl').textContent = (!many() ? (now ? 'Safe to spend' : 'Envelopes') : (WS === 'shared' ? WSN[WS] : WSN[WS] + '\'s') + (now ? ' safe to spend' : ' envelopes'));
  $('stick').textContent = now ? (dl === 1 ? 'Last day' : dl + ' days left') : 'Back to this week'; $('stick').disabled = now;
  const pct = cap ? Math.max(0, Math.min(100, 100 * left / cap)) : 0;
  $('arc').style.strokeDasharray = (left < 0 ? 100 : pct) + ' 100';
  document.querySelector('.gauge').classList.toggle('over', left < 0);
  const per = [0, 0, 0, 0, 0, 0, 0]; wk.forEach(t => { if (envOf(t) && t.a < 0 && EW.some(e => e.k === envOf(t))) per[t.d - v0] += -t.a; });
  const mx = Math.max(cap / 7 * 1.6, 1, ...per), dn = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  $('days').innerHTML = per.map((v, i) => { const d = v0 + i, f = d > T, cls = d === T ? 't' : f ? 'f' : v > cap / 7 * 1.5 ? 'o' : ''; return '<button type="button" class="' + cls + '" data-day="' + d + '" aria-pressed="' + (dSel === d) + '" aria-label="' + fmt(d, { weekday: 'long', month: 'long', day: 'numeric' }) + ', ' + P(v) + '"><i style="height:' + Math.max(6, Math.round(44 * (f && !v ? cap / 7 : v) / mx)) + 'px"></i>' + dn[i] + '</button>'; }).join('');
  $('days').querySelectorAll('button').forEach(b => b.onclick = () => { const d = +b.dataset.day; dSel = dSel === d ? null : d; render(); if (dSel !== null) $('wkHead').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  const over = now ? EW.filter(e => e.cap > 0 && spent[e.k] > fd[e.k]) : [], near = now ? EW.filter(e => e.cap > 0 && spent[e.k] <= fd[e.k] && spent[e.k] >= .8 * fd[e.k]) : [];
  let ah = '';
  if (over.length) ah += '<div class="alert"><span class="ic">!</span><div>' + over.map(e => '<b>' + esc(e.n) + '</b> is ' + P(spent[e.k] - fd[e.k]) + ' over').join('. ') + '. Cover it from Wants, or ' + (cfg.roll ? 'it comes out of next week' : 'hold off until Monday') + '.</div></div>';
  if (near.length) ah += '<div class="alert near"><span class="ic">~</span><div>' + near.map(e => '<b>' + esc(e.n) + '</b> is at ' + Math.round(100 * spent[e.k] / fd[e.k]) + '%').join(', ') + '.</div></div>';
  const nd = needs(), us = unsure();
  if (now && nd.length) ah = '<button type="button" class="alert near" data-goto="bills"><span class="ic">?</span><div>' + (nd.length === 1 ? nd[0].st === 'ask' ? 'How much was <b>' + esc(nd[0].r.n) + '</b>? Tap to log it.' : 'Is this <b>' + esc(nd[0].r.n) + '</b> counted twice? Tap to check.' : '<b>' + nd.length + ' bills</b> need an answer. Tap to see them.') + '</div></button>' + ah;
  else if (now && us.length) ah = '<button type="button" class="alert near" data-goto="bills"><span class="ic">?</span><div>' + (us.length === 1 ? 'Does <b>' + esc(us[0].n) + '</b> still run?' : 'Do these <b>' + us.length + ' repeats</b> still run?') + ' Tap to say.</div></button>' + ah;
  $('alerts').innerHTML = ah;
  $('envSum').textContent = P(sp) + (wOff > 0 ? ' planned' : ' used');
  $('envs').innerHTML = envW().map(([e]) => {
    const f = fd[e.k], s = spent[e.k], l = f - s, p = e.cap ? (f > 0 ? s / f : 2) : 0, cls = !e.cap ? 'off' : p > 1 ? 'over' : p >= .8 ? 'near' : '';
    return '<button class="tile ' + cls + '" data-goto="env/' + encodeURIComponent(e.k) + '"><div class="n">' + esc(e.n) + '</div><div class="s">' + (e.note ? esc(e.note) : 'from ' + esc(e.w) + ' · ' + P(capAt(e, v0)) + '/wk') + carryT(e, v0).map(x => '<br><b class="num">' + x + '</b>').join('') + '</div><div class="l num">' + (e.cap ? (l < 0 ? P(-l) + ' over' : P(l) + ' left') : (s ? P(s) + ' spent' : 'Paused')) + '</div>' + (e.cap ? '<div class="bar"><i style="width:' + Math.min(100, p * 100) + '%"></i></div>' : '') + '</button>';
  }).join('') || '<div class="empty">No envelopes here yet. Add one in Plan.</div>';
  // History: a chosen day, or the week; this week runs on into older days
  const L = (dSel !== null ? E.filter(t => t.d === dSel && inWs(t)) : now ? E.filter(t => t.d <= T && inWs(t)) : all).sort(newest);
  $('wkHead').firstChild.data = dSel !== null ? fmt(dSel, { weekday: 'long', month: 'short', day: 'numeric' }) + ' ' : wOff > 0 ? 'Planned ' : 'History ';
  $('wkCount').textContent = dSel !== null ? cnt(L.length, 'entry') : cnt(all.length, 'entry') + (now ? ' this week' : '');
  $('wkTx').innerHTML = (L.length ? (dSel !== null ? '<div class="card">' + L.map(rowH).join('') + '</div>' : daysH(L.slice(0, hN))) : '<div class="card"><div class="empty">' + (now && dSel === null ? 'Nothing logged yet. Tap + to add.' : 'Nothing here.') + '</div></div>')
    + '<div class="more">' + (dSel !== null ? '<button class="ed" id="wkAll">Show the whole week</button>' : L.length > hN ? '<button class="ed" id="wkMore">Show more</button>' : '') + '<button class="ed" data-goto="history">All history</button></div>';
  if ($('wkMore')) $('wkMore').onclick = () => { hN += 25; render(); };
  if ($('wkAll')) $('wkAll').onclick = () => { dSel = null; render(); };
  $('soonBox').hidden = !now;
  const fut = E.filter(t => t.d > T && inWs(t)), sn = fut.filter(t => t.d <= T + 7 && counts(t)).map(t => [t.d, rowH(t)]).concat(cfg.rep ? RX().list.filter(o => !o.t && o.st === 'next' && o.d <= T + 7 && rIn(o.r)).map(o => [o.d, occH(o, 1)]) : []).sort((a, b) => a[0] - b[0]);
  $('soon').innerHTML = (sn.length ? sn.map(x => x[1]).join('') : '<div class="empty">Nothing scheduled in the next 7 days.</div>') + '<button class="kv" data-goto="bills"><span>Bills and repeats</span><span class="pen">›</span></button>' + (fut.length > sn.length ? '<button class="kv" data-goto="planned"><span>All planned entries</span><b class="num">' + fut.length + '</b><span class="pen">›</span></button>' : '');
}
$('stick').onclick = () => { if (wOff) slide(document.querySelector('[data-v=week]'), wOff < 0 ? 1 : -1, () => { wOff = 0; dSel = null; render(); }); };

/* ---------------- history ---------------- */
let hMon = null, actN = 150, chipAt = ''; // a month number, 'all', or null for the current one
const HM = () => hMon == null ? mk(T) : hMon;
function setHist(m) { hMon = m === mk(T) ? null : m; actN = 150; }
function renderHist() {
  const q = $('q').value.trim().toLowerCase(), sel = HM(), ms = [];
  for (let m = mk(T); m >= mk(lo); m--) ms.push(m);
  $('months').innerHTML = '<button data-m="all" aria-pressed="' + (sel === 'all') + '">All years</button>' + ms.map(m => '<button data-m="' + m + '" aria-pressed="' + (sel === m) + '">' + mName(m, Math.floor(m / 12) === Math.floor(ms[0] / 12) ? { month: 'short' } : { month: 'short', year: 'numeric' }) + '</button>').join('');
  $('months').querySelectorAll('[data-m]').forEach(b => b.onclick = () => { setHist(b.dataset.m === 'all' ? 'all' : +b.dataset.m); renderHist(); });
  if (chipAt !== String(sel)) { const c = $('months').querySelector('[aria-pressed=true]'); if (c) $('months').scrollLeft = c.offsetLeft - $('months').offsetLeft - ($('months').clientWidth - c.offsetWidth) / 2; chipAt = String(sel); }
  let L = E.filter(t => t.d <= T && inWs(t));
  if (sel !== 'all') L = L.filter(t => inMon(t, sel));
  if (q) L = L.filter(t => (t.note + ' ' + t.cat + ' ' + catOf(t.cat).l + ' ' + who(t.by) + ' ' + Math.abs(t.a)).toLowerCase().includes(q));
  L.sort(newest);
  $('actSum').textContent = P(outOf(L)) + ' out · ' + P(inOf(L)) + ' in';
  $('act').innerHTML = daysH(L.slice(0, actN)) || '<div class="note">No entries match.</div>';
  const m = $('actMore'); m.innerHTML = (L.length > actN ? '<button class="ed" data-h="more">Show more</button><span>' + actN + ' of ' + L.length.toLocaleString() + '</span>' : '') + (q && sel !== 'all' ? '<button class="ed" data-h="all">Search all years</button>' : '');
  m.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { if (b.dataset.h === 'more') actN += 150; else setHist('all'); renderHist(); });
}
$('q').addEventListener('input', () => { actN = 150; renderHist(); });

/* ---------------- plan ---------------- */
const RULES = ['Over a cap? Take it from Wants, or skip it.', 'Gift or freelance money? Tithe first, the rest to savings, at most 10% to Wants.', 'Emergency fund: for health, repairs or no salary. Not for shopping.'];
const rulesOf = () => cfg.rules || RULES;
function renderPlan() {
  const inc = +cfg.income || 0, sum = (cfg.plan || []).reduce((s, p) => s + p[1], 0), tot = sum || 1;
  $('incAmt').textContent = P(inc);
  $('split').innerHTML = (cfg.plan || []).map(p => '<i style="width:' + (100 * p[1] / tot) + '%;background:' + (PC[p[2]] || '#ccc') + '"></i>').join('');
  $('legend').innerHTML = (cfg.plan || []).map((p, i) => '<button data-edit="plan" data-i="' + i + '"><span class="sw" style="background:' + (PC[p[2]] || '#ccc') + '"></span>' + esc(p[0]) + ' · ' + Math.round(100 * p[1] / (inc || tot)) + '%<b class="num">' + P(p[1]) + ' / mo</b><span class="pen">›</span></button>').join('') + '<button data-edit="plan-new" class="addl">+ Add a line</button>' + (sum !== inc && inc ? '<div class="note" style="padding:4px 0 0">' + (sum > inc ? 'The plan is ' + P(sum - inc) + ' more than money in.' : P(inc - sum) + ' is not planned yet.') + '</div>' : '');
  const nc = (cfg.cats || []).filter(c => wsOf(c) === WS).length;
  $('planCats').innerHTML = '<button class="kv" data-goto="cats"><span>Categories<small>names, envelopes' + (many() ? ', workspaces' : '') + '</small></span><b class="num">' + nc + '</b><span class="pen">›</span></button>';
  const AU = (cfg.auto || []).map((a, i) => [a, i]).filter(([a]) => (a[3] || 'shared') === WS);
  const autoWk = AU.map(x => x[0]).reduce((s, a) => s + (a[2] === 'wk' ? a[1] * 52 / 12 : a[1]), 0);
  $('auto').innerHTML = AU.map(([a, i]) => '<button class="kv" data-edit="auto" data-i="' + i + '"><span>' + esc(a[0]) + '</span><b class="num">' + P(a[1]) + ' / ' + (a[2] === 'wk' ? 'wk' : 'mo') + '</b><span class="pen">›</span></button>').join('') + (AU.length ? '<div class="kv"><span><small>About ' + P(autoWk) + ' a month in all</small></span></div>' : '<div class="empty">Nothing auto-sent here.</div>');
  $('funds').innerHTML = (cfg.funds || []).map((f, i) => { const p = f[2] ? Math.min(100, 100 * f[1] / f[2]) : 0; return '<button class="fund" data-edit="fund" data-i="' + i + '"><div class="h"><b>' + esc(f[0]) + '</b><span class="num">' + P(f[1]) + ' <span style="color:var(--mute)">of ' + P(f[2]) + '</span></span></div><div class="tr"><i style="width:' + p + '%"></i></div><div class="s' + (p >= 100 ? ' ok' : '') + '">' + esc(f[3] || '') + '</div></button>'; }).join('') + (cfg.fundsAsOf ? '<div class="note" style="padding:8px 14px">Balances as of ' + fmt(di(cfg.fundsAsOf), { month: 'short', day: 'numeric' }) + '. Tap a fund to update it.</div>' : '');
  $('rules').innerHTML = rulesOf().map(r => esc(r).replace(/^([^?:]{1,60}[?:])/, '<b>$1</b>')).join('<br>');
  renderPV();
}

/* ---------------- plan, first tab: envelopes as jars ---------------- */
let PV = 'env', jk = null, jm = 'wk', jd = 0, jt = 0, bMon = null, bSel = null;
const BM = () => bMon == null ? mk(T) : bMon;
function showPV(v) { jarSave(); PV = v; renderPV(); scrollTo(0, 0); }
document.querySelectorAll('#pvBar [data-pv]').forEach(b => b.onclick = () => showPV(b.dataset.pv));
function renderPV() {
  document.querySelectorAll('#pvBar [data-pv]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pv === PV));
  document.querySelectorAll('[data-pp]').forEach(x => { x.hidden = x.dataset.pp !== PV || (x.classList.contains('shOnly') && WS !== 'shared') || (x.classList.contains('autoOld') && !!cfg.rep); });
  const n = needs().length + unsure().length; $('pvN').hidden = !n; $('pvN').textContent = n;
  if (PV === 'env') renderJars(); else if (PV === 'bills') renderBills();
}
const JC = ['#8fe3c4', '#ffd569', '#9fcbff', '#ffaccb'];
function renderJars() {
  const L = envW(); if (!L.some(([e]) => e.k === jk)) { jk = (L.find(([e]) => e.cap) || L[0] || [{}])[0].k; jd = 0; }
  const have = e => fund(e, W0) + (e.k === jk && (e.cap || jd > 0) ? jd : 0), used = e => spentIn(e.k, T), H = L.reduce((s, [e]) => s + (e.cap || e.k === jk ? have(e) : 0), 0), U = L.reduce((s, [e]) => s + used(e), 0), C = L.reduce((s, [e]) => s + (e.cap ? carry(e, W0) : 0), 0), dl = W0 + 6 - T + 1, left = H - U;
  $('jHero').innerHTML = '<div class="s">Safe to spend' + (WS === 'shared' ? '' : ' for ' + esc(WSN[WS])) + ', ' + (dl === 1 ? 'last day' : dl + ' days left') + '</div><div class="big num">' + (left < 0 ? '−' : '') + P(left) + '</div><div class="s num">' + P(L.reduce((s, [e]) => s + (+e.cap || 0), 0) + (jm === 'all' ? jd : 0)) + ' a week' + (cfg.roll ? ', ' + (Math.abs(C) < .5 ? 'nothing' : sg(C)) + ' carried over' : '') + '</div>';
  $('jars').innerHTML = L.map(([e], i) => {
    const h = have(e), u = used(e), l = h - u, c = e.cap ? Math.max(0, Math.min(carry(e, W0), l)) : 0, top = Math.max(h, +e.cap || 0, 1), z = x => 92 * Math.max(0, Math.min(1, x / top));
    return '<button type="button" class="jar' + (!e.cap && !(e.k === jk && jd) ? ' off' : l < h * .2 ? ' low' : '') + '" data-j="' + esc(e.k) + '" aria-pressed="' + (e.k === jk) + '" style="--c:' + JC[i % 4] + '">' + (e.cap || h ? '<i class="liq r" style="height:' + z(l) + '%"></i><i class="liq" style="height:' + z(l - c) + '%"></i>' : '') + '<b>' + esc(e.n) + '</b><span class="tags">' + carryT(e, W0).map(x => '<i class="' + (x[0] === '−' ? 'neg' : '') + ' num">' + x + '</i>').join('') + '</span><span class="l num">' + (!e.cap && !h ? (u ? P(u) + ' spent' : 'Paused') : l < 0 ? P(l) + ' over' : P(l)) + '</span><span class="u num">' + (!e.cap && !h ? esc(e.note || 'no weekly budget') : (l < 0 ? 'had ' : 'left of ') + P(h)) + '</span></button>';
  }).join('') || '<div class="empty">No envelopes here yet.</div>';
  const [e, i] = L.find(([e]) => e.k === jk) || []; $('tune').hidden = !e; if (!e) return;
  const shown = jm === 'wk' && e.cap ? have(e) : (+e.cap || 0) + jd, m = $('tune').classList.contains('mv'), ot = L.filter(([x]) => x !== e && x.cap);
  $('tuneIn').innerHTML = '<div class="pm"><button type="button" data-pm="-50" aria-label="50 less">−</button><div><b class="num">' + P(shown) + '</b><small>' + esc(e.n) + (jm === 'wk' && e.cap ? ' this week' : ' each week') + '</small></div><button type="button" data-pm="50" aria-label="50 more">+</button></div>'
    + (e.cap && cfg.roll ? '<div class="seg"><button type="button" data-jm="wk" aria-pressed="' + (jm === 'wk') + '">Only this week</button><button type="button" data-jm="all" aria-pressed="' + (jm === 'all') + '">Every week</button></div>' : '')
    + (m && ot.length ? '<form class="mvf" id="mvF"><label class="peso">₱<input id="mvA" inputmode="decimal" aria-label="How much to move" placeholder="100"></label><label class="pk"><span class="k">to</span><select id="mvT" aria-label="Move to">' + ot.map(([x]) => '<option value="' + esc(x.k) + '">' + esc(x.n) + '</option>').join('') + '</select></label><button class="btn blue">Move</button></form>' : '')
    + '<div class="mini2">' + (e.cap && ot.length && cfg.roll ? '<button type="button" class="ed" id="mvB">' + (m ? 'Never mind' : 'Move money') + '</button>' : '') + (e.cap && Math.abs(carry(e, W0)) >= .5 ? '<button type="button" class="ed" id="zrB">Leave out ' + sg(carry(e, W0)) + '</button>' : '') + '<button type="button" class="ed" data-goto="env/' + encodeURIComponent(e.k) + '">Its entries</button><button type="button" class="ed" data-edit="env" data-i="' + i + '">Edit</button></div>';
  $('jars').querySelectorAll('[data-j]').forEach(b => b.onclick = () => { if (b.dataset.j !== jk) { jarSave(); jk = b.dataset.j; $('tune').classList.remove('mv'); renderJars(); } });
  $('tuneIn').querySelectorAll('[data-jm]').forEach(b => b.onclick = () => { jarSave(); jm = b.dataset.jm; renderJars(); });
  $('tuneIn').querySelectorAll('[data-pm]').forEach(b => b.onclick = () => { const all = jm === 'all' || !e.cap || !cfg.roll, from = all ? +e.cap || 0 : fund(e, W0); if (all) jm = 'all'; jd = r2(Math.max(-Math.max(0, from), jd + +b.dataset.pm)); clearTimeout(jt); jt = setTimeout(jarSave, 1200); renderJars(); });
  if ($('mvB')) $('mvB').onclick = () => { jarSave(); $('tune').classList.toggle('mv'); renderJars(); };
  if ($('zrB')) $('zrB').onclick = () => { jarSave(); plain({ do: 'adj', w: iso(W0), by: { [e.k]: -carry(e, W0) } }, e.n + ': last week left out'); toast('This week starts from its own budget'); };
  if ($('mvF')) $('mvF').onsubmit = ev => { ev.preventDefault(); const n = r2(parseFloat($('mvA').value.replace(/,/g, '')) || 100), to = ENV.find(x => x.k === $('mvT').value); if (!to || !(n > 0)) return; $('tune').classList.remove('mv'); plain({ do: 'adj', w: iso(W0), by: { [e.k]: -n, [to.k]: n } }, P(n) + ' moved from ' + e.n + ' to ' + to.n); toast('Moved ' + P(n, n % 1) + ' to ' + to.n + ' for this week'); };
}
// The + and − taps add up on the screen and become one change a moment later
function jarSave() {
  clearTimeout(jt); const e = ENV.find(x => x.k === jk), n = jd; jd = 0; if (!e || !n) return;
  if (jm === 'all' || !e.cap || !cfg.roll) plain({ do: 'cap', k: e.k, cap: r2((+e.cap || 0) + n), today: iso(T) }, e.n + ': ' + P((+e.cap || 0) + n) + ' a week');
  else plain({ do: 'adj', w: iso(W0), by: { [e.k]: n } }, e.n + ': ' + sg(n) + ' this week');
}
document.addEventListener('visibilitychange', () => { if (document.hidden && cfg) jarSave(); });

/* ---------------- plan, second tab: bills and repeats on a calendar ---------------- */
const rIn = r => wsOf(catOf(r.cat)) === WS, WDL = d => fmt(d, { weekday: 'long' });
const kilo = n => { n = Math.abs(n); return n >= 1000 ? (n / 1000).toFixed(n % 1000 >= 50 && n < 1e5 ? 1 : 0).replace(/\.0$/, '') + 'k' : String(Math.round(n)); };
const ordn = d => d + (d > 10 && d < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][d % 10] || 'th');
const howOften = r => { const d = di(r.on), q = dayOfR(r); return r.every === 'wk' ? 'Every ' + WDL(d) : r.every === '2wk' ? 'Every second ' + WDL(d) : r.every === 'yr' ? 'Every ' + fmt(d, { month: 'long', day: 'numeric' }) : 'Every month on the ' + (q >= 31 ? 'last day' : ordn(q)); };
const TICK = '<svg viewBox="0 0 24 24" role="img" aria-label="logged"><path d="M5 13l4 4L19 7"/></svg>';
function occH(o, ws) {
  const s = o.st, x = o.t ? o.t.a : o.x;
  return '<button type="button" class="row" data-rk="' + esc(o.r.k) + '" data-rd="' + o.d + '"><span class="dt ' + s + (x > 0 ? ' pay' : '') + '">' + (s === 'done' ? TICK : dd(o.d).getUTCDate()) + '</span><span class="m"><span class="a">' + esc(o.r.n) + '</span><span class="b">' + (s === 'done' ? (o.t.src === 'monefy' ? 'In Monefy, ' : 'Logged, ') + fmt(o.t.d, { weekday: 'short', month: 'short', day: 'numeric' }) : s === 'ask' ? 'Waiting for the amount' : s === 'same' ? 'Waiting for your answer' : s === 'check' ? 'Logs after you say it still runs' : s === 'due' ? 'Logs when this phone is online' : s === 'off' ? 'Paused' : (ws ? fmt(o.d, { weekday: 'short', month: 'short', day: 'numeric' }) : howOften(o.r)) + (o.r.vary ? ' · asks you' : '')) + '</span></span><span class="v num' + (x > 0 ? ' in' : '') + '">' + (!o.t && o.r.vary ? 'about ' : '') + (x > 0 ? '+' : ws ? '−' : '') + P(x, ws || (o.t && x % 1)) + '</span></button>';
}
function usual(r) { let b = null; for (const t of E) if (t.cat === r.cat && t.d <= T && words(t.note) === words(r.note || r.n) && (!b || t.d > b.d)) b = t; return b ? b.a : r.a; }
function asksH() {
  const sm = (n, x, s, c) => '<div class="row"><span class="dt" style="background:' + c + '">' + n[0] + '</span><span class="m"><span class="a">' + n + '</span><span class="b">' + s + '</span></span><span class="v num">' + P(x, 1) + '</span></div>', on = d => fmt(d, { weekday: 'short', month: 'short', day: 'numeric' });
  const u = unsure();
  return needs().map(o => {
    const at = ' data-ak="' + esc(o.r.k) + '" data-ad="' + o.d + '"', t = o.twin || o.maybe;
    if (o.st === 'ask') return '<div class="askc"><b>How much was ' + esc(o.r.n) + '?</b><p>' + (o.d === T ? 'It is due today.' : 'It was due ' + on(o.d) + '.') + (o.r.vary ? ' It is usually about ' + P(usual(o.r)) + '.' : ' Koban was not open for a while, so it did not log it.') + '</p><form class="askr"' + at + '><label class="peso">₱<input inputmode="decimal" aria-label="' + esc(o.r.n) + ' amount" placeholder="' + P(usual(o.r)).slice(1) + '"' + (o.r.vary ? '' : ' value="' + Math.abs(o.x) + '"') + '></label><button class="btn blue">Log it</button></form></div>';
    return '<div class="askc"><b>' + (o.twin ? 'Is this the same ' + esc(o.r.n) + ' payment?' : 'Is this the ' + esc(o.r.n) + ' due ' + on(o.d) + '?') + '</b><p>' + (o.twin ? 'It counts once until you answer.' : 'Koban has not logged it, in case it is.') + '</p><div class="card">' + (o.twin ? sm('Koban', o.t.a, on(o.t.d), 'var(--sky)') : sm('Repeat', o.x, 'due ' + on(o.d), 'var(--sky)')) + sm(t.src === 'monefy' ? 'Monefy' : 'Entry', t.a, on(t.d) + (t.note ? ' · ' + esc(t.note) : ''), 'var(--pink)') + '</div><div class="two"><button type="button" class="btn blue" data-same="1"' + at + '>Same payment</button><button type="button" class="btn" data-same="0"' + at + '>Two payments</button></div></div>';
  }).join('') + (u.length ? '<div class="askc sure"><b>' + (u.length === 1 ? 'Does this one still run?' : 'Do these ' + u.length + ' still run?') + '</b><p>They have no dates ahead in Monefy. Koban logs them only after you say yes.</p><div class="card">' + u.map(r => '<div class="row"><span class="m"><span class="a">' + esc(r.n) + '</span><span class="b">' + howOften(r) + ', ' + (r.a > 0 ? '+' : '') + P(amtOn(r, nextDate(r, T)), 1) + '</span></span><button type="button" class="ed yes" data-sure="1" data-ak="' + esc(r.k) + '">Yes</button><button type="button" class="ed" data-sure="0" data-ak="' + esc(r.k) + '">Ended</button></div>').join('') + '</div></div>' : '');
}
let dupAll = false;
function dupsH() {
  const L = doubles().filter(o => rIn(o.r)).sort((p, q) => q.twin.d - p.twin.d), n = dupAll ? L.length : 5; if (!L.length) return '';
  return '<h2>Counted once <small>' + cnt(L.length, 'double') + '</small></h2><div class="card">' + L.slice(0, n).map(o => {
    const at = ' data-ak="' + esc(o.r.k) + '" data-ad="' + o.d + '"', t = o.twin;
    return '<div class="row"><span class="m"><span class="a">' + esc(t.note || o.r.n) + '</span><span class="b">' + P(t.a, 1) + ', ' + fmt(t.d, { month: 'short', day: 'numeric' }) + '</span></span><button type="button" class="ed" data-dup="two"' + at + '>Count it</button><button type="button" class="ed" data-dup="rm"' + at + '>Remove</button></div>';
  }).join('') + (L.length > n ? '<button type="button" class="kv" data-dup="all"><span>Show all ' + L.length + '</span><span class="pen">›</span></button>' : '') + '</div><p class="note">Koban had already logged these payments, so only its own entries count.</p>';
}
const canBM = dir => { const L = RP().map(r => mk(di(r.on))); return dir < 0 ? BM() > Math.min(mk(T), ...L) : BM() < mk(T) + 12; };
const stepBM = dir => { bMon = BM() + dir; if (bMon === mk(T)) bMon = null; bSel = null; render(); };
function renderBills() {
  const m = BM(), a = M1(m), z = M1(m + 1) - 1, all = RX().list.filter(o => rIn(o.r)), L = all.filter(o => o.d >= a && o.d <= z && o.st !== 'off'), out = L.filter(o => o.x < 0), val = o => Math.abs(o.t ? o.t.a : o.x), tot = out.reduce((s, o) => s + val(o), 0), done = out.filter(o => o.st === 'done').reduce((s, o) => s + val(o), 0), mn = mName(m, { month: 'long' }), name = o => o.r.n;
  stepper($('bStep'), { name: mn, sub: String(Math.floor(m / 12)), type: 'month', val: iso(a).slice(0, 7), can: canBM, step: stepBM, move: $('bMove'), what: ['Previous month', 'Next month', 'Go to the month of'], pick: v => { const q = mk(di(v + '-01')); bMon = null; while (canBM(Math.sign(q - BM())) && BM() !== q) bMon = BM() + Math.sign(q - BM()); if (bMon === mk(T)) bMon = null; bSel = null; render(); } });
  const typing = $('asks').contains(document.activeElement) && document.activeElement.tagName === 'INPUT', ah = asksH(); if (!typing) $('asks').innerHTML = ah; // never under someone's fingers
  $('bHero').innerHTML = '<div class="s">' + (tot - done > .5 ? 'Still to go out in ' + mn : out.length ? 'All of ' + mn + ' is logged' : 'Nothing goes out in ' + mn) + '</div><div class="big num">' + P(tot - done > .5 ? tot - done : tot) + '</div><div class="meter"><i style="width:' + (tot ? 100 * done / tot : 0) + '%"></i></div><div class="s num">' + P(done) + ' of ' + P(tot) + ' is logged</div>';
  const by = {}; L.forEach(o => (by[o.d] = by[o.d] || []).push(o));
  if (bSel == null || bSel < a || bSel > z) bSel = (L.find(o => o.st === 'ask' || o.st === 'same') || L.find(o => o.d >= T) || { d: T >= a && T <= z ? T : a }).d;
  let h = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => '<u>' + x + '</u>').join('') + '<span></span>'.repeat(dow(a));
  for (let d = a; d <= z; d++) {
    const x = by[d] || [], pay = x.filter(o => o.x > 0).reduce((s, o) => s + val(o), 0), go = x.filter(o => o.x < 0).reduce((s, o) => s + val(o), 0), c = !x.length ? '' : ' has ' + (x.some(o => /ask|same/.test(o.st)) ? 'ask' : x.every(o => o.st === 'done') ? 'done' : pay ? 'pay' : 'next');
    h += '<button type="button" class="' + (d === T ? 'now' : '') + c + '" data-bd="' + d + '" aria-pressed="' + (d === bSel) + '" aria-label="' + fmt(d, { weekday: 'long', month: 'long', day: 'numeric' }) + (x.length ? ', ' + esc(x.map(name).join(', ')) : '') + '"><span>' + dd(d).getUTCDate() + '</span>' + (x.length ? '<em class="num">' + (go ? kilo(go) : '+' + kilo(pay)) + '</em>' : '') + '</button>';
  }
  $('cal').innerHTML = h; const S1 = by[bSel] || [];
  $('bDay').innerHTML = '<h2>' + fmt(bSel, { weekday: 'long', month: 'long', day: 'numeric' }) + '</h2><div class="card">' + (S1.map(o => occH(o)).join('') || '<div class="empty">Nothing repeats on this day.</div>') + '</div>';
  $('bDup').innerHTML = dupsH();
  const seen = RP().filter(r => rIn(r) && (!r.end || di(r.end) >= T)).map(r => [r, nextDate(r, T) || 0]).sort((p, q) => (p[0].off || 0) - (q[0].off || 0) || p[1] - q[1]), mo = seen.filter(([r]) => !r.off && r.a < 0).reduce((s, [r]) => s - r.a * (r.split ? 1 : { wk: 52 / 12, '2wk': 26 / 12, mo: 1, yr: 1 / 12 }[r.every]), 0);
  $('bAll').innerHTML = seen.map(([r, d]) => '<button type="button" class="kv" data-rk="' + esc(r.k) + '" data-rd="' + d + '"><span>' + esc(r.n) + '<small>' + (r.off ? 'Paused' : howOften(r)) + (r.vary ? ' · asks you' : '') + (r.sure === 0 ? ' · not confirmed' : '') + '</small></span><b class="num">' + (r.vary ? 'about ' : '') + (r.a > 0 ? '+' : '') + P(amtOn(r, d || T)) + '</b><span class="pen">›</span></button>').join('') + (seen.length ? '<div class="kv"><span><small>About ' + P(mo) + ' goes out a month</small></span></div>' : '<div class="empty">No repeats here yet. Add one, or choose Repeats when you add an entry.</div>');
  $('cal').querySelectorAll('[data-bd]').forEach(b => b.onclick = () => { bSel = +b.dataset.bd; renderBills(); });
  if (!typing) wireAsks();
}
const occAt = b => RX().list.find(o => o.r.k === b.dataset.ak && o.d === +b.dataset.ad);
function wireAsks() {
  const A = $('asks');
  A.querySelectorAll('.askr').forEach(f => f.onsubmit = async e => {
    e.preventDefault(); const o = occAt(f), i = f.querySelector('input'), v = r2(parseFloat(i.value.replace(/[₱,\s]/g, ''))); if (!o || o.t) return render();
    if (!(v > 0)) { toast('Type how much it was.'); i.focus(); return; }
    i.blur(); const how = await fate(await enq(repRow(o.r, o.d, v * Math.sign(o.r.a)))); toast(how === 'waits' ? LATER() : 'Logged ' + o.r.n + ', ' + P(v, v % 1));
  });
  A.querySelectorAll('[data-same]').forEach(b => b.onclick = () => {
    const o = occAt(b), t = o && (o.twin || o.maybe); if (!t) return render();
    if (b.dataset.same === '0') { plain({ do: 'rep', k: o.r.k, put: [['two', t.id, 1]] }, o.r.n + ': two payments').then(() => { if (!o.t) logDue(); }); toast('Both are counted'); }
    else if (o.twin) { plain({ do: 'rep', k: o.r.k, put: [['same', o.key, t.id]] }, o.r.n + ': the same payment'); toast('Counted once, at ' + P(o.t.a, 1), 'Undo', () => plain({ do: 'rep', k: o.r.k, put: [['same', o.key, null]] }, o.r.n + ': not answered')); }
    else { plain({ do: 'rep', k: o.r.k, put: [['link', o.key, t.id]] }, o.r.n + ': already paid'); toast('Counted once, at ' + P(t.a, 1)); }
  });
  A.querySelectorAll('[data-sure]').forEach(b => b.onclick = async () => {
    const r = RP().find(x => x.k === b.dataset.ak); if (!r) return render();
    if (b.dataset.sure === '1') { const d = nextDate(r, Math.max(T, di(r.on))); await plain({ do: 'rep', k: r.k, set: { sure: null, on: iso(d) } }, r.n + ' still runs'); toast(r.n + ' is on, next ' + fmt(d, { weekday: 'short', month: 'short', day: 'numeric' })); logDue(); }
    else { await plain({ do: 'rep', k: r.k, drop: 1 }, r.n + ' ended'); toast(r.n + ' is off the list', 'Undo', () => plain({ do: 'rep', k: r.k, new: r }, r.n + ' back')); }
  });
}
$('bDup').onclick = e => {
  const b = e.target.closest('[data-dup]'); if (!b) return; if (b.dataset.dup === 'all') { dupAll = true; return renderBills(); }
  const o = occAt(b), t = o && o.twin; if (!t) return render(); const day = d => fmt(d, { weekday: 'short', month: 'short', day: 'numeric' });
  if (b.dataset.dup === 'two') { plain({ do: 'rep', k: o.r.k, put: [['two', t.id, 1], ['same', o.key, null]] }, o.r.n + ': two payments'); return toast('Both are counted', 'Undo', () => plain({ do: 'rep', k: o.r.k, put: [['two', t.id, null], ['same', o.key, o.said ? t.id : null]] }, o.r.n + ': counted once')); }
  askRep({ t: 'Remove this double?', what: (t.note || o.r.n) + ', ' + (t.a > 0 ? '+' : '−') + P(t.a, 1) + ', ' + day(t.d), why: 'It comes out of your history on ' + phones() + '. Koban’s own entry from ' + day(o.t.d) + ' stays, and your totals stay the same.', no: 'Keep it', yes: 'Yes, remove it', fn: async () => {
    const row = rowNow(t.id); if (!row) return; const how = await fate(await enq({ op: 'del', id: t.id })); if (how === 'noted' || how === 'no') return toast('See the note at the top.');
    toast('Removed the double', 'Undo', () => enq({ op: 'add', id: t.id, row }));
  } });
};
$('repNew').onclick = () => openRep();
document.addEventListener('click', e => { const b = e.target.closest('[data-rk]'); if (b) openRep(b.dataset.rk, +b.dataset.rd); });
swiper($('bMove'), $('bMove'), canBM, stepBM);

/* one repeat: add it, or change it for one date or from there on */
const EVERY = [['wk', 'Weekly'], ['2wk', 'Every 2 weeks'], ['mo', 'Monthly'], ['yr', 'Yearly']];
let RS = null;
function openRep(k, d) {
  tick(); const r = k && RP().find(x => x.k === k); if (k && !r) return;
  const o = r && RX().list.find(x => x.r === r && x.d === d), past = o && o.st === 'done', at = r ? (past || !o && d < T ? nextDate(r, Math.max(d + 1, T)) : d) : T;
  RS = r ? { r, o, past, d: at, one: false, n: r.n, amt: String(Math.abs(r.a)), inc: r.a > 0, cat: r.cat, w: r.w || '', every: r.every, on: iso(at || T), vary: !!r.vary, split: !!r.split } : { n: '', amt: '', inc: false, cat: (cfg.cats.find(c => wsOf(c) === WS && !c.env && !(cfg.inc || []).includes(c.n)) || cfg.cats[0]).n, w: '', every: 'mo', on: iso(T), vary: false, split: false };
  $('rep').classList.remove('ask'); drawRep(); openS($('rep'));
}
function drawRep() {
  const s = RS, r = s.r, o = s.o, day = s.d && fmt(s.d, { month: 'short', day: 'numeric' }), up = r && s.d && !r.off, inc = n => (cfg.inc || []).includes(n), cs = (cfg.cats || []).filter(c => inc(c.n) === s.inc || c.n === s.cat), en = ENV.find(e => e.k === catOf(s.cat).env);
  const sg3 = (id, L, v) => '<div class="seg" data-seg="' + id + '">' + L.map(([k, t]) => '<button type="button" data-v="' + k + '" aria-pressed="' + (k === String(v)) + '">' + t + '</button>').join('') + '</div>', swt = (id, on, t, u) => '<button type="button" class="swt" data-swt="' + id + '" aria-pressed="' + on + '"><span>' + t + '<small>' + u + '</small></span><i></i></button>';
  const rule = { every: s.every, on: s.on, day: r && r.day && s.on === iso(s.d || 0) ? r.day : 0 };
  $('repT').textContent = r ? r.n : 'New repeat';
  $('repF').innerHTML = (past => past ? '<div class="mini"><button type="button" class="ed" data-t="' + esc(o.t.id) + '">Open the ' + fmt(o.t.d, { month: 'short', day: 'numeric' }) + ' entry</button></div>' : '')(s.past)
    + (up && !s.past && !r.split ? sg3('one', [['true', 'Only ' + day], ['false', 'From ' + day + ' on']], s.one) : '')
    + '<label class="lb">' + (s.split && !s.one ? 'Total for the month' : s.vary && !s.one ? 'Usual amount' : 'Amount') + '<span class="peso">₱<input name="amt" inputmode="decimal" autocomplete="off" value="' + esc(s.amt) + '" placeholder="0"></span></label>'
    + (s.one ? '' : sg3('inc', [['false', 'Goes out'], ['true', 'Comes in']], s.inc)
      + '<label class="lb">Name<input name="n" maxlength="60" value="' + esc(s.n) + '" placeholder="Rent"></label>'
      + sg3('every', EVERY, s.every)
      + '<div class="row2"><label class="lb">' + (r ? 'Next date' : 'First date') + '<input type="date" name="on" min="' + iso(T) + '" value="' + s.on + '"></label><label class="lb">Wallet<select name="w">' + wallets(s.w) + '</select></label></div>'
      + '<label class="lb">Category<select name="cat">' + SP.map(({ k: w }) => { const L = cs.filter(c => wsOf(c) === w); return L.length ? '<optgroup label="' + esc(WSN[w]) + '">' + L.map(c => '<option value="' + esc(c.n) + '"' + (c.n === s.cat ? ' selected' : '') + '>' + esc(c.l) + '</option>').join('') + '</optgroup>' : ''; }).join('') + '</select></label>'
      + swt('vary', s.vary, 'The amount changes', s.vary ? 'Koban asks you each time' : 'Koban logs it by itself')
      + (s.every === 'wk' && !s.vary ? swt('split', s.split, 'Share a monthly total', 'Splits it over that month’s ' + WDL(di(s.on)) + 's') : '')
      + '<p class="why">' + howOften(rule) + (en && !s.inc && isBillR(rule) ? '. Counts here, not in the ' + esc(en.n) + ' envelope' : '') + '.</p>')
    + '<button class="btn blue wide" type="submit">' + (r ? 'Save changes' : 'Add it') + '</button>'
    + (r ? '<div class="two">' + (r.off ? '<button type="button" class="btn" data-ra="on">Start it again</button>' : (up && !s.past ? '<button type="button" class="btn" data-ra="skip">Skip ' + day + '</button>' : '') + '<button type="button" class="btn" data-ra="pause">Pause it</button>') + '</div><button type="button" class="stopb" data-ra="stop">Stop this repeat</button>' : '');
}
{
  const f = $('repF'), rd = () => { ['n', 'amt', 'on', 'w', 'cat'].forEach(k => { if (f.elements[k]) RS[k] = f.elements[k].value; }); };
  f.addEventListener('change', e => { if (e.target.name === 'on' || e.target.name === 'cat') { rd(); if (!RS.on) RS.on = iso(T); drawRep(); } });
  f.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v) { rd(); const k = b.parentElement.dataset.seg; RS[k] = k === 'every' ? b.dataset.v : b.dataset.v === 'true'; if (k === 'one') RS.amt = String(Math.abs(RS.one ? (RS.o && RS.o.t ? RS.o.t.a : amtOn(RS.r, RS.d)) : RS.r.a)); if (k === 'inc') { const L = (cfg.cats || []).filter(c => (cfg.inc || []).includes(c.n) === RS.inc); if (!L.some(c => c.n === RS.cat) && L.length) RS.cat = (L.find(c => wsOf(c) === WS) || L[0]).n; } if (RS.every !== 'wk') RS.split = false; drawRep(); }
    else if (b.dataset.swt) { rd(); RS[b.dataset.swt] = !RS[b.dataset.swt]; if (RS.vary) RS.split = false; drawRep(); }
    else if (b.dataset.ra) repDo(b.dataset.ra);
  });
  f.onsubmit = e => { e.preventDefault(); rd(); repSave(); };
  $('repNo').onclick = () => { if (ask.back) $('rep').classList.remove('ask'); else closeS(); }; $('repYes').onclick = () => { const f = ask && ask.fn; ask = null; closeS(); if (f) f(); };
}
// A question before anything is removed. back: there is a form under it to go back to.
let ask = null;
function askRep(q) {
  ask = q; ['askT', 'repWhat', 'repWhy', 'repNo', 'repYes'].forEach((id, i) => { $(id).textContent = [q.t, q.what, q.why, q.no, q.yes][i]; });
  $('rep').classList.add('ask'); if (!$('rep').classList.contains('on')) openS($('rep')); $('rep').querySelector('.panel').scrollTop = 0;
}
const newKey = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const snap = r => { const { skip, one, link, same, two, ...x } = r; return x; }; // the rule without its per-date notes
// The entries dated ahead for rule r from day d on. They go once the rule changes, as Koban's own dates take over, but only after a yes.
function aheadOf(r, d) { let hi = T; for (const t of E) if (t.d > hi) hi = t.d; return matchUp([r], Math.max(d, T + 1) - 3, hi).list.filter(o => o.t && o.t.d > T && o.d >= d).map(o => o.t).sort((p, q) => p.d - q.d); }
function aheadSay(L) {
  const day = d => fmt(d, { month: 'short', day: 'numeric', year: 'numeric' }), many = L.length > 1;
  return cnt(L.length, 'entry') + ' dated ahead' + (L.every(t => t.src === 'monefy') ? ' by Monefy' : '') + (many ? ', from ' + day(L[0].d) + ' to ' + day(L[L.length - 1].d) + ', come' : ', for ' + day(L[0].d) + ', comes') + ' out of Koban on ' + phones() + '.';
}
// From day d on, r is replaced by the rule `next` (or by nothing), and the entries dated ahead in L go. What came before
// stays exactly as it was. Gives back the plan change and a way to undo all of it.
async function turn(r, d, next, what, L) {
  const old = JSON.parse(JSON.stringify(r)), fresh = di(r.on) >= d, rows = L.map(t => rowNow(t.id)).filter(Boolean); rows.forEach(x => enq({ op: 'del', id: x.id }));
  const o = await plain({ do: 'rep', k: r.k, was: snap(r), ...(fresh ? { drop: 1 } : { set: { end: iso(d - 1) } }), ...(next ? { new: next } : {}) }, what);
  return { o, undo: async () => {
    if (next) await plain({ do: 'rep', k: next.k, drop: 1 }, old.n + ' as it was'); await plain({ do: 'rep', k: old.k, ...(fresh ? { new: old } : { set: { end: old.end || null } }) }, old.n + ' back');
    rows.forEach(x => { if (!byId.has(x.id)) enq({ op: 'add', id: x.id, row: x }); });
  } };
}
async function repSave() {
  const s = RS, r = s.r, v = r2(parseFloat(String(s.amt).replace(/[₱,\s]/g, ''))); if (!(v > 0)) { toast('Type an amount first.'); return; }
  if (s.one) {
    const x = v * Math.sign(r.a), o = s.o; closeS();
    if (o && o.t) enq({ op: 'upd', id: o.t.id, ch: { amount: x, orig: x } });
    const how = await fate(await plain({ do: 'rep', k: r.k, put: [['one', iso(s.d), x], ...(o && o.t && !o.own ? [['link', iso(s.d), o.t.id]] : [])] }, r.n + ': ' + P(v, 1) + ' on ' + iso(s.d))); return toast(how === 'waits' ? LATER() : 'Changed for ' + fmt(s.d, { month: 'short', day: 'numeric' }) + ' only');
  }
  if (!s.n.trim()) { toast('It needs a name.'); return; } if (!CAT[s.cat]) { toast('Pick a category first.'); return; }
  const on = Math.max(di(s.on), T), q = { k: newKey(), n: s.n.trim(), cat: s.cat, a: s.inc ? v : -v, w: s.w, every: s.every, on: iso(on) };
  if (s.vary) q.vary = 1; if (s.split && s.every === 'wk' && !s.vary) q.split = 1; if (s.every === 'mo') q.day = r && r.every === 'mo' && s.on === iso(s.d) ? dayOfR(r) : dd(on).getUTCDate();
  if (r && r.note && r.n === q.n) q.note = r.note; if (r && r.off) q.off = 1; if (r && r.sure === 0) delete q.sure;
  if (r) { const keep = ['n', 'cat', 'a', 'every', 'vary', 'split'].every(k => (r[k] || 0) === (q[k] || 0)) && (r.w || '') === q.w && s.on === iso(s.d) && r.sure !== 0; if (keep) return closeS(); }
  const say = q.n + ', ' + P(v, v % 1) + ', ' + howOften(q).toLowerCase(), from = fmt(on, { month: 'short', day: 'numeric' }), d = Math.min(s.d || on, on), L = r ? aheadOf(r, d) : [];
  const go = async () => {
    const x = r && await turn(r, d, q, say, L), how = await fate(x ? x.o : await plain({ do: 'rep', k: q.k, new: q }, say)); bSel = null;
    if (x && on > T && how !== 'noted' && how !== 'no') toast('Changed from ' + from + ' on', 'Undo', x.undo); else toast(how === 'waits' ? LATER() : r ? 'Changed from ' + from + ' on' : 'Added. ' + howOften(q)); if (on <= T) logDue();
  };
  if (!L.length) { closeS(); return go(); }
  askRep({ t: 'Change ' + r.n + ' from ' + from + ' on?', what: say, why: aheadSay(L) + (q.off ? '' : q.vary ? ' Koban asks for the amount each time instead.' : ' Koban logs the payment itself instead.') + ' What is already in your history stays.', no: 'Go back', yes: 'Change it and remove ' + cnt(L.length, 'entry'), back: 1, fn: go });
}
async function repDo(a) {
  const { r, o, d } = RS, day = fmt(d || T, { month: 'short', day: 'numeric' }), from = d || T, L = a === 'pause' || a === 'stop' ? aheadOf(r, from) : [], plus = L.length ? ' and remove ' + cnt(L.length, 'entry') : '', what = r.n + ', ' + howOften(r).toLowerCase();
  const done = (x, say) => toast(say, 'Undo', x.undo);
  if (a === 'stop') return askRep({ t: 'Stop this repeat?', what, why: 'Koban stops logging it. ' + (L.length ? aheadSay(L) + ' ' : '') + 'What is already in your history stays.', no: 'Keep it', yes: plus ? 'Stop it' + plus : 'Yes, stop it', back: 1, fn: async () => done(await turn(r, from, null, r.n + ' stopped', L), r.n + ' is stopped') });
  if (a === 'pause') {
    const go = async () => done(await turn(r, from, { ...snap(r), k: newKey(), on: iso(nextDate(r, from) || T), end: undefined, off: 1 }, r.n + ' paused', L), r.n + ' is paused');
    if (L.length) return askRep({ t: 'Pause this repeat?', what, why: aheadSay(L) + ' Koban logs nothing until you start it again. What is already in your history stays.', no: 'Go back', yes: 'Pause it' + plus, back: 1, fn: go }); closeS(); return go();
  }
  if (a === 'skip') {
    const row = o && o.t && rowNow(o.t.id), key = iso(d), go = async () => {
      await plain({ do: 'rep', k: r.k, put: [['skip', key, 1]] }, r.n + ' skipped on ' + key); if (row) enq({ op: 'del', id: row.id });
      toast(r.n + ' skipped on ' + day, 'Undo', async () => { if (row) await enq({ op: 'add', id: row.id, row }); plain({ do: 'rep', k: r.k, put: [['skip', key, null]] }, r.n + ' not skipped'); });
    };
    if (row) return askRep({ t: 'Skip ' + r.n + ' on ' + day + '?', what: (o.t.note || r.n) + ', ' + (o.t.a > 0 ? '+' : '−') + P(o.t.a, 1) + ', ' + fmt(o.t.d, { weekday: 'short', month: 'short', day: 'numeric' }), why: 'This entry comes out of Koban on ' + phones() + '. The other dates stay.', no: 'Go back', yes: 'Skip it and remove 1 entry', back: 1, fn: go }); closeS(); return go();
  }
  closeS();
  if (a === 'on') { const q = nextDate(r, T); await plain({ do: 'rep', k: r.k, set: { off: null, on: iso(q) } }, r.n + ' started again'); toast(r.n + ' is on, next ' + fmt(q, { month: 'short', day: 'numeric' })); logDue(); }
}

/* ---------------- trends ----------------
   Everyone's money as one: every workspace the plan has, so Trends and the screens it opens have no switcher.
   Money sent to someone (group wife, in the receiver's workspace) fills that person's envelopes. It is written down once, as
   out, and counts as spent as long as nobody logs what it bought. What the receiver does log from those envelopes is the
   same money again, so sentTwice() is the part of a month's sends to leave out. L is one month's entries. */
function sentTwice(L) {
  const S = {}, O = {};
  L.forEach(t => { if (t.a >= 0 || !counts(t)) return; const c = catOf(t.cat), k = wsOf(c), z = c.grp === 'wife' ? S : envOf(t) ? O : null; if (z && k !== 'shared') z[k] = (z[k] || 0) - t.a; });
  return Object.keys(S).reduce((x, k) => x + Math.min(S[k], O[k] || 0), 0);
}
function renderTrends() {
  const L = E.filter(t => t.d <= T && counts(t)), sel = TM(), cur = mk(T), endM = sel < cur - 11 ? sel : cur;
  monStep($('trStep'), document.querySelector('[data-v=trends]'));
  const ms = []; for (let k = 11; k >= 0; k--) ms.push({ k: endM - k, i: 0, o: 0, L: [] });
  L.forEach(t => { const z = ms[mk(t.d) - endM + 11]; if (z) { if (t.a > 0) z.i += t.a; else z.o -= t.a; z.L.push(t); } });
  ms.forEach(z => z.o -= z.x = sentTwice(z.L));
  const typ = ms.filter(z => z.k !== cur).map(z => z.o).sort((a, b) => a - b), med = typ[Math.floor(typ.length / 2)] || 1;
  const mx = Math.max(...ms.map(z => Math.max(z.i, z.o)), 1), cap = Math.min(mx, med * 2.2);
  $('cols').innerHTML = ms.map(z => '<button type="button" data-m="' + z.k + '" aria-pressed="' + (z.k === sel) + '" aria-label="' + mName(z.k) + ', ' + P(z.i) + ' in, ' + P(z.o) + ' out"><span><i style="height:' + Math.min(100, 100 * z.i / cap) + '%;background:var(--mint)"></i><i style="height:' + Math.min(100, 100 * z.o / cap) + '%;background:' + (z.o > z.i ? 'var(--tom)' : 'var(--ink)') + '"></i></span>' + mName(z.k, { month: 'narrow' }) + '</button>').join('');
  $('cols').querySelectorAll('button').forEach(b => b.onclick = () => { tMon = +b.dataset.m === cur ? null : +b.dataset.m; render(); });
  const last = ms.find(z => z.k === sel), mn = mName(sel, { month: 'long' }), so = sel === cur;
  $('trHead').textContent = last.o > last.i ? mn + (so ? ' is ' : ' ended ') + P(last.o - last.i) + ' over income' + (so ? ' so far' : '') : mn + (so ? ' is ' : ' ended ') + P(last.i - last.o) + ' ahead' + (so ? ' so far' : '');
  $('monName').textContent = mn;
  $('avg').textContent = 'A typical month: ' + P(med) + ' out. Tap a month to open it. Very tall bars are cut short.';
  const g = {}; last.L.forEach(t => { if (t.a < 0) { const k = catOf(t.cat).grp; g[k] = (g[k] || 0) - t.a; } }); if (last.x) g.wife -= last.x;
  const gs = Object.entries(g).filter(x => x[1] > .004).sort((a, b) => b[1] - a[1]), gm = gs.length ? gs[0][1] : 1, gt = gs.reduce((s, x) => s + x[1], 0);
  $('decTot').textContent = P(gt) + ' out';
  $('where').innerHTML = (gs.map(([k, v]) => '<button class="hb" data-goto="grp/' + encodeURIComponent(k) + '"><span>' + esc(GN[k] || k) + '</span><span class="tr"><i style="width:' + (100 * v / gm) + '%;background:' + (GC[k] || GC.other) + '"></i></span><b class="num">' + P(v) + '</b></button>').join('') || '<div class="empty">Nothing spent in ' + mn + '.</div>') + '<button class="kv" data-goto="month"><span>All ' + mn + ' entries</span><span class="pen">›</span></button>';
  const vs = ENV.filter(e => e.cap > 0).map(e => [e, E.filter(t => envOf(t) === e.k && t.a < 0 && counts(t) && t.d >= W0 - 56 && t.d < W0).reduce((x, t) => x - t.a, 0) / 8]);
  const vm = Math.max(1, ...vs.map(([e, s]) => Math.max(e.cap, s)));
  $('vs').innerHTML = vs.map(([e, s]) => '<button class="hb" data-goto="env/' + encodeURIComponent(e.k) + '"><span>' + esc(e.n) + '</span><span class="tr"><i style="width:' + (100 * s / vm) + '%;background:' + (s > e.cap ? 'var(--tom)' : 'var(--sky)') + '"></i><u style="left:' + (100 * e.cap / vm) + '%"></u></span><b class="num">' + P(s) + '</b></button>').join('') + '<div class="note" style="padding:4px 14px 8px">The dark tick is the weekly cap. Red means the average runs over it.</div>';
  const tw = {}; E.filter(t => !php(t) && t.a < 0).forEach(t => { const k = t.acct; tw[k] = tw[k] || { n: 0, php: 0, last: 0 }; tw[k].n++; tw[k].php -= t.a; tw[k].last = Math.max(tw[k].last, t.d); });
  $('trips').innerHTML = Object.entries(tw).map(([k, v]) => '<button class="kv" data-goto="trip/' + encodeURIComponent(k) + '"><span>' + esc(k) + '<small>' + cnt(v.n, 'entry') + ' · last ' + fmt(v.last, { month: 'short', year: 'numeric' }) + '</small></span><b class="num">' + P(v.php) + '</b><span class="pen">›</span></button>').join('') || '<div class="empty">No trip wallets.</div>';
}

/* ---------------- one level down: an envelope, a group, a category, a trip, what is planned ---------------- */
let dN = 40;
const PARENT = { env: 'week', planned: 'week', cats: 'plan', cat: 'plan', grp: 'trends', trip: 'trends', month: 'trends' };
function renderDetail() {
  const [type, id] = where(), box = $('dBody'), mv = $('dMove');
  const twiceN = x => x ? '<br>' + P(x) + ' more was sent and is in what was logged from it' : '';
  let title = '', edit = null, step = null, head = '', L = [], none = 'Nothing here.';
  const big = (v, s, bar, cls) => '<div class="card pad sumc ' + (cls || '') + '"><div class="big num">' + v + '</div><div class="ss">' + s + '</div>' + (bar == null ? '' : '<div class="bar"><i style="width:' + Math.max(0, Math.min(100, bar)) + '%"></i></div>') + '</div>';
  if (type === 'env') {
    const i = ENV.findIndex(e => e.k === id), e = ENV[i]; if (!e) { if (!hopping) go('week'); return; }
    title = e.n; edit = ['env', i]; step = weekStep;
    L = E.filter(t => envOf(t) === e.k && t.d >= V0() && t.d <= weekEnd()).sort(newest);
    const s = outOf(L), f = fund(e, V0()), l = f - s, ct = carryT(e, V0());
    head = big(e.cap ? P(l) + (l < 0 ? ' over' : ' left') : P(s) + ' spent', (e.cap ? P(s) + ' of ' + P(f) + ' · ' : 'Paused · ') + 'from ' + esc(e.w || 'no wallet') + (ct.length ? '<br>' + P(capAt(e, V0())) + ' a week, ' + ct.join(', ') : '') + (e.note ? '<br>' + esc(e.note) : ''), e.cap ? (f > 0 ? 100 * s / f : 100) : null, e.cap && l < 0 ? 'over' : '') + '<button class="btn blue wide" id="dAdd">− Add to ' + esc(e.n) + '</button>';
    none = 'Nothing in this envelope ' + (wOff ? 'that week.' : 'this week.');
  } else if (type === 'grp') {
    title = GN[id] || id; step = monStep;
    L = E.filter(t => t.d <= T && counts(t) && t.a < 0 && catOf(t.cat).grp === id && inMon(t, TM())).sort(newest);
    const c = {}, x = id === 'wife' ? sentTwice(E.filter(t => t.d <= T && inMon(t, TM()))) : 0; L.forEach(t => c[t.cat] = (c[t.cat] || 0) - t.a);
    head = big(P(outOf(L) - x), 'out in ' + mName(TM()) + twiceN(x)) + '<div class="card">' + Object.entries(c).sort((a, b) => b[1] - a[1]).map(([n, v]) => '<button class="kv" data-goto="cat/' + encodeURIComponent(n) + '"><span>' + esc(catOf(n).l) + '</span><b class="num">' + P(v) + '</b><span class="pen">›</span></button>').join('') + '</div>';
  } else if (type === 'cat') {
    const i = (cfg.cats || []).findIndex(c => c.n === id), c = catOf(id), en = ENV.find(e => e.k === c.env);
    title = c.l; if (i >= 0) edit = ['cat', i];
    L = E.filter(t => t.cat === id && t.d <= T).sort(newest); const o = outOf(L), n = inOf(L);
    head = big(o >= n ? P(o) + ' out' : P(n) + ' in', cnt(L.length, 'entry') + inWsN(wsOf(c)) + (en ? ' · ' + esc(en.n) : ''));
  } else if (type === 'month') {
    title = 'All entries'; step = monStep; L = E.filter(t => t.d <= T && inMon(t, TM())).sort(newest); const x = sentTwice(L);
    head = big(P(outOf(L) - x) + ' out', P(inOf(L)) + ' in · ' + cnt(L.length, 'entry') + twiceN(x));
  } else if (type === 'trip') {
    title = id || 'No wallet'; L = E.filter(t => !php(t) && t.acct === id).sort(newest);
    head = big(P(-L.filter(t => t.a < 0).reduce((s, t) => s + t.a, 0)), 'out in pesos · ' + cnt(L.length, 'entry'));
  } else if (type === 'planned') {
    title = 'Planned'; L = E.filter(t => t.d > T && inWs(t)).sort((a, b) => a.d - b.d); head = '<p class="note">' + cnt(L.length, 'entry') + ' dated after today' + (many() ? ' in ' + esc(WSN[WS]) : '') + '.</p>';
  } else if (type === 'cats') {
    title = 'Categories'; const used = {}; E.forEach(t => used[t.cat] = (used[t.cat] || 0) + 1);
    head = '<button class="btn mint wide" data-edit="cat-new">+ New category</button>' + SP.map(({ k: w }) => { const a = (cfg.cats || []).filter(c => wsOf(c) === w).sort((x, y) => (used[y.n] || 0) - (used[x.n] || 0)); return a.length ? (many() ? '<h2>' + esc(WSN[w]) + '</h2>' : '') + '<div class="card">' + a.map(c => { const en = ENV.find(e => e.k === c.env); return '<button class="kv" data-goto="cat/' + encodeURIComponent(c.n) + '"><i class="sw" style="background:' + (GC[c.grp] || GC.other) + '"></i><span>' + esc(c.l) + '<small>' + (en ? esc(en.n) : 'no envelope') + '</small></span><b class="num">' + (used[c.n] || 0).toLocaleString() + '</b><span class="pen">›</span></button>'; }).join('') + '</div>' : ''; }).join('');
    none = '';
  }
  $('dTitle').textContent = title;
  $('dEdit').hidden = !edit; if (edit) { $('dEdit').dataset.edit = edit[0]; $('dEdit').dataset.i = edit[1]; }
  $('dStep').hidden = !step; if (step) step($('dStep'), mv);
  box.innerHTML = head + (L.length ? daysH(L.slice(0, dN)) + (L.length > dN ? '<div class="more"><button class="ed" id="dMore">Show more</button><span>' + dN + ' of ' + L.length.toLocaleString() + '</span></div>' : '') : none ? '<div class="note">' + none + '</div>' : '');
  if ($('dMore')) $('dMore').onclick = () => { dN += 80; render(); };
  if ($('dAdd')) $('dAdd').onclick = () => openSheet('exp', ENV.some(e => e.k === id && e.cap > 0) ? id : '');
}
$('dBack').onclick = () => { if (st().d > 0) history.back(); else go(PARENT[where()[0]] || 'week'); };

/* ---------------- routing ----------------
   Every screen and every open sheet is one step of browser history, so the phone's back button closes a sheet, then leaves
   a detail screen, then a tab, and only then the app. state.d counts how many steps are below this one. */
const views = ['week', 'history', 'plan', 'trends'];
const st = () => history.state || {};
const curHash = () => { const h = location.hash.slice(1); return views.includes(h) || PARENT[h.split('/')[0]] ? h : 'week'; };
const where = () => { const h = curHash(), i = h.indexOf('/'); if (i < 0) return [h, '']; try { return [h.slice(0, i), decodeURIComponent(h.slice(i + 1))]; } catch (e) { return [h.slice(0, i), '']; } };
let shown = null, after = null, hopping = false;
function hop(n, fn) { const p = after; after = fn || p ? () => { p && p(); fn && fn(); } : null; if (!hopping) { hopping = true; history.go(n); } }
function put(h, d) { history.replaceState({ d }, '', '#' + h); route(); }
function go(h) {
  if (h === 'bills') { PV = 'bills'; bMon = bSel = null; h = 'plan'; }
  if (hopping) { const p = after; after = () => { p && p(); go(h); }; return; }
  if (st().sheet) return closeS(() => go(h));
  const cur = curHash(), d = st().d || 0;
  if (h === cur) { if (h === 'week') { wOff = 0; dSel = null; } if (h === 'trends') tMon = null; if (h === 'history') setHist(mk(T)); render(); scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (h === 'week') return d ? hop(-d, () => put(h, 0)) : put(h, 0);
  if (views.includes(h)) { if (d > 1) return hop(1 - d, () => put(h, 1)); if (d || cur !== 'week') return put(h, d); }
  history.replaceState(Object.assign({}, st(), { y: scrollY }), ''); history.pushState({ d: d + 1 }, '', '#' + h); route();
}
function route(y) {
  jarSave();
  const h = curHash(), [type] = where(), v = views.includes(h) ? h : 'detail', tab = v === 'detail' ? PARENT[type] : v;
  if (shown !== h) { dN = 40; if (v !== 'detail' && v !== 'week') hN = 15; }
  shown = h;
  document.querySelectorAll('section[data-v]').forEach(s => s.hidden = s.dataset.v !== v);
  document.querySelectorAll('nav a').forEach(a => a.setAttribute('aria-current', a.dataset.go === tab ? 'page' : 'false'));
  $('wsBar').hidden = v === 'trends' || v === 'detail' || !many();
  render(); scrollTo(0, y || 0);
}
let rq = 0;
function render() { if (!cfg) return; tick(); const h = curHash(); if (h === 'week') renderWeek(); else if (h === 'history') renderHist(); else if (h === 'plan') renderPlan(); else if (h === 'trends') renderTrends(); else renderDetail(); const n = needs().length + unsure().length; $('navN').hidden = !n; $('navN').textContent = n; }
const soon = () => { cancelAnimationFrame(rq); rq = requestAnimationFrame(render); };
history.scrollRestoration = 'manual';
addEventListener('hashchange', () => { if (cfg && !hopping && curHash() !== shown) route(); });
addEventListener('popstate', () => {
  hopping = false; if (!cfg) return;
  if (after) { const f = after; after = null; f(); return; }
  if (!st().sheet) hideAll(); else if (!document.querySelector('.sheet.on')) history.replaceState({ d: st().d }, '');
  if (curHash() !== shown) route(st().y);
});
document.querySelectorAll('nav a').forEach(a => a.onclick = e => { e.preventDefault(); go(a.dataset.go); });
[['week', canWeek, stepWeek], ['trends', canMon, stepMon]].forEach(([v, can, step]) => { const s = document.querySelector('[data-v=' + v + ']'); swiper(s, s, can, step); });
swiper($('dMove'), $('dMove'), d => { const t = where()[0]; return t === 'env' ? canWeek(d) : (t === 'grp' || t === 'month') && canMon(d); }, d => where()[0] === 'env' ? stepWeek(d) : stepMon(d));
swiper($('act'), $('act'), d => HM() !== 'all' && (d < 0 ? HM() > mk(lo) : HM() < mk(T)), d => { setHist(HM() + d); renderHist(); });

// Inside the Android app the back button asks the page first: false means there is nothing left to go back to.
if (window.__koban) window.__koban.back = () => {
  if (!cfg || $('app').hidden) return false;
  if (S.classList.contains('on') && !S.classList.contains('ask') && step === 2 && !did) { msg = ''; go2(1); return true; }
  if (document.querySelector('.sheet.on')) { closeS(); return true; }
  if (st().d > 0) { hop(-1); return true; }
  if (curHash() !== 'week' || wOff || dSel !== null) { go('week'); return true; }
  return false;
};

/* sheets */
const hideAll = () => document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on'));
function openS(el) {
  if (hopping) { const p = after; after = () => { p && p(); openS(el); }; return; }
  const p = el.querySelector('.panel'); hideAll(); el.style.background = p.style.transform = p.style.transition = ''; el.classList.add('on'); p.scrollTop = 0;
  if (!st().sheet) history.pushState({ d: (st().d || 0) + 1, sheet: 1 }, '');
}
function closeS(fn) { hideAll(); if (st().sheet) hop(-1, fn); else if (fn) fn(); }

/* A sheet follows the finger down and closes. It only starts from the top of what is in it, so a long sheet still scrolls.
   Moves that have nothing to scroll are taken from the browser too: Android would stretch the whole page instead. */
document.querySelectorAll('.sheet').forEach(el => {
  const p = el.querySelector('.panel'); let on = -1, x = 0, y = 0, dy = 0, t0 = 0; // -1 the browser's, 0 not known yet, 1 dragging, 2 held still
  el.addEventListener('touchstart', e => { on = e.touches.length > 1 || !el.classList.contains('on') ? -1 : 0; x = e.touches[0].clientX; y = e.touches[0].clientY; dy = 0; t0 = Date.now(); }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (on < 0) return;
    const dx = e.touches[0].clientX - x; dy = e.touches[0].clientY - y;
    if (!on) {
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      if (Math.abs(dx) >= Math.abs(dy)) { on = -1; return; } // sideways: the row of categories
      let room = 0; // is there anything under the finger that can still scroll this way?
      for (let n = e.target; n && n !== el; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) room = room || (dy > 0 ? n.scrollTop > 0 : n.scrollTop + n.clientHeight < n.scrollHeight - 1);
      if (room) { on = -1; return; }
      on = dy > 0 && p.contains(e.target) ? 1 : 2; if (on === 1) { p.style.transition = 'none'; if (document.activeElement && p.contains(document.activeElement)) document.activeElement.blur(); }
    }
    if (e.cancelable) e.preventDefault();
    if (on === 1) { const d = Math.max(0, dy); p.style.transform = 'translateY(' + Math.round(d) + 'px)'; el.style.background = 'rgba(21,18,31,' + (.45 * Math.max(0, 1 - d / (p.offsetHeight || 600))).toFixed(3) + ')'; }
  }, { passive: false });
  const end = ok => {
    if (on !== 1) { on = -1; return; } on = -1; p.style.transition = 'transform .18s ease-out';
    if (ok && (dy > 110 || (dy > 30 && dy / Math.max(1, Date.now() - t0) > .5))) {
      p.style.transform = 'translateY(100%)'; closeS();
      setTimeout(() => { if (!el.classList.contains('on')) el.style.background = p.style.transform = p.style.transition = ''; }, 260);
    } else { p.style.transform = ''; el.style.background = ''; }
  };
  el.addEventListener('touchend', () => end(true)); el.addEventListener('touchcancel', () => end(false));
});

/* ---------------- entry sheet: add one, or change one ----------------
   Step one is the amount, with the date, wallet and repeats. Step two is one page of category cards in an order that never
   moves, with the latest picks in a row above. For a new entry a tap on a card saves it: a bar then offers Undo and a note.
   For an entry that exists the tap only picks the category, and nothing is saved before Save changes. */
let kind = 'exp', cat = '', buf = '', step = 1, from = '', find = null, msg = '', did = null, noting = false; // did is the entry the last tap saved
let D = { id: null }; // the entry on the sheet: id and t when it already exists
const S = $('sheet'), isInc = n => (cfg.inc || []).includes(n), envFor = n => ENV.find(e => e.k === catOf(n).env);
const M = n => P(n, Math.round(Math.abs(n) * 100) % 100); // centavos only when there are some
const amt = () => Math.max(0, r2((buf.match(/[+-]?[^+-]+/g) || []).reduce((s, p) => s + (parseFloat(p) || 0), 0)));
const svg = d => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
const ART = { back: 'M15 18l-6-6 6-6', x: 'M18 6 6 18M6 6l12 12', find: 'M21 21l-4.3-4.3M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', clock: 'M12 6v6l4 2M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
  del: 'M10 5a2 2 0 0 0-1.4.6L3 12l5.6 6.4A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zM12 9l6 6M18 9l-6 6', plus: 'M5 12h14M12 5v14', minus: 'M5 12h14', off: 'M2 2l20 20M5.8 5.8A6 6 0 0 0 7 17.9h10.5M21.5 16.6A4.5 4.5 0 0 0 17.5 10h-1.8a7 7 0 0 0-5-4.8' };

/* the cards. The widget draws the same ones: colours are in Money.java and the order in Tiles.java too, so change both */
// What a word in the name says about the colour; the empty one stands for the other people's names. Anything else goes by the category's group.
const HUES = [['emergency w', 'save'], ['repair', 'big'], ['meals with', 'food'], ['', 'wife'], ['dates ', 'wife'], ['honeymoon', 'travel'], ['homeymoon', 'travel'], ['wedding', 'big'], ['tuition', 'big'], ['coffee', 'food'], ['treat', 'food'],
  ['tip ', 'give'], ['tips ', 'give'], ['gift', 'give'], ['health', 'life'], ['salary', 'save'], ['stock', 'save'], ['freelance', 'subs'], ['toiletr', 'home']];
const hueOf = n => { const c = catOf(n), s = ' ' + c.l.toLowerCase().replace(/[^a-z]+/g, ' ').trim() + ' ', w = HUES.find(x => x[0] ? s.includes(' ' + x[0]) : OTH.some(o => s.includes(' ' + o + ' '))); return GC[w ? w[1] : c.grp] || GC.other; };
const picOf = n => svg(iconOf(n));
// Long words get a place to break on narrow cards
const soft = n => esc(n).replace(/Reim(?=bursement)|Reimburse(?=ment)|Entertain(?=ment)|Subscrip(?=tions)|Homey(?=moon)/g, '$&&shy;');
/* The order is kept in the plan (cfg.order), so a card never moves by itself and both phones agree. A category that is not
   in it yet comes after the others, the most used first. Income goes by name. */
let seq = {}; // worked out once each time the sheet opens
function cardsOf(k) {
  if (seq[k]) return seq[k];
  const L = (cfg.cats || []).map(c => c.n).filter(n => isInc(n) === (k === 'inc'));
  if (k === 'inc') return seq[k] = L.sort((a, b) => catOf(a).l.localeCompare(catOf(b).l));
  const O = cfg.order || [], use = {}; E.forEach(t => { if (t.d > T - 60 && t.d <= T) use[t.cat] = (use[t.cat] || 0) + 1; });
  const at = n => { const i = O.indexOf(n); return i < 0 ? O.length : i; };
  return seq[k] = L.sort((a, b) => at(a) - at(b) || (use[b] || 0) - (use[a] || 0));
}
// The last few categories an expense went to, the newest first. Repeats Koban logged by itself are not picks.
function latest() {
  const a = E.filter(t => t.a < 0 && t.d <= T && t.d > T - 60 && CAT[t.cat] && !isInc(t.cat) && !/^r_/.test(t.id)).map(t => [t.d, t.at, t.id, t.cat]);
  a.sort((x, y) => y[0] - x[0] || (y[1] > x[1] ? 1 : y[1] < x[1] ? -1 : 0) || (y[2] > x[2] ? 1 : -1));
  return [...new Set([...(did && kind === 'exp' ? [did.cat] : []), ...a.map(x => x[3])])].slice(0, 8);
}
// What an envelope has used in the week of a day, leaving out the entry being changed. As on the week's page, only by categories of its own workspace
function spentIn(k, day, not) { const w = wsOf(ENV.find(e => e.k === k)), a = day - dow(day), z = a === W0 && day <= T ? T : a + 6; return E.filter(t => t.d >= a && t.d <= z && counts(t) && envOf(t) === k && wsOf(catOf(t.cat)) === w && t.a < 0 && t.id !== not).reduce((s, t) => s - t.a, 0); }
let monthly = {}; // what each category came to in the month of the day on the sheet
function sums() { monthly = {}; const m = mk(D.d), z = m === mk(T) ? Math.max(T, D.d) : hi; for (const t of E) if (t.d <= z && inMon(t, m) && counts(t) && (t.a < 0) === (kind === 'exp')) monthly[t.cat] = (monthly[t.cat] || 0) + Math.abs(t.a); }
/* What a card says about money now: left, over, or short when this amount is more than what is left. f is the part of the
   envelope that is used, a the part this amount would add. No envelope: what the month came to. */
function money(n) {
  const e = kind === 'exp' && envFor(n), v = monthly[n] || 0;
  if (!e) return v ? { t: P(v), u: 'in ' + fmt(D.d, { month: 'short' }), c: '' } : { t: P(0), u: '', c: 'z' };
  if (!e.cap) return { t: 'Paused', u: '', c: 'off' };
  const F = fund(e, D.d - dow(D.d)), left = r2(F - spentIn(e.k, D.d)), add = step === 2 && !did && !D.t && !(D.rep && isBillR(D.rep)) ? amt() : 0, f = F > 0 ? Math.max(0, Math.min(1, (F - left) / F)) : 1, a = F > 0 ? Math.min(1 - f, add / F) : 0;
  if (left < 0) return { t: P(left), u: 'over', c: 'over', f: 1, a: 0 };
  if (add > left) return { t: P(add - left), u: 'short', c: 'warn', f, a };
  return { t: P(left), u: 'left', c: '', f, a };
}
const pc = x => Math.round(x * 1e4) / 100 + '%';
const mo = m => '<span class="mo' + (m.c === 'z' ? ' z' : '') + '">' + (m.c === 'over' || m.c === 'warn' ? '<span class="pl ' + m.c + '">' + m.t + ' ' + m.u + '</span>' : m.c === 'z' ? m.t : '<b>' + m.t + '</b> ' + m.u) + '</span>';
function card(n) {
  const m = money(n), just = did && did.cat === n, on = D.t && n === cat;
  return '<button type="button" class="cd' + (m.c === 'off' ? ' off' : '') + (m.f == null && kind === 'exp' ? ' nb' : '') + (just ? ' just' : '') + '" style="--c:' + hueOf(n) + '" data-c="' + esc(n) + '"' + (D.t ? ' aria-pressed="' + on + '"' : '') + (did ? ' aria-disabled="true"' : '') + '><span class="ic">' + picOf(n) + '</span><span class="tx"><span class="nm">' + soft(catOf(n).l) + '</span>' + mo(m)
    + (m.f == null ? '' : '<span class="mt ' + m.c + '" aria-hidden="true"><i style="width:' + pc(m.f) + '"></i>' + (m.a ? '<i class="ad" style="width:' + pc(m.a) + '"></i>' : '') + '</span>') + '</span>' + (just ? '<span class="tag">Saved</span>' : on ? '<span class="tag">Now</span>' : '') + '</button>';
}
function drawGrid() {
  const q = (find || '').trim().toLowerCase(), L = cardsOf(kind).filter(n => !q || catOf(n).l.toLowerCase().includes(q)), g = $('eGrid');
  g.classList.toggle('done', !!did); g.innerHTML = L.map(card).join('') || '<p class="none">No category has that in its name.</p>';
}
function drawTwo() {
  const f = document.activeElement, n = f && S.contains(f) && f.dataset.c, row = n && f.closest('#eQuick') ? '#eQuick' : '#eGrid'; sums();
  $('eAmt').innerHTML = svg(ART.back) + M(amt()); $('eAmt').setAttribute('aria-label', 'Back to fix the amount, ' + M(amt()));
  $('eCtx').innerHTML = '<b>' + (D.t ? 'Editing' : kind === 'exp' ? 'Expense' : 'Income') + '</b>, ' + (D.d === T || D.d === T - 1 || D.d === T + 1 ? dayName(D.d).toLowerCase() : dayName(D.d)) + '<br>' + esc(msg || (D.t ? 'Pick the new category' : did ? 'Saved' : from && kind === 'exp' ? 'From ' + ENV.find(e => e.k === from).n : 'Tap a card to save'));
  $('eFind').hidden = find !== null; $('eFindBox').hidden = find === null;
  $('eTithe').hidden = kind !== 'inc' || !!did || !!D.t; $('eTithe').textContent = 'Tithe first: ' + M(tithe()) + ' to give';
  const mine = from ? cardsOf('exp').filter(c => catOf(c).env === from) : [], Q = $('eQuick'); Q.hidden = kind === 'inc' || find !== null; Q.classList.toggle('done', !!did);
  Q.setAttribute('aria-label', mine.length ? 'From this envelope, then recent' : 'Recent');
  Q.innerHTML = Q.hidden ? '' : svg(ART.clock) + [...new Set([...mine, ...latest()])].map(c => '<button type="button" class="qb' + (mine.includes(c) ? ' env' : '') + '" style="--c:' + hueOf(c) + '" data-c="' + esc(c) + '"' + (did ? ' aria-disabled="true"' : '') + '><span class="nm">' + esc(catOf(c).l) + '</span>' + mo(money(c)) + '</button>').join('');
  drawGrid(); drawSaved();
  if (n) { const b = [...S.querySelectorAll(row + ' [data-c]')].find(x => x.dataset.c === n); if (b) b.focus({ preventScroll: true }); }
}
const tithe = () => amt() * (cfg.tithePct ?? 10) / 100;
function drawSaved() {
  const B = $('eSaved'); B.hidden = !did; if (!did) { B.innerHTML = ''; return; }
  const m = money(did.cat), e = kind === 'exp' && envFor(did.cat), line = kind === 'inc' ? 'Tithe first: ' + M(tithe()) + ' to give' : did.bill ? 'Goes in Bills, not in an envelope' : !e || !e.cap ? P(monthly[did.cat] || 0) + ' spent in ' + fmt(D.d, { month: 'long' }) : m.c === 'over' ? e.n + ' is ' + m.t + ' over' : m.t + ' left in ' + e.n;
  B.innerHTML = '<div class="wh"><span style="--c:' + hueOf(did.cat) + '">' + picOf(did.cat) + '</span><div><b>Saved ' + M(did.v) + ' to ' + esc(catOf(did.cat).l) + '</b><p>' + esc(line) + (did.R ? ' · ' + esc(howOften(did.R)) : '') + (did.note && !noting ? ' · Note: ' + esc(did.note) : '') + '</p>' + (did.how === 'waits' ? '<p>' + svg(ART.off) + ' Not sent yet. ' + (box.works ? 'Sends when there is signal.' : 'Keep Koban open until then.') + '</p>' : '') + '</div></div>'
    + (noting ? '<div class="bt"><input id="eNote" aria-label="Note" placeholder="What was it?" maxlength="500" value="' + esc(did.note) + '"><button type="button" class="pri" data-s="noteok">Done</button></div>'
      : '<div class="bt"><button type="button" data-s="undo">Undo</button><button type="button" data-s="note">' + (did.note ? 'Edit note' : 'Add a note') + '</button><button type="button" class="pri" data-s="again">Add another</button></div>');
  const i = $('eNote'); if (!i) return;
  i.onchange = () => setNote(i.value); i.onkeydown = e => { if (e.key === 'Enter') { setNote(i.value); noting = false; drawTwo(); } };
}
function go2(n) { step = n; if (n === 1) { find = null; $('eFindIn').value = ''; } $('eOne').hidden = n !== 1; $('eTwo').hidden = n !== 2; if (n === 2) { drawTwo(); $('eGrid').scrollTop = 0; $('eQuick').scrollLeft = 0; } else hint(); }
const tapped = e => { const b = e.target.closest('[data-c]'); if (b) pick(b.dataset.c); };
$('eGrid').onclick = $('eQuick').onclick = tapped;
$('eAmt').onclick = () => { if (did) again(); else { msg = ''; go2(1); } };
$('eOut').onclick = () => closeS();
$('eFind').onclick = () => { find = ''; $('eFindIn').value = ''; drawTwo(); $('eFindIn').focus(); };
$('eUnfind').onclick = () => { find = null; drawTwo(); };
$('eFindIn').oninput = () => { find = $('eFindIn').value; drawGrid(); $('eGrid').scrollTop = 0; };
$('eSaved').onclick = e => {
  const b = e.target.closest('[data-s]'); if (!b || !did) return; const s = b.dataset.s;
  if (s === 'undo') undo(); else if (s === 'again') again(); else if (s === 'note') { noting = true; drawTwo(); $('eNote').focus(); } else { setNote($('eNote').value); noting = false; drawTwo(); }
};
function again() { did = null; noting = false; buf = ''; msg = ''; D.rep = null; S.classList.remove('rp'); drawRp(); go2(1); }

function pick(n) {
  if (did) return;
  if (D.t) { cat = n; msg = 'Category is now ' + catOf(n).l + '. Not saved yet.'; go2(1); return; }
  const v = amt(); if (!v) { msg = 'Type an amount first'; go2(1); return; }
  const a = kind === 'exp' ? -v : v, e = kind === 'exp' && envFor(n), w = $('eAcct').value, acct = w === ANY ? e ? e.w || '' : '' : w, R = D.rep && ruleFrom(D.rep, D.d, n, a, '', acct);
  const id = R && R.on === iso(D.d) ? rid(R, D.d) : 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), row = R && D.d > T ? null : { id, d: iso(D.d), cat: n, amount: a, note: '', account: acct, cur: 'PHP', orig: a, source: 'app', by_email: me, created_at: new Date().toISOString() };
  const mine = did = { cat: n, v, id, row, R, bill: R && isBillR(R), note: '', how: '' }; find = null; msg = '';
  let w1 = row && enq({ op: 'add', id, row }); if (R) { const q = plain({ do: 'rep', k: R.k, new: R }, R.n + ', ' + howOften(R).toLowerCase()); w1 = w1 || q; }
  drawTwo(); $('eQuick').scrollLeft = 0;
  w1.then(fate).then(how => { mine.how = how; if (did === mine && !noting) drawSaved(); if (how === 'waits' && !box.works) toast(LATER()); if (how === 'no') toast('Koban’s server did not take that. See the note at the top.'); });
}
function undo() {
  const x = did; did = null; noting = false; msg = 'Undone. Nothing was saved.';
  if (x.R) plain({ do: 'rep', k: x.R.k, drop: 1 }, x.R.n + ': undone'); // first, so nothing logs it again
  if (x.row) enq({ op: 'del', id: x.id, base: rowNow(x.id) || x.row });
  drawTwo();
}
function setNote(s) {
  const x = did; s = (s || '').trim(); if (!x || s === x.note) return; x.note = s;
  if (x.row && rowNow(x.id)) enq({ op: 'upd', id: x.id, ch: { note: s }, base: rowNow(x.id) });
  if (x.R) plain({ do: 'rep', k: x.R.k, set: s ? { n: s, note: null } : { n: catOf(x.cat).l, note: '' } }, (s || catOf(x.cat).l) + ': its note');
}

const dayName = d => d === T ? 'Today' : d === T - 1 ? 'Yesterday' : d === T + 1 ? 'Tomorrow' : fmt(d, Object.assign({ weekday: 'short', month: 'short', day: 'numeric' }, dd(d).getUTCFullYear() !== dd(T).getUTCFullYear() ? { year: 'numeric' } : {}));
function hint() { // step one: the amount, and what it does to the envelope once one is known
  const v = amt(), h = $('hint'), sum = /[+-]/.test(buf);
  $('disp').innerHTML = '<small>' + (sum ? esc(buf.replace(/-/g, '−')) + ' =' : '') + '</small>' + (sum || !buf ? M(v) : '₱' + Number(buf.split('.')[0] || 0).toLocaleString('en-PH') + (buf.includes('.') ? '.' + buf.split('.')[1] : ''));
  $('eDateL').textContent = dayName(D.d); $('eDate').value = iso(D.d);
  $('eWait').innerHTML = D.t ? '' : unsent.size ? svg(ART.off) + unsent.size + ' waiting to send' : net === 'off' ? svg(ART.off) + 'No signal. Entries still save.' : '';
  if (!D.t) $('eSave').setAttribute('aria-disabled', !v); else $('eSave').removeAttribute('aria-disabled');
  if (D.t) { sums(); $('selChip').innerHTML = cat ? picOf(cat) + '<span><span class="nm">' + esc(catOf(cat).l) + '</span>' + mo(money(cat)) + '</span>' : '<span><span class="nm">Pick a category</span></span>'; $('selChip').style.background = cat ? hueOf(cat) : ''; $('selChip').setAttribute('aria-label', cat ? 'Category, ' + catOf(cat).l + '. Change' : 'Pick a category'); }
  h.className = 'hint'; if (msg) { h.textContent = msg; return; }
  const k = kind !== 'exp' ? '' : D.t ? cat && catOf(cat).env : from, e = ENV.find(x => x.k === k);
  if (D.t && !php(D.t)) { h.textContent = 'Trip money, kept out of the envelopes'; return; }
  if (D.rep && isBillR(D.rep) && kind === 'exp' || (D.id && cfg.rep && RX().bill.has(D.id))) { h.textContent = 'Goes in Bills, not in an envelope'; return; }
  if (!e) { h.textContent = !D.id && kind === 'inc' && v ? 'Tithe first: ' + M(tithe()) + ' to give' : ''; return; }
  if (!e.cap) { h.textContent = e.n + ' is paused'; return; }
  const w = D.d - dow(D.d), f = fund(e, w), wk = w === W0 ? 'this week' : 'that week', s = spentIn(e.k, D.d, D.id), l = f - s - v, p = f > 0 ? (s + v) / f : 2;
  if (!D.t && !v) { h.textContent = 'From ' + e.n + ' · ' + P(f - s) + (f - s < 0 ? ' over' : ' left'); return; }
  if (!v) { h.textContent = P(f - s) + (f - s < 0 ? ' over ' : ' left ') + wk; return; }
  if (l < 0) { h.className = 'hint bad'; h.textContent = 'This puts ' + e.n + ' ' + P(-l) + ' over. Cover it from Wants, or skip it.'; }
  else if (p >= .8) { h.className = 'hint warn'; h.textContent = e.n + ' will be at ' + Math.round(p * 100) + '%, ' + P(l) + ' left'; }
  else h.textContent = 'After this: ' + P(l) + ' left ' + wk;
}
function setKind(k) {
  kind = k; $('tExp').setAttribute('aria-pressed', k === 'exp'); $('tInc').setAttribute('aria-pressed', k === 'inc');
  if (D.t && (!cat || isInc(cat) !== (k === 'inc'))) cat = (D.t.a < 0 ? 'exp' : 'inc') === k ? D.t.cat : '';
  hint();
}
$('tExp').onclick = () => { msg = ''; setKind('exp'); }; $('tInc').onclick = () => { msg = ''; setKind('inc'); };
$('keys').innerHTML = ['7', '8', '9', '⌫', '4', '5', '6', '-', '1', '2', '3', '+', '.', '0', 'go'].map(k => '<button type="button" data-k="' + k + '"' + ({ '⌫': ' class="op" aria-label="Delete digit"', '-': ' class="op" aria-label="Minus"', '+': ' class="op" aria-label="Plus"', go: ' class="save" id="eSave"' }[k] || '') + '>' + ({ '⌫': svg(ART.del), '-': svg(ART.minus), '+': svg(ART.plus), go: 'Pick category' }[k] || k) + '</button>').join('');
$('keys').querySelectorAll('button').forEach(b => b.onclick = () => key(b.dataset.k));
let fresh = false; // the amount as it was: the first digit starts a new one, ⌫, + and − change it
function key(k) {
  if (k === 'go') { if (D.t) { save(); return; } if (!amt()) { msg = 'Type an amount first'; hint(); return; } msg = ''; buf = buf.replace(/[+.-]+$/, ''); go2(2); return; }
  if (fresh && /[\d.]/.test(k)) buf = '';
  fresh = false; msg = ''; const num = buf.split(/[+-]/).pop();
  if (k === '⌫') buf = buf.slice(0, -1); else if (k === '+' || k === '-') { if (buf && buf.length < 40) buf = buf.replace(/[+.-]+$/, '') + k; } else if (k === '.') { if (!num.includes('.')) buf += num ? '.' : '0.'; } else if (!/\.\d\d$/.test(num) && num.replace('.', '').length < 8 && buf.length < 40) buf = (num === '0' ? buf.slice(0, -1) : buf) + k;
  hint();
}
$('selChip').onclick = () => { msg = ''; go2(2); };
$('eDate').onchange = () => { if ($('eDate').value) { D.d = di($('eDate').value); drawRp(); } msg = ''; hint(); };
picker($('eDate'));
const ANY = '*'; // the wallet of whichever envelope the card is in
function wallets(cur, any) { const w = new Set(['', ...ENV.map(e => e.w || '')]); E.forEach(t => { if (t.d > T - 400) w.add(t.acct); }); if (!any) w.add(cur); return (any ? '<option value="' + ANY + '">By category</option>' : '') + [...w].map(x => '<option value="' + esc(x) + '">' + (x ? esc(x) : 'No wallet') + '</option>').join(''); }
// Opens the sheet on an entry, or on a new one: kind, the envelope it starts from, and the day
function fill(t, o) {
  D = { id: t ? t.id : null, t, d: t ? t.d : o.d, row: t && rowNow(t.id) }; fresh = !!t; step = 1; find = null; msg = ''; did = null; noting = false;
  seq = {}; buf = t ? Math.abs(t.a).toFixed(2).replace('.00', '') : ''; cat = t ? t.cat : ''; from = o && o.from || '';
  $('eHead').hidden = $('selChip').hidden = $('memo').hidden = !t; S.classList.toggle('old', !!t); $('eSave').textContent = t ? 'Save changes' : 'Pick category';
  $('eBy').textContent = t ? (t.src === 'monefy' ? 'From Monefy' : t.by ? 'Added by ' + who(t.by) : '') : '';
  S.classList.remove('ask', 'rp'); D.occ = t ? occOf(t.id) : null; D.rep = null; drawRp();
  $('memo').value = t ? t.note : ''; D.note0 = $('memo').value;
  const fx = !!t && !php(t); $('eOrigW').hidden = !fx; if (fx) { $('eOrigL').textContent = 'Amount in ' + t.cur; $('eOrig').value = Math.abs(t.orig); }
  $('eAcct').innerHTML = wallets(t ? t.acct : '', !t); $('eAcct').value = t ? t.acct : ANY;
  openS(S); setKind(t ? t.a < 0 ? 'exp' : 'inc' : o.kind); go2(1);
}
/* the Repeats line. An entry that is already part of a repeat opens that repeat instead. */
function drawRp() {
  const b = $('eRep'), t = D.t, R = D.rep, o = D.occ; b.hidden = !!t && !php(t); if (!(R && R.every)) S.classList.toggle('rp', S.classList.contains('rp'));
  $('eRepL').textContent = o ? howOften(o.r) : R ? howOften({ ...R, on: iso(D.d) }) : 'Never'; b.setAttribute('aria-expanded', S.classList.contains('rp'));
  $('eRepBox').innerHTML = '<div class="seg">' + [['', 'Never'], ...EVERY].map(([k, n]) => '<button type="button" data-ev="' + k + '" aria-pressed="' + (k === (R ? R.every : '')) + '">' + n + '</button>').join('') + '</div>' + (R ? '<button type="button" class="swt" id="eVary" aria-pressed="' + !!R.vary + '"><span>The amount changes<small>' + (R.vary ? 'Koban asks you each time' : 'Koban logs it by itself') + '</small></span><i></i></button><div class="nx num">Next: ' + dates({ ...R, on: iso(D.d) }, Math.max(D.d, T) + 1, T + 1200).slice(0, 3).map(d => '<b>' + fmt(d, Object.assign({ month: 'short', day: 'numeric' }, R.every === 'yr' ? { year: 'numeric' } : {})) + '</b>').join('') + '</div>' : '');
  $('eRepBox').querySelectorAll('[data-ev]').forEach(x => x.onclick = () => { D.rep = x.dataset.ev ? { every: x.dataset.ev, vary: R && R.vary } : null; drawRp(); msg = ''; hint(); });
  if ($('eVary')) $('eVary').onclick = () => { R.vary = !R.vary; drawRp(); };
}
$('eRep').onclick = () => { if (D.occ) { const o = D.occ; return closeS(() => openRep(o.r.k, o.d)); } S.classList.toggle('rp'); drawRp(); };
// The rule an entry on day d starts. Dates between d and today are not filled in, so an old entry repeats from the next one.
function ruleFrom(R, d, cat, a, note, acct) {
  const q = { k: newKey(), n: note || catOf(cat).l, cat, a, w: acct, every: R.every, on: iso(d) }; if (R.vary) q.vary = 1; if (R.every === 'mo') q.day = dd(d).getUTCDate(); if (!note) q.note = '';
  const miss = dates(q, d + 1, T); if (miss.length) q.on = iso(nextDate(q, T + 1)); return q;
}
function openEntry(id) { const t = byId.get(id); if (!t) return; if (wid.has(id)) return toast('Added in the widget and not sent yet. You can change it once it has been sent.'); fill(t); }
function openSheet(k, env) { tick(); fill(null, { kind: k || 'exp', from: env, d: dSel !== null && curHash() === 'week' ? dSel : T }); }
document.querySelectorAll('.sheet').forEach(x => x.onclick = e => { if (e.target === x) closeS(); });
addEventListener('keydown', e => {
  if (e.key === 'Escape') return document.querySelector('.sheet.on') && closeS();
  if (!S.classList.contains('on') || S.classList.contains('ask') || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  if (step === 2) return;
  if (/^[0-9.+-]$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('⌫'); else if (e.key === 'Enter' && document.activeElement.tagName !== 'BUTTON') key('go');
});
$('addBtn').onclick = () => { const [ty, id] = where(); openSheet('exp', ty === 'env' && ENV.some(e => e.k === id && e.cap > 0) ? id : ''); };
document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => openSheet(b.dataset.add));
async function save() { // the changes to an entry that exists. A new one is saved by the tap on its card: pick()
  const v = amt(), t = D.t; if (!t) return;
  if (!(v > 0)) { toast('Type an amount first.'); return; }
  if (!cat) { toast('Pick a category first.'); return; }
  const amount = kind === 'exp' ? -v : v, note = $('memo').value.trim().slice(0, 500), acct = $('eAcct').value, ch = {}, oc = D.occ;
  const R = D.rep && ruleFrom(D.rep, D.d, cat, amount, note, acct);
  if (D.d !== t.d) ch.d = iso(D.d);
  if (cat !== t.cat) ch.cat = cat;
  if (Math.abs(amount - t.a) > .004) ch.amount = amount;
  if (php(t)) { if ('amount' in ch) ch.orig = amount; } else { const o = Math.abs(parseFloat($('eOrig').value) || 0) * Math.sign(amount); if (!o) { toast('Type the amount in ' + t.cur + ' too.'); return; } if (Math.abs(o - t.orig) > .004) ch.orig = o; }
  if ($('memo').value !== D.note0) ch.note = note;
  if (acct !== t.acct) ch.account = acct;
  if (!Object.keys(ch).length && !R) return closeS();
  if (!byId.has(t.id)) { toast('The other phone deleted that entry just now.'); return; } // what was typed stays on the sheet
  if (oc && !oc.own && !(oc.r.link || {})[oc.key]) plain({ do: 'rep', k: oc.r.k, put: [['link', oc.key, t.id]] }, oc.r.n + ': this entry'); // however it is changed, it stays that date's payment
  if (R && R.on === iso(D.d)) R.link = { [R.on]: t.id };
  const o = Object.keys(ch).length ? { op: 'upd', id: t.id, ch, base: D.row } : null;
  closeS(); let w = o && enq(o); if (R) { const q = plain({ do: 'rep', k: R.k, new: R }, R.n + ', ' + howOften(R).toLowerCase()); w = w || q; }
  const how = await fate(await w);
  toast(how === 'waits' ? LATER() : how === 'no' ? 'Koban’s server did not take that. See the note at the top.' : how === 'noted' ? 'See the note at the top.' : 'Changes saved');
}
// Easy to edit, not easy to delete: only from inside the edit sheet, and only after a question that names the entry.
$('eDel').onclick = () => {
  const t = D.t; if (!t) return;
  $('askWhat').textContent = (t.note || catOf(t.cat).l) + ', ' + (t.a > 0 ? '+' : '−') + P(t.a, 1) + ', ' + fmt(t.d, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  $('askWhy').textContent = 'It comes out of your history and totals on ' + phones() + '.';
  S.classList.add('ask'); S.querySelector('.panel').scrollTop = 0;
};
$('askNo').onclick = () => S.classList.remove('ask');
$('askYes').onclick = async () => {
  const t = D.t; if (!t || !S.classList.contains('ask')) return;
  const row = rowNow(t.id); closeS(); if (!row) return;
  const oc = D.occ, sk = v => oc && plain({ do: 'rep', k: oc.r.k, put: [['skip', oc.key, v]] }, oc.r.n + (v ? ' deleted on ' : ' back on ') + oc.key); await sk(1); // first, so nothing logs it again
  const o = await enq({ op: 'del', id: t.id, base: D.row }), how = await fate(o); if (how === 'noted' || how === 'no') { toast('See the note at the top.'); return; }
  toast('Deleted ' + (t.note || catOf(t.cat).l), 'Undo', async () => { sk(null); toast(await fate(await enq({ op: 'add', id: t.id, row })) === 'waits' ? 'Put back on this phone' : 'Put back'); });
};

/* ---------------- edit sheet: the plan ---------------- */
const ED = $('edit'), F = $('edForm');
const fld = (n, l, v, t, ex) => '<label>' + l + '<input name="' + n + '" ' + (t === 'num' ? 'type="number" inputmode="decimal" step="0.01" min="0"' : 'type="text" maxlength="60"') + ' value="' + esc(v ?? '') + '"' + (ex || '') + '></label>';
const pickF = (n, l, v, o) => '<label>' + l + '<select name="' + n + '">' + o.map(([k, t]) => '<option value="' + esc(k) + '"' + (k === v ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></label>';
const wsSel = v => many() ? pickF('ws', 'Workspace', v, SP.map(s => [s.k, s.n])) : '<input type="hidden" name="ws" value="' + esc(v) + '">';
const PN = { give: 'Giving', needs: 'Needs', wants: 'Wants', save: 'Savings', debt: 'Debt' };
const LIST = { env: 'env', auto: 'auto', fund: 'funds', plan: 'plan', cat: 'cats' };
let edCtx = null;
const gone = () => Object.assign(new Error('gone'), { gone: true });
// The same line in the newest copy of the plan, in case the other phone moved or changed it meanwhile
function at(c, k, o) {
  const a = c[LIST[k]] || [], j = a.findIndex(x => k === 'env' ? x.k === o.k : k === 'cat' ? x.n === o.n : JSON.stringify(x) === JSON.stringify(o));
  if (j < 0) throw gone(); return [a, j];
}
function openEdit(kind, i) {
  const base = kind.replace('-new', ''), isNew = kind !== base, o = LIST[base] && !isNew ? cfg[LIST[base]][i] : null; let h = '', title = '', see = '', noDel = false, why = '';
  if (LIST[base] && !isNew && !o) return;
  edCtx = { kind, base, isNew, o: o && JSON.parse(JSON.stringify(o)) };
  if (base === 'env') {
    const e = o || { n: '', cap: '', w: '', ws: WS, note: '' }; title = isNew ? 'New envelope' : e.n;
    h = fld('n', 'Name', e.n, '', ' required') + '<div class="row2">' + fld('cap', 'Weekly cap (0 pauses it)', e.cap, 'num') + fld('w', 'Wallet', e.w) + '</div>' + wsSel(wsOf(e)) + fld('note', 'Note', e.note || '');
    if (!isNew) { see = 'env/' + encodeURIComponent(e.k); why = 'Removing an envelope keeps its entries. They just stop counting against a cap.'; }
  } else if (kind === 'income') { title = 'Monthly plan'; h = '<div class="row2">' + fld('income', 'Money in a month', cfg.income, 'num') + fld('tithe', 'Tithe %', cfg.tithePct ?? 10, 'num') + '</div>' + (cfg.plan || []).map((p, j) => fld('p' + j, esc(p[0]) + ' a month', p[1], 'num')).join(''); edCtx.names = JSON.stringify((cfg.plan || []).map(p => p[0])); }
  else if (base === 'plan') { const p = o || ['', '', 'needs']; title = isNew ? 'New plan line' : p[0]; h = fld('n', 'Name', p[0], '', ' required') + '<div class="row2">' + fld('amt', 'Amount a month', p[1], 'num') + pickF('c', 'Kind', p[2], Object.entries(PN)) + '</div>'; }
  else if (base === 'auto') { const a = o || ['', '', 'mo']; title = isNew ? 'New auto-sent line' : a[0]; h = fld('n', 'Name', a[0], '', ' required') + '<div class="row2">' + fld('amt', 'Amount', a[1], 'num') + pickF('per', 'How often', a[2] === 'wk' ? 'wk' : 'mo', [['mo', 'Monthly'], ['wk', 'Weekly']]) + '</div>' + wsSel(isNew ? WS : a[3] || 'shared'); }
  else if (base === 'fund') { const f = o || ['', '', '', '']; title = isNew ? 'New savings fund' : f[0]; h = fld('n', 'Name', f[0], '', ' required') + '<div class="row2">' + fld('bal', 'Balance now', f[1], 'num') + fld('tgt', 'Target', f[2], 'num') + '</div>' + fld('note', 'Note', f[3]); }
  else if (base === 'cat') {
    const c = o || { n: '', l: '', env: '', grp: 'other', ws: WS }, main = !isNew && ENV.find(e => e.cat === c.n), n = isNew ? 0 : E.filter(t => t.cat === c.n).length; title = isNew ? 'New category' : c.l;
    edCtx.main = !!main;
    const shows = (cfg.inc || []).includes(c.n) ? 'inc' : isNew || (cfg.other || []).includes(c.n) ? 'other' : '';
    h = fld('l', 'Name', c.l, '', ' required') + (main ? '' : pickF('env', 'Envelope', c.env || '', [['', 'None']].concat(ENV.map(e => [e.k, e.n])))) + '<div class="row2">' + pickF('grp', 'Group', c.grp, Object.entries(GN)) + (main ? '' : wsSel(wsOf(c))) + '</div>' + (main ? '' : pickF('shows', 'Show when adding', shows, [['other', 'An expense'], ['inc', 'Income'], ['', 'Only under All categories']]));
    const ru = RP().find(q => q.cat === c.n); noDel = main || n > 0 || (!isNew && !!ru); why = !main && !n && !isNew && ru ? 'The repeat ' + esc(ru.n) + ' uses this category, so it can be changed but not removed.' : main ? 'This is what the ' + esc(main.n) + ' envelope logs to, so it follows that envelope.' : n ? cnt(n, 'entry') + ' use this category, so it can be changed but not removed.' : many() ? 'A category in an envelope always follows that envelope’s workspace.' : '';
  } else if (kind === 'rules') { title = 'House rules'; h = '<label>One rule on each line<textarea name="r" rows="7">' + esc(rulesOf().join('\n')) + '</textarea></label>'; }
  else return;
  const canDel = o && !noDel, list = o && base !== 'cat' ? cfg[LIST[base]] : null, nb = d => { const mine = x => base === 'env' ? wsOf(x) === wsOf(o) : base === 'auto' ? (x[3] || 'shared') === (o[3] || 'shared') : true; for (let j = i + d; list[j]; j += d) if (mine(list[j])) return j; return -1; };
  const up = list ? nb(-1) : -1, dn = list ? nb(1) : -1;
  F.innerHTML = h + (why ? '<p class="why">' + why + '</p>' : '') + (up >= 0 || dn >= 0 || see ? '<div class="mini">' + (up >= 0 ? '<button type="button" class="ed" data-mv="' + up + '">Move up</button>' : '') + (dn >= 0 ? '<button type="button" class="ed" data-mv="' + dn + '">Move down</button>' : '') + (see ? '<button type="button" class="ed" data-goto="' + see + '">See its entries</button>' : '') + '</div>' : '')
    + '<div class="btns">' + (canDel ? '<button type="button" class="btn del" id="edDel">Remove</button>' : '<button type="button" class="btn del" id="edCancel">Cancel</button>') + '<button class="btn blue" type="submit">Save</button></div>';
  $('edTitle').textContent = title; openS(ED);
  const d = $('edDel'), c = $('edCancel'), ctx = edCtx;
  if (c) c.onclick = () => closeS();
  F.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => commit({ do: 'move', base, o: ctx.o, to: JSON.parse(JSON.stringify(list[+b.dataset.mv])) }, title + ' moved', 'Moved'));
  if (d) d.onclick = () => {
    if (!d.dataset.sure) { d.dataset.sure = 1; d.textContent = 'Tap again to remove'; return; }
    const [type, id] = where(), leave = (type === 'env' && base === 'env' && id === ctx.o.k) || (type === 'cat' && base === 'cat' && id === ctx.o.n);
    commit({ do: 'remove', base, o: ctx.o, used: base === 'env' && E.some(t => t.cat === ctx.o.cat) }, title + ' removed', 'Removed', leave ? () => (st().d > 0 ? hop(-1) : go('plan')) : null);
  };
}
const clone = () => JSON.parse(JSON.stringify(cfg));
F.onsubmit = e => {
  e.preventDefault(); const v = Object.fromEntries(new FormData(F)), { kind, base, isNew, o, main, names } = edCtx, tr = x => (x || '').trim();
  if ('n' in v && !tr(v.n) || 'l' in v && !tr(v.l)) { toast('It needs a name.'); return; }
  commit({ do: 'save', kind, base, isNew, o, main, names, v, k: 'e' + Date.now().toString(36), today: iso(manilaDay(nowD())) }, $('edTitle').textContent + ': ' + Object.values(v).filter(Boolean).join(', '), 'Saved');
};
/* Makes change m on plan c, or throws gone() when the line it is about is not there as it was. m is plain data, so it can
   wait on the phone and be made on whatever the plan is by then. Every kind of plan change goes through here. */
const canon = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v); // the server does not keep the order of keys
const monOf = day => iso(di(day) - dow(di(day)));
function setCap(e, cap, today) { if ((+e.cap || 0) === cap) return; const w = monOf(today); e.caps = (e.caps || [['', +e.cap || 0]]).filter(x => x[0] < w).concat([[w, cap]]); e.cap = cap; }
function applyPlan(c, m) {
  const { kind, base, isNew, o, main, names, v, k } = m, num = x => Math.max(0, Math.round((parseFloat(x) || 0) * 100) / 100), tr = x => (x || '').trim();
  if (m.do === 'rep') { // one repeat: set fields, note something about a date, start, end or drop it
    const L = c.rep = c.rep || [], i = L.findIndex(x => x.k === m.k), r = L[i];
    if (!r && (m.set || m.put || m.was)) throw gone();
    if (m.was && canon(snap(r)) !== canon(m.was)) throw gone();
    if (m.set) Object.entries(m.set).forEach(([f, x]) => { if (x == null) delete r[f]; else r[f] = x; });
    if (m.put) m.put.forEach(([f, x, val]) => { r[f] = r[f] || {}; if (val == null) delete r[f][x]; else r[f][x] = val; });
    if (m.drop && r) L.splice(i, 1);
    if (m.new && !L.some(x => x.k === m.new.k)) L.push(JSON.parse(JSON.stringify(m.new)));
    return;
  }
  if (m.do === 'adj') { Object.entries(m.by).forEach(([q, n]) => { const e = c.env.find(x => x.k === q); if (!e) throw gone(); e.adj = e.adj || {}; e.adj[m.w] = r2((e.adj[m.w] || 0) + n); }); return; }
  if (m.do === 'cap') { const e = c.env.find(x => x.k === m.k); if (!e) throw gone(); setCap(e, r2(Math.max(0, m.cap)), m.today); return; }
  if (m.do === 'join') { // someone's first sign-in. From the second person on, everyone gets a workspace of their own beside Shared.
    c.people = c.people || {}; if (c.people[m.e]) return; const L = spacesOf(c); c.people[m.e] = m.n; const P = peopleOf(c);
    if (P.length > 1) P.sort((a, b) => (a.e === m.e) - (b.e === m.e)).forEach(p => { if (!L.some(s => s.of === p.e)) L.push({ k: spaceKey(p.n, L), n: p.n, of: p.e }); });
    c.spaces = L; return;
  }
  if (m.do === 'roll') { if (c.roll && c.roll.from < m.from) c.roll = { from: m.from, c: m.c }; return; }
  if (m.do === 'move') { const [a, x] = at(c, base, o), [, y] = at(c, base, m.to); [a[x], a[y]] = [a[y], a[x]]; return; }
  if (m.do === 'remove') {
    const [a, x] = at(c, base, o); a.splice(x, 1);
    if (base === 'env') { c.cats.forEach(q => { if (q.env === o.k) q.env = ''; }); c.other = c.other || []; if (!m.used) c.cats = c.cats.filter(q => q.n !== o.cat); else if (c.cats.some(q => q.n === o.cat) && !c.other.includes(o.cat)) c.other.push(o.cat); }
    if (base === 'cat') ['other', 'inc'].forEach(q => { c[q] = (c[q] || []).filter(z => z !== o.n); });
    return;
  }
  const free = n => { let x = n, i = 2; while (c.cats.some(q => q.n === x)) x = n + ' ' + i++; return x; };
  const line = { plan: () => [tr(v.n), num(v.amt), v.c], auto: () => [tr(v.n), num(v.amt), v.per, v.ws], fund: () => [tr(v.n), num(v.bal), num(v.tgt), tr(v.note)] }[base];
  if (base === 'env') {
    const set = { n: tr(v.n), cap: num(v.cap), w: tr(v.w), note: tr(v.note), ws: v.ws };
    if (isNew) { const n = free(set.n); c.cats.push({ n, l: set.n, env: k, grp: 'other', ws: v.ws }); c.env.push(Object.assign({ k, cat: n, caps: [[monOf(m.today), set.cap]] }, set)); }
    else { const [a, x] = at(c, 'env', o); setCap(a[x], set.cap, m.today); Object.assign(a[x], set); c.cats.forEach(q => { if (q.env === o.k) q.ws = v.ws; }); }
  } else if (base === 'cat') {
    let q; if (isNew) { q = { n: free(tr(v.l)), env: '' }; c.cats.push(q); } else { const [a, x] = at(c, 'cat', o); q = a[x]; }
    q.l = tr(v.l); q.grp = v.grp;
    if (!main) {
      const en = c.env.find(z => z.k === v.env); q.env = en ? en.k : ''; q.ws = en ? wsOf(en) : v.ws;
      ['other', 'inc'].forEach(z => { const has = (c[z] || []).includes(q.n); if (v.shows === z && !has) c[z] = (c[z] || []).concat(q.n); if (v.shows !== z && has) c[z] = c[z].filter(y => y !== q.n); });
    }
  } else if (kind === 'income') { if (JSON.stringify(c.plan.map(p => p[0])) !== names) throw gone(); c.income = num(v.income); c.tithePct = num(v.tithe); c.plan.forEach((p, j) => p[1] = num(v['p' + j])); }
  else if (kind === 'rules') c.rules = v.r.split('\n').map(tr).filter(Boolean);
  else if (isNew) (c[LIST[base]] = c[LIST[base]] || []).push(line());
  else { const [a, x] = at(c, base, o); a[x] = line(); }
  if (base === 'fund') c.fundsAsOf = m.today;
}
// Shows the change at once. sendPlan() then makes the same change on the newest saved plan, so the other phone's edits stay.
async function commit(m, what, msg, then) {
  try { applyPlan(clone(), m); } catch (e) { closeS(); toast('The other phone changed that just now. Open it again.'); return; }
  closeS(then); const uid = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const how = await fate(await enq({ op: 'plan', uid, m, what }));
  if (how === 'sent') toast(msg); else if (how === 'waits') toast(LATER());
}

/* ---------------- account, toast ---------------- */
$('meBtn').onclick = () => { $('whoLine').textContent = 'You are signed in as ' + who(me) + ' (' + me + ').'; $('outWarn').hidden = true; $('outBtn').textContent = 'Sign out'; outSure = false; openS($('acct')); };
// Signing out takes the money data off this phone, so it asks first when some of it has not been sent. The same button is
// pressed twice: the Android app looks for a press on it.
let outSure = false;
$('outBtn').onclick = async () => {
  const n = ops.length + wid.size;
  if (n && !outSure) { outSure = true; $('outWarn').textContent = (n === 1 ? 'One change has' : n + ' changes have') + ' not been sent yet. Signing out now loses ' + (n === 1 ? 'it' : 'them') + '.'; $('outWarn').hidden = false; $('outBtn').textContent = 'Sign out and lose ' + (n === 1 ? 'it' : 'them'); return; }
  await box.wipe(); window.KOBAN_LOCAL = false; ops = []; wid.clear(); mark(); api.signOut();
};
let tt; function toast(m, act, fn) {
  const t = $('toast'); t.textContent = m; t.classList.toggle('act', !!fn);
  if (fn) { const b = document.createElement('button'); b.textContent = act; b.onclick = () => { t.classList.remove('on'); fn(); }; t.append(b); }
  t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), fn ? 7000 : 2600);
}

/* ---------------- boot ---------------- */
function show(id) { ['boot', 'login', 'setup', 'app'].forEach(x => $(x).hidden = x !== id); $('nav').hidden = id !== 'app'; }
function loginMsg(m, bad) { const el = $('loginMsg'); el.textContent = m; el.className = 'msg' + (bad ? ' bad' : ''); }
$('gBtn').onclick = async () => { loginMsg('Opening Google…'); try { await api.google(); } catch (e) { loginMsg('Google sign-in is not set up yet. Use the email link for now.', true); } };
$('mailForm').onsubmit = async e => {
  e.preventDefault(); const email = $('mail').value.trim().toLowerCase(); if (!email) return;
  loginMsg('Sending…'); const r = await api.magic(email);
  if (r.ok) loginMsg('Check ' + email + ' for your sign-in link.');
  else loginMsg(/rate|seconds/i.test(r.error.message || '') ? 'Please wait a minute before asking for another link.' : 'That email cannot sign in to Koban.', true);
};
$('setupFile').onchange = async e => {
  const f = e.target.files[0], m = $('setupMsg'); if (!f || !api.importAll) return;
  try {
    const pack = JSON.parse(await f.text());
    if (!pack.config || !Array.isArray(pack.entries)) throw new Error('bad file');
    m.className = 'msg'; m.textContent = 'Loading…';
    await api.importAll(pack, (n, t) => { m.textContent = 'Loaded ' + n.toLocaleString() + ' of ' + t.toLocaleString() + ' entries…'; });
    m.textContent = 'Done.'; naming = false; boot();
  } catch (err) { m.className = 'msg bad'; m.textContent = 'That file did not load. Pick a Koban setup file and try again.'; console.error(err); }
};
/* A first sign-in. The database decides who may come in at all (rm_allowed); Koban then only asks what to call them. */
let naming = false;
function askName(title, lead, name, file) {
  naming = true; $('setH').textContent = title; $('setL').textContent = lead; $('nameIn').value = $('nameIn').value || name || ''; $('setFile').hidden = !file; $('nameGo').disabled = false; show('setup');
  return new Promise(r => { $('nameForm').onsubmit = e => { e.preventDefault(); const n = $('nameIn').value.trim().slice(0, 30); if (!n) return; $('nameGo').disabled = true; $('setupMsg').className = 'msg'; $('setupMsg').textContent = 'One moment…'; naming = false; r(n); }; });
}
const joinOp = n => ({ op: 'plan', uid: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), m: { do: 'join', e: me, n }, what: n + ' joined' });
const JOIN = ['Welcome to Koban', 'What should Koban call you? Your workspace gets this name.'];
const setupBad = m => { $('setupMsg').className = 'msg bad'; $('setupMsg').textContent = m; };
async function joinNow(name) { // before anything is on this phone, so straight to the server
  for (;;) { const n = await askName(...JOIN, name); try { await sendPlan(joinOp(n)); seePlan(); return; } catch (e) { setupBad('That did not reach Koban. Try again.'); if (e.why !== 'net') console.error(e); } }
}
async function joinLater() { if (naming) return; const n = await askName(...JOIN); await enq(joinOp(n)); show('app'); }
// No plan yet: the first person gets a small one to change, or brings a file.
async function firstPlan(name) {
  for (;;) {
    const n = await askName('Welcome to Koban', 'What should Koban call you? You start with four envelopes of ₱1,000 a week. Change them any time in Plan.', name, true);
    try { await api.savePlan(starter(me, n, manilaDay(nowD()))); break; } catch (e) { if (e.code === '23505') break; setupBad('That did not reach Koban. Try again.'); if (e.why !== 'net') console.error(e); } // 23505: there is a plan by now
  }
  return boot();
}
function starter(e, n, today) {
  const env = [['food', 'Groceries', 'food'], ['out', 'Eating out', 'food'], ['ride', 'Transport', 'car'], ['fun', 'Fun', 'life']], cats = [['Bills & home', 'home'], ['Health', 'life'], ['Gifts', 'give'], ['Savings', 'save'], ['Travel', 'travel'], ['Other', 'other']], from = iso(today - dow(today));
  return { ver: 2, people: { [e]: n }, spaces: [{ k: 'shared', n: 'Shared' }], income: 0, tithePct: 0, plan: [], auto: [], funds: [], rep: [], roll: { from, c: {} }, inc: ['Salary', 'Other income'], other: cats.map(c => c[0]),
    rules: ['Over a cap? Take it from another envelope, or skip it.'], env: env.map(([k, l]) => ({ k, n: l, cat: l, w: 'Cash', ws: 'shared', cap: 1000, caps: [[from, 1000]] })),
    cats: env.map(([k, l, g]) => ({ n: l, l, env: k, grp: g, ws: 'shared' })).concat(cats.map(([l, g]) => ({ n: l, l, env: '', grp: g, ws: 'shared' })), ['Salary', 'Other income'].map(l => ({ n: l, l, env: '', grp: 'other', ws: 'shared' }))) };
}
let booted = false;
function hello() { $('meBtn').innerHTML = (PPL.length ? PPL : [{ e: me }]).slice(0, 4).map((p, i) => '<span class="av p' + i + (p.e === me ? ' me' : '') + '">' + esc(ini(p.e)) + '</span>').reverse().join(''); $('hello').textContent = 'Hi, ' + who(me) + '!'; }
function opened() { setWs(WS); hello(); show('app'); history.replaceState({ d: st().d || 0 }, '', '/#' + curHash()); }
async function boot() {
  if (booted) return; booted = true;
  const err = new URLSearchParams(location.hash.slice(1) + '&' + location.search.slice(1)).get('error_description');
  if (/[?&]code=/.test(location.search)) await api.session().catch(() => {}); // coming back from Google: the address still holds what finishes the sign-in
  // What this phone has comes first, with or without signal. Then catchUp() brings it up to date.
  const L = await box.read();
  if (L && L.me && L.plan && L.all) {
    me = L.me; plan = L.plan; fullAt = L.fullAt || 0; syncAt = L.syncAt || 0; notes = L.notes || []; ops = L.ops; ops.forEach(ours); (L.all || []).forEach(r => base.set(r.id, r)); L.changed.forEach(x => x.r ? base.set(x.id, x.r) : base.delete(x.id));
    window.KOBAN_LOCAL = true; seeAll(); mark(); fromWidget(); opened(); showNotes(); route(); bar(); if (err) toast(err);
    if (api.mock) window.KOBAN_TEST = api;
    return catchUp();
  }
  let s; try { s = await api.session(); } catch (e) { booted = false; show('login'); loginMsg('Koban needs a connection the first time on this phone.', true); return; }
  if (!s) { booted = false; show('login'); if (err) loginMsg(/database error|cannot use/i.test(err) ? 'That account cannot sign in to Koban.' : err, true); return; }
  me = s.email;
  if (!(await api.ready())) { booted = false; show('login'); loginMsg('That account cannot open Koban. Signing you out…', true); setTimeout(() => api.signOut(), 1800); return; }
  checked = true; plan = await api.loadPlan();
  if (!plan) { booted = false; return firstPlan(s.name); }
  seePlan(); if (!isIn()) await joinNow(s.name);
  opened(); $('left').textContent = '…'; $('sync').textContent = 'Loading your entries…';
  if (api.mock) window.KOBAN_TEST = api;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // ask the browser not to clear this to save space
  try { await pull(n => { $('sync').textContent = 'Loading your entries… ' + n.toLocaleString(); }); net = 'on'; lastRun = Date.now(); window.KOBAN_LOCAL = box.works; }
  catch (e) { net = e.why === 'auth' ? 'end' : 'off'; $('sync').textContent = 'Could not load your entries.'; timer = setTimeout(() => catchUp(), 4000); }
  fromWidget(); route(); bar(); if (net === 'on') { live = true; listen(); logDue(); }
}
api.onAuth(ev => {
  if (ev === 'SIGNED_IN') { if (cfg) { if (!$('login').hidden) show('app'); if (net !== 'on') catchUp(); } else if ($('app').hidden) boot(); }
  if (ev === 'SIGNED_OUT') { if (!cfg || !window.KOBAN_LOCAL) return show('login'); box.read().then(L => { if (L && !L.me) return location.replace('/'); net = 'end'; bar(); }); } // signed out in another tab, or the sign-in just ended
});
boot().catch(e => { booted = false; if (cfg) { console.error(e); net = 'off'; bar(); return; } show('login'); loginMsg(e.why === 'net' ? 'Koban needs a connection the first time on this phone.' : 'Something went wrong loading Koban. Try again.', true); if (!e.why) console.error(e); });
addEventListener('online', () => { if (!cfg) boot().catch(() => { booted = false; }); });
// Back on screen in the Android app: catch up, or start over after a long time. The app's own way needs a connection.
if (window.__koban) window.__koban.resume = ms => { if (ms > 18e5 && (box.works || !ops.length)) location.reload(); else { fromWidget(); return catchUp(); } };
})();
