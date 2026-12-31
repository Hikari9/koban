package com.hikari9.koban;

import android.appwidget.AppWidgetManager; import android.content.*; import android.widget.*;
import com.sun.net.httpserver.*;
import java.net.*; import java.util.*;
import org.json.*;

/** Runs the app's own code on the desktop: a pretend Supabase over HTTP, and Android stubs that record what the widget was told. */
public final class Flow {
    static int checks;
    static void ok(boolean b, String m) { checks++; if (!b) throw new AssertionError(m); }
    static void eq(Object a, Object b, String m) { ok(String.valueOf(a).equals(String.valueOf(b)), m + ": wanted " + b + ", got " + a); }

    static final class Prefs implements SharedPreferences, SharedPreferences.Editor {
        final Map<String, Object> m = Collections.synchronizedMap(new HashMap<String, Object>());
        public Map<String, ?> getAll() { return m; } public String getString(String k, String d) { return m.get(k) == null ? d : (String) m.get(k); } public Set<String> getStringSet(String k, Set<String> d) { return d; } public int getInt(String k, int d) { return m.get(k) == null ? d : (Integer) m.get(k); }
        public long getLong(String k, long d) { return m.get(k) == null ? d : (Long) m.get(k); } public float getFloat(String k, float d) { return d; } public boolean getBoolean(String k, boolean d) { return m.get(k) == null ? d : (Boolean) m.get(k); } public boolean contains(String k) { return m.containsKey(k); }
        public Editor edit() { return this; } public void registerOnSharedPreferenceChangeListener(OnSharedPreferenceChangeListener l) {} public void unregisterOnSharedPreferenceChangeListener(OnSharedPreferenceChangeListener l) {}
        public Editor putString(String k, String v) { if (v == null) m.remove(k); else m.put(k, v); return this; } public Editor putStringSet(String k, Set<String> v) { return this; } public Editor putInt(String k, int v) { m.put(k, v); return this; } public Editor putLong(String k, long v) { m.put(k, v); return this; } public Editor putFloat(String k, float v) { return this; } public Editor putBoolean(String k, boolean v) { m.put(k, v); return this; }
        public Editor remove(String k) { m.remove(k); return this; } public Editor clear() { m.clear(); return this; } boolean full; public boolean commit() { return !full; } public void apply() {}
    }
    static final class Ctx extends ContextWrapper { final Map<String, Prefs> files = new HashMap<>(); final Prefs p = file("koban"), wait = file("koban-waiting"), upd = file("koban-update"); int jobs; final Map<Integer, android.app.job.JobInfo> job = Collections.synchronizedMap(new TreeMap<Integer, android.app.job.JobInfo>()); boolean may; java.io.File dir; android.content.pm.PackageInfo me, archive;
        Prefs file(String n) { if (!files.containsKey(n)) files.put(n, new Prefs()); return files.get(n); } public java.io.File getFilesDir() { return dir; } public void startActivity(Intent i) { android.app.Activity.started = i; }
        public class Pm extends android.content.pm.PackageManager { public android.content.pm.PackageInfo getPackageInfo(String n, int f) { return me; } public android.content.pm.PackageInfo getPackageArchiveInfo(String n, int f) { return archive; } public android.content.pm.PackageInstaller getPackageInstaller() { return android.content.pm.PackageInstaller.ONE; } public boolean canRequestPackageInstalls() { return may; } }
        public android.content.pm.PackageManager getPackageManager() { return new Pm(); }
        Ctx() { super(null); me = info(5); }
        static android.content.pm.PackageInfo info(int code) { android.content.pm.PackageInfo i = new android.content.pm.PackageInfo(); i.packageName = "com.hikari9.koban"; i.versionCode = code; i.versionName = "1." + (code - 1); i.signatures = new android.content.pm.Signature[] {new android.content.pm.Signature(new byte[] {7})}; return i; }
        public Context getApplicationContext() { return this; } public SharedPreferences getSharedPreferences(String n, int m) { return file(n); } public String getPackageName() { return "com.hikari9.koban"; }
        public android.content.res.Resources getResources() { return new android.content.res.Resources(null, null, null) { public android.util.DisplayMetrics getDisplayMetrics() { android.util.DisplayMetrics d = new android.util.DisplayMetrics(); d.density = 3; d.widthPixels = 1080; return d; } }; }
        public Object getSystemService(String n) { return n.equals(JOB_SCHEDULER_SERVICE) ? new android.app.job.JobScheduler() { public int schedule(android.app.job.JobInfo j) { jobs++; job.put(j.id, j); return 1; } public List<android.app.job.JobInfo> getAllPendingJobs() { return new ArrayList<>(job.values()); } } : n.equals(CONNECTIVITY_SERVICE) ? new android.net.ConnectivityManager() : stub.Make.of(n.equals("input_method") ? android.view.inputmethod.InputMethodManager.class : android.app.AlarmManager.class); } }

