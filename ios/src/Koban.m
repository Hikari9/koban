#import "Auth.h"

#define HOST @"koban-nu.vercel.app"
#define SITE @"https://koban-nu.vercel.app"

static UIColor *rgb(unsigned c) { return [UIColor colorWithRed:(c >> 16 & 255) / 255.0 green:(c >> 8 & 255) / 255.0 blue:(c & 255) / 255.0 alpha:1]; }
#define CREAM rgb(0xfff6df)
#define INK rgb(0x15121f)
#define MUTE rgb(0x5d5866)
#define BLUE rgb(0x2b4bff)
#define WHITE rgb(0xffffff)

static UIFont *face(NSString *name, double size) { return [UIFont fontWithName:name size:size] ?: [UIFont systemFontOfSize:size]; }
#define DISPLAY @"BricolageGrotesque-ExtraBold"
#define BOLD @"DMSans-Bold"
#define BODY @"DMSans-Medium"

static BOOL ours(NSURL *u) { return [u.scheme isEqualToString:@"https"] && [u.host isEqualToString:HOST]; }

typedef enum { NONE, LOADING, WRONG, SIGN_IN } Cover;

/** The live website, signed in by the app, with no browser around it; and the few screens it cannot show itself. */
@interface KobanPage : UIViewController <WKNavigationDelegate, WKScriptMessageHandler, ASWebAuthenticationPresentationContextProviding> {
    Auth *auth;
    WKWebView *web;
    UIView *cover;
    Cover what;
    ASWebAuthenticationSession *google;
    NSString *add; // "exp" or "inc": what a long press on the icon asked for
    double away;
    BOOL front, dead;
    BOOL behind; // the page is worth going back to under the cover
}
- (void)add:(NSString *)kind;
- (void)left;
- (void)back;
@end

@implementation KobanPage

- (UIStatusBarStyle)preferredStatusBarStyle { return UIStatusBarStyleDarkContent; }

- (void)viewDidLoad {
    [super viewDidLoad];
    self.view.backgroundColor = CREAM;
    front = YES;
    auth = [[Auth alloc] init];

    WKWebViewConfiguration *c = [[WKWebViewConfiguration alloc] init];
    c.limitsNavigationsToAppBoundDomains = YES; // with WKAppBoundDomains in Info.plist, this is what lets the site keep itself for days without a signal
    NSString *js = [NSString stringWithContentsOfFile:[[NSBundle mainBundle] pathForResource:@"page" ofType:@"js"] encoding:NSUTF8StringEncoding error:NULL];
    [c.userContentController addUserScript:[[WKUserScript alloc] initWithSource:js ?: @"" injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
    [c.userContentController addScriptMessageHandler:self name:@"koban"];
    web = [[WKWebView alloc] initWithFrame:self.view.bounds configuration:c];
    web.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    web.navigationDelegate = self;
    web.allowsBackForwardNavigationGestures = YES; // a swipe from the edge goes back, as in Safari
    web.opaque = NO;
    web.backgroundColor = CREAM;
    web.scrollView.backgroundColor = CREAM;
    web.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever; // the page leaves room for the notch itself
    web.scrollView.showsVerticalScrollIndicator = NO;
    [self.view addSubview:web];

    if ([auth signedIn]) [self load];
    else [self signIn:nil];
}

- (void)load {
    dead = behind = NO;
    [self cover:LOADING title:nil text:nil buttons:nil];
    [web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:SITE @"/"]]];
}

/** Everything the page keeps on this phone: the copy for no signal, and the money data in it. */
- (void)forget:(void (^)(void))then {
    [[WKWebsiteDataStore defaultDataStore] removeDataOfTypes:[WKWebsiteDataStore allWebsiteDataTypes] modifiedSince:[NSDate distantPast] completionHandler:then];
}

// ---- what the page can ask for ----

