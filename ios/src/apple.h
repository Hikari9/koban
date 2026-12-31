/* With Xcode this is Apple's own headers. Without it (Linux, see build.sh) the lines below say the same about the few
   parts of iOS that Koban uses, written for this app: nothing here comes from Apple's SDK. test/check-ios.py holds
   every name and number against a public listing of the iOS API, because a wrong one only shows when the app runs. */
#pragma once
#if __has_include(<UIKit/UIKit.h>)
#import <AuthenticationServices/AuthenticationServices.h>
#import <CommonCrypto/CommonDigest.h>
#import <Security/Security.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#elif defined(KOBAN_TEST)
#import "fake.h"
#else
#include <stdbool.h>
#include <stddef.h>
typedef __INT32_TYPE__ int32_t;
typedef __UINT32_TYPE__ uint32_t;
typedef __INT64_TYPE__ int64_t;
typedef __UINT64_TYPE__ uint64_t;

typedef struct objc_class *Class;
typedef struct objc_object { Class isa; } *id;
typedef struct objc_selector *SEL;
typedef bool BOOL;
#define YES __objc_yes
#define NO __objc_no
#define nil ((id)0)
typedef long NSInteger;
typedef unsigned long NSUInteger;
typedef double CGFloat;
typedef double NSTimeInterval;
typedef struct { CGFloat x, y; } CGPoint;
typedef struct { CGFloat width, height; } CGSize;
typedef struct { CGPoint origin; CGSize size; } CGRect;
static inline CGSize CGSizeMake(CGFloat w, CGFloat h) { CGSize s = {w, h}; return s; }
typedef struct CGColor *CGColorRef;
typedef const void *CFTypeRef;
typedef const struct __attribute__((objc_bridge(NSString))) __CFString *CFStringRef;
typedef const struct __attribute__((objc_bridge(NSDictionary))) __CFDictionary *CFDictionaryRef;

@class NSString, NSDictionary, NSArray, NSData, NSError, NSURL, NSURLResponse, NSURLRequest, UIWindow, UIView, UIColor;

@protocol NSObject
- (BOOL)isKindOfClass:(Class)c;
@end
__attribute__((objc_root_class))
@interface NSObject <NSObject>
+ (instancetype)alloc;
+ (Class)class;
- (instancetype)init;
- (id)copy;
@end

// ---- Foundation ----

typedef struct { unsigned long state; id __unsafe_unretained *itemsPtr; unsigned long *mutationsPtr; unsigned long extra[5]; } NSFastEnumerationState;
typedef NSUInteger NSStringEncoding;
enum { NSUTF8StringEncoding = 4 };