    // ---- pretend Supabase ----
    static final Map<String, JSONObject> db = new LinkedHashMap<>(); static final List<String> log = new ArrayList<>(); static String access = "A0", refresh = "R0", wantChallenge; static volatile int gen, forceStatus, slow, lose; static JSONObject plan, release; static String apk;
    static void serve(HttpExchange x) throws java.io.IOException {
        String path = x.getRequestURI().toString(), body = new String(x.getRequestBody().readAllBytes(), "UTF-8"), auth = String.valueOf(x.getRequestHeaders().getFirst("Authorization")); int code = 200; String out = ""; synchronized (log) { log.add(x.getRequestMethod() + " " + path); }
        if (slow > 0) try { Thread.sleep(slow); } catch (InterruptedException e) { return; }
        try {
            if (!"pub".equals(x.getRequestHeaders().getFirst("apikey"))) code = 401;
            else if (forceStatus != 0) code = forceStatus;
            else if (path.contains("grant_type=pkce")) { JSONObject b = new JSONObject(body); if (b.getString("auth_code").equals("good") && Supa.challenge(b.getString("code_verifier")).equals(wantChallenge)) out = tok(); else code = 400; }
            else if (path.contains("grant_type=refresh_token")) { if (new JSONObject(body).getString("refresh_token").equals(refresh)) out = tok(); else code = 400; }
            else if (!auth.equals("Bearer " + access)) code = 401;
            else if (path.startsWith("/rest/v1/rm_config")) out = plan == null ? "[]" : new JSONArray().put(new JSONObject().put("data", plan)).toString();
            else if (path.startsWith("/rest/v1/rm_entries") && x.getRequestMethod().equals("POST")) { JSONObject e = new JSONObject(body); if (e.getString("note").equals("bad")) { code = 400; out = "{\"code\":\"22P02\",\"details\":null,\"hint\":null,\"message\":\"invalid input\"}"; } else { if (!db.containsKey(e.getString("id"))) db.put(e.getString("id"), e); code = 201; if (lose > 0) { lose--; x.close(); return; } } }
            else if (path.startsWith("/rest/v1/rm_android")) { String q = x.getRequestURI().getQuery(); if (release == null && apk == null) code = 404; else if (q.contains("select=apk")) out = new JSONArray().put(new JSONObject().put("apk", apk)).toString(); else out = release != null && release.getInt("code") > Integer.parseInt(q.replaceAll(".*code=gt\\.(\\d+).*", "$1")) ? new JSONArray().put(release).toString() : "[]"; }
            else if (path.startsWith("/rest/v1/rm_entries")) { JSONArray a = new JSONArray(); String q = x.getRequestURI().getQuery(), f = q.replaceAll(".*d=gte\\.([^&]+).*", "$1"), t = q.replaceAll(".*d=lte\\.([^&]+).*", "$1"); for (JSONObject e : db.values()) if (e.getString("d").compareTo(f) >= 0 && e.getString("d").compareTo(t) <= 0) a.put(e); int at = q.contains("offset=") ? Integer.parseInt(q.replaceAll(".*offset=(\\d+).*", "$1")) : 0; JSONArray page = new JSONArray(); for (int i = at; i < Math.min(a.length(), at + 1000); i++) page.put(a.get(i)); out = page.toString(); }
            else code = 404;
        } catch (JSONException e) { code = 500; }
        byte[] b = out.getBytes("UTF-8"); x.sendResponseHeaders(code, b.length == 0 ? -1 : b.length); x.getResponseBody().write(b); x.close();
    }
    static String tok() throws JSONException { access = "A" + ++gen; refresh = "R" + gen; return new JSONObject().put("access_token", access).put("refresh_token", refresh).put("expires_in", 3600).put("user", new JSONObject().put("email", "me@example.com")).toString(); }

    static RemoteViews w() { RemoteViews r = AppWidgetManager.ONE.out.get(7); return r.port != null ? r.port : r; }
    static String labels() { return w().labels.values().toString(); }
    static Intent tap(String label) { for (Map.Entry<Integer, String> e : w().labels.entrySet()) if (e.getValue().startsWith(label)) return w().clicks.get(e.getKey()).i; throw new AssertionError("no " + label + " in " + labels()); }

    public static void main(String[] a) {
        try { run(); } catch (Throwable t) { t.printStackTrace(); System.exit(1); }
    }

    static Painter.Hit hit(String act, String arg) { return new Painter.Hit(act, arg, 0, 0, 1, 1); }
    static void press(CalcActivity a, String act, String... arg) { a.tap(hit(act, arg.length > 0 ? arg[0] : "")); }
    static void keys(CalcActivity a, String s) { for (String k : s.split("")) press(a, Pad.KEY, k); }
    static EditText field(CalcActivity a, String n) throws Exception { java.lang.reflect.Field f = CalcActivity.class.getDeclaredField(n); f.setAccessible(true); return (EditText) f.get(a); }
    static String names(CalcActivity a) { String t = ""; for (Tiles.Tile q : a.st.shown()) t += (t.length() > 0 ? "/" : "") + q.cat.n; return t; }
    static String says(CalcActivity a, String cat) { return a.st.says(a.st.tiles.find(cat)).all(); }
    static CalcActivity open(Intent i) { android.app.Activity.next = i; CalcActivity a = new CalcActivity(); a.onCreate(null); a.onStart(); return a; }
    /** Leaves the screen the way Android does. */
    static void leave(CalcActivity a) { if (!a.finished) a.finish(); a.onStop(); }

    /** What is left, for other days and with a paused envelope, against sums done by hand. */
    static void weeks() throws Exception {
        JSONObject cfg = new JSONObject("{\"env\":[{\"k\":\"a\",\"n\":\"A\",\"cat\":\"x\",\"cap\":1000,\"w\":\"E-wallet\"},{\"k\":\"p\",\"n\":\"Paused\",\"cat\":\"y\",\"cap\":0,\"w\":\"Bank C\"}],\"cats\":[{\"n\":\"x\",\"l\":\"X\",\"env\":\"a\"},{\"n\":\"y\",\"l\":\"Y\",\"env\":\"p\"},{\"n\":\"z\",\"l\":\"Z\",\"env\":\"\"}],\"inc\":[]}");
        long today = 20447, mon = Money.monday(today); JSONArray r = new JSONArray(), pend = new JSONArray(); // a Sunday would hide the difference between this week and a whole one
        r.put(Money.entry("x", "", -100, "", mon, 1, "a")); r.put(Money.entry("x", "", -30, "", mon - 1, 1, "b")); r.put(Money.entry("x", "", -7, "", mon - 7, 1, "c")); r.put(Money.entry("x", "", -500, "", mon - 8, 1, "d")); r.put(Money.entry("x", "", -9, "", today + 1, 1, "e")); pend.put(Money.entry("x", "", -1, "", today, 1, "f"));
        ok(Money.monday(today + 1) == mon, "midweek"); eq(new Tiles(cfg, r, pend, false, today, today).cards.get(0).env.left(), 899.0, "this week, up to today, with what still waits"); eq(new Tiles(cfg, r, pend, false, mon, today).cards.get(0).env.left(), 899.0, "any day of this week"); eq(new Tiles(cfg, r, pend, false, mon - 3, today).cards.get(0).env.left(), 963.0, "last week, whole");
        Tiles g = new Tiles(cfg, r, pend, false, today, today); Tiles.Tile y = g.find("y"); ok(y.paused && y.env == null && g.says(y, 0).all().equals("Paused") && g.says(y, 0).f < 0, "a paused envelope says so and has no bar"); eq(y.cat.wallet, "Bank C", "but its wallet stays"); ok(Money.knows(today, today) && Money.knows(today - 50, today) && !Money.knows(today - 70, today) && !Money.knows(today + 1, today), "known weeks");
    }

