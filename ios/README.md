# Koban for iPhone

Koban as an iPhone app: the full Koban inside the app with no browser around it. No libraries; plain Objective-C on Apple's own frameworks. iOS 15 and up.

- **Koban itself:** `src/Koban.m` shows the live website in a WKWebView, so a change to the website needs no new app. The app signs the page in, as on Android and with the same `android/assets/page.js`. iOS does not let an app answer the page's request for `config.js`, so `page.js` here waits for `RM_CONFIG` to be set and runs the Android script at that moment. The website needs `start.js`, `RM_CONFIG`, `#app` and `[data-add]` to stay as they are; `test/web.js` checks that.
- **Offline:** the site's own service worker and storage, as in Safari. They only work inside an app for the addresses in `WKAppBoundDomains` in `Info.plist`: if the site ever moves, change it there, in `Koban.m` and in `build.sh`.
- **Sign-in:** Google through Supabase (PKCE) in iOS's own sign-in window, because Google does not allow it inside an app's page. Supabase sends it to the website, and `public/to-app.js` there hands it to the app as `koban://auth`. Adding `koban://auth` to Supabase's Redirect URLs would do without that step. The sign-in is kept in the keychain of this iPhone only.
- **Long press on the icon:** Expense and Income open the entry sheet.
- **Not here yet:** home screen widgets and the Android entry screen. iOS widgets have to be written in SwiftUI, which needs a Mac with Xcode, and they need an App Group to share the sign-in.

## Build
    ./build.sh   # build/Koban-<version>-unsigned.ipa

Works on Linux without a Mac: Ubuntu's `clang`, `lld`, `llvm` and `zip`. There, `src/apple.h` declares the parts of iOS the app uses in our own words, and no file of Apple's is needed. On a Mac with Xcode the same script uses Apple's headers and linker. `tools/art.sh` draws the icon.

## Test
What to install is at the top of each file.

    test/app.sh            # the app's own code against stand-ins for iOS: sign-in, renewing, errors, signing out
    node test/web.js       # the website inside the app, in real WebKit, with and without a signal
    python3 test/check-ios.py <types>   # every iOS name and number in apple.h against a public listing

None of this is an iPhone. What only a phone can show: that the app starts, the sign-in window, the keychain, and offline inside the app.

## Install
The IPA is not signed, and an iPhone only runs signed apps, so whatever installs it signs it with an Apple account. With a free one Apple lets the app run for 7 days, then it has to be installed again, and at most 3 such apps fit on a phone. A paid Apple Developer account makes that a year.

## Release
Both apps go out together, every time, with the same version number. `build.sh` takes it from `android/AndroidManifest.xml`, so there is nothing to raise here. When the Android version is ready:

1. On the same commit, run `./build.sh` and the tests above. No signing key is needed.
2. Make a draft pre-release: tag `ios-v<version>` on that commit, title `Koban for iPhone <version> (unsigned)`. Say what is new on iPhone, and what is only on Android, like widgets.
3. Attach `build/Koban-<version>-unsigned.ipa`, check its size and SHA-256 against the build, then publish it right after the Android release.

Website changes reach the iPhone app by themselves. A new IPA has to be installed by hand, because iOS does not let an app replace itself. Never attach a signed file, a certificate or any money data.
