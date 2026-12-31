"""Makes stand-ins for the iOS classes in src/apple.h, so Koban.m and Auth.m can run on a desktop. They remember what is
set on them and do nothing else; app.m adds the few that matter. Usage: python3 fakes.py <out folder>"""
import os, re, sys
here = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]
src = open(here + '/../src/apple.h').read()
c_part = src[src.index('// ---- C: keychain'):src.index('// ---- UIKit')].replace('_dispatch_main_q;', '_dispatch_main_q;')
c_part = re.sub(r'typedef uint32_t CC_LONG;', 'typedef unsigned CC_LONG;', c_part)
c_part = re.sub(r'@protocol OS_dispatch_queue.*?\n.*?\nextern struct.*?\nstatic inline.*?\n', 'typedef id dispatch_queue_t;\n#define dispatch_get_main_queue() nil\n', c_part, flags=re.S)
ui = src[src.index('// ---- UIKit'):src.rindex('#endif')]
mine = set(open(here + '/app.m').read().split('FAKED:')[1].split('*/')[0].split())
h, m = [], []
def cls(k):
    name, sup, body = k[1], k[2], k[3]; iv, syn, meth = [], [], []
    for l in body.splitlines():
        p = re.match(r'@property (?:\(([^)]*)\) )?(\w+(?:<[^>]*>)?) (.*);', l)
        if p and 'class' in (p[1] or ''): continue
        if p:
            for n in p[3].split(','):
                star = '*' if '*' in p[3] else ''; n = n.strip(' *'); 
                if name + '.' + n in mine: continue
                iv.append(f'{p[2]} {star}{n}_;'); syn.append(f'@synthesize {n} = {n}_;')
        elif l[:1] in '+-' and l:
            sel = ''.join(re.findall(r'(\w+:)\(', l.replace(' ', ''))) or re.search(r'\)\s*(\w+);', l)[1]
            if f'{name}.{sel}' in mine: continue
            r = re.match(r'[+-] \(([^)]*)\)', l)[1]
            ret = 'return self;' if r == 'instancetype' and l[0] == '-' else 'return (id)[[self alloc] init];' if r == 'instancetype' else '' if r == 'void' else 'return [NSLayoutConstraint new];' if r == 'NSLayoutConstraint *' else f'return ({r})0;'
            meth.append(l[:-1] + ' { ' + ret + ' }')
    ro = body.replace('readonly', 'readwrite')
    h.append(f'@interface {name} : {sup} {{ @public {" ".join(iv)} }}\n{ro}@end')
    m.append(f'@implementation {name}\n' + '\n'.join(syn + meth) + '\n@end'); return ''
parts = re.split(r'(^@interface \w+ : \w+\n.*?^@end\n)', ui, flags=re.S | re.M)
for p in parts:
    k = re.match(r'@interface (\w+) : (\w+)\n(.*?)^@end\n', p, re.S | re.M)
    if k: cls((0, k[1], k[2], k[3]))
    else: h.append(p)
open(out + '/fake.h', 'w').write('#import <Foundation/Foundation.h>\n#undef YES\n#undef NO\n#define YES __objc_yes\n#define NO __objc_no\n#define CGFloat double\ntypedef struct { double x, y; } CGPoint_;\ntypedef struct { double width, height; } CGSize_;\ntypedef struct { CGPoint_ o; CGSize_ s; } CGRect_;\n#define CGSize CGSize_\n#define CGRect CGRect_\nstatic inline CGSize_ CGSizeMake(double w, double h) { CGSize_ s = {w, h}; return s; }\ntypedef void *CGColorRef;\ntypedef const void *CFTypeRef;\ntypedef NSString *CFStringRef;\ntypedef NSDictionary *CFDictionaryRef;\n#define NSURLSession KSession\n@interface KTask : NSObject { @public void (^go)(void); }\n- (void)resume;\n@end\n@interface KSession : NSObject\n+ (KSession *)sharedSession;\n- (KTask *)dataTaskWithRequest:(NSURLRequest *)q completionHandler:(void (^)(NSData *d, NSURLResponse *r, NSError *e))h;\n@end\n@class UIWindow, UIView, UIColor;\n' + c_part + '\n'.join(h))
open(out + '/fake.m', 'w').write('#import "fake.h"\n' + '\n'.join(m))

# This desktop runtime has no d[@"key"], so the copies that are tested spell it out. Nothing else in them changes.
def spell(s):
    for w, r in ((r'^(\s*(?:static [^\n;{]*\{ )?|.*[;{)] ?)(\w+)\[((?:\(__bridge id\))?(?:@"[\w-]+"|k\w+|k|a\[@"acct"\]|\[NSValue valueWithNonretainedObject:\w+\]))\] = ([^;]+);', None),):
        while True:
            n = re.sub(w, lambda m: f'{m[1]}[{m[2]} setObject:{m[4]} forKey:{m[3]}];', s, count=1, flags=re.M)
            if n == s: break
            s = n
    while True:
        n = re.sub(r'(?<![\w\]])((?!return\b)\w+|\[\w+ objectForKey:@"[\w-]+"\])\[((?:\(__bridge id\))?(?:@"[\w-]+"|k\w+|k|\[NSValue valueWithNonretainedObject:\w+\]|\[\w+ objectForKey:@"\w+"\]))\]', r'[\1 objectForKey:\2]', s)
        if n == s: return s
        s = n
for f in ('test/app.m', 'src/Auth.m', 'src/Koban.m'):
    open(out + '/' + os.path.basename(f), 'w').write(spell(open(here + '/../' + f).read()).replace('"../src/Koban.m"', '"Koban.m"'))
