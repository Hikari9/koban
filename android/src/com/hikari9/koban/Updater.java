package com.hikari9.koban;

import android.app.Activity;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Keeps the app current. New versions wait in Koban's own database, where only the people allowed in can read them, so the app needs no other key.
 * check() fetches and verifies, install() hands the file to Android. Calls newer than the SDK this is compiled with go by name.
 */
public final class Updater extends JobService {
    private static final long EVERY = 6 * 3600000L, FRESH = 3600000L, MAX = 20 << 20;
    private static final int ROUND = 3, SOON = 4;
    /** How many of this app's screens are open. An update ends the app, so on its own it waits until there are none. */
    static volatile int front;
    /** Checking, getting, installing, failed, or null. */
    static volatile String state;
    static volatile Runnable changed; // set by the open screen, to draw itself again
    private static boolean asked;

    /** One version, as the database describes it. */
    static final class Release {
        int code;
        long size;
        String name, sha, notes;

        static Release of(JSONObject o) throws JSONException {
            Release r = new Release();
            r.code = o.getInt("code");
            r.name = o.getString("name");
            r.size = o.getLong("size");
            r.sha = o.getString("sha256").toLowerCase(Locale.US);
            r.notes = o.optString("notes");
            if (r.code < 1 || r.size < 1 || r.size > MAX || !r.name.matches("\\d+(\\.\\d+){1,2}") || !r.sha.matches("[0-9a-f]{64}")) throw new JSONException("not a version");
            return r;
        }

        JSONObject json() throws JSONException {
            return new JSONObject().put("code", code).put("name", name).put("size", size).put("sha256", sha).put("notes", notes);
        }

