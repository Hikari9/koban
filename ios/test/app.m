/* Runs the real Auth.m and Koban.m against stand-ins for iOS (fakes.py), a pretend Supabase and a pretend Google.
   FAKED: UIView.addSubview: UIView.removeFromSuperview UIStackView.initWithArrangedSubviews: UIStackView.addArrangedSubview:
   UIButton.setTitle:forState: UIControl.addAction:forControlEvents: UIAction.actionWithHandler: WKWebView.loadRequest:
   WKWebView.evaluateJavaScript:completionHandler: WKWebView.URL WKWebViewConfiguration.userContentController WKWebsiteDataStore.removeDataOfTypes:modifiedSince:completionHandler:
   WKWebsiteDataStore.defaultDataStore ASWebAuthenticationSession.initWithURL:callbackURLScheme:completionHandler: ASWebAuthenticationSession.start
   UIViewController.view UIViewController.loadViewIfNeeded WKWebView.scrollView WKUserScript.initWithSource:injectionTime:forMainFrameOnly: UIFont.fontWithName:size: UIFont.systemFontOfSize:
   UIView.heightAnchor UIView.leadingAnchor UIView.trailingAnchor UIView.centerYAnchor UIView.layer UIButton.titleLabel */
#define main koban_main
#import "../src/Koban.m"
#undef main
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <objc/runtime.h>

static int good, wrong;
static void T(NSString *n, BOOL ok, id x) { if (getenv("SAY")) fprintf(stderr, "%s\n", [n UTF8String]); if (ok) good++; else { wrong++; printf("FAIL %s: %s\n", [n UTF8String], [[x description] UTF8String]); } }

/* On an iPhone a block is an object. Here it has to be made into one. */
extern void *_NSConcreteStackBlock[32], *_NSConcreteMallocBlock[32], *_NSConcreteGlobalBlock[32]; extern void *_Block_copy(const void *);
@interface KBlock : NSObject @end
@implementation KBlock
- (id)copy { return (id)_Block_copy((void *)self); }
- (id)retain { return self; }
- (oneway void)release {}
- (id)autorelease { return self; }
@end
static void blocks(void) { [[KBlock new] retain]; void **a[] = {_NSConcreteStackBlock, _NSConcreteMallocBlock, _NSConcreteGlobalBlock}; for (int i = 0; i < 3; i++) memcpy(a[i], [KBlock class], 20 * sizeof(void *)); }

// ---- the pretend iOS ----
static NSMutableArray *later, *js, *loads, *sent, *opened; static NSDictionary *reply; static int code = 200, wiped; static id local; static BOOL hold;
static NSMutableDictionary *chain; static void (^google)(NSURL *, NSError *); static NSURL *asked; static NSString *script;
static void (^handler)(NSData *, NSURLResponse *, NSError *);
static void pump(void) { while (later.count) { void (^b)(void) = [later objectAtIndex:0]; [later removeObjectAtIndex:0]; b(); } }
void dispatch_async(dispatch_queue_t q, void (^b)(void)) { [later addObject:[b copy]]; }
void dispatch_after(uint64_t t, dispatch_queue_t q, void (^b)(void)) { [later addObject:[b copy]]; }
uint64_t dispatch_time(uint64_t a, int64_t n) { return a + n; }
const CFStringRef kSecClass = @"class", kSecClassGenericPassword = @"genp", kSecAttrService = @"svce", kSecAttrAccount = @"acct", kSecReturnData = @"r_Data", kSecValueData = @"v_Data", kSecAttrAccessible = @"pdmn", kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly = @"cku";
int32_t SecItemCopyMatching(CFDictionaryRef q, CFTypeRef *r) { NSDictionary *i = chain[q[@"acct"]]; if (!i) return -25300; *r = [i[@"v_Data"] retain]; return 0; }
int32_t SecItemAdd(CFDictionaryRef a, CFTypeRef *r) { if (chain[a[@"acct"]]) return -25299; chain[a[@"acct"]] = a; return 0; }
int32_t SecItemDelete(CFDictionaryRef q) { [chain removeObjectForKey:q[@"acct"]]; return 0; }
int SecRandomCopyBytes(const void *x, size_t n, void *b) { int f = open("/dev/urandom", O_RDONLY); BOOL ok = read(f, b, n) == (ssize_t)n; close(f); return ok ? 0 : -1; }
extern unsigned char *SHA256(const unsigned char *d, size_t n, unsigned char *md);
unsigned char *CC_SHA256(const void *d, CC_LONG n, unsigned char *md) { return SHA256(d, n, md); }
int UIApplicationMain(int c, char **v, NSString *a, NSString *d) { return 0; }

