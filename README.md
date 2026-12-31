# Koban

Weekly envelope budget for one person or a household. Static site (no framework) on Vercel, data in Supabase.
Only the emails in the table `rm_allowed` can sign up, read or write (allowlist + RLS + sign-up trigger in `db/001_schema.sql`). One Koban holds one plan; another household runs its own copy.

No money data, name or email lives in this repo. The first person to sign in starts from a small plan, or brings a file with a plan and its history: `{ "config": <the plan>, "entries": [<rows of rm_entries>] }`.

## People and workspaces
Who shares Koban is in the plan (`rm_config`), and the rules are in `public/app.js`, "Who shares this Koban".
- `people` is `{ email: name }`. `spaces` lists the workspaces as `{ k, n, of }`: the key that envelopes and categories carry in `ws`, its name, and whose it is.
- One person has a single budget and sees nothing about workspaces. When a second person signs in for the first time, Koban asks what to call them and adds a workspace for each, beside Shared. What is there already stays in Shared.
- A plan from before `spaces` needs no change: its workspaces are worked out from the keys in use and from `people`.
- To let someone in: `insert into public.rm_allowed (email, name) values ('someone@example.com', 'Someone');` in Supabase, and add them as a Google test user while the consent screen is in Testing. Emails are in small letters.
- Trends, and the screens it opens, show everyone's money together and have no switcher. Money sent to a person (a category in the group `wife`, in that person's workspace) counts once, as out. What that person logs from their envelopes is the same money, so `sentTwice()` takes it off the month's sends.
- `People.java` does the same for the Android widgets; `android/test/parity.js` compares the two.

## Setup
1. Vercel: a project from this repo. Framework: Other.
2. Supabase: a new project. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the Vercel project; `build.js` writes `public/config.js` from them (public URL + publishable key only).
3. Supabase SQL Editor: run `db/001_schema.sql`. Copy `db/allowed.example.sql` to `db/allowed.sql`, which git ignores, put the real emails there and run it. Then run `db/002_offline.sql` and `db/003_android.sql`.
4. Google sign-in: Google Cloud > APIs & Services > Credentials > OAuth client ID (Web). Redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`. Consent screen External, Testing, add everyone's email as a test user. Paste client ID + secret in Supabase > Authentication > Sign In / Providers > Google.
5. Supabase > Authentication > URL Configuration: Site URL = the Vercel URL; add it to Redirect URLs.
6. Vercel: Redeploy, then sign in.

Email links use Supabase's built-in mailer, which only sends to the Supabase account's team members, so Google is the main sign-in.

The address and publishable key of a Koban are in its website and in its apps, so anyone can read them. What keeps the data private is the database: row-level security on every table, `rm_allowed`, and the trigger that refuses other sign-ups. In Supabase > Authentication, keep Confirm email on, and Anonymous sign-ins and Phone off: without Confirm email, anyone who knows an allowed address could sign up as that person.

## Keep it clean
This repo is public. No real amount, email or name goes into the code, the tests, a picture, a commit message or a pull request.
- `node check-private.js` before every push. It looks for emails, secret keys and whatever is on a private list, in the files and in every commit. The list stays outside the repo: `../koban-private.txt`, one figure, name or word a line.
- Commit with a GitHub noreply address: `git config user.email <id>+<name>@users.noreply.github.com`.
- Tests use made-up money only (`test/mock.js`).

## Apps
`android/` and `ios/` hold the phone apps. Both show this website and sign it in themselves; each folder has its own README.

## Deploys
A push to `main` deploys the site. On a free Vercel account only commits whose author is the owner of that account are accepted, so open and merge PRs from the owner's GitHub account.

## No signal
- `public/sw.js` keeps the site's own files on the phone, so Koban opens without a connection. `build.js` writes the file list and hashes into it on every deploy; that is how phones notice a new version. A new version installs in the background and shows on the next open. It never waits for the open page, and never reloads while a sheet is open.
- `public/app.js`, "the copy on this phone": the browser's IndexedDB holds the last known entries and plan, and a list of changes the server has not taken yet. To change anything, call `enq()`. Plan changes are plain data for `applyPlan()`, so they can be made again on a newer plan.
- Two phones: changes to different parts of an entry both stay. The same part: the later change wins, by the time a person made it (`edited_at`), and a note on the phone says so and offers the other one. Without `db/002_offline.sql` the last one to arrive wins, with the same note.
- Inside the Android app, `/config.js` must reach the app, so the service worker never answers it. Browsers load `/config.js?web`, which is kept. `public/start.js` sorts this out and keeps the app from covering the page when it only has no signal.
- Signing out clears the money data from the phone and asks first when something has not been sent. Money data is never in the service worker's files.

## Adding an entry
The amount comes first, then one page of category cards, and a tap on a card saves (`drawTwo()` and `pick()` in `public/app.js`). `cardsOf()` keeps the cards in the order of the plan's `order`, a list of category names as stored; categories missing from it follow by how often they were used in the last 60 days. Undo and a note after the tap change the same entry. Changing an old entry opens the first step alone, with a Save button and Delete behind a question. The Android app has the same two steps.

## Category icons
`public/icons.js` picks a line icon for each category from its name, then its group, with the same rules and shapes as `Icons.java` in the Android app. `iconOf(name)` in `public/app.js` gives the shape to draw.

## Repeats and leftover money
Both live in the plan (`rm_config`), so there is no table for them. The rules are in `public/app.js`.
- `rep` is the list of repeats. A payment Koban logs has the id `r_<repeat>_<date>`, so two phones can never log the same one twice, with or without a signal. Fixed amounts log themselves once the phone has caught up with the server; `vary` asks for the amount, and `sure: 0` waits for a yes. A changed repeat ends the day before and a new one starts, so past payments never move.
- An entry from Monefy or typed by hand counts as the payment when the amount matches, the name or category matches, and it is at most 3 days off. A near match asks. Until it is answered, it counts once.
- Koban never removes an entry by itself. When Monefy brings a payment Koban had already logged, the copy stays, is not counted and says so on its row. Bills lists these under "Counted once", to remove after a question or to count after all (`same` and `two` on the repeat).
- Changing, pausing or stopping a repeat takes out the entries dated ahead for it. The sheet says how many before the last tap, and Undo puts them back.
- Monthly and yearly repeats stay out of the weekly envelopes.
- `roll` is the Monday that carrying over starts, with what each envelope brought into it. The next week brings `cap + carried + moved - spent`, over or under; a paused week brings nothing. `e.caps` keeps old caps and `e.adj` the money moved in one week, so an old week never changes when a cap does.

## Licences
Fonts: SIL Open Font License (`public/fonts/LICENSE.txt`, `android/assets/FONTS-LICENSE.txt`). Icons: Lucide, ISC (`public/icons-license.txt`, `android/assets/ICONS-LICENSE.txt`). supabase-js: MIT (`public/supabase-license.txt`).

## Tests
`npm i jsdom@26 && node test/app.test.js` runs every screen on made-up money in `test/mock.js`. Real entries are never touched. `node test/repeats.test.js` does the same for repeats and leftover money, and `node test/people.test.js` for people and workspaces. `node test/icons.test.js` needs no packages.

`npm i ws puppeteer-core @sparticuz/chromium && node test/offline.test.js` runs Koban with no signal in a real browser against a pretend Supabase (`test/fake-supabase.js`): lost answers, two phones, an ended sign-in, a new version, and the Android app's page. Set `KOBAN_PAGE_JS` to try another version of the app's `page.js`.