@interface NSString : NSObject
@property (readonly) NSUInteger length;
@property (readonly, copy) NSString *lowercaseString;
+ (instancetype)stringWithFormat:(NSString *)f, ... __attribute__((format(__NSString__, 1, 2)));
+ (instancetype)stringWithContentsOfFile:(NSString *)p encoding:(NSStringEncoding)e error:(NSError **)x;
- (instancetype)initWithData:(NSData *)d encoding:(NSStringEncoding)e;
- (NSString *)stringByAppendingString:(NSString *)s;
- (NSString *)stringByReplacingOccurrencesOfString:(NSString *)a withString:(NSString *)b;
- (BOOL)isEqualToString:(NSString *)s;
- (BOOL)containsString:(NSString *)s;
- (NSData *)dataUsingEncoding:(NSStringEncoding)e;
@end
@interface NSNumber : NSObject
@property (readonly) double doubleValue;
@property (readonly) BOOL boolValue;
+ (NSNumber *)numberWithBool:(BOOL)v;
+ (NSNumber *)numberWithDouble:(double)v;
@end
@interface NSArray<T> : NSObject
@property (readonly) NSUInteger count;
+ (instancetype)arrayWithObjects:(const T *)o count:(NSUInteger)n;
- (T)objectAtIndexedSubscript:(NSUInteger)i;
- (BOOL)containsObject:(T)o;
- (NSUInteger)countByEnumeratingWithState:(NSFastEnumerationState *)s objects:(id __unsafe_unretained *)b count:(NSUInteger)n;
@end
@interface NSMutableArray<T> : NSArray<T>
+ (instancetype)array;
+ (instancetype)arrayWithObject:(T)o;
- (void)addObject:(T)o;
- (void)removeAllObjects;
@end
@interface NSDictionary<K, V> : NSObject
+ (instancetype)dictionaryWithObjects:(const V *)o forKeys:(const K *)k count:(NSUInteger)n;
- (V)objectForKeyedSubscript:(K)k;
@end
@interface NSMutableDictionary<K, V> : NSDictionary<K, V>
+ (instancetype)dictionary;
- (void)setObject:(V)o forKeyedSubscript:(K)k;
@end
@interface NSSet<T> : NSObject
@end
@interface NSData : NSObject
@property (readonly) NSUInteger length;
@property (readonly) const void *bytes;
+ (instancetype)dataWithBytes:(const void *)b length:(NSUInteger)n;
- (NSString *)base64EncodedStringWithOptions:(NSUInteger)o;
@end
@interface NSDate : NSObject
@property (class, readonly, copy) NSDate *distantPast;
@property (readonly) NSTimeInterval timeIntervalSince1970;
+ (instancetype)date;
@end
@interface NSError : NSObject
@property (readonly, copy) NSString *domain;
@property (readonly) NSInteger code;
@end
@interface NSURL : NSObject
@property (readonly, copy) NSString *scheme;
@property (readonly, copy) NSString *host;
+ (instancetype)URLWithString:(NSString *)s;
@end
@interface NSURLQueryItem : NSObject
@property (readonly) NSString *name;
@property (readonly) NSString *value;
@end
@interface NSURLComponents : NSObject
@property (copy) NSArray<NSURLQueryItem *> *queryItems;
+ (instancetype)componentsWithURL:(NSURL *)u resolvingAgainstBaseURL:(BOOL)r;
@end
@interface NSURLRequest : NSObject
@property (readonly, copy) NSURL *URL;
+ (instancetype)requestWithURL:(NSURL *)u;
@end
@interface NSMutableURLRequest : NSURLRequest
@property (copy) NSString *HTTPMethod;
@property (copy) NSData *HTTPBody;
@property NSTimeInterval timeoutInterval;
- (void)setValue:(NSString *)v forHTTPHeaderField:(NSString *)f;
@end
@interface NSURLResponse : NSObject
@end
@interface NSHTTPURLResponse : NSURLResponse
@property (readonly) NSInteger statusCode;
@end
@interface NSURLSessionTask : NSObject
- (void)resume;
@end
@interface NSURLSessionDataTask : NSURLSessionTask
@end
@interface NSURLSession : NSObject
@property (class, readonly, strong) NSURLSession *sharedSession;
- (NSURLSessionDataTask *)dataTaskWithRequest:(NSURLRequest *)q completionHandler:(void (^)(NSData *d, NSURLResponse *r, NSError *e))h;
@end
@interface NSJSONSerialization : NSObject
+ (id)JSONObjectWithData:(NSData *)d options:(NSUInteger)o error:(NSError **)e;
+ (NSData *)dataWithJSONObject:(id)o options:(NSUInteger)p error:(NSError **)e;
@end
@interface NSUserDefaults : NSObject
@property (class, readonly, strong) NSUserDefaults *standardUserDefaults;
- (BOOL)boolForKey:(NSString *)k;
- (void)setBool:(BOOL)v forKey:(NSString *)k;
@end
@interface NSBundle : NSObject
@property (class, readonly, strong) NSBundle *mainBundle;
- (NSString *)pathForResource:(NSString *)n ofType:(NSString *)t;
@end
extern NSString *const NSURLErrorDomain;
enum { NSURLErrorCancelled = -999 };