@implementation KTask
- (void)resume { go(); }
@end
static void answer(NSURL *u, void (^h)(NSData *, NSURLResponse *, NSError *)) {
    if (!code) { h(nil, nil, [NSError errorWithDomain:NSURLErrorDomain code:-1009 userInfo:nil]); return; }
    h([NSJSONSerialization dataWithJSONObject:reply ?: @{} options:0 error:NULL], [[NSHTTPURLResponse alloc] initWithURL:u statusCode:code HTTPVersion:@"1.1" headerFields:@{}], nil);
}
@implementation KSession
+ (KSession *)sharedSession { return [self new]; }
- (KTask *)dataTaskWithRequest:(NSURLRequest *)q completionHandler:(void (^)(NSData *, NSURLResponse *, NSError *))h {
    KTask *t = [KTask new]; h = [h copy];
    t->go = [^{ [sent addObject:q]; if (hold) handler = h; else answer(q.URL, h); } copy];
    return t;
}
@end
@implementation UIView (Fake)
- (void)addSubview:(UIView *)v { [v retain]; if ([self isKindOfClass:[UIStackView class]]) return; [kids(self) addObject:v]; }
static NSMutableDictionary *tree;
static NSMutableArray *kids(id v) { NSValue *k = [NSValue valueWithNonretainedObject:v]; if (!tree) tree = [NSMutableDictionary new]; if (!tree[k]) tree[k] = [NSMutableArray array]; return tree[k]; }
- (void)removeFromSuperview { for (NSMutableArray *a in [tree allValues]) [a removeObjectIdenticalTo:self]; }
- (NSLayoutDimension *)heightAnchor { return [NSLayoutDimension new]; }
- (NSLayoutAnchor *)leadingAnchor { return [NSLayoutAnchor new]; }
- (NSLayoutAnchor *)trailingAnchor { return [NSLayoutAnchor new]; }
- (NSLayoutAnchor *)centerYAnchor { return [NSLayoutAnchor new]; }
- (CALayer *)layer { return [CALayer new]; }
@end
@implementation UIStackView (Fake)
- (instancetype)initWithArrangedSubviews:(NSArray *)v { [kids(self) addObjectsFromArray:v]; return self; }
- (void)addArrangedSubview:(UIView *)v { [kids(self) addObject:v]; }
@end
static NSMutableDictionary *titles, *taps;
@implementation UIButton (Fake)
- (void)setTitle:(NSString *)t forState:(NSUInteger)s { titles[[NSValue valueWithNonretainedObject:self]] = t; }
- (UILabel *)titleLabel { return [UILabel new]; }
@end
@interface Act : UIAction { @public void (^h)(UIAction *); } @end
@implementation Act @end
@implementation UIAction (Fake)
+ (instancetype)actionWithHandler:(void (^)(UIAction *))h { Act *a = [Act new]; a->h = [h copy]; return (id)a; }
@end
@implementation UIControl (Fake)
- (void)addAction:(UIAction *)a forControlEvents:(NSUInteger)e { taps[[NSValue valueWithNonretainedObject:self]] = a; }
@end
@implementation UIFont (Fake)
+ (UIFont *)fontWithName:(NSString *)n size:(double)s { return [self new]; }
+ (UIFont *)systemFontOfSize:(double)s { return [self new]; }
@end
static UIView *root;
@implementation UIViewController (Fake)
- (UIView *)view { if (!root) { root = [UIView new]; [self viewDidLoad]; } return root; }
- (void)loadViewIfNeeded { [self view]; }
@end
static NSURL *at;
@implementation WKWebView (Fake)
- (UIScrollView *)scrollView { return [UIScrollView new]; }
- (NSURL *)URL { return at; }
- (WKNavigation *)loadRequest:(NSURLRequest *)q { [loads addObject:q.URL.absoluteString]; at = [q.URL retain]; return nil; }
- (void)evaluateJavaScript:(NSString *)s completionHandler:(void (^)(id, NSError *))h { [js addObject:s]; if (h) h([s hasPrefix:@"!!("] ? local : nil, nil); }
@end
@implementation WKUserScript (Fake)
- (instancetype)initWithSource:(NSString *)s injectionTime:(NSInteger)t forMainFrameOnly:(BOOL)m { script = [s copy]; return self; }
@end
@implementation WKWebViewConfiguration (Fake)
- (WKUserContentController *)userContentController { return [WKUserContentController new]; }
@end
@implementation WKWebsiteDataStore (Fake)
+ (WKWebsiteDataStore *)defaultDataStore { return [self new]; }
- (void)removeDataOfTypes:(NSSet *)t modifiedSince:(NSDate *)d completionHandler:(void (^)(void))h { wiped++; h(); }
@end
@implementation ASWebAuthenticationSession (Fake)
- (instancetype)initWithURL:(NSURL *)u callbackURLScheme:(NSString *)s completionHandler:(void (^)(NSURL *, NSError *))h { asked = [u retain]; google = [h copy]; return self; }
- (BOOL)start { return YES; }
@end
@implementation UIApplication (Fake)
+ (UIApplication *)sharedApplication { return [self new]; }
@end

