package com.hikari9.koban;

import android.content.Intent;
import android.net.ConnectivityManager;
import android.widget.*;
import java.util.*;
import org.json.*;

/** Saving from the widget: the screen closes at once, and nothing is lost or doubled whatever the network and Android do. */
final class Instant {
    static Flow.Ctx c; static Store s; static Intent minus;

    static CalcActivity type(String amount) { CalcActivity a = Flow.open(minus); Flow.keys(a, amount); Flow.press(a, Pad.NEXT); return a; }
    static CalcActivity save(String amount) { CalcActivity a = type(amount); Flow.press(a, Pad.CAT, "g"); String more = a.st.did == null ? a.st.msg : a.st.did.more; Flow.leave(a); said = more; return a; }
    static String said;
    static void settle() throws Exception { for (int i = 0; i < 300 && s.waits() > 0; i++) Thread.sleep(20); synchronized (lock()) { } }
    static Object lock() throws Exception { java.lang.reflect.Field f = Sync.class.getDeclaredField("ONE"); f.setAccessible(true); return f.get(null); }
    static JSONObject entry(double amount, String note) { long now = System.currentTimeMillis(); return Money.entry("g", "Wallet", amount, note, Money.today(now), now, UUID.randomUUID().toString().substring(0, 4)); }
    static int posts() { int n = 0; synchronized (Flow.log) { for (String q : Flow.log) if (q.startsWith("POST /rest/v1/rm_entries")) n++; } return n; }
    static int in(double amount) { int n = 0; synchronized (Flow.db) { for (JSONObject e : Flow.db.values()) if (e.optDouble("amount") == amount) n++; } return n; }
    static int kept(double amount) { int n = 0; JSONArray r = s.rows(); for (int i = 0; i < r.length(); i++) if (r.optJSONObject(i).optDouble("amount") == amount) n++; return n; }
    static double left() { return KobanWidget.view(c, 7).week.left(); }

