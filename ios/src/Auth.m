#import "Auth.h"

static double nowMs(void) { return [[NSDate date] timeIntervalSince1970] * 1000; }

NSString *b64url(NSData *d) {
    NSString *s = [d base64EncodedStringWithOptions:0];
    s = [s stringByReplacingOccurrencesOfString:@"+" withString:@"-"];
    s = [s stringByReplacingOccurrencesOfString:@"/" withString:@"_"];
    return [s stringByReplacingOccurrencesOfString:@"=" withString:@""];
}

NSString *challenge(NSString *verifier) {
    NSData *d = [verifier dataUsingEncoding:NSUTF8StringEncoding];
    unsigned char h[CC_SHA256_DIGEST_LENGTH];
    CC_SHA256(d.bytes, (CC_LONG)d.length, h);
    return b64url([NSData dataWithBytes:h length:sizeof h]);
}

static NSString *text(id v) { return [v isKindOfClass:[NSString class]] ? v : @""; }

// ---- keychain ----

static NSMutableDictionary *slot(void) {
    NSMutableDictionary *q = [NSMutableDictionary dictionary];
    q[(__bridge id)kSecClass] = (__bridge id)kSecClassGenericPassword;
    q[(__bridge id)kSecAttrService] = @"koban";
    q[(__bridge id)kSecAttrAccount] = @"sign-in";
    return q;
}

static NSDictionary *kept(void) {
    NSMutableDictionary *q = slot();
    q[(__bridge id)kSecReturnData] = @YES;
    CFTypeRef r = NULL;
    if (SecItemCopyMatching((__bridge CFDictionaryRef)q, &r) != 0 || !r) return nil;
    NSDictionary *t = [NSJSONSerialization JSONObjectWithData:(__bridge_transfer NSData *)r options:0 error:NULL];
    return [t isKindOfClass:[NSDictionary class]] && text(t[@"r"]).length ? t : nil;
}

/** This phone only: it is not in backups and does not move to another iPhone. */
static void keep(NSDictionary *t) {
    SecItemDelete((__bridge CFDictionaryRef)slot());
    if (!t) return;
    NSMutableDictionary *q = slot();
    q[(__bridge id)kSecValueData] = [NSJSONSerialization dataWithJSONObject:t options:0 error:NULL];
    q[(__bridge id)kSecAttrAccessible] = (__bridge id)kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly;
    SecItemAdd((__bridge CFDictionaryRef)q, NULL);
}

// ---- Supabase ----

/** code is 0 when nothing answered. */
static void post(NSString *path, NSDictionary *body, NSString *bearer, void (^done)(long code, NSDictionary *o)) {
    NSMutableURLRequest *q = [NSMutableURLRequest requestWithURL:[NSURL URLWithString:[KOBAN_URL stringByAppendingString:path]]];
    q.HTTPMethod = @"POST";
    q.timeoutInterval = 20;
    [q setValue:KOBAN_KEY forHTTPHeaderField:@"apikey"];
    [q setValue:@"application/json" forHTTPHeaderField:@"Content-Type"];
    if (bearer) [q setValue:[@"Bearer " stringByAppendingString:bearer] forHTTPHeaderField:@"Authorization"];
    q.HTTPBody = [NSJSONSerialization dataWithJSONObject:body options:0 error:NULL];
    [[[NSURLSession sharedSession] dataTaskWithRequest:q completionHandler:^(NSData *d, NSURLResponse *r, NSError *e) {
        long code = !e && [r isKindOfClass:[NSHTTPURLResponse class]] ? (long)((NSHTTPURLResponse *)r).statusCode : 0;
        id o = d.length ? [NSJSONSerialization JSONObjectWithData:d options:0 error:NULL] : nil;
        NSDictionary *a = [o isKindOfClass:[NSDictionary class]] ? o : nil;
        dispatch_async(dispatch_get_main_queue(), ^{ done(code, a); });
    }] resume];
}

@implementation Auth