    static String show(String cfg) throws Exception {
        JSONObject c = new JSONObject(cfg); StringBuilder b = new StringBuilder(); for (People.Space s : People.spaces(c)) b.append(s.k).append('=').append(s.n).append(s.of.length() > 0 ? "<" + s.of : "").append(' ').append(People.place(c, s.k)).append("; "); return b.append(People.others(c)).toString();
    }

    /** Workspaces come from the plan. test/parity.js compares more plans with the website. */
    static void people() throws Exception {
        String two = "\"people\":{\"r@x\":\"Sam\",\"a@x\":\"Maya\"}", used = "\"env\":[{\"k\":\"g\",\"ws\":\"shared\"},{\"k\":\"n\",\"ws\":\"sam\"},{\"k\":\"m\",\"ws\":\"may\"}]";
        eq(People.list(People.spaces(null)), "Shared", "no plan yet"); eq(show("{}"), "shared=Shared -1; []", "an empty plan");
        eq(show("{" + two + "," + used + "}"), "shared=Shared -1; sam=Sam<r@x 0; may=Maya<a@x 1; [maya]", "a plan from before spaces: names by the keys in use, in their order");
        eq(show("{" + two + "}"), "shared=Shared -1; maya=Maya<a@x 0; sam=Sam<r@x 1; [sam]", "nobody's envelopes yet"); eq(show("{\"people\":{\"r@x\":\"Sam\"}}"), "shared=Shared -1; []", "one person, one budget");
        eq(show("{" + two + "," + used + ",\"spaces\":[{\"k\":\"may\",\"n\":\"Mine\",\"of\":\"a@x\"},{\"k\":\"shared\",\"n\":\"Ours\"}]}"), "shared=Ours -1; may=Mine<a@x 0; sam=Sam<r@x 1; [sam]", "the plan's own list goes first, and a key in use is never lost");
        Painter.View v = new Painter.View().space(new JSONObject("{" + two + "," + used + "}"), "gone"); eq(v.ws + v.name + v.many, "sharedSharedtrue", "a widget from another plan falls back"); eq(People.list(People.spaces(Money.sampleConfig())), "Shared, Sam and Maya", "the sample");
    }

    /** What the cards say and the order they come in. test/parity.js compares more of this with the website. */
    static void cards() throws Exception {
        JSONObject cfg = Money.sampleConfig(); long today = Money.day("2026-12-23"), mon = Money.monday(today); JSONArray r = new JSONArray(), none = new JSONArray(); // a Wednesday
        r.put(Money.entry("b", "", -300, "", today - 20, 1, "a")); r.put(Money.entry("b", "", -12.4, "", today, 2, "b")); r.put(Money.entry("b", "", -999, "", today - 24, 3, "c")); r.put(Money.entry("mo", "", -120, "", mon, 4, "d")); r.put(Money.entry("mo", "", -30, "", today - 9, 5, "e")); r.put(Money.entry("g", "", -2100, "", mon, 6, "f")); r.put(Money.entry("Salary", "", 5000, "", mon, 7, "g")); r.put(Money.entry("d", "", -5, "", today, 8, "h").put("id", "r_net_20261223"));
        Tiles t = new Tiles(cfg, r, none, false, today, today); eq(t.cards.get(0).cat.n + t.cards.get(1).cat.n, "bmo", "most used first until the plan has an order"); eq(t.latest.toString(), "[b, g, mo]", "the latest, newest first, without what Koban logged itself");
        eq(t.says(t.find("b"), 50).all() + t.says(t.find("b"), 50).f, "\u20b1312 in Dec-1.0", "no envelope: this month, no bar"); eq(t.says(t.find("tr"), 50).all(), "\u20b10", "nothing this month");
        Tiles.Says q = t.says(t.find("mo"), 0); eq(q.all() + " " + q.f + " " + q.a, "\u20b1380 left 0.24 0.0", "left, and how much is used"); q = t.says(t.find("mo"), 100); eq(q.all() + " " + q.f + " " + q.a, "\u20b1380 left 0.24 0.2", "what this amount adds"); q = t.says(t.find("mo"), 400); eq(q.all() + " " + q.f + " " + q.a, "\u20b120 short 0.24 0.76", "short"); q = t.says(t.find("g"), 400); eq(q.all() + " " + q.f + " " + q.a, "\u20b1100 over 1.0 0.0", "over already");
        cfg.put("order", new JSONArray("[\"tr\",\"gone\",\"sm\",\"tr\"]")); t = new Tiles(cfg, r, none, false, today, today); String all = ""; for (Tiles.Tile x : t.cards) all += x.cat.n + " "; ok(all.startsWith("tr sm b mo g ") && t.cards.size() == 15, "the plan's order, then the rest: " + all);
        t = new Tiles(cfg, r, none, true, today, today); eq(t.cards.get(0).cat.n + t.cards.get(1).cat.n + t.latest, "FreelanceSalary[]", "income by name, no quick picks"); eq(t.says(t.find("Salary"), 9).all(), "\u20b15,000 in Dec", "income this month");
        t = new Tiles(cfg, r, none, false, today + 1, today); eq(t.says(t.find("mo"), 0).all() + t.says(t.find("b"), 0).all(), "", "nothing about a day the phone does not hold"); t = new Tiles(cfg, r, none, false, today - 9, today); eq(t.says(t.find("mo"), 0).all(), "\u20b1470 left", "another week has its own");
        eq(Money.cents(1200.5) + Money.cents(260) + Money.cents(.1 + .2), "\u20b11,200.50\u20b1260\u20b10.30", "centavos"); Object[][] hue = {{"Coffee", "life", 0xffffc433}, {"Emergency withdrawal", "other", 0xff19c58b}, {"Repairs", "car", 0xffff8a70}, {"Meals with Maya", "food", 0xffffc433}, {"Maya pocket", "wife", 0xffff9fbf}, {"Dates", "life", 0xffff9fbf}, {"Laundry shop", "home", 0xffc9e4ff}, {"Zzz", "none", 0xffece6d6}}; for (Object[] h : hue) eq(Money.color((String) h[0], (String) h[1], java.util.Collections.singletonList("maya")), h[2], "colour of " + h[0]);
    }