- (void)userContentController:(WKUserContentController *)u didReceiveScriptMessage:(WKScriptMessage *)m {
    WKSecurityOrigin *o = m.frameInfo.securityOrigin;
    if (!m.frameInfo.mainFrame || ![o.protocol isEqualToString:@"https"] || ![o.host isEqualToString:HOST] || ![auth signedIn]) return;
    NSString *s = [m.body isKindOfClass:[NSString class]] ? m.body : @"";
    if ([s isEqualToString:@"token"]) { if (what == LOADING) [self uncover]; [self giveToken]; }
    else if ([s isEqualToString:@"failed"]) [self failed];
    else if ([s isEqualToString:@"settings"]) [self signIn:nil];
    else if ([s isEqualToString:@"signOut"]) {
        [auth signOut];
        [self signIn:nil];
        [self forget:^{}];
    }
}

- (void)js:(NSString *)s then:(void (^)(id v))then {
    [web evaluateJavaScript:s completionHandler:^(id v, NSError *e) { if (then) then(v); }];
}

- (void)giveToken {
    [auth token:^(NSDictionary *t, BOOL ended) {
        if (![self->auth signedIn] || !ours(self->web.URL)) return; // signed out meanwhile
        if (t) {
            NSData *d = [NSJSONSerialization dataWithJSONObject:t options:0 error:NULL];
            [self js:[NSString stringWithFormat:@"window.__koban&&__koban.token(%@)", [[NSString alloc] initWithData:d encoding:NSUTF8StringEncoding]] then:nil];
        } else if (ended) [self signIn:@"Your sign-in ended. Sign in again to update."];
        else [self offline:YES];
    }];
}

/** No connection. The page stays if it is showing the copy kept on the phone, which can take it a moment to open. */
- (void)offline:(BOOL)again {
    [self js:@"!!(window.__koban&&__koban.offline())" then:^(id v) {
        if ([v isKindOfClass:[NSNumber class]] && [v boolValue]) return;
        if (!again) { [self failed]; return; }
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 1000000000LL), dispatch_get_main_queue(), ^{ [self offline:NO]; });
    }];
}

// ---- coming and going ----

- (void)add:(NSString *)kind {
    if (![auth signedIn]) return;
    add = kind;
    if (what == NONE) [self addNow];
}

- (void)addNow {
    if ([add isEqualToString:@"exp"] || [add isEqualToString:@"inc"])
        [self js:[NSString stringWithFormat:@"window.__kobanAdd&&__kobanAdd('%@')", add] then:nil];
    add = nil;
}

- (void)left { front = NO; away = [[NSDate date] timeIntervalSince1970]; }

- (void)back {
    front = YES;
    double ms = away ? ([[NSDate date] timeIntervalSince1970] - away) * 1000 : 0;
    away = 0;
    if (![auth signedIn] || what == SIGN_IN) return;
    if (dead || what == WRONG) [self load];
    else if (ms > 0 && what == NONE) [self js:[NSString stringWithFormat:@"window.__koban&&void __koban.resume(%.0f)", ms] then:nil];
}

// ---- loading ----

- (void)webView:(WKWebView *)w decidePolicyForNavigationAction:(WKNavigationAction *)a decisionHandler:(void (^)(WKNavigationActionPolicy))ok {
    NSURL *u = a.request.URL;
    if (ours(u) || (a.targetFrame && !a.targetFrame.mainFrame)) { ok(WKNavigationActionPolicyAllow); return; }
    ok(WKNavigationActionPolicyCancel); // links to other sites go to the browser
    if ([@[@"https", @"http", @"mailto"] containsObject:u.scheme ?: @""]) [[UIApplication sharedApplication] openURL:u options:@{} completionHandler:nil];
}

