package com.hikari9.koban;

import android.content.Intent;
import android.content.pm.*;
import android.os.Build;
import java.io.File;
import java.util.*;
import org.json.*;

/** New versions: found, checked, installed by themselves where Android allows it, and asked about where it does not. */
final class Updates {
    static JSONObject release(int code, String name, byte[] apk) throws Exception { StringBuilder h = new StringBuilder(); for (byte b : java.security.MessageDigest.getInstance("SHA-256").digest(apk)) h.append(String.format("%02x", b & 255)); return new JSONObject().put("code", code).put("name", name).put("notes", "").put("size", apk.length).put("sha256", h.toString()); }
    static void answer(Flow.Ctx c, int status, Intent q) { Intent i = new Intent(Updater.Heard.RESULT).putExtra(PackageInstaller.EXTRA_STATUS, status); if (q != null) i.x.m.put(Intent.EXTRA_INTENT, q); new Updater.Heard().onReceive(c, i); }
    static void look(Flow.Ctx c) { Updater.check(c, true); }

    static void run(Flow.Ctx c, Store s) throws Exception {
        c.dir = java.nio.file.Files.createTempDirectory("koban").toFile(); PackageInstaller pi = PackageInstaller.ONE; byte[] apk = new byte[70000]; new Random(1).nextBytes(apk); File f = new File(c.dir, "update.apk");
        look(c); Flow.ok(Updater.state == null && Updater.ready(c) == null, "a Koban that keeps no versions is no problem"); Flow.eq(Updater.ask(c), "Let Koban update itself.", "Android's switch is off"); Flow.eq(Updater.button(c), "Allow", "asks for it"); Updater.close(c); Flow.ok(Updater.bar(c) == null, "once");
        Flow.apk = Base64.getEncoder().encodeToString(apk); Flow.release = release(5, "1.4", apk); look(c); Flow.ok(Updater.ready(c) == null, "the same version is not new");
        Flow.release = release(6, "1.5", apk); c.archive = Flow.Ctx.info(6); look(c); Flow.eq(Updater.ready(c).name, "1.5", "found"); Flow.ok(Arrays.equals(java.nio.file.Files.readAllBytes(f.toPath()), apk), "the very file"); Flow.eq(Updater.bar(c), "Koban 1.5 is ready.", "says so, though the first question was closed");
        int n = Flow.log.size(); look(c); Flow.eq(Flow.log.size(), n + 1, "not fetched twice"); Updater.check(c, false); Flow.eq(Flow.log.size(), n + 1, "nor looked for all the time");
        // what must never go in
        String good = Flow.apk; Object[][] bad = {{"signature", 1}, {"app", 2}, {"version", 3}, {"file", 4}, {"broken", 5}, {"size", 6}};
        for (Object[] q : bad) { int k = (Integer) q[1]; Flow.release = release(7, "1.6", apk); c.archive = Flow.Ctx.info(k == 3 ? 6 : 7); Flow.apk = good; if (k == 1) c.archive.signatures = new Signature[] {new Signature(new byte[] {8})}; if (k == 2) c.archive.packageName = "x"; if (k == 4) Flow.apk = Base64.getEncoder().encodeToString(new byte[70000]); if (k == 5) c.archive = null; if (k == 6) Flow.release.put("size", 999999999);
            look(c); Flow.ok(Updater.ready(c) == null || Updater.ready(c).code != 7, "wrong " + q[0]); Flow.eq(Updater.state, "Could not look for a new version.", "says so"); }
        Flow.apk = good; Flow.release = release(6, "1.5", apk); c.archive = Flow.Ctx.info(6); look(c); Flow.ok(Updater.state == null && Updater.ready(c) != null, "the right one again");
        // Android's switch
        Updater.round(c); Flow.eq(pi.commits, 0, "never without Android's switch"); android.app.Activity a = new android.app.Activity(); Updater.tap(a); Flow.eq(android.app.Activity.started.act, "android.settings.MANAGE_UNKNOWN_APP_SOURCES", "opens it"); Flow.eq(android.app.Activity.started.data, "package:com.hikari9.koban", "for Koban");
        c.may = true; Flow.ok(Updater.ask(c) == null, "with it on there is nothing to ask");
        Updater.front = 1; Updater.round(c); Flow.eq(pi.commits, 0, "not while Koban is open"); Updater.front = 0; c.job.clear(); Updater.front = 1; Updater.gone(c); Flow.ok(c.job.get(4) != null && c.job.get(4).after > 0, "but soon after it closes");
        s.addEntry(Instant.entry(-21, "")); Updater.round(c); Flow.eq(pi.commits + " " + pi.quiet + " " + pi.name, "1 2 com.hikari9.koban", "goes in by itself"); Flow.ok(Arrays.equals(pi.got, apk), "the checked file");
        Updater.round(c); Flow.eq(pi.commits, 1, "one try on its own"); answer(c, PackageInstaller.STATUS_PENDING_USER_ACTION, new Intent("confirm")); Flow.eq(Updater.ask(c), "Koban 1.5 is ready.", "Android wants a tap: Koban asks when it opens"); Flow.eq(Updater.button(c), "Update", "with a button");
        Updater.front = 1; android.app.Activity.started = null; answer(c, PackageInstaller.STATUS_PENDING_USER_ACTION, new Intent("confirm")); Flow.eq(android.app.Activity.started.act, "confirm", "with Koban open, Android's question shows"); answer(c, PackageInstaller.STATUS_FAILURE_ABORTED, null); Flow.ok(Updater.state == null, "a no is a no"); answer(c, PackageInstaller.STATUS_FAILURE, null); Flow.eq(Updater.state, "The update did not install.", "a failure is told"); Updater.front = 0;
        // back from Android's switch, it carries on
        c.may = false; Updater.tap(a); c.may = true; Updater.shown(a); for (int i = 0; i < 200 && pi.commits < 2; i++) Thread.sleep(20); Flow.eq(pi.commits, 2, "installs"); Updater.front = 0;
        // Android 11 and older always ask
        Build.VERSION.SDK_INT = 30; c.upd.m.remove("tried"); Updater.round(c); Flow.eq(pi.commits, 2, "no surprise question"); Flow.eq(Updater.ask(c), "Koban 1.5 is ready.", "a bar instead"); Build.VERSION.SDK_INT = 34;
        // the new version starts
        c.me = Flow.Ctx.info(6); c.job.clear(); new Updater.Heard().onReceive(c, new Intent(Intent.ACTION_MY_PACKAGE_REPLACED)); Flow.ok(!f.exists() && Updater.ready(c) == null && Updater.ask(c) == null, "tidied up"); Flow.eq(c.job.keySet(), "[1, 3]", "looks for the next one, and syncs"); Flow.eq(s.waits(), 1, "an entry that waited is still there"); Sync.send(c); Flow.eq(Instant.in(-21), 1, "and sent");
        android.app.job.JobInfo j = c.job.get(3); Flow.ok(j.kept && j.every == 6 * 3600000L, "every six hours"); Updater.schedule(c); Flow.eq(c.job.get(3), j, "set once");
        Supa.Tokens t = s.tokens(); s.clear(); n = Flow.log.size(); Updater.round(c); Flow.eq(Flow.log.size(), n, "nothing when signed out"); s.tokens(t); c.me = Flow.Ctx.info(5); c.may = false; Flow.release = null; Flow.apk = null; c.upd.m.clear(); Sync.now(c);
    }
}
