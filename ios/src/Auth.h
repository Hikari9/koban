#import "apple.h"

/** Public by design, the same two values the website serves. Row-level security guards the data. */
#define KOBAN_URL @"https://ufodulvjbylfvlfhopse.supabase.co"
#define KOBAN_KEY @"sb_publishable_gFmdMJoGkztGmWICHl-K_g_oaiUHwRW"
#define KOBAN_RETURN @"koban://auth"

/** One Supabase sign-in, kept in the iPhone's keychain. Everything here runs on the main thread. */
@interface Auth : NSObject {
    NSDictionary *tok; // a: access, r: refresh, e: email, x: ends at, in ms
    NSMutableArray *waiting;
    NSString *verifier;
    long turn; // goes up when the account changes, so a late answer for the old one is dropped
}
- (BOOL)signedIn;
- (NSString *)email;
/** Where Google's sign-in starts. Makes the secret that only this app holds. */
- (NSURL *)start;
/** Ends a sign-in with the address it came back on. wrong is nil when it worked. */
- (void)finish:(NSURL *)back done:(void (^)(NSString *wrong))done;
/** A sign-in good for another minute, as {t, x, e} for the page. Without one, ended says whether it is over or there is only no connection. */
- (void)token:(void (^)(NSDictionary *t, BOOL ended))done;
- (void)signOut;
@end

NSString *b64url(NSData *d);
NSString *challenge(NSString *verifier);