    static void run(Flow.Ctx cc, Store ss, Intent m) throws Exception {
        Updater.front = 0; c = cc; s = ss; minus = m; Sync.now(c); Flow.eq(s.waits(), 0, "starts with nothing waiting");
        // a slow connection
        Flow.slow = 1200; double was = left(); c.job.clear(); CalcActivity a = type("7"); long t = System.nanoTime(); Flow.press(a, Pad.CAT, "g"); long ms = (System.nanoTime() - t) / 1000000;
        Flow.ok(ms < 400, "without waiting for the network: " + ms + " ms"); Flow.eq(a.st.did.v + a.st.did.more, "7.0", "says so"); Flow.eq(s.waits() + " " + in(-7), "1 0", "on the phone, not in Koban yet"); Flow.eq(left(), was - 7, "and the widgets count it already");
        // while its bar shows, nothing sends it: undo and a note can still change it
        android.app.job.JobInfo j0 = c.job.get(2); Flow.ok(j0 != null && !j0.first && j0.kept && j0.after == 60000, "if Android ends the app now, it is sent in a minute"); Flow.slow = 0; Flow.ok(!Sync.send(c), "Android's turn comes too early"); Flow.eq(s.waits() + " " + in(-7), "1 0", "it waits"); Flow.press(a, Pad.UNDO); Flow.eq(s.waits() + " " + left() + " " + Save.held, "0 " + was + " null", "undone before anyone saw it"); Flow.ok(Sync.send(c), "nothing to send"); Flow.eq(in(-7), 0, "never sent");
        Flow.press(a, Pad.CAT, "g"); Flow.press(a, Pad.ADDNOTE); Flow.field(a, "note").setText("Eggs"); Flow.press(a, Pad.KEEP); Flow.eq(s.waits() + s.pending().optJSONObject(0).optString("note"), "1Eggs", "the note goes on the entry that waits"); Store.opened.clear(); Flow.eq(new Store(c).pending().optJSONObject(0).optString("note"), "Eggs", "also after a new start");
        Save.held = null; Flow.ok(Sync.send(c), "had Android ended the app"); Flow.eq(in(-7) + " " + s.waits(), "1 0", "it would still go"); a.st.did = null; synchronized (Flow.db) { Flow.db.values().removeIf(q -> q.optDouble("amount") == -7); } Sync.now(c); Flow.eq(left(), was, "as before");
        Flow.slow = 1200; Flow.press(a, Pad.CAT, "g"); a.onBackPressed(); Flow.ok(a.finished, "closes at once"); Flow.ok(KobanWidget.view(c, 7).notice == null, "on its way is not waiting"); Flow.press(a, Pad.CAT, "g"); Flow.eq(s.waits(), 1, "a double tap saves once"); a.onStop();
        android.app.job.JobInfo j = c.job.get(2); Flow.ok(j != null && j.first && j.kept && j.net == 1, "Android will send it too, at once, after a restart too, when there is a network");
        settle(); Flow.eq(in(-7) + " " + kept(-7) + " " + left(), "1 1 " + (was - 7), "sent, and counted once"); Flow.slow = 0;
        int n = posts(); Flow.ok(Sync.send(c), "Android's own turn"); Flow.eq(posts(), n, "has nothing left to do");
        // no signal
        ConnectivityManager.online = false; Flow.forceStatus = 503; save("8"); Flow.eq(said, Save.LATER, "says when"); Thread.sleep(150); synchronized (lock()) { } Flow.eq(KobanWidget.view(c, 7).notice, "1 waiting to send", "the widget says it waits"); Flow.eq(left(), was - 15, "and counts it");
        Store.opened.clear(); Flow.eq(new Store(c).pending().optJSONObject(0).optDouble("amount"), -8.0, "still there for a new start of the app"); save("9"); Thread.sleep(150); synchronized (lock()) { } Flow.eq(new Store(c).waits(), 2, "a second one next to it"); Flow.eq(s.pending().optJSONObject(1).optDouble("amount"), -9.0, "in order");
        ConnectivityManager.online = true; Flow.forceStatus = 0; Flow.ok(Sync.send(c), "back online"); Flow.eq(in(-8) + " " + in(-9) + " " + s.waits() + " " + left(), "1 1 0 " + (was - 24), "both sent once"); Flow.ok(KobanWidget.view(c, 7).notice == null, "nothing waits");
        // the signal drops after Koban took it, before the phone heard so
        s.addEntry(entry(-11, "")); Flow.lose = 1; Sync.send(c); Flow.eq(in(-11), 1, "Koban has it"); Sync.send(c); Flow.eq(in(-11) + " " + s.waits() + " " + kept(-11) + " " + left(), "1 0 1 " + (was - 35), "asked again, still one");
        // Android stops the app between noting it as sent and taking it off the list
        JSONObject e = entry(-12, ""); s.addEntry(e); s.sent(e); s.addEntry(e); s.sent(e); Flow.eq(kept(-12) + " " + s.waits(), "1 0", "noted once"); Flow.db.put(e.getString("id"), e);
        // one that the database turns down
        s.addEntry(entry(-13, "bad")); s.addEntry(entry(-14, "")); Flow.ok(!Sync.now(c), "not all of it went"); Flow.eq(in(-14) + " " + s.waits() + " " + s.error(), "1 1 " + Sync.REFUSED, "the next one goes, the bad one stays and is told"); c.wait.m.clear(); Sync.now(c); Flow.ok(s.error() == null, "clean again");
        // the sign-in ended
        Supa.Tokens good = s.tokens(), dead = s.tokens(); dead.expires = 0; dead.refresh = "gone"; s.tokens(dead); save("15"); Thread.sleep(150); synchronized (lock()) { } Flow.eq(s.error(), Sync.ENDED, "ended"); Flow.eq(KobanWidget.view(c, 7).notice, "Sign in to send 1", "the widget asks"); save("16"); Flow.eq(said, Save.ENDED, "and so does the next save"); Thread.sleep(150); synchronized (lock()) { }
        s.tokens(good); s.error(null); Sync.now(c); Flow.eq(in(-15) + " " + in(-16) + " " + s.waits(), "1 1 0", "signed in again, both go");
        // the phone is full
        a = type("17"); c.wait.full = true; Flow.press(a, Pad.CAT, "g"); Flow.ok(a.st.did == null && Save.held == null, "stays on the cards"); Flow.eq(a.st.msg, "Not saved. Try again.", "never says saved when it is not"); c.wait.full = false; c.wait.m.clear(); a.onStop();
        // many at once, from many threads, with Android sending in between
        List<Thread> all = new ArrayList<>(); for (int i = 0; i < 24; i++) { final int q = i; Thread th = new Thread(() -> { s.addEntry(entry(-1000 - q, "")); if (q % 3 == 0) Sync.send(c); }); all.add(th); th.start(); } for (Thread th : all) th.join(); Sync.now(c); for (int i = 0; i < 24; i++) Flow.eq(in(-1000 - i), 1, "entry " + i); Flow.eq(s.waits(), 0, "none left"); Set<String> ids = new HashSet<>(); for (int i = 0; i < s.rows().length(); i++) Flow.ok(ids.add(s.rows().optJSONObject(i).optString("id")), "no doubles on the phone");
        // the list as version 1.4 kept it
        java.lang.reflect.Method secret = Store.class.getDeclaredMethod("secret", String.class, String.class); secret.setAccessible(true); secret.invoke(s, "pend", new JSONArray().put(entry(-18, "")).put(entry(-19, "")).toString()); Store up = new Store(c); Flow.eq(up.waits() + " " + c.p.contains("pend"), "2 false", "an update keeps what still waited"); Sync.send(c); Flow.eq(in(-18) + " " + in(-19), "1 1", "and sends it");
        Flow.eq(Updater.front, 0, "screens opened and closed");
    }
}