// koban://auth/?... below has a slash that the real address lacks: only this desktop needs it.
// ---- what a person sees and does ----
static UIStackView *panel(void) { for (UIView *v in kids(root)) for (UIView *l in kids(v)) if ([l isKindOfClass:[UIStackView class]]) return (id)l; return nil; }
static NSString *seen(void) {
    if (!panel()) return @"page";
    NSMutableArray *a = [NSMutableArray array];
    for (UIView *v in kids(panel())) { if ([v isKindOfClass:[UILabel class]]) [a addObject:((UILabel *)v).text]; if ([v isKindOfClass:[UIButton class]]) [a addObject:[NSString stringWithFormat:@"[%@]", titles[[NSValue valueWithNonretainedObject:v]]]]; }
    return a.count ? [a componentsJoinedByString:@" "] : @"logo";
}
static void tap(NSString *s) { for (UIView *v in kids(panel())) { NSValue *k = [NSValue valueWithNonretainedObject:v]; if ([titles[k] isEqualToString:s]) { ((Act *)taps[k])->h(nil); pump(); return; } } T([@"a button to tap: " stringByAppendingString:s], NO, seen()); }
static KobanPage *page;
static void said(NSString *body, NSString *host) {
    WKScriptMessage *m = [WKScriptMessage new]; WKFrameInfo *f = [WKFrameInfo new]; WKSecurityOrigin *o = [WKSecurityOrigin new];
    o->protocol_ = @"https"; o->host_ = [host retain]; f->mainFrame_ = YES; f->securityOrigin_ = o; m->body_ = [body retain]; m->frameInfo_ = f;
    [page userContentController:nil didReceiveScriptMessage:m]; pump();
}
#define SAYS(s) said(s, @"koban-nu.vercel.app")
static NSDictionary *session(NSString *who, int life) { return [@{@"access_token": [@"A-" stringByAppendingFormat:@"%@%d", who, life], @"refresh_token": [@"R-" stringByAppendingString:who], @"expires_in": @(life), @"user": @{@"email": who}} retain]; }
static NSString *lastJs(void) { return [js lastObject] ?: @""; }
static NSDictionary *body(NSURLRequest *q) { return [NSJSONSerialization JSONObjectWithData:q.HTTPBody options:0 error:NULL]; }
static NSString *param(NSURL *u, NSString *n) { for (NSURLQueryItem *i in [NSURLComponents componentsWithURL:u resolvingAgainstBaseURL:NO].queryItems) if ([i.name isEqualToString:n]) return i.value; return nil; }
static void open_(void) { root = nil; tree = nil; page = [[KobanPage alloc] init]; [page loadViewIfNeeded]; pump(); }
static double nowMs_(void) { return [[NSDate date] timeIntervalSince1970] * 1000; }
static void tokenIn(int seconds) { NSMutableDictionary *t = [NSMutableDictionary dictionaryWithDictionary:[NSJSONSerialization JSONObjectWithData:chain[@"sign-in"][@"v_Data"] options:0 error:NULL]]; t[@"x"] = @(nowMs_() + seconds * 1000.0); chain[@"sign-in"] = @{@"v_Data": [NSJSONSerialization dataWithJSONObject:t options:0 error:NULL]}; }