    static void run() throws Exception {
        java.security.Security.addProvider(new FakeKeys());
        eq(Supa.challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", "PKCE example from RFC 7636");
        ok(Supa.verifier().length() == 64 && !Supa.verifier().equals(Supa.verifier()), "verifier");
        eq(Money.iso(Money.monday(Money.today(1798188600000L))), "2026-12-21", "Monday"); // Fri Dec 25, 4:50 PM
        eq(Money.iso(Money.today(1798387199000L)), "2026-12-27", "Sunday night"); eq(Money.iso(Money.monday(Money.today(1798387200000L))), "2026-12-28", "midnight Manila starts the new week");
        eq(Calc.key("", "."), "0.", "key"); eq(Calc.key("12.50", "1"), "12.50", "two decimals"); eq(Calc.key("0", "5"), "5", "leading zero"); eq(Calc.pretty("1234.50", 1234.5), "1,234.50", "pretty");

        // icons
        java.util.Set<String> have = new java.util.HashSet<String>(java.util.Arrays.asList(Icons.names()));
        for (String[][] set : new String[][][] {Icons.rules(), Icons.groups()}) for (String[] q : set) ok(have.contains(q[1]), "icon exists: " + q[1]);
        for (String q : Icons.names()) ok(q.equals("tag") || !Icons.shape(q).equals(Icons.shape("tag")), "own shape: " + q);
        String[][] named = {{"Groceries & soap", "", "shopping-cart"}, {"Toiletries", "", "soap-dispenser-droplet"}, {"Solo lunch", "", "utensils"}, {"Treats", "", "ice-cream-cone"},
            {"Bills at home", "home", "lightbulb"}, {"Card fee", "", "tag"}, {"Car", "car", "car-front"}, {"Meals with a friend", "food", "utensils-crossed"}, {"Wedding - Honeymoon", "big", "tree-palm"}, {"Something new", "life", "gem"}, {"Something else", "other", "tag"}, {"Tips", "", "hand-coins"}};
        for (String[] q : named) eq(Icons.pick(q[0], q[0], q[1], false, java.util.Collections.singletonList("maya")), q[2], "icon for " + q[0]);
        eq(Icons.pick("Someone", "Someone", "other", true, new java.util.ArrayList<String>()), "coins", "income without a match");

        // calculator
        String[][] sums = {{"120+85", "205"}, {"100+50\u00d72", "200"}, {"10\u00f74", "2.5"}, {"5\u00f70", "0"}, {"500\u2212120.75", "379.25"}, {"120+", "120"}, {"+5", "5"}, {"5+\u00d73", "15"}, {"0.1+0.2", "0.3"}, {"100\u22125\u22125", "90"}, {"20\u22122\u00d73", "14"}, {"12.505", "12.5"}, {"1..5", "1.5"}, {"100\u00f73", "33.33"}, {"99999999\u00d799999999", "0"}, {"5\u22128", "-3"}, {"2\u00d73+4\u00d75", "26"}};
        for (String[] q : sums) { Calc k = new Calc(); for (char ch : q[0].toCharArray()) k.press(String.valueOf(ch)); eq(new java.math.BigDecimal(String.valueOf(k.value())).stripTrailingZeros().toPlainString(), new java.math.BigDecimal(q[1]).stripTrailingZeros().toPlainString(), q[0]); }
        Calc k = new Calc(); for (String t : "1,2,0,+,8,5,=".split(",")) k.press(t); eq(k.typed, "205", "equals"); k.press("7"); eq(k.typed, "7", "a digit after = starts over"); k.press("+"); k.press("3"); k.press("="); k.press("+"); k.press("1"); eq(k.shown(), "10+1", "an operator after = carries on"); k.press(Calc.DEL); eq(k.typed, "10+", "delete"); k.typed = "1234567.50+1000"; eq(k.shown(), "1,234,567.50+1,000", "commas"); eq(new Calc().shown(), "0", "empty"); k = new Calc(); k.press("5"); k.press(Calc.MINUS); k.press("8"); k.press("="); eq(k.typed, "", "a sum below zero clears");

        Ctx c = new Ctx(); Store s = new Store(c); AppWidgetManager m = AppWidgetManager.ONE; KobanWidget kw = new KobanWidget();
        m.opts.putInt("a", 330); m.opts.putInt("d", 160); m.opts.putInt("b", 600); m.opts.putInt("c", 120);
        kw.onUpdate(c, m, new int[] {7}); eq(labels(), "[Sign in to see your week]", "signed out"); eq(tap("Sign in").to, MainActivity.class, "opens app"); eq(c.jobs, 0, "no sync when signed out");

        s.startSample(System.currentTimeMillis()); KobanWidget.updateAll(c);
        ok(labels().contains("Amounts hidden") && labels().contains("Subtract from Groceries") && !labels().contains("\u20b1"), "hidden by default: " + labels());
        new KobanWidget.Taps().onReceive(c, tap("Amounts hidden")); ok(labels().contains("\u20b12,550 left"), "tap shows: " + labels());
        ok(s.shown(7, System.currentTimeMillis() + 9000) && !s.shown(7, System.currentTimeMillis() + 10001), "for ten seconds"); ok(!s.shown(7, System.currentTimeMillis() - 60000), "clock moved back does not extend it");
        new KobanWidget.Taps().onReceive(c, tap("\u20b1")); ok(labels().contains("Amounts hidden"), "second tap hides");
        new KobanWidget.Taps().onReceive(c, tap("Show amounts")); ok(s.shown(7, Long.MAX_VALUE / 2) && labels().contains("Hide amounts"), "eye keeps them on");
        new KobanWidget.Taps().onReceive(c, tap("\u20b1")); ok(labels().contains("\u20b12,550"), "tap leaves the eye alone"); new KobanWidget.Taps().onReceive(c, tap("Hide amounts")); ok(labels().contains("Amounts hidden"), "eye off");
        s.addEntry(Money.entry("g", "", -100, "", Money.today(System.currentTimeMillis()), System.currentTimeMillis(), "zz")); eq(s.pending().length(), 0, "sample entries are never queued");
        // screens, starting from the widget's own taps
        android.app.Activity.base = c; s.startSample(System.currentTimeMillis()); KobanWidget.updateAll(c);
        CalcActivity add = open(tap("Subtract from Car")); ok(add.st.step == 1 && !add.st.income && "car".equals(add.st.from), "opens on the amount, from the envelope that was tapped"); press(add, Pad.NEXT); ok(add.st.step == 1 && add.st.msg.equals("Type an amount first"), "asks for an amount"); keys(add, "450"); press(add, Pad.NEXT); ok(add.st.step == 2 && add.st.quick().get(0).cat.n.equals("c"), "then the cards, its own category first"); eq(says(add, "c") + ", " + add.st.says(add.st.tiles.find("c")).a, "\u20b11,200 left, 0.3", "left now, and what this adds"); eq(add.label(hit(Pad.CAT, "c")), "Car & gas, \u20b11,200 left. Save", "read aloud");
        press(add, Pad.CAT, "c"); ok(!add.finished && add.st.did != null && s.rows().length() == 6, "one tap saves, and the screen stays"); eq(add.st.after() + "|" + add.st.did.more, "\u20b1750 left in Car & gas|" + Save.SAMPLE, "says so"); press(add, Pad.CAT, "g"); eq(s.rows().length(), 6, "a second tap does nothing"); press(add, Pad.UNDO); ok(add.st.did == null && s.rows().length() == 5 && says(add, "c").equals("\u20b11,200 left") && add.st.step == 2 && add.st.value() == 450, "undo takes it back, the amount stays"); leave(add); eq(Save.held, null, "nothing held");
        add = open(tap("Subtract from Car")); keys(add, "450"); press(add, Pad.NEXT); press(add, Pad.CAT, "c"); press(add, Pad.ADDNOTE); ok(add.st.did.noting, "a note after the tap"); EditText an = field(add, "note"); an.setText(" Toll "); an.enter(); ok(!add.st.did.noting && s.rows().length() == 6 && s.rows().optJSONObject(5).optString("note").equals("Toll"), "Enter keeps it, on the same entry"); add.onBackPressed(); ok(add.finished, "back closes once it is saved"); add.onStop(); s.toggleEye(7, System.currentTimeMillis()); KobanWidget.updateAll(c); ok(labels().contains("\u20b12,100 left"), "widget follows: " + labels()); press(add, Pad.CAT, "c"); eq(s.rows().length(), 6, "nothing more once it is over"); s.toggleEye(7, System.currentTimeMillis()); KobanWidget.updateAll(c);
        m.opts.putInt("d", 330); KobanWidget.updateAll(c); CalcActivity inc = open(tap("Add income")); ok(inc.st.income, "income"); keys(inc, "500"); eq(inc.st.tithe(), "Tithe first: \u20b150 to give", "tithe first"); press(inc, Pad.NEXT); ok(inc.st.quick().isEmpty() && names(inc).equals("Freelance/Salary"), "its own cards: " + names(inc)); press(inc, Pad.CAT, "Salary"); eq(inc.st.after(), "Tithe first: \u20b150 to give", "and after"); leave(inc); ok(s.rows().optJSONObject(6).optDouble("amount") == 500, "saved"); m.opts.putInt("d", 160); KobanWidget.updateAll(c);
        // the widget with no amounts
        m.kind = KobanWidget.Buttons.class; Store keep = new Store(c); keep.toggleEye(8, System.currentTimeMillis()); KobanWidget.update(c, 8); String was = w().labels.toString(); RemoteViews bw = m.out.get(8); if (bw.port != null) bw = bw.port;
        eq(bw.labels.values(), "[Open Koban, Add an expense, Add income]", "buttons only, even with the eye on"); Intent[] go = new Intent[3]; int gi = 0; for (android.app.PendingIntent q : bw.clicks.values()) go[gi++] = q.i; eq(go[0].to, OpenActivity.class, "anywhere else"); eq(go[1].to, CalcActivity.class, "minus"); ok(!go[1].getBooleanExtra("income", true) && go[2].getBooleanExtra("income", false), "each opens its own kind"); ok(!go[1].getData().toString().equals(go[2].getData().toString()), "two different intents");
        int had = s.rows().length(); CalcActivity cx = open(go[1]); ok(cx.st.from == null, "from no envelope"); keys(cx, "120+85"); EditText fd = field(cx, "find"); eq(cx.st.calc.shown(), "120+85", "a sum"); press(cx, Pad.NEXT); eq(cx.st.quick().get(0).cat.n, "c", "the latest pick leads");
        List<Money.Cat> list = Money.choices(Money.sampleConfig(), s.rows(), false); eq(list.get(0).l, "Car & gas", "most used first"); for (Money.Cat q : list) ok(!q.l.equals("Salary"), "no income among expenses"); ok(list.size() == 15, "every workspace: " + list.size());
        eq(names(cx), "c/g/m/n/f/d/an/af/sm/mo/b/sub/ti/tr/sv", "every category, most used first");
        // find
        press(cx, Pad.FIND); ok(cx.st.finding && cx.st.shown().size() == 15, "everything until something is typed"); fd.type("  MO "); eq(names(cx), "mo", "by its name"); fd.enter(); ok(s.rows().length() == had && cx.st.did == null, "Enter never saves"); fd.type("zzz"); ok(cx.st.shown().isEmpty(), "no match"); cx.onBackPressed(); ok(!cx.finished && !cx.st.finding && cx.st.step == 2, "back leaves the find only"); press(cx, Pad.FIND); eq(fd.getText(), "", "starts empty"); press(cx, Pad.DONE); eq(cx.st.shown().size(), 15, "all back");
        cx.onBackPressed(); ok(!cx.finished && cx.st.step == 1 && cx.st.value() == 205, "back again, to fix the amount"); cx.on(2026, 0, 5); eq(says(cx, "sm"), "", "says nothing about weeks the phone does not hold"); press(cx, Pad.NEXT); eq(cx.st.step + cx.st.day, "2" + cx.st.day, "the day stays");
        long td = Money.today(System.currentTimeMillis()); java.util.Calendar cal = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC")); cal.setTimeInMillis(td * Money.DAY); cx.on(cal.get(1), cal.get(2), cal.get(5)); eq(cx.st.day, "Today", "date back"); eq(says(cx, "sm"), "\u20b1650 left", "known again");
        android.os.Bundle turned = new android.os.Bundle(); cx.onSaveInstanceState(turned); android.app.Activity.next = go[1]; CalcActivity again = new CalcActivity(); again.onCreate(turned); eq(again.st.step + " " + again.st.value(), "2 205.0", "a turned screen keeps its entry"); eq(cx.st.value(), 205.0, "the amount stays");
        press(cx, Pad.FIND); fd.type("solo"); press(cx, Pad.CAT, "sm"); ok(!cx.st.finding && cx.st.did != null, "a card found this way saves too"); JSONObject lastE = s.rows().optJSONObject(had); eq(lastE.optString("cat") + lastE.optDouble("amount") + lastE.optString("note") + s.rows().length(), "sm-205.0" + (had + 1), "the sum, as an expense, once"); eq(names(cx), "c/g/m/n/f/d/an/af/sm/mo/b/sub/ti/tr/sv", "the cards stay where they were"); turned = new android.os.Bundle(); cx.onSaveInstanceState(turned); again = new CalcActivity(); again.onCreate(turned); eq(again.st.step + " " + again.st.value(), "1 0.0", "never offered again once saved");
        press(cx, Pad.AGAIN); ok(cx.st.step == 1 && cx.st.value() == 0 && cx.st.did == null && Save.held == null, "add another"); keys(cx, "9"); press(cx, Pad.KIND, "in"); press(cx, Pad.NEXT); press(cx, Pad.CAT, "Salary"); cx.onStop(); ok(cx.st.did == null && cx.st.step == 1 && cx.st.value() == 0, "left on the Saved bar, comes back empty"); lastE = s.rows().optJSONObject(had + 1); eq(lastE.optString("cat") + lastE.optDouble("amount") + s.rows().length(), "Salary9.0" + (had + 2), "income"); press(cx, Pad.CLOSE); ok(cx.finished, "closes"); Updater.front = 0;
        weeks();
        cards();
        carried();
        people();
        android.app.Activity.next = go[0]; new OpenActivity().onCreate(null); eq(android.app.Activity.started.to, MainActivity.class, "before sign-in, the setup screen"); keep.forget(8);
        android.app.Activity.next = tap("Koban, Shared"); PickActivity pick = new PickActivity(); pick.onCreate(null); eq(pick.result, 0, "backing out cancels"); TextView.press("Maya"); eq(pick.result, -1, "picked"); ok(pick.finished && labels().contains("Koban, Maya"), "workspace");
        android.app.Activity.next = new Intent(); MainActivity main = new MainActivity(); main.onCreate(null); TextView.find("Add widget to home screen"); TextView.press("Add buttons-only widget"); ok(Toast.last.startsWith("Hold an empty spot"), "says how to add it by hand when the launcher cannot"); TextView.press("Continue with Google"); String to = android.app.Activity.started.getData().toString(); ok(to.startsWith("https://ufodulvjbylfvlfhopse.supabase.co/auth/v1/authorize?provider=google") && to.contains(Supa.challenge(s.verifier())), to);
        main.onStop(); main.onResume(); TextView.find("Not signed in yet"); main.onNewIntent(new Intent("view", android.net.Uri.parse("koban://auth?error=x&error_description=Database+error"))); ok(s.verifier() == null, "one try per link"); TextView.find("Google did not"); 

        HttpServer h = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0); h.createContext("/", Flow::serve); h.start(); String base = "http://127.0.0.1:" + h.getAddress().getPort();
        String v = Supa.verifier(); String url = Supa.signInUrl(base, v); ok(url.contains("redirect_to=koban%3A%2F%2Fauth&"), url); wantChallenge = url.replaceAll(".*code_challenge=([^&]+).*", "$1");
        final Supa.Tokens[] got = new Supa.Tokens[1]; Supa.Saver sv = new Supa.Saver() { public void save(Supa.Tokens t) { got[0] = t; s.tokens(t); } };
        try { new Supa(base, "pub", null, sv).exchange("good", "wrong"); ok(false, "wrong verifier accepted"); } catch (Supa.Http e) { eq(e.code, 400, "wrong verifier"); }
        s.clear(); s.ws(7, "maya"); new Supa(base, "pub", null, sv).exchange("good", v); eq(s.tokens().email, "me@example.com", "signed in"); ok(!c.p.m.get("tok").toString().contains("A1") && !new String(Base64.getDecoder().decode((String) c.p.m.get("tok")), "ISO-8859-1").contains("access"), "token is encrypted on the phone");
        eq(s.ws(7), "maya", "widget keeps its workspace"); android.app.Activity.next = new Intent(); new OpenActivity().onCreate(null); eq(android.app.Activity.started.to, AppActivity.class, "signed in, Koban opens inside the app"); KobanWidget.updateAll(c); eq(labels(), "[Getting your week]", "first load");

        plan = Money.sampleConfig(); JSONArray rows = Money.sampleRows(System.currentTimeMillis()); for (int i = 0; i < rows.length(); i++) { db.put(rows.getJSONObject(i).getString("id"), rows.getJSONObject(i)); }
        s.ws(7, "shared"); Sync.run(new Supa(base, "pub", s.tokens(), sv), s); s.toggleEye(7, System.currentTimeMillis()); KobanWidget.updateAll(c); ok(labels().contains("\u20b12,550 left"), "live numbers " + labels());

        long now = System.currentTimeMillis(); JSONObject e = Money.entry("g", "Wallet", -450, "SM", Money.today(now), now, "ab12"); s.addEntry(e); KobanWidget.updateAll(c);
        eq(s.pending().length(), 1, "queued"); ok(labels().contains("\u20b12,100 left"), "counts at once, before it is sent");
        forceStatus = 503; try { Sync.run(new Supa(base, "pub", s.tokens(), sv), s); ok(false, "?"); } catch (Supa.Http x) { eq(s.pending().length(), 1, "kept when the server fails"); } forceStatus = 0;
        access = "revoked"; Sync.run(new Supa(base, "pub", s.tokens(), sv), s); eq(got[0].access, access, "401 refreshes and retries"); eq(s.pending().length(), 0, "sent"); JSONObject saved = db.get(e.getString("id")); eq(saved.getDouble("amount"), -450.0, "amount"); JSONObject pc = new JSONObject("{\"env\":[{\"k\":\"e\",\"w\":\"E-wallet\"}],\"cats\":[{\"n\":\"x\",\"env\":\"e\"},{\"n\":\"y\",\"env\":\"\"}],\"inc\":[]}"); eq(Money.choices(pc, null, false).get(0).wallet + "/" + Money.choices(pc, null, false).get(1).wallet, "E-wallet/", "wallet follows the envelope"); eq(saved.getString("account") + saved.getString("source") + saved.getString("note") + saved.getString("cur"), "WalletappSMPHP", "same fields as the website"); ok(!saved.has("by_email"), "the server fills in who");
        KobanWidget.updateAll(c); ok(labels().contains("\u20b12,100 left"), "not counted twice"); new Supa(base, "pub", s.tokens(), sv).add(e); eq(db.size(), 6, "a repeat send adds nothing");
        Supa.Tokens old = s.tokens(); old.expires = 0; log.clear(); new Supa(base, "pub", old, sv).config(); ok(log.get(0).contains("refresh_token") && log.size() == 2, "expired token refreshes first");
        plan = null; try { Sync.run(new Supa(base, "pub", s.tokens(), sv), s); ok(false, "?"); } catch (Supa.Http x) { eq(x.code, 403, "no plan for this account"); } ok(s.config() != null, "old numbers stay");
        c.p.m.put("at", now - 4 * 3600000L); ok(KobanWidget.view(c, 7).notice.startsWith("As of"), "old numbers say so");
        RemoteViews r = m.out.get(7); ok(r.land != null && r.land.clicks.size() >= 5, "landscape too"); int[] p = w().pads.values().iterator().next(); eq(Arrays.toString(p), "[0, 0, 0, 0]", "tap area covers the widget");
        // signed in: the app's icon opens Koban, a new entry is kept and says so when Koban cannot be reached
        s.error(null); android.app.Activity.next = new Intent(Intent.ACTION_MAIN, null); MainActivity icon = new MainActivity(); icon.onCreate(null); ok(icon.finished, "icon does not stop at setup"); eq(android.app.Activity.started.to, AppActivity.class, "icon opens Koban");
        s.error(Sync.ENDED); android.app.Activity.next = new Intent(Intent.ACTION_MAIN, null); icon = new MainActivity(); icon.onCreate(null); ok(!icon.finished, "an ended sign-in stops at setup"); TextView.find(Sync.ENDED); s.error(null);
        android.app.Activity.next = new Intent(c, MainActivity.class).putExtra("setup", true); icon = new MainActivity(); icon.onCreate(null); ok(!icon.finished, "Widgets inside Koban opens setup"); TextView.press("Open Koban"); ok(icon.finished, "and goes back");
        Supa.Tokens good = s.tokens(); eq(Sync.token(c).access, good.access, "the page gets the app's own sign-in");
        ok(AppActivity.ours("https://koban-nu.vercel.app/#week") && AppActivity.ours("https://koban-nu.vercel.app") && !AppActivity.ours("https://koban-nu.vercel.app.evil.com/") && !AppActivity.ours("http://koban-nu.vercel.app/") && !AppActivity.ours(null), "only Koban's page may ask for it");
        String js = AppActivity.script(new java.io.FileInputStream("assets/page.js")); ok(js.contains(Supa.URL_) && js.contains(Supa.KEY) && !js.contains("%URL%") && !js.contains(good.access), "page script has the public values and no sign-in");
        Painter.View wv = new Painter.View(); wv.buttons = true; m.kind = KobanWidget.Buttons.class; KobanWidget.update(c, 8); m.kind = KobanWidget.class; keep.forget(8);
        plan = Money.sampleConfig(); Sync.server = base; Sync.key = "pub"; Instant.run(c, s, go[1]); Updates.run(c, s); Sync.server = Supa.URL_; Sync.key = Supa.KEY; s.error(null);

        page(s, c);
        s.clear(); KobanWidget.updateAll(c); eq(labels(), "[Sign in to see your week]", "signed out again"); ok(s.config() == null && s.rows().length() == 0, "numbers gone"); kw.onDeleted(c, new int[] {7}); ok(c.p.m.isEmpty() && c.wait.m.isEmpty(), "nothing left behind: " + c.p.m.keySet() + c.wait.m.keySet());
        h.stop(0); System.out.println(checks + " checks passed");
    }