- (void)webView:(WKWebView *)w decidePolicyForNavigationResponse:(WKNavigationResponse *)r decisionHandler:(void (^)(WKNavigationResponsePolicy))ok {
    NSURLResponse *a = r.response;
    BOOL bad = r.forMainFrame && [a isKindOfClass:[NSHTTPURLResponse class]] && ((NSHTTPURLResponse *)a).statusCode >= 400;
    ok(bad ? WKNavigationResponsePolicyCancel : WKNavigationResponsePolicyAllow);
    if (bad) [self failed];
}

- (void)webView:(WKWebView *)w didFinishNavigation:(WKNavigation *)n { if (what == LOADING) [self uncover]; }
- (void)webView:(WKWebView *)w didFailProvisionalNavigation:(WKNavigation *)n withError:(NSError *)e { [self stopped:e]; }
- (void)webView:(WKWebView *)w didFailNavigation:(WKNavigation *)n withError:(NSError *)e { [self stopped:e]; }

- (void)stopped:(NSError *)e {
    BOOL url = [e.domain isEqualToString:NSURLErrorDomain];
    if (url && e.code == NSURLErrorCancelled) return; // a newer load took its place
    if (!url && e.code == 102) return;                // we said no to the page ourselves, and have dealt with it
    [self failed];
}

/** iOS ended the page to free memory. */
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)w {
    dead = YES;
    if (front && [auth signedIn] && what != SIGN_IN) [self load];
}

// ---- sign-in ----

- (void)signIn:(NSString *)said {
    NSMutableArray *b = [NSMutableArray arrayWithObject:[self button:@"Continue with Google" fill:INK color:WHITE tap:^{ [self google]; }]];
    if ([auth signedIn]) [b addObject:[self button:@"Not now" fill:WHITE color:INK tap:^{ if (self->behind && !self->dead) [self uncover]; else [self load]; }]];
    [self cover:SIGN_IN title:@"Koban" text:said ?: @"Your weekly money plan. Sign in with your Koban Google account." buttons:b];
}

/** Google does not allow its sign-in inside an app's own page, so this one step is iOS's own sign-in window. */
- (void)google {
    NSURL *u = [auth start];
    if (!u) return;
    google = [[ASWebAuthenticationSession alloc] initWithURL:u callbackURLScheme:@"koban" completionHandler:^(NSURL *back, NSError *e) {
        dispatch_async(dispatch_get_main_queue(), ^{
            self->google = nil;
            if (!back) { [self signIn:@"Not signed in yet. Try again."]; return; }
            [self cover:SIGN_IN title:@"Koban" text:@"Signing you in\u2026" buttons:nil];
            NSString *before = [self->auth email];
            [self->auth finish:back done:^(NSString *wrong) {
                if (wrong) { [self signIn:wrong]; return; }
                if ([before isEqualToString:[self->auth email]]) [self load];
                else [self forget:^{ [self load]; }]; // someone else's copy must not show
            }];
        });
    }];
    google.presentationContextProvider = self;
    if (![google start]) { google = nil; [self signIn:@"The sign-in window did not open. Try again."]; }
}

- (UIWindow *)presentationAnchorForWebAuthenticationSession:(ASWebAuthenticationSession *)s { return self.view.window; }

// ---- screens ----

- (void)failed {
    if (![auth signedIn] || what == SIGN_IN) return;
    behind = NO;
    [self cover:WRONG title:@"Koban did not load" text:@"Check your connection, then try again." buttons:@[
        [self button:@"Try again" fill:BLUE color:WHITE tap:^{ [self load]; }],
        [self button:@"Sign in again" fill:WHITE color:INK tap:^{ [self signIn:nil]; }]]];
}

- (void)uncover {
    [cover removeFromSuperview];
    cover = nil;
    what = NONE;
    behind = YES;
    if (add) [self addNow];
}