- (instancetype)init {
    if ((self = [super init])) {
        waiting = [NSMutableArray array];
        // iOS leaves the keychain in place when an app is deleted. A new install starts signed out.
        NSUserDefaults *u = [NSUserDefaults standardUserDefaults];
        if ([u boolForKey:@"installed"]) tok = kept();
        else { keep(nil); [u setBool:YES forKey:@"installed"]; }
    }
    return self;
}

- (BOOL)signedIn { return tok != nil; }
- (NSString *)email { return text(tok[@"e"]); }

- (NSURL *)start {
    unsigned char b[48];
    if (SecRandomCopyBytes(NULL, sizeof b, b) != 0) return nil;
    verifier = b64url([NSData dataWithBytes:b length:sizeof b]);
    return [NSURL URLWithString:[NSString stringWithFormat:@"%@/auth/v1/authorize?provider=google&redirect_to=koban%%3A%%2F%%2Fauth&code_challenge=%@&code_challenge_method=s256",
        KOBAN_URL, challenge(verifier)]];
}

- (BOOL)take:(NSDictionary *)o {
    NSString *a = text(o[@"access_token"]), *r = text(o[@"refresh_token"]);
    if (!a.length || !r.length) return NO;
    NSDictionary *u = [o[@"user"] isKindOfClass:[NSDictionary class]] ? o[@"user"] : nil;
    NSString *e = text(u[@"email"]).length ? text(u[@"email"]) : [self email];
    double in = [o[@"expires_in"] isKindOfClass:[NSNumber class]] ? [o[@"expires_in"] doubleValue] : 3600;
    tok = @{@"a": a, @"r": r, @"e": e, @"x": @(nowMs() + in * 1000)};
    keep(tok);
    return YES;
}

- (void)finish:(NSURL *)back done:(void (^)(NSString *))done {
    NSString *code = nil, *why = nil, *v = verifier;
    for (NSURLQueryItem *i in [NSURLComponents componentsWithURL:back resolvingAgainstBaseURL:NO].queryItems) {
        if ([i.name isEqualToString:@"code"]) code = i.value;
        if ([i.name isEqualToString:@"error_description"]) why = [i.value stringByReplacingOccurrencesOfString:@"+" withString:@" "]; // iOS leaves these as they are
    }
    verifier = nil;
    if (!code.length || !v) {
        BOOL no = [why.lowercaseString containsString:@"database error"];
        done(no ? @"That account cannot use Koban." : @"Google did not finish the sign-in. Try again.");
        return;
    }
    post(@"/auth/v1/token?grant_type=pkce", @{@"auth_code": code, @"code_verifier": v}, nil, ^(long c, NSDictionary *o) {
        BOOL ok = c == 200 && [self take:o];
        if (ok) self->turn++;
        done(ok ? nil : @"The sign-in did not finish. Check your connection and try again.");
    });
}

- (NSDictionary *)good {
    return tok && [tok[@"x"] doubleValue] >= nowMs() + 60000 ? @{@"t": tok[@"a"], @"x": tok[@"x"], @"e": [self email]} : nil;
}

/** A sign-in can be renewed only once, so everyone who asks meanwhile waits for the same answer. */
- (void)token:(void (^)(NSDictionary *, BOOL))done {
    NSDictionary *g = [self good];
    if (g || !tok) { done(g, !tok); return; }
    [waiting addObject:[done copy]];
    if (waiting.count > 1) return;
    long mine = turn;
    post(@"/auth/v1/token?grant_type=refresh_token", @{@"refresh_token": tok[@"r"]}, nil, ^(long c, NSDictionary *o) {
        BOOL same = mine == self->turn, ended = NO;
        if (same && c == 200) [self take:o];
        else if (same) ended = c == 400 || c == 401 || c == 403;
        NSArray *all = [self->waiting copy];
        [self->waiting removeAllObjects];
        NSDictionary *t = [self good];
        for (void (^w)(NSDictionary *, BOOL) in all) w(t, !t && (ended || !self->tok));
    });
}

- (void)signOut {
    NSString *a = tok[@"a"];
    tok = nil;
    turn++;
    keep(nil);
    if (a) post(@"/auth/v1/logout?scope=local", @{}, a, ^(long c, NSDictionary *o) {});
}

@end