    /** Money carried between weeks and bills left out. test/parity.js compares far more of this with the website. */
    static void carried() throws Exception {
        eq(Money.iso(Money.day("2028-02-29")), "2028-02-29", "days"); eq(Money.iso(Money.first(Money.month(Money.day("2027-01-31")) + 1)), "2027-02-01", "months"); eq(Repeats.words("  Caf\u00e9, OL\u00c9!  "), "caf\u00e9 ol\u00e9", "words");
        JSONObject cfg = new JSONObject("{\"env\":[{\"k\":\"g\",\"n\":\"Groceries\",\"cat\":\"G\",\"cap\":1000,\"adj\":{\"2027-01-11\":-50}},{\"k\":\"f\",\"n\":\"Fun\",\"cat\":\"F\",\"cap\":500,\"caps\":[[\"2026-12-28\",300],[\"2027-01-11\",500]]},{\"k\":\"p\",\"n\":\"Paused\",\"cat\":\"P\",\"cap\":0}],\"cats\":[{\"n\":\"G\",\"env\":\"g\"},{\"n\":\"F\",\"env\":\"f\"},{\"n\":\"P\",\"env\":\"p\"}],"
            + "\"roll\":{\"from\":\"2026-12-28\",\"c\":{\"f\":40,\"p\":900}},\"rep\":[{\"k\":\"net\",\"n\":\"Net\",\"cat\":\"F\",\"a\":-200,\"every\":\"mo\",\"on\":\"2027-01-05\"}]}");
        JSONArray rows = new JSONArray("[{\"id\":\"a\",\"d\":\"2026-12-30\",\"cat\":\"G\",\"amount\":-800},{\"id\":\"b\",\"d\":\"2027-01-05\",\"cat\":\"G\",\"amount\":-1500},{\"id\":\"c\",\"d\":\"2027-01-02\",\"cat\":\"F\",\"amount\":-100},{\"id\":\"r_net_20270105\",\"d\":\"2027-01-05\",\"cat\":\"F\",\"amount\":-200},{\"id\":\"x\",\"d\":\"2027-01-06\",\"cat\":\"F\",\"amount\":-200,\"note\":\"net\"},{\"id\":\"y\",\"d\":\"2027-01-12\",\"cat\":\"G\",\"amount\":-100}]");
        long day = Money.day("2027-01-13"); Money.Week k = Money.week(cfg, rows, null, "shared", day, day); Money.Env g = k.find("g"), f = k.find("f");
        eq(g.carried + " " + g.moved + " " + g.fund + " " + g.left(), "-300.0 -50.0 650.0 550.0", "over by 500 after 200 left: comes out of this week"); eq(g.extra(), "\u2212\u20b1300 last week, \u2212\u20b150 moved", "says why");
        eq(f.carried + " " + f.fund + " " + f.left(), "540.0 1040.0 1040.0", "the old cap for old weeks, and the bill and its double left out"); eq(k.left(), 1590.0, "the total has them too"); ok(k.find("p") == null, "paused");
        Money.Week was = Money.week(cfg, rows, null, "shared", Money.day("2027-01-04"), day); eq(was.find("g").left() + " " + was.find("f").fund, "-300.0 540.0", "an earlier week as it was"); cfg.remove("roll"); eq(Money.week(cfg, rows, null, "shared", day, day).find("g").left(), 900.0, "nothing carried before it is switched on");
        JSONObject odd = new JSONObject(cfg.toString()).put("roll", new JSONObject()).put("rep", new JSONArray("[{},{\"k\":\"z\",\"on\":\"\"},null]")); eq(Money.week(odd, new JSONArray("[{\"id\":\"q\"}]"), null, "shared", day, day).find("g").left(), 1000.0, "a half-made plan never stops the widget");
        eq(Money.iso(Money.since(cfg, day)), Money.iso(day - 105), "fetches enough"); g.fund = -20; g.spent = 0; ok(g.over() && g.used() == 1, "a week that starts over");
    }

