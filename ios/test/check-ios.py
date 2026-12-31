"""Holds src/apple.h against a public listing of the iOS API: every method, property and number the app relies on.
From any folder: npm pack @nativescript/types-ios && tar xzf nativescript-types-ios-*.tgz && python3 check-ios.py package"""
import re, sys, glob, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(here + '/../src/apple.h').read().split('#include <stdbool.h>')[1]
types = ''
for n in ('Foundation', 'UIKit', 'WebKit', 'AuthenticationServices', 'QuartzCore', 'CoreFoundation', 'ObjectiveC', 'Security', 'CoreGraphics'):
    for f in glob.glob(f'{sys.argv[1]}/lib/ios/ns-native/ns!{n}.d.ts'): types += open(f).read() + '\n'
bad = n = 0
def no(m):
    global bad; bad += 1; print('NOT FOUND:', m)

# name -> (parents, body) ; a class can stand in more than one place
kinds = {}
for m in re.finditer(r'^export (?:declare )?(?:abstract )?(?:class|interface|namespace|enum|const enum) (\w+)(?:<[^{]*?>)?([^{\n]*)\{(.*?)^\}', types, re.S | re.M):
    k = kinds.setdefault(m[1], [set(), '']); k[0] |= set(re.findall(r'\b[A-Z]\w+', m[2])); k[1] += m[3]
def body(c, seen=()):
    if c in seen or c not in kinds: return ''
    return kinds[c][1] + ''.join(body(p, seen + (c,)) for p in kinds[c][0])

plain = lambda sel: (lambda p: p[0] + ''.join(x[0].upper() + x[1:] for x in p[1:] if x))(sel.split(':'))
skip = {'stringWithFormat:', 'alloc', 'class', 'copy', 'init', 'isKindOfClass:', 'objectForKeyedSubscript:', 'setObject:forKeyedSubscript:', 'objectAtIndexedSubscript:', 'countByEnumeratingWithState:objects:count:'}
for m in re.finditer(r'^@(interface|protocol) (\w+)[^\n]*\n(.*?)^@end', src, re.S | re.M):
    kind, c, b = m.groups()
    if c == 'OS_dispatch_queue': continue
    if c not in kinds and c + 'Protocol' in kinds: kinds[c] = kinds[c + 'Protocol']
    if c not in kinds: no(c); continue
    t = body(c); n += 1
    for l in b.splitlines():
        if l[:1] in '+-' and l:
            sel = re.sub(r'\([^()]*(?:\([^()]*\)[^()]*)*\)\s*\w+', '', re.sub(r'^[+-]\s*\((?:[^()]|\([^()]*\))*\)', '', l).split(';')[0].split(' __attribute')[0].replace(', ...', '')).replace(' ', '')
            if sel in skip: continue
            n += 1; args = sel.count(':'); js = plain(sel)
            hit = re.search(r'(?:^|\s)' + js + r'(?:<[^(]*>)?\s*[(:?]', t)
            if not hit: no(f'{c} {sel}  ({js})')
        elif l.startswith('@property'):
            for name in re.findall(r'(\w+)\s*(?=[,;])', re.sub(r'\([^)]*\)', '', l)):
                n += 1
                if not re.search(r'(?:^|\s)(?:readonly |static |get |set )*' + name + r'\??\s*[:(]', t): no(f'{c}.{name}')
# numbers
for name, v in re.findall(r'\b((?:UI|WK|NS|CC)\w+) = (-?\d+)', src):
    n += 1
    if name == 'CC_SHA256_DIGEST_LENGTH' or name == 'NSUTF8StringEncoding': continue
    hit = None
    for k in kinds:
        if name.startswith(k) and name != k:
            r = re.search(r'\b' + name[len(k):] + r'\b\s*[=:]\s*([^,;\n]+)', kinds[k][1])
            if r: hit = r[1]
    if hit is None:
        r = re.search(r'\b' + name + r'\b\s*[=:]\s*([^,;\n]+)', types); hit = r and r[1]
    print(' ', name, v, '|', hit)
print(n, 'checked,', bad, 'not found'); sys.exit(bad > 0)
