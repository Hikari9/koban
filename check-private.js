// Stops private details from getting into this public repo. Run before every push: node check-private.js [private list]
// Looks in every file for email addresses, secret keys and what is on a private list: one figure, name or word a line.
// The list never goes in here. It is ../koban-private.txt beside this folder, or KOBAN_PRIVATE, or the file named above.
// Without one it fails, unless --no-list says that only emails and keys are wanted. It names the place, never what it found.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = __dirname, args = process.argv.slice(2), bare = args.includes('--no-list'), git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 });
const file = args.find(a => a[0] !== '-') || process.env.KOBAN_PRIVATE || path.join(root, '..', 'koban-private.txt');
let list = [];
if (!bare) {
  if (!fs.existsSync(file)) { console.error('No private list at ' + file + ', so figures and names were not checked. Name one, or use --no-list.'); process.exit(1); }
  if (!path.relative(fs.realpathSync(root), fs.realpathSync(file)).startsWith('..')) { console.error('The private list is inside this repo. Move it out.'); process.exit(1); }
  list = fs.readFileSync(file, 'utf8').split('\n').map(l => l.trim()).filter(l => l && l[0] !== '#');
  if (!list.length) { console.error('The private list is empty.'); process.exit(1); }
}
const isNum = l => /^[₱−+-]?(?!0\d)\d[\d,_]*(\.\d+)?$/.test(l), num = t => Math.abs(+t.replace(/[₱−+,_-]/g, ''));
const figures = new Set(list.filter(isNum).map(num)), plain = t => t.toLowerCase().normalize('NFC');
const words = list.filter(l => !isNum(l)).map(w => new RegExp('(?<![\\p{L}\\d])' + plain(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\d])', 'u'));
const KEYS = [/sb_secret_[\w-]{8,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bgh[pousr]_[A-Za-z0-9]{30,}/, /\bgithub_pat_\w{30,}/, /\bGOCSPX-[\w-]{20,}/, /\bAIza[\w-]{30,}/, /\bAKIA[A-Z0-9]{16}\b/, /\bsbp_[a-f0-9]{30,}/, /postgres(ql)?:\/\/[^\s:@/]+:[^\s@]+@/, /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/];
const okMail = m => /@(.+\.)?example\.(com|org|net)$|@users\.noreply\.github\.com$|^noreply@(anthropic|github)\.com$|@[23]x\.png$/i.test(m);
const found = [], say = (at, what) => found.push(at + ': ' + what);
function look(at, text) {
  for (const m of text.matchAll(/[\w.+-]+@[\w-]+(\.[\w-]+)*\.[A-Za-z]{2,}/g)) if (!okMail(m[0])) { say(at, 'an email address'); break; }
  if (KEYS.some(k => k.test(text))) say(at, 'a secret key');
  if (figures.size) for (const m of text.matchAll(/(?<![\w.#])\d[\d,_]*(\.\d+)?(?!\w)/g)) if (figures.has(num(m[0]))) { say(at, 'a figure on the private list'); break; }
  const t = words.length ? plain(text) : ''; if (words.some(w => w.test(t))) say(at, 'a name or word on the private list');
}
let files;
try { files = git('ls-files', '-z', '-co', '--exclude-standard').split('\0').filter(Boolean); if (path.resolve(git('rev-parse', '--show-toplevel').trim()) !== fs.realpathSync(root)) throw 0; }
catch (e) { files = []; (function walk(d) { for (const f of fs.readdirSync(path.join(root, d))) { const p = path.join(d, f); if (f === '.git' || f === 'node_modules') continue; fs.lstatSync(path.join(root, p)).isDirectory() ? walk(p) : files.push(p); } })(''); }
for (const f of files) {
  if (!fs.existsSync(path.join(root, f))) continue; // taken out, not committed yet
  look(f + ' (its name)', f.replace(/@[23]x\.png$/, '')); const b = fs.readFileSync(path.join(root, f));
  if (/\.(png|ttf|woff2)$/.test(f)) { if (/\.png$/.test(f) && /tEXt|iTXt|zTXt|eXIf/.test(b.toString('latin1'))) say(f, 'a picture with text or camera details inside'); continue; }
  if (b.includes(0)) { say(f, 'a file that is not text, so it cannot be checked'); continue; }
  b.toString('utf8').split('\n').forEach((l, i) => look(f + ':' + (i + 1), l));
}
// what git itself would publish: who wrote each commit, its message, and lines that a later commit took out again
let commits = 0;
try {
  if (path.resolve(git('rev-parse', '--show-toplevel').trim()) === fs.realpathSync(root)) for (const h of git('rev-list', '--all').split('\n').filter(Boolean)) {
    commits++; const at = 'commit ' + h.slice(0, 9), [ae, ce, ...m] = git('show', '-s', '--format=%ae%n%ce%n%B', h).split('\n');
    if (![ae, ce].every(e => okMail(e))) say(at, 'a personal email address on the commit'); m.forEach(l => look(at + ' message', l));
    let f = ''; for (const l of git('show', '--format=', '--unified=0', '--no-color', '-m', h).split('\n')) { if (l.startsWith('+++ ')) f = l.slice(6); else if (l[0] === '+' && !/\.(png|ttf|woff2)$/.test(f)) look(at + ' ' + f, l.slice(1)); }
  }
} catch (e) { /* not a git repo, or no commit yet */ }
const seen = [...new Set(found)]; seen.slice(0, 60).forEach(l => console.log('FOUND ' + l)); if (seen.length > 60) console.log('and ' + (seen.length - 60) + ' more');
console.log(files.length + ' files and ' + commits + ' commits looked at' + (bare ? ', without a private list' : ', against ' + figures.size + ' figures and ' + words.length + ' words') + ': ' + (seen.length ? 'NOT clean' : 'clean')); process.exit(seen.length ? 1 : 0);