// ---- C: keychain, SHA-256, main queue ----

extern const CFStringRef kSecClass, kSecClassGenericPassword, kSecAttrService, kSecAttrAccount, kSecReturnData, kSecValueData, kSecAttrAccessible,
    kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly;
int32_t SecItemCopyMatching(CFDictionaryRef q, CFTypeRef *r);
int32_t SecItemAdd(CFDictionaryRef a, CFTypeRef *r);
int32_t SecItemDelete(CFDictionaryRef q);
int SecRandomCopyBytes(const void *rnd, size_t n, void *b);

typedef uint32_t CC_LONG;
enum { CC_SHA256_DIGEST_LENGTH = 32 };
unsigned char *CC_SHA256(const void *d, CC_LONG n, unsigned char *md);

@protocol OS_dispatch_queue <NSObject> @end
typedef NSObject<OS_dispatch_queue> *dispatch_queue_t;
extern struct dispatch_queue_s { int x; } _dispatch_main_q;
static inline dispatch_queue_t dispatch_get_main_queue(void) { return (__bridge dispatch_queue_t)(void *)&_dispatch_main_q; }
void dispatch_async(dispatch_queue_t q, void (^b)(void));
void dispatch_after(uint64_t t, dispatch_queue_t q, void (^b)(void));
uint64_t dispatch_time(uint64_t base, int64_t ns);
#define DISPATCH_TIME_NOW 0ull

// ---- UIKit ----

typedef NSInteger UIStatusBarStyle;
enum { UIStatusBarStyleDarkContent = 3 };
enum { UIViewAutoresizingFlexibleWidth = 2, UIViewAutoresizingFlexibleHeight = 16 };
enum { UIScrollViewContentInsetAdjustmentNever = 2 };
enum { UIControlStateNormal = 0, UIControlEventTouchUpInside = 64, UIButtonTypeSystem = 1 };
enum { NSTextAlignmentCenter = 1, UIViewContentModeCenter = 4, UILayoutConstraintAxisVertical = 1 };

