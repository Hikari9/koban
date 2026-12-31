# Koban for Android

Koban as an app: home screen widgets, the entry screen behind them, and the full Koban inside the app with no browser around it. No libraries; plain Java on the Android framework. Android 8 and up.

- **Widget:** one drawing (`Painter.java`) that adapts from small to large. Small shows what's left, medium adds three envelope buttons, large lists every envelope with Expense and Income. Amounts are hidden by default: a tap shows them for 10 seconds, the eye keeps them on.
- **Buttons widget:** no amounts at all, just Expense and Income. A tap anywhere else opens Koban, or the setup screen before sign-in.
- **Entry screen:** every Expense, Income and envelope button on every widget opens it (`CalcActivity.java`; `Entry.java` holds what is typed, `Tiles.java` the category cards and what they say, `Pad.java` draws both steps, `Calc.java` does the sums). Two steps: the amount, then one scrolling page of category cards, where a tap saves. The cards stay in one order: the plan's `order` (a list of category names), then the rest by how often they were used in the last 60 days. A row on top holds the latest picks. A card shows what its envelope has left and a bar: solid is used, striped is this amount, red is over. A card with no envelope shows this month's total. After a tap a bar offers Undo, a note and another entry. The website's entry sheet has the same two steps; `test/parity.js` compares the cards.
- **Koban itself:** `AppActivity.java` shows the live website in a WebView. The app signs the page in: it answers the page's `config.js` with `assets/page.js`, which passes the app's own sign-in to supabase-js. Google does not allow its sign-in inside a WebView, so that one step opens in the browser. The website's `public/app.js` and the element ids named at the top of `page.js` have to keep working together; `test/page.js` checks that.
- **Offline:** when the app has no connection it asks the page (`__koban.offline()`). A page showing its own copy sets `window.KOBAN_LOCAL = true` before it first asks who is signed in, and then stays on screen. `KobanApp.waiting()` lists the widgets' unsent entries for the page to show, not to change or send. `KobanApp.unsent(n)` tells the app how many changes the page still holds, so signing out asks first. Signing out clears what the page kept.
- **Saving:** every entry screen calls `Save.entry()`. The entry is on the phone when that returns, so nothing waits for the network. While the Saved bar shows, the entry is held (`Save.held`) so that Undo and a note can still change it; leaving the screen or starting another entry sends it. It is sent by a thread, and by an Android job if the app was stopped, there was no signal or the phone restarted. Each waiting entry is a line of its own in `koban-waiting`, and its id is made on the phone, so none is lost or added twice. The widgets count it from the start, and say so when it could not go yet.
- **Updates:** `Updater.java` looks for a newer version in Koban's own database (`rm_android`, `db/003_android.sql`) when the app opens and every six hours, with the sign-in it already has. It checks the size, SHA-256, app id, version and signing key, then hands the file to Android. From Android 12 on it goes in by itself once Koban is closed; if Android wants a tap, or is older, a bar above Koban asks. Android needs "Install unknown apps" switched on once for Koban.
- **Workspaces:** `People.java` reads them from the plan, as the website does (README, People and workspaces). A widget remembers its workspace by key, so it stays on it through an update. No name is written into the app; the sample numbers use made-up ones.
- **Icons:** `Icons.java` picks a line icon for each category and envelope from its name, then its group. To add one, put its Lucide name in `tools/icons.js`, run that script and add a word to the list in `Icons.java`.
- **Numbers:** `Money.java` is the website's `renderWeek()`, `carry()` and `fund()` maths, and `Repeats.java` its `fits()`, `matchUp()` and `RX()`: money left over goes into the next week, monthly bills stay out of envelopes, and a payment logged twice counts once. Keep them in step; `test/parity.js` compares the two on made-up plans. What is left in an envelope comes from `Money.Env.left()` alone, for the widgets and the entry screen. A date the phone has no entries for shows no amounts.
- **Data:** signs in with Google through Supabase (PKCE) and reads the plan and the entries its numbers rest on (`Money.since()` to `Money.until()`: the weeks that carry money into this one, and at least 60 days to put the most used categories first). An entry made offline waits on the phone and is sent once there is a network. Everything kept on the phone is encrypted with a key held by the phone.
- **Sample mode** uses made-up numbers and never sends anything.

## Supabase setting
Optional: Authentication > URL Configuration > Redirect URLs can hold `koban://auth`. Without it Supabase returns the sign-in to the website, and `public/to-app.js` there hands it to the app.

## Build and test
Both run with packages from Ubuntu's own archive, listed at the top of each script.

    ./build.sh   # build/koban-unsigned.apk, or a signed build/koban.apk with KOBAN_KEYSTORE and KOBAN_STORE_PASS set
    ./test.sh    # desktop tests, and pictures of every size in build/shots
    node test/page.js   # the website inside the app; its first lines say what to install
    node test/parity.js   # the app's sums against the website's; run test.sh first

Android only updates an installed app when the new file is signed with the same key. The key stays out of this repo. After a key change, remove the old app first.

## Release
Every version goes out for Android and iPhone together, with the same version number (`ios/README.md`, Release; its build needs no key). Each is a GitHub release in this repo, so it can be installed from a link, and then to the phones that already have Koban. After the code is merged:

1. Build with the signing key, and check that `apksigner verify --print-certs` shows the same certificate as the last release and that `versionCode` went up.
2. Make a draft release: tag `android-v<version>` on the merged commit, title `Koban <version>`, a few plain lines on what is new.
3. Attach the APK itself as `Koban-<version>.apk`, with type `application/vnd.android.package-archive`. A zip is not needed.
4. Check that the attached file's size and SHA-256 match the build, then publish.
5. Hand it to the phones: `python3 android/release.py Koban-<version>.apk <versionCode> <version> "What is new"` writes the SQL statements, to run in order on Koban's Supabase project. Phones on 1.5 or newer take it from there; older ones need the link once.
6. Publish the iPhone app of the same version.

Never attach the key or any money data. Anyone can download a release: the app is of no use without a sign-in that `rm_allowed` lets in.

Fonts: Bricolage Grotesque and DM Sans, under the SIL Open Font License (`assets/FONTS-LICENSE.txt`). Icons: Lucide, under the ISC License (`assets/ICONS-LICENSE.txt`).