    /** Koban inside the app with no connection, and what signing out asks first. */
    static void page(Store s, Context c) throws Exception {
        System.setProperty("https.proxyHost", "127.0.0.1"); System.setProperty("https.proxyPort", "9"); // nothing answers there: no connection
        Supa.Tokens good = s.tokens(), stale = s.tokens(); stale.expires = 0; s.tokens(stale);
        android.app.Activity.next = new Intent(); AppActivity a = new AppActivity(); a.onCreate(null); android.webkit.WebView w = android.webkit.WebView.last; AppActivity.Bridge b = (AppActivity.Bridge) w.app; String ask = "!!(window.__koban&&__koban.offline())";
        eq(w.url, AppActivity.SITE + "/", "opens Koban"); android.view.View logo = a.cover; ok(logo != null, "the logo while it loads");
        w.says.add("true"); b.token(); for (int i = 0; i < 100 && w.ran.isEmpty(); i++) Thread.sleep(30); eq(w.ran.toString(), "[" + ask + "]", "asks the page"); ok(a.cover == logo, "a page with its own copy is left alone"); ok(!a.finished && s.signedIn(), "still signed in");
        w.ran.clear(); w.says.add("false"); w.says.add("false"); b.token(); for (int i = 0; i < 100 && a.cover == logo; i++) Thread.sleep(30); eq(w.ran.size(), 2, "asks once more before it gives up"); ok(a.cover != logo, "without a copy, the retry screen as before"); TextView.find("Try again");
        w.ran.clear(); TextView.press("Try again"); logo = a.cover; w.says.add("false"); w.says.add("true"); b.token(); for (int i = 0; i < 100 && w.ran.size() < 2; i++) Thread.sleep(30); ok(a.cover == logo, "a copy that opens a moment later counts too");
        s.tokens(good); w.ran.clear(); b.token(); for (int i = 0; i < 100 && w.ran.isEmpty(); i++) Thread.sleep(30); ok(w.ran.get(0).startsWith("__koban.token("), "back online it signs in again");
        long now = System.currentTimeMillis(); eq(b.waiting(), "[]", "nothing waits"); s.addEntry(Money.entry("g", "Wallet", -45, "Bus", Money.today(now), now, "zz9")); JSONArray wait = new JSONArray(b.waiting()); eq(wait.length() + wait.getJSONObject(0).getString("note"), "1Bus", "the page can show what the widget has not sent");
        b.unsent(2); eq(s.unsent(), 2, "counts the page's own"); w.client.onPageStarted(w, "https://example.com/", null); eq(b.waiting(), "[]", "no other page gets it"); b.unsent(9); eq(s.unsent(), 2, "or changes it"); w.client.onPageStarted(w, AppActivity.SITE + "/#week", null);
        int wiped = android.webkit.WebStorage.wiped; android.app.Activity.next = new Intent(c, MainActivity.class).putExtra("setup", true).putExtra("out", true); MainActivity m = new MainActivity(); m.onCreate(null); ok(s.signedIn(), "asks before dropping them"); TextView.find("Some changes in Koban were not sent yet"); TextView.press("Sign out"); ok(s.signedIn(), "and again"); TextView.press("Drop 3 unsent?"); for (int i = 0; i < 200 && s.signedIn(); i++) Thread.sleep(30); Thread.sleep(100); ok(!s.signedIn(), "signed out"); eq(android.webkit.WebStorage.wiped, wiped + 1, "the page's copy goes too"); eq(b.waiting() + s.unsent(), "[]0", "nothing left to show");
        b.unsent(4); eq(s.unsent(), 0, "a late count from the old page is ignored");
    }