@interface UIColor : NSObject
@property (readonly) CGColorRef CGColor;
+ (UIColor *)colorWithRed:(CGFloat)r green:(CGFloat)g blue:(CGFloat)b alpha:(CGFloat)a;
@end
@interface UIFont : NSObject
+ (UIFont *)fontWithName:(NSString *)n size:(CGFloat)s;
+ (UIFont *)systemFontOfSize:(CGFloat)s;
@end
@interface UIImage : NSObject
+ (UIImage *)imageNamed:(NSString *)n;
@end
@interface CALayer : NSObject
@property CGFloat cornerRadius, borderWidth, shadowRadius;
@property CGColorRef borderColor, shadowColor;
@property CGSize shadowOffset;
@property float shadowOpacity;
@end
@interface NSLayoutConstraint : NSObject
@property (getter=isActive) BOOL active;
@end
@interface NSLayoutAnchor : NSObject
- (NSLayoutConstraint *)constraintEqualToAnchor:(NSLayoutAnchor *)a;
- (NSLayoutConstraint *)constraintEqualToAnchor:(NSLayoutAnchor *)a constant:(CGFloat)c;
@end
@interface NSLayoutDimension : NSLayoutAnchor
- (NSLayoutConstraint *)constraintEqualToConstant:(CGFloat)c;
@end
@interface UIResponder : NSObject
@end
@interface UIView : UIResponder
@property CGRect bounds;
@property (copy) UIColor *backgroundColor;
@property (getter=isOpaque) BOOL opaque;
@property NSUInteger autoresizingMask;
@property NSInteger contentMode;
@property BOOL translatesAutoresizingMaskIntoConstraints;
@property (readonly, strong) CALayer *layer;
@property (readonly) UIWindow *window;
@property (readonly, strong) NSLayoutAnchor *leadingAnchor, *trailingAnchor, *centerYAnchor;
@property (readonly, strong) NSLayoutDimension *heightAnchor;
- (instancetype)initWithFrame:(CGRect)f;
- (void)addSubview:(UIView *)v;
- (void)removeFromSuperview;
@end
@interface UIScrollView : UIView
@property NSInteger contentInsetAdjustmentBehavior;
@property BOOL showsVerticalScrollIndicator;
@end
@interface UILabel : UIView
@property (copy) NSString *text;
@property (strong) UIFont *font;
@property (strong) UIColor *textColor;
@property NSInteger numberOfLines, textAlignment;
@end
@interface UIImageView : UIView
- (instancetype)initWithImage:(UIImage *)i;
@end
@interface UIStackView : UIView
@property NSInteger axis;
@property CGFloat spacing;
- (instancetype)initWithArrangedSubviews:(NSArray *)v;
- (void)addArrangedSubview:(UIView *)v;
@end
@interface UIAction : NSObject
+ (instancetype)actionWithHandler:(void (^)(UIAction *a))h;
@end
@interface UIControl : UIView
- (void)addAction:(UIAction *)a forControlEvents:(NSUInteger)e;
@end
@interface UIButton : UIControl
@property (readonly, strong) UILabel *titleLabel;
+ (instancetype)buttonWithType:(NSInteger)t;
- (void)setTitle:(NSString *)t forState:(NSUInteger)s;
- (void)setTitleColor:(UIColor *)c forState:(NSUInteger)s;
@end
@interface UIViewController : UIResponder
@property (strong) UIView *view;
@property (readonly) UIStatusBarStyle preferredStatusBarStyle;
- (void)viewDidLoad;
- (void)loadViewIfNeeded;
@end
@interface UIScene : UIResponder
@end
@interface UIWindowScene : UIScene
@end
@interface UISceneSession : NSObject
@end
@interface UIApplicationShortcutItem : NSObject
@property (readonly, copy) NSString *type;
@end
@interface UISceneConnectionOptions : NSObject
@property (readonly) UIApplicationShortcutItem *shortcutItem;
@end
@interface UIWindow : UIView
@property (strong) UIViewController *rootViewController;
- (instancetype)initWithWindowScene:(UIWindowScene *)s;
- (void)makeKeyAndVisible;
@end
@interface UIApplication : UIResponder
@property (class, readonly, strong) UIApplication *sharedApplication;
- (void)openURL:(NSURL *)u options:(NSDictionary *)o completionHandler:(void (^)(BOOL ok))h;
@end
@protocol UIApplicationDelegate <NSObject>
@end
@protocol UISceneDelegate <NSObject>
@optional
- (void)scene:(UIScene *)s willConnectToSession:(UISceneSession *)n options:(UISceneConnectionOptions *)o;
- (void)sceneDidEnterBackground:(UIScene *)s;
- (void)sceneWillEnterForeground:(UIScene *)s;
@end
@protocol UIWindowSceneDelegate <UISceneDelegate>
@optional
@property (nonatomic, strong) UIWindow *window;
- (void)windowScene:(UIWindowScene *)s performActionForShortcutItem:(UIApplicationShortcutItem *)i completionHandler:(void (^)(BOOL))h;
@end
int UIApplicationMain(int argc, char **argv, NSString *app, NSString *delegate);

// ---- WebKit ----

enum { WKUserScriptInjectionTimeAtDocumentStart = 0 };
typedef NSInteger WKNavigationActionPolicy, WKNavigationResponsePolicy;
enum { WKNavigationActionPolicyCancel = 0, WKNavigationActionPolicyAllow = 1, WKNavigationResponsePolicyCancel = 0, WKNavigationResponsePolicyAllow = 1 };
@class WKWebView, WKNavigation;