        boolean matches(byte[] b) {
            if (b.length != size) return false;
            StringBuilder hex = new StringBuilder();
            try {
                for (byte x : MessageDigest.getInstance("SHA-256").digest(b)) hex.append(String.format(Locale.US, "%02x", x & 255));
            } catch (NoSuchAlgorithmException e) {
                throw new IllegalStateException(e);
            }
            return hex.toString().equals(sha);
        }
    }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("koban-update", Context.MODE_PRIVATE); }
    private static File file(Context c) { return new File(c.getFilesDir(), "update.apk"); }

    private static void set(String s) {
        state = s;
        Runnable r = changed;
        if (r != null) r.run();
    }

    static PackageInfo self(Context c) {
        try {
            return c.getPackageManager().getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNATURES);
        } catch (PackageManager.NameNotFoundException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Android's own switch, "Install unknown apps", is on for Koban. */
    static boolean allowed(Context c) {
        try {
            return Boolean.TRUE.equals(PackageManager.class.getMethod("canRequestPackageInstalls").invoke(c.getPackageManager()));
        } catch (Exception e) {
            return false;
        }
    }

    /** The fetched version waiting to be installed, or null. */
    static Release ready(Context c) {
        String s = prefs(c).getString("ready", null);
        if (s == null || !file(c).exists()) return null;
        try {
            Release r = Release.of(new JSONObject(s));
            return r.code > self(c).versionCode ? r : null;
        } catch (JSONException e) {
            return null;
        }
    }

    // ---- what the screens say ----

    /** What needs a tap, or null: Android's switch is off, or this version did not go in by itself. */
    static String ask(Context c) {
        Release r = ready(c);
        boolean alone = allowed(c) && Build.VERSION.SDK_INT >= 31;
        if (r != null) return alone && prefs(c).getInt("tried", 0) != r.code ? null : "Koban " + r.name + " is ready.";
        return allowed(c) ? null : "Let Koban update itself.";
    }

    /** The same, unless it was closed before. */
    static String bar(Context c) {
        String s = ask(c);
        return s == null || s.equals(prefs(c).getString("closed", null)) ? null : s;
    }

    static void close(Context c) { prefs(c).edit().putString("closed", ask(c)).commit(); }

    static String button(Context c) { return !allowed(c) ? "Allow" : ready(c) != null ? "Update" : "Check"; }

    /** The tap: Android's switch first, if it is off. Coming back with it on carries on. */
    static void tap(final Activity a) {
        if (!allowed(a)) {
            asked = true;
            try {
                a.startActivity(new Intent("android.settings.MANAGE_UNKNOWN_APP_SOURCES", Uri.parse("package:" + a.getPackageName())));
            } catch (ActivityNotFoundException e) {
                a.startActivity(new Intent(android.provider.Settings.ACTION_SETTINGS));
            }
            return;
        }
        work(a, true, true);
    }

    /** A screen of the app came to the front. */
    static void shown(Activity a) {
        front++;
        if (!new Store(a).signedIn()) return;
        schedule(a);
        boolean on = asked && allowed(a);
        asked = false;
        work(a, false, on);
    }

    static void gone(Context c) {
        front--;
        if (ready(c) != null) soon(c);
    }

    private static void work(Context any, final boolean force, final boolean install) {
        final Context c = any.getApplicationContext();
        new Thread(new Runnable() {
            @Override public void run() {
                check(c, force);
                if (install && ready(c) != null) install(c);
            }
        }, "update").start();
    }

    // ---- fetching ----

    /** Looks for a newer version, and fetches it when there is one. Never call on the main thread. */
    static synchronized void check(Context c, boolean force) {
        long now = System.currentTimeMillis(), last = prefs(c).getLong("checked", 0);
        if (!force && now >= last && now - last < FRESH) return;
        try {
            set("Looking for a new version\u2026");
            check(c, new Supa(Sync.server, Sync.key, Sync.token(c), null));
            prefs(c).edit().putLong("checked", now).commit();
            set(null);
        } catch (Supa.Http e) {
            set(e.code == 404 ? null : "Could not look for a new version."); // 404: this Koban keeps no versions
        } catch (IOException e) {
            set("Could not look for a new version.");
        } catch (JSONException e) {
            set("Could not look for a new version.");
        } catch (RuntimeException e) {
            set("Could not look for a new version.");
        }
    }

    static void check(Context c, Supa api) throws IOException, JSONException {
        JSONObject o = api.release(self(c).versionCode);
        if (o == null) { drop(c); return; }
        Release r = Release.of(o), have = ready(c);
        if (have != null && have.code == r.code && have.sha.equals(r.sha) && r.matches(read(file(c)))) return;
        set("Getting Koban " + r.name + "\u2026");
        byte[] b;
        try {
            b = Base64.decode(api.apk(r.code), Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            throw new IOException("not a file");
        }
        if (!r.matches(b)) throw new IOException("checksum");
        drop(c);
        File part = new File(c.getFilesDir(), "update.part");
        FileOutputStream out = new FileOutputStream(part);
        try {
            out.write(b);
            out.getFD().sync();
        } finally {
            out.close();
        }
        try {
            verify(c, part, r);
            if (!part.renameTo(file(c))) throw new IOException("rename");
        } finally {
            part.delete();
        }
        prefs(c).edit().putString("ready", r.json().toString()).commit();
    }

    private static void drop(Context c) {
        prefs(c).edit().remove("ready").commit();
        file(c).delete();
    }

    private static byte[] read(File f) throws IOException {
        InputStream in = new FileInputStream(f);
        try {
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0;) o.write(b, 0, n);
            return o.toByteArray();
        } finally {
            in.close();
        }
    }

    /** Same app, newer, and signed with the key of the one on this phone. Android checks the signature again itself. */
    private static void verify(Context c, File f, Release want) throws IOException {
        PackageInfo me = self(c), it = c.getPackageManager().getPackageArchiveInfo(f.getPath(), PackageManager.GET_SIGNATURES);
        if (it == null || !me.packageName.equals(it.packageName) || it.versionCode != want.code || it.versionCode <= me.versionCode) throw new IOException("not this app");
        if (it.signatures == null || it.signatures.length == 0 || !signers(it).equals(signers(me))) throw new IOException("signature");
    }

    private static HashSet<Signature> signers(PackageInfo i) { return new HashSet<Signature>(Arrays.asList(i.signatures)); }

    // ---- installing ----

    /** Gives the file to Android. From Android 12 on it may go in with no question; Heard is told if one is needed. */
    static synchronized boolean install(Context c) {
        Release r = ready(c);
        if (r == null) return false;
        PackageInstaller.Session s = null;
        try {
            byte[] b = read(file(c));
            if (!r.matches(b)) { drop(c); throw new IOException("checksum"); }
            verify(c, file(c), r);
            PackageInstaller pi = c.getPackageManager().getPackageInstaller();
            for (PackageInstaller.SessionInfo old : pi.getMySessions()) {
                try {
                    pi.abandonSession(old.getSessionId());
                } catch (RuntimeException e) {
                    // already gone
                }
            }
            PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            p.setAppPackageName(c.getPackageName());
            p.setSize(b.length);
            if (Build.VERSION.SDK_INT >= 31) {
                try {
                    p.getClass().getMethod("setRequireUserAction", int.class).invoke(p, 2); // USER_ACTION_NOT_REQUIRED
                } catch (Exception e) {
                    // it asks
                }
            }
            int id = pi.createSession(p);
            s = pi.openSession(id);
            OutputStream out = s.openWrite("koban", 0, b.length);
            out.write(b);
            s.fsync(out);
            out.close();
            set("Installing Koban " + r.name + ". It closes when done.");
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? 0x02000000 : 0); // FLAG_MUTABLE: Android adds the result
            s.commit(PendingIntent.getBroadcast(c, id, new Intent(c, Heard.class).setAction(Heard.RESULT), flags).getIntentSender());
            s.close();
            return true;
        } catch (IOException e) {
            return failed(s);
        } catch (RuntimeException e) {
            return failed(s);
        }
    }

    private static boolean failed(PackageInstaller.Session s) {
        if (s != null) s.abandon();
        set("The update did not install.");
        return false;
    }

    /** Hears how an install went, and tidies up once a new version has replaced the old one. */
    public static final class Heard extends BroadcastReceiver {
        static final String RESULT = "com.hikari9.koban.UPDATE";

        @Override public void onReceive(final Context any, Intent i) {
            final Context c = any.getApplicationContext();
            if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) {
                drop(c);
                prefs(c).edit().remove("tried").remove("closed").commit();
                schedule(c);
                KobanWidget.updateAll(c);
                Sync.kick(c);
                return;
            }
            if (!RESULT.equals(i.getAction())) return;
            int how = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (how == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent question = i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (front > 0 && question != null) c.startActivity(question.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                set(null);
            } else set(how == PackageInstaller.STATUS_SUCCESS || how == PackageInstaller.STATUS_FAILURE_ABORTED ? null : "The update did not install.");
        }
    }

    // ---- in the background ----

    static void schedule(Context c) {
        if (!new Store(c).signedIn()) return;
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        for (JobInfo j : js.getAllPendingJobs()) if (j.getId() == ROUND) return;
        js.schedule(new JobInfo.Builder(ROUND, new ComponentName(c, Updater.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(EVERY).setPersisted(true).build());
    }

    /** The app was just closed with a version in hand: install that shortly, not at the next round. */
    private static void soon(Context c) {
        ((JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).schedule(new JobInfo.Builder(SOON, new ComponentName(c, Updater.class))
            .setMinimumLatency(2 * 60000).setOverrideDeadline(20 * 60000).build());
    }

    /** Tries each version once on its own. If Android wants a tap for it, Koban shows a bar the next time it is open. */
    static void round(Context c) {
        if (!new Store(c).signedIn()) return;
        check(c, true);
        Release r = ready(c);
        if (r == null || front > 0 || Build.VERSION.SDK_INT < 31 || !allowed(c) || prefs(c).getInt("tried", 0) == r.code) return;
        prefs(c).edit().putInt("tried", r.code).commit();
        install(c);
    }

    @Override public boolean onStartJob(final JobParameters p) {
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    round(getApplicationContext());
                } finally {
                    jobFinished(p, false);
                }
            }
        }, "update").start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters p) { return true; }
}