/** Koban's look: cream, ink outlines, hard shadows. */
- (UIView *)button:(NSString *)s fill:(UIColor *)fill color:(UIColor *)color tap:(void (^)(void))tap {
    UIButton *b = [UIButton buttonWithType:UIButtonTypeSystem];
    [b setTitle:s forState:UIControlStateNormal];
    [b setTitleColor:color forState:UIControlStateNormal];
    b.titleLabel.font = face(BOLD, 16);
    b.backgroundColor = fill;
    b.layer.cornerRadius = 16;
    b.layer.borderWidth = 2;
    b.layer.borderColor = INK.CGColor;
    b.layer.shadowColor = INK.CGColor;
    b.layer.shadowOffset = CGSizeMake(3, 4);
    b.layer.shadowRadius = 0;
    b.layer.shadowOpacity = 1;
    [b addAction:[UIAction actionWithHandler:^(UIAction *a) { tap(); }] forControlEvents:UIControlEventTouchUpInside];
    [b.heightAnchor constraintEqualToConstant:54].active = YES;
    return b;
}

- (UILabel *)label:(NSString *)s font:(UIFont *)f color:(UIColor *)c {
    UILabel *l = [[UILabel alloc] init];
    l.text = s;
    l.font = f;
    l.textColor = c;
    l.numberOfLines = 0;
    l.textAlignment = NSTextAlignmentCenter;
    return l;
}

/** Covers the page: the logo alone while it loads, or what is wrong and what to do. */
- (void)cover:(Cover)kind title:(NSString *)title text:(NSString *)text buttons:(NSArray *)buttons {
    [cover removeFromSuperview];
    what = kind;
    cover = [[UIView alloc] initWithFrame:self.view.bounds];
    cover.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    cover.backgroundColor = CREAM;
    UIImageView *logo = [[UIImageView alloc] initWithImage:[UIImage imageNamed:@"logo"]];
    logo.contentMode = UIViewContentModeCenter;
    UIStackView *l = [[UIStackView alloc] initWithArrangedSubviews:@[logo]];
    l.axis = UILayoutConstraintAxisVertical;
    l.spacing = 12;
    if (title) [l addArrangedSubview:[self label:title font:face(DISPLAY, 28) color:INK]];
    if (text) [l addArrangedSubview:[self label:text font:face(BODY, 16) color:MUTE]];
    for (UIView *b in buttons) [l addArrangedSubview:b];
    l.translatesAutoresizingMaskIntoConstraints = NO;
    [cover addSubview:l];
    [self.view addSubview:cover];
    for (NSLayoutConstraint *c in @[
        [l.centerYAnchor constraintEqualToAnchor:cover.centerYAnchor],
        [l.leadingAnchor constraintEqualToAnchor:cover.leadingAnchor constant:28],
        [l.trailingAnchor constraintEqualToAnchor:cover.trailingAnchor constant:-28]]) c.active = YES;
}

@end

// ---- the app around it ----

@interface KobanScene : UIResponder <UIWindowSceneDelegate> { KobanPage *page; UIWindow *window; }
@property (nonatomic, strong) UIWindow *window;
@end

@implementation KobanScene
@synthesize window;

- (void)scene:(UIScene *)s willConnectToSession:(UISceneSession *)n options:(UISceneConnectionOptions *)o {
    self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)s];
    page = [[KobanPage alloc] init];
    self.window.rootViewController = page;
    [self.window makeKeyAndVisible];
    [page loadViewIfNeeded];
    if (o.shortcutItem) [page add:o.shortcutItem.type];
}

- (void)windowScene:(UIWindowScene *)s performActionForShortcutItem:(UIApplicationShortcutItem *)i completionHandler:(void (^)(BOOL))done {
    [page add:i.type];
    done(YES);
}

- (void)sceneDidEnterBackground:(UIScene *)s { [page left]; }
- (void)sceneWillEnterForeground:(UIScene *)s { [page back]; }

@end

@interface KobanApp : UIResponder <UIApplicationDelegate>
@end

@implementation KobanApp
@end

int main(int argc, char **argv) {
    @autoreleasepool { return UIApplicationMain(argc, argv, nil, @"KobanApp"); }
}