@interface WKUserScript : NSObject
- (instancetype)initWithSource:(NSString *)s injectionTime:(NSInteger)t forMainFrameOnly:(BOOL)m;
@end
@interface WKSecurityOrigin : NSObject
@property (readonly, copy) NSString *protocol;
@property (readonly, copy) NSString *host;
@end
@interface WKFrameInfo : NSObject
@property (readonly, getter=isMainFrame) BOOL mainFrame;
@property (readonly) WKSecurityOrigin *securityOrigin;
@end
@interface WKScriptMessage : NSObject
@property (readonly, copy) id body;
@property (readonly, copy) WKFrameInfo *frameInfo;
@end
@class WKUserContentController;
@protocol WKScriptMessageHandler <NSObject>
- (void)userContentController:(WKUserContentController *)u didReceiveScriptMessage:(WKScriptMessage *)m;
@end
@interface WKUserContentController : NSObject
- (void)addUserScript:(WKUserScript *)s;
- (void)addScriptMessageHandler:(id<WKScriptMessageHandler>)h name:(NSString *)n;
@end
@interface WKWebViewConfiguration : NSObject
@property (strong) WKUserContentController *userContentController;
@property BOOL limitsNavigationsToAppBoundDomains;
@end
@interface WKNavigationAction : NSObject
@property (readonly, copy) NSURLRequest *request;
@property (readonly, copy) WKFrameInfo *targetFrame;
@end
@interface WKNavigationResponse : NSObject
@property (readonly, copy) NSURLResponse *response;
@property (readonly, getter=isForMainFrame) BOOL forMainFrame;
@end
@protocol WKNavigationDelegate <NSObject>
@optional
- (void)webView:(WKWebView *)w decidePolicyForNavigationAction:(WKNavigationAction *)a decisionHandler:(void (^)(WKNavigationActionPolicy))ok;
- (void)webView:(WKWebView *)w decidePolicyForNavigationResponse:(WKNavigationResponse *)r decisionHandler:(void (^)(WKNavigationResponsePolicy))ok;
- (void)webView:(WKWebView *)w didFinishNavigation:(WKNavigation *)n;
- (void)webView:(WKWebView *)w didFailProvisionalNavigation:(WKNavigation *)n withError:(NSError *)e;
- (void)webView:(WKWebView *)w didFailNavigation:(WKNavigation *)n withError:(NSError *)e;
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)w;
@end
@interface WKWebView : UIView
@property (assign) id<WKNavigationDelegate> navigationDelegate;
@property BOOL allowsBackForwardNavigationGestures;
@property (readonly, strong) UIScrollView *scrollView;
@property (readonly, copy) NSURL *URL;
- (instancetype)initWithFrame:(CGRect)f configuration:(WKWebViewConfiguration *)c;
- (WKNavigation *)loadRequest:(NSURLRequest *)q;
- (void)evaluateJavaScript:(NSString *)s completionHandler:(void (^)(id v, NSError *e))h;
@end
@interface WKWebsiteDataStore : NSObject
+ (WKWebsiteDataStore *)defaultDataStore;
+ (NSSet *)allWebsiteDataTypes;
- (void)removeDataOfTypes:(NSSet *)t modifiedSince:(NSDate *)d completionHandler:(void (^)(void))h;
@end

// ---- AuthenticationServices ----

@class ASWebAuthenticationSession;
@protocol ASWebAuthenticationPresentationContextProviding <NSObject>
- (UIWindow *)presentationAnchorForWebAuthenticationSession:(ASWebAuthenticationSession *)s;
@end
@interface ASWebAuthenticationSession : NSObject
@property (assign) id<ASWebAuthenticationPresentationContextProviding> presentationContextProvider;
- (instancetype)initWithURL:(NSURL *)u callbackURLScheme:(NSString *)s completionHandler:(void (^)(NSURL *u, NSError *e))h;
- (BOOL)start;
@end
#endif
