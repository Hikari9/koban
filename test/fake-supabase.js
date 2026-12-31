// A pretend Supabase: just the calls Koban makes, with made-up money. It can go down, lose an answer, refuse, or end a sign-in.
const http = require('http');
const jwt = (email, life) => ['{"alg":"none"}', JSON.stringify({ email, exp: Math.floor(Date.now() / 1000) + life })].map(x => Buffer.from(x).toString('base64url')).join('.') + '.x';
module.exports = function (WebSocketServer, { port, config, entries, timed = true }) {
  const S = { rows: new Map(), cfg: { id: 'main', data: config, updated_at: '2026-01-01T00:00:00+00:00' }, timed, log: [], fault: null, refresh: true, asked: 0 };
  let tick = 0; const now = () => new Date().toISOString().replace('Z', String(tick = (tick + 1) % 1000).padStart(3, '0') + '+00:00');
  const touch = (r, old) => { // db/002_offline.sql
    if (!S.timed) return r; r.updated_at = now(); if (!r.edited_at || (old && r.edited_at === old.edited_at)) r.edited_at = r.updated_at;
    if (Date.parse(r.edited_at) > Date.now()) r.edited_at = r.updated_at; return r;
  };
  entries.forEach(r => S.rows.set(r.id, touch({ ...r })));
  const socks = new Set(), subs = new Set();
  const say = (type, table, rec, old) => subs.forEach(s => s.ids.filter(b => b.table === table).forEach(b => s.ws.send(JSON.stringify({ topic: s.topic, event: 'postgres_changes', ref: null, payload: { ids: [b.id], data: { type, schema: 'public', table, commit_timestamp: now(), columns: [], record: rec || {}, old_record: old || {}, errors: null } } }))));
  S.news = r => say('INSERT', 'rm_entries', r); // live news about an entry, on its own
  // what another phone does while it has signal
  S.put = (id, ch, at) => { const old = S.rows.get(id), r = touch({ ...old, ...ch, id, ...(at ? { edited_at: new Date(at).toISOString() } : {}) }, old); S.rows.set(id, r); say(old ? 'UPDATE' : 'INSERT', 'rm_entries', r); };
  S.drop = id => { S.rows.delete(id); say('DELETE', 'rm_entries', null, { id }); };
  S.plan = f => { f(S.cfg.data); S.cfg.updated_at = now(); say('UPDATE', 'rm_config', S.cfg); };
  S.session = (email, life = 3600) => ({ access_token: jwt(email, life), refresh_token: 'r-' + email, token_type: 'bearer', expires_in: life, expires_at: Math.floor(Date.now() / 1000) + life, user: { id: email, email, aud: 'authenticated' } });

  const app = (q, s) => { let b = ''; q.on('data', d => b += d).on('end', () => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': q.headers['access-control-request-headers'] || '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': '*', 'Content-Type': 'application/json' };
    const out = (c, o, h) => { s.writeHead(c, { ...cors, ...h }); s.end(o === undefined || q.method === 'HEAD' ? '' : JSON.stringify(o)); };
    if (q.method === 'OPTIONS') return out(204);
    const u = new URL(q.url, 'http://x'), p = u.pathname, body = b ? JSON.parse(b) : null, write = q.method !== 'GET' && q.method !== 'HEAD' && p.startsWith('/rest/v1/rm_');
    S.asked++; S.log.push(q.method + ' ' + p + u.search);
    if (p === '/rest/v1/') return out(401, {});
    if (p === '/auth/v1/logout') return out(204);
    if (p === '/auth/v1/token' && u.searchParams.get('grant_type') === 'pkce') return body.auth_code === 'good' && body.code_verifier === 'v' ? out(200, S.session('r@example.com')) : out(400, { msg: 'bad code' });
    if (p === '/auth/v1/token') return S.refresh ? out(200, S.session(body.refresh_token.slice(2), S.life)) : out(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
    const tok = (q.headers.authorization || '').slice(7).split('.')[1], who = tok ? JSON.parse(Buffer.from(tok, 'base64url')) : null;
    if (!who || !who.email) return out(401, { code: '42501', message: 'permission denied' }); if (who.exp * 1000 < Date.now()) return out(401, { code: 'PGRST303', message: 'JWT expired' });
    if (p === '/rest/v1/rpc/rm_ok') return out(200, true);
    if (write && S.fault === 'before') { S.fault = null; return q.socket.destroy(); }
    if (write && S.fault === 'refuse') return out(400, { code: '22P02', message: 'no' });
    const lost = write && S.fault === 'after', done = (c, o) => { if (lost) { S.fault = null; q.socket.destroy(); } else out(c, o); };
    if (p === '/rest/v1/rm_config') {
      if (q.method === 'GET') return out(200, S.cfg.data ? [S.cfg] : []); if (q.method === 'POST' && S.cfg.data) return out(409, { code: '23505', message: 'duplicate key' });
      const v = (u.searchParams.get('updated_at') || '').slice(3); if (v && Date.parse(v) !== Date.parse(S.cfg.updated_at)) return done(200, []);
      S.cfg = { ...S.cfg, ...body }; say('UPDATE', 'rm_config', S.cfg); return done(200, [S.cfg]);
    }
    if (!S.timed && /edited_at|updated_at/.test(q.url + b)) return out(400, { code: '42703', message: 'column rm_entries.edited_at does not exist' });
    let L = [...S.rows.values()];
    for (const [k, x] of u.searchParams) { const m = /^(eq|gt)\.(.*)$/.exec(x); if (!m) continue; L = L.filter(r => m[1] === 'eq' ? String(r[k]) === m[2] : k === 'updated_at' ? Date.parse(r[k]) > Date.parse(m[2]) : r[k] > m[2]); }
    if (q.method === 'POST') { if (S.rows.has(body.id)) return out(409, { code: '23505', message: 'duplicate key' }); const r = touch({ note: '', account: '', cur: 'PHP', orig: null, by_email: who.email, source: 'app', created_at: now(), ...body }); S.rows.set(r.id, r); say('INSERT', 'rm_entries', r); return done(201, [r]); }
    if (q.method === 'PATCH') { const R = L.map(o => { const r = touch({ ...o, ...body }, o); S.rows.set(r.id, r); say('UPDATE', 'rm_entries', r); return r; }); return done(200, R); }
    if (q.method === 'DELETE') { L.forEach(r => S.drop(r.id)); return done(200, L); }
    const n = L.length; L.sort((a, b) => a.id < b.id ? -1 : 1); L = L.slice(0, +(u.searchParams.get('limit') || 1000));
    out(200, L, /count=exact/.test(q.headers.prefer || '') ? { 'Content-Range': '0-0/' + n } : {});
  }); };
  let srv = null;
  S.up = () => new Promise(r => {
    srv = http.createServer(app).on('connection', c => { socks.add(c); c.on('close', () => socks.delete(c)); });
    new WebSocketServer({ server: srv }).on('connection', ws => { ws.on('message', m => {
      const [jr, ref, topic, event, payload] = Array.isArray(JSON.parse(m)) ? JSON.parse(m) : (o => [o.join_ref, o.ref, o.topic, o.event, o.payload])(JSON.parse(m)); let resp = {};
      if (event === 'phx_join') { const ids = ((payload.config || {}).postgres_changes || []).map((c, i) => ({ id: i + 1, ...c })); subs.add({ ws, topic, ids }); resp = { postgres_changes: ids }; }
      ws.send(JSON.stringify({ topic, event: 'phx_reply', ref, join_ref: jr, payload: { status: 'ok', response: resp } }));
    }); ws.on('close', () => subs.forEach(x => x.ws === ws && subs.delete(x))); });
    srv.listen(port, '127.0.0.1', r);
  });
  S.down = () => new Promise(r => { srv.close(r); socks.forEach(c => c.destroy()); });
  return S;
};