    public static final class FakeKeys extends java.security.Provider { static javax.crypto.SecretKey k;
        public FakeKeys() { super("AndroidKeyStore", "1", ""); put("KeyStore.AndroidKeyStore", Ks.class.getName()); put("KeyGenerator.AES", Kg.class.getName()); }
        public static final class Kg extends javax.crypto.KeyGeneratorSpi { protected void engineInit(java.security.SecureRandom r) {} protected void engineInit(java.security.spec.AlgorithmParameterSpec s, java.security.SecureRandom r) {} protected void engineInit(int n, java.security.SecureRandom r) {} protected javax.crypto.SecretKey engineGenerateKey() { return k = new javax.crypto.spec.SecretKeySpec(new byte[32], "AES"); } }
        public static final class Ks extends java.security.KeyStoreSpi { public java.security.Key engineGetKey(String a, char[] p) { return k; } public void engineLoad(java.io.InputStream i, char[] p) {} public java.security.cert.Certificate[] engineGetCertificateChain(String a) { return null; } public java.security.cert.Certificate engineGetCertificate(String a) { return null; } public Date engineGetCreationDate(String a) { return null; } public void engineSetKeyEntry(String a, java.security.Key k, char[] p, java.security.cert.Certificate[] c) {} public void engineSetKeyEntry(String a, byte[] k, java.security.cert.Certificate[] c) {} public void engineSetCertificateEntry(String a, java.security.cert.Certificate c) {} public void engineDeleteEntry(String a) {} public Enumeration<String> engineAliases() { return null; } public boolean engineContainsAlias(String a) { return k != null; } public int engineSize() { return 0; } public boolean engineIsKeyEntry(String a) { return true; } public boolean engineIsCertificateEntry(String a) { return false; } public String engineGetCertificateAlias(java.security.cert.Certificate c) { return null; } public void engineStore(java.io.OutputStream o, char[] p) {} } }
}