int main(void) {
    [NSAutoreleasePool new]; // never emptied: this build has no automatic memory management, the iPhone build does
    setbuf(stdout, NULL); blocks(); later = [NSMutableArray new]; js = [NSMutableArray new]; loads = [NSMutableArray new]; sent = [NSMutableArray new]; opened = [NSMutableArray new]; titles = [NSMutableDictionary new]; taps = [NSMutableDictionary new]; chain = [NSMutableDictionary new];
    [[NSUserDefaults standardUserDefaults] removeObjectForKey:@"installed"];

    T(@"PKCE as in the standard's own example", [challenge(@"dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk") isEqualToString:@"E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"], challenge(@"dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"));

    chain[@"sign-in"] = @{@"v_Data": [@"{\"r\":\"old\"}" dataUsingEncoding:4]};
    open_();
    T(@"a new install starts signed out", [seen() hasSuffix:@"[Continue with Google]"] && !loads.count && !chain.count, seen());
    tap(@"Continue with Google");
    T(@"goes to Google through Supabase", [asked.absoluteString hasPrefix:@"https://ufodulvjbylfvlfhopse.supabase.co/auth/v1/authorize?provider=google"] && [param(asked, @"redirect_to") isEqualToString:@"koban://auth"] && [param(asked, @"code_challenge_method") isEqualToString:@"s256"], asked);
    google(nil, [NSError errorWithDomain:@"x" code:1 userInfo:nil]); pump();
    T(@"closing the window is fine", [seen() isEqualToString:@"Koban Not signed in yet. Try again. [Continue with Google]"], seen());
    tap(@"Continue with Google"); google([NSURL URLWithString:@"koban://auth/?error=server_error&error_description=Database+error+saving+new+user"], nil); pump();
    T(@"someone else's account", [seen() hasPrefix:@"Koban That account cannot use Koban."], seen());
    tap(@"Continue with Google"); google([NSURL URLWithString:@"koban://auth/?error=server_error&error_description=Database%20error%20saving%20new%20user"], nil); pump();
    T(@"the same, written the other way", [seen() hasPrefix:@"Koban That account cannot use Koban."], seen());
    tap(@"Continue with Google"); NSString *ch = param(asked, @"code_challenge"); code = 0; google([NSURL URLWithString:@"koban://auth/?code=c1"], nil); pump();
    T(@"no connection at the last step", [seen() hasPrefix:@"Koban The sign-in did not finish."] && !chain.count, seen());
    tap(@"Continue with Google"); ch = param(asked, @"code_challenge"); code = 200; reply = session(@"r@example.com", 3600); google([NSURL URLWithString:@"koban://auth/?code=c2"], nil); pump();
    NSURLRequest *q = [sent lastObject];
    T(@"proves it started this sign-in", [[body(q) objectForKey:@"auth_code"] isEqualToString:@"c2"] && [challenge([body(q) objectForKey:@"code_verifier"]) isEqualToString:ch] && [[q valueForHTTPHeaderField:@"apikey"] hasPrefix:@"sb_publishable_"], body(q));
    T(@"then opens Koban", [loads.lastObject isEqualToString:@"https://koban-nu.vercel.app/"] && [seen() isEqualToString:@"logo"] && chain.count == 1, seen());
    T(@"kept on this phone only", [chain[@"sign-in"][@"pdmn"] isEqualToString:@"cku"], chain);

    [page add:@"exp"]; T(@"Expense waits for the page", ![lastJs() containsString:@"__kobanAdd"], js);
    [page back]; T(@"the first showing does nothing", loads.count == 1, loads);
    NSUInteger n = sent.count; SAYS(@"token");
    T(@"the page gets the sign-in", [lastJs() hasPrefix:@"window.__koban&&__koban.token({"] && [lastJs() containsString:@"A-r@example.com3600"] && sent.count == n, js);
    T(@"and the logo goes", [seen() isEqualToString:@"page"] && [[js componentsJoinedByString:@"\n"] containsString:@"__kobanAdd('exp')"], js);
    n = js.count; said(@"token", @"evil.example"); T(@"no other site gets it", js.count == n, js);
    at = [NSURL URLWithString:@"https://evil.example/"]; SAYS(@"token"); T(@"nor when the page has moved on", js.count == n, js); at = [NSURL URLWithString:@"https://koban-nu.vercel.app/#week"];

    // renewing
    tokenIn(20); open_(); n = sent.count; reply = session(@"r@example.com", 7200); hold = YES; NSUInteger k = js.count; SAYS(@"token"); SAYS(@"token");
    T(@"two asks, one renewal", sent.count == n + 1 && [[body([sent lastObject]) objectForKey:@"refresh_token"] isEqualToString:@"R-r@example.com"], sent);
    hold = NO; answer([NSURL URLWithString:@"https://x"], handler); pump();
    T(@"both answered with the new one", js.count == k + 2 && [lastJs() containsString:@"A-r@example.com7200"], js);
    T(@"kept", [[[NSString alloc] initWithData:chain[@"sign-in"][@"v_Data"] encoding:4] containsString:@"A-r@example.com7200"], chain);
    tokenIn(20); open_(); code = 0; local = @YES; SAYS(@"token"); T(@"no signal, but the page has its copy", [seen() isEqualToString:@"page"], seen());
    local = @NO; SAYS(@"token"); T(@"no signal and no copy", [seen() isEqualToString:@"Koban did not load Check your connection, then try again. [Try again] [Sign in again]"], seen());
    code = 503; tap(@"Try again"); T(@"tries again", [seen() isEqualToString:@"logo"], seen()); SAYS(@"token"); T(@"a server problem signs nobody out", [seen() hasPrefix:@"Koban did not load"] && chain.count == 1, seen());
    tap(@"Sign in again"); tap(@"Not now"); T(@"Not now loads again", [seen() isEqualToString:@"logo"], seen());
    code = 400; reply = @{@"error_code": @"refresh_token_not_found"}; SAYS(@"token"); T(@"an ended sign-in says so", [seen() hasPrefix:@"Koban Your sign-in ended."], seen());
    SAYS(@"failed"); T(@"and stays on that", [seen() hasPrefix:@"Koban Your sign-in ended."], seen());
    n = wiped; tap(@"Continue with Google"); code = 200; reply = session(@"r@example.com", 3600); google([NSURL URLWithString:@"koban://auth/?code=c3"], nil); pump(); T(@"same person: the page's copy stays", wiped == n && [seen() isEqualToString:@"logo"], @(wiped));

    // loading, leaving, coming back
    [page webView:nil didFinishNavigation:nil]; T(@"shown when loaded", [seen() isEqualToString:@"page"], seen());
    [page left]; usleep(20000); [page back]; T(@"coming back catches up", [lastJs() hasPrefix:@"window.__koban&&void __koban.resume("] && ![lastJs() hasSuffix:@"(0)"], js);
    [page webView:nil didFailProvisionalNavigation:nil withError:[NSError errorWithDomain:NSURLErrorDomain code:-999 userInfo:nil]]; T(@"a newer load is no error", [seen() isEqualToString:@"page"], seen());
    [page webView:nil didFailProvisionalNavigation:nil withError:[NSError errorWithDomain:NSURLErrorDomain code:-1009 userInfo:nil]]; T(@"no connection is", [seen() hasPrefix:@"Koban did not load"], seen());
    n = loads.count; [page left]; [page back]; T(@"and coming back tries again", loads.count == n + 1, loads); SAYS(@"token");
    n = loads.count; [page left]; [page webViewWebContentProcessDidTerminate:nil]; T(@"ended in the background: waits", loads.count == n, loads); [page back]; T(@"and loads on return", loads.count == n + 1, loads); SAYS(@"token");
    [page webViewWebContentProcessDidTerminate:nil]; T(@"ended in front: loads at once", loads.count == n + 2, loads); SAYS(@"token");
    SAYS(@"settings"); tap(@"Not now"); T(@"Not now goes back to the page", [seen() isEqualToString:@"page"] && loads.count == n + 2, seen());

    // links
    __block int let = -1; WKNavigationAction *a = [WKNavigationAction new]; WKFrameInfo *f = [WKFrameInfo new]; f->mainFrame_ = YES; a->targetFrame_ = f;
    a->request_ = [[NSURLRequest requestWithURL:[NSURL URLWithString:@"https://koban-nu.vercel.app/#plan"]] retain]; [page webView:nil decidePolicyForNavigationAction:a decisionHandler:^(WKNavigationActionPolicy p) { let = p; }]; T(@"Koban's own pages open here", let == 1, @(let));
    for (NSString *s in @[@"https://koban-nu.vercel.app.evil.example/", @"http://koban-nu.vercel.app/", @"mailto:x@example.com", @"about:blank"]) { a->request_ = [[NSURLRequest requestWithURL:[NSURL URLWithString:s]] retain]; [page webView:nil decidePolicyForNavigationAction:a decisionHandler:^(WKNavigationActionPolicy p) { let = p; }]; T(s, let == 0, @(let)); }

    // signing out, and in as someone else
    n = wiped; SAYS(@"signOut"); T(@"signs out", [seen() hasSuffix:@"account. [Continue with Google]"] && !chain.count && wiped == n + 1, seen());
    q = [sent lastObject]; T(@"tells Supabase", [q.URL.absoluteString hasSuffix:@"/auth/v1/logout?scope=local"] && [[q valueForHTTPHeaderField:@"Authorization"] hasPrefix:@"Bearer A-"], q.URL);
    n = js.count; [page add:@"inc"]; SAYS(@"token"); SAYS(@"failed"); T(@"nothing more for the page", js.count == n && [seen() hasSuffix:@"[Continue with Google]"], seen());
    reply = session(@"r@example.com", 20); tap(@"Continue with Google"); google([NSURL URLWithString:@"koban://auth/?code=c4"], nil); pump(); hold = YES; SAYS(@"token"); hold = NO; SAYS(@"signOut"); reply = session(@"r@example.com", 3600); answer([NSURL URLWithString:@"https://x"], handler); pump();
    T(@"a renewal that lands after signing out changes nothing", !chain.count && [seen() hasSuffix:@"account. [Continue with Google]"], seen());
    n = wiped; reply = session(@"a@example.com", 3600); tap(@"Continue with Google"); google([NSURL URLWithString:@"koban://auth/?code=c5"], nil); pump(); T(@"another person never sees the last one's copy", wiped == n + 1 && [seen() isEqualToString:@"logo"], @(wiped));
    printf("%d passed, %d failed\n", good, wrong);
    return wrong > 0;
}
