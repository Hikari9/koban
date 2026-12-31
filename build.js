// Writes public/config.js from the Supabase env vars the Vercel integration adds, then lists every file and its hash in
// public/sw.js, so a phone notices each new version.
// Only the public URL and publishable/anon key are written. Never a service key.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const pub = process.env.KOBAN_PUBLIC || path.join(__dirname, 'public');
const e = process.env;
const url = e.NEXT_PUBLIC_SUPABASE_URL || e.SUPABASE_URL || '';
const key = e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || e.SUPABASE_PUBLISHABLE_KEY || e.NEXT_PUBLIC_SUPABASE_ANON_KEY || e.SUPABASE_ANON_KEY || '';
if (!url || !key) { console.error('Missing Supabase URL or publishable key env vars'); process.exit(1); }
if (/service_role|sb_secret_/.test(key)) { console.error('Refusing to ship a secret key'); process.exit(1); }
fs.writeFileSync(path.join(pub, 'config.js'), 'window.RM_CONFIG = ' + JSON.stringify({ url, key }) + ';\n');
console.log('config.js written for', url);

const files = {}, sw = path.join(pub, 'sw.js'), mark = '{/*FILES*/}';
(function walk(dir) {
  for (const f of fs.readdirSync(path.join(pub, dir)).sort()) {
    const p = dir + '/' + f;
    if (fs.statSync(path.join(pub, p)).isDirectory()) { walk(p); continue; }
    if (p === '/sw.js' || /\.txt$/.test(p)) continue;
    const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(pub, p))).digest('hex').slice(0, 20);
    files[p === '/index.html' ? '/' : p === '/config.js' ? '/config.js?web' : p] = h;
  }
})('');
const src = fs.readFileSync(sw, 'utf8');
if (!src.includes(mark)) { console.error('public/sw.js has no place for the file list'); process.exit(1); } // phones would never see an update
const list = JSON.stringify(files);
fs.writeFileSync(sw, src.replace(mark, list).replace('/*VERSION*/', crypto.createHash('sha256').update(list + src).digest('hex').slice(0, 16)));
console.log('sw.js lists', Object.keys(files).length, 'files');
