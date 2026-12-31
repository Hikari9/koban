// Writes src/com/hikari9/koban/Icons.java's shapes from Lucide (ISC licence): line icons on a 24 x 24 grid.
// Run from a folder with the packages: npm i svgpath lucide-static@1.96.0 && node <repo>/android/tools/icons.js
const fs = require('fs'), path = require('path'), req = require('module').createRequire(process.cwd() + '/');
const svgpath = req('svgpath'), dir = path.join(path.dirname(req.resolve('lucide-static/package.json')), 'icons');
const names = ('utensils utensils-crossed ice-cream-cone bus hand-coins receipt shopping-cart coffee smartphone banknote clapperboard car-taxi-front ' +
  'gift plane heart-pulse church car-front wallet landmark graduation-cap laptop music briefcase lightbulb house shirt pencil-ruler heart coins ' +
  'piggy-bank shield-check repeat handshake store gem tree-palm trending-up soap-dispenser-droplet washing-machine send badge-percent siren ' +
  'shopping-bag key-round droplets wifi paw-print baby dumbbell book-open gamepad-2 pill tag').split(' ');
const n = v => String(+(+v).toFixed(2));
const shape = (tag, a) => {
  const f = k => +(a[k] || 0);
  if (tag === 'path') return a.d;
  if (tag === 'line') return `M${a.x1} ${a.y1}L${a.x2} ${a.y2}`;
  if (tag === 'polyline' || tag === 'polygon') return 'M' + a.points.trim().split(/[\s,]+/).join(' ') + (tag === 'polygon' ? 'Z' : '');
  if (tag === 'circle' || tag === 'ellipse') {
    const rx = f(a.r ? 'r' : 'rx'), ry = f(a.r ? 'r' : 'ry');
    return `M${f('cx') - rx} ${a.cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
  }
  if (tag === 'rect') {
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(f), r = f('rx') || f('ry');
    return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
  }
  throw new Error(tag);
};
const out = names.map(name => {
  const svg = fs.readFileSync(path.join(dir, name + '.svg'), 'utf8').replace(/<!--[^]*?-->/g, ''), p = [];
  for (const m of svg.matchAll(/<(path|line|polyline|polygon|circle|ellipse|rect)\s([^>]*?)\/?>/g)) {
    const a = {}; for (const k of m[2].matchAll(/([\w-]+)="([^"]*)"/g)) a[k[1]] = k[2];
    let x = 0, y = 0;
    svgpath(shape(m[1], a)).abs().unarc().unshort().iterate((s, i, cx, cy) => {
      const c = s[0];
      if (c === 'M' || c === 'L') p.push(c, n(s[1]), n(s[2]));
      else if (c === 'H') p.push('L', n(s[1]), n(cy));
      else if (c === 'V') p.push('L', n(cx), n(s[1]));
      else if (c === 'C') p.push('C', ...s.slice(1).map(n));
      else if (c === 'Q') p.push('C', n(cx + (s[1] - cx) * 2 / 3), n(cy + (s[2] - cy) * 2 / 3), n(s[3] + (s[1] - s[3]) * 2 / 3), n(s[4] + (s[2] - s[4]) * 2 / 3), n(s[3]), n(s[4]));
      else if (c === 'Z' || c === 'z') p.push('Z');
      else throw new Error(name + ' ' + c);
    });
  }
  return `        "${name}", "${p.join(' ')}",`;
});
const file = path.join(__dirname, '../src/com/hikari9/koban/Icons.java'), src = fs.readFileSync(file, 'utf8');
const cut = /(\/\/ shapes, written by tools\/icons\.js\n)[^]*?(\n    \};)/;
if (!cut.test(src)) throw new Error('no place for the shapes');
fs.writeFileSync(file, src.replace(cut, (_, a, b) => a + out.join('\n') + b));
console.log(names.length, 'icons');
