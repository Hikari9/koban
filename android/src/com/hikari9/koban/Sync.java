package com.hikari9.koban;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Sends waiting entries, then fetches the plan and the entries its numbers rest on: this week, the weeks that carry money into it, and the last 60 days for which categories come first. Runs once a network is there. */
public final class Sync extends JobService {
    static String server = Supa.URL_, key = Supa.KEY; // the tests use a pretend one
    static final String REFUSED = "Koban did not accept the last entry.";
    static final String ENDED = "Your sign-in ended. Sign in again to update.";
    private static final Object ONE = new Object();

    private static final int ALL = 1, SEND = 2, LATER_MS = 60000;
    /** An entry is on its way right after it was saved, so the widgets need not say it waits. */
    static volatile boolean sending;

    static void kick(Context c) { if (new Store(c).signedIn()) job(c, ALL, 0); }

    /** Sends what waits: at once with a network, or when there is one again, also after the phone was restarted. */
    static void soon(Context c) { job(c, SEND, 0); }

    /** The same in a minute, for an entry whose Saved bar still shows: nothing is lost when Android ends the app before the bar goes. */
    static void later(Context c) { job(c, SEND, LATER_MS); }

    private static void job(Context c, int id, int ms) {
        JobInfo.Builder b = new JobInfo.Builder(id, new ComponentName(c, Sync.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true)
            .setBackoffCriteria(30000, JobInfo.BACKOFF_POLICY_EXPONENTIAL);
        if (ms > 0) b.setMinimumLatency(ms);
        else if (id == SEND && Build.VERSION.SDK_INT >= 31) {
            try { // newer than the SDK this is compiled with
                JobInfo.Builder.class.getMethod("setExpedited", boolean.class).invoke(b, true);
            } catch (Exception e) {
                // it runs all the same, only not first
            }
        }
        ((JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).schedule(b.build());
    }

    @Override public boolean onStartJob(final JobParameters p) {
        new Thread(new Runnable() {
            @Override public void run() {
                boolean again = !(p.getJobId() == SEND ? send(Sync.this) : now(Sync.this));
                jobFinished(p, again && new Store(Sync.this).waits() > 0);
            }
        }).start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters p) { return true; }

    static Supa client(final Store s) {
        return new Supa(server, key, s.tokens(), new Supa.Saver() {
            @Override public void save(Supa.Tokens t) { s.tokens(t); }
        });
    }

    /** Everything: sends what waits, then fetches. True when it all went through. Never call on the main thread. */
    static boolean now(Context c) { return go(c, true); }

    /** The same, but nothing at all when nothing waits. */
    static boolean send(Context c) { return go(c, false); }

    private static boolean go(Context c, boolean always) {
        boolean ok = false;
        synchronized (ONE) {
            Store s = new Store(c);
            if (!s.signedIn() || !always && s.waits() == 0) { sending = false; return true; }
            try {
                if (s.tokens() == null) throw new Supa.Http(400, "sign-in lost");
                Supa api = client(s);
                boolean refused = push(api, s) > 0;
                sending = false;
                KobanWidget.updateAll(c); // fetching can take a while
                pull(api, s);
                if (refused) s.error(REFUSED);
                ok = !refused && Save.held == null;
            } catch (Supa.Http e) {
                s.error(e.code == 400 || e.code == 401 || e.code == 403 ? ENDED : "Koban's server had a problem. Trying again later.");
            } catch (IOException e) {
                s.error("Could not reach Koban. Trying again later.");
            } catch (JSONException e) {
                s.error("Koban sent something unexpected. Trying again later.");
            } finally {
                sending = false;
            }
        }
        KobanWidget.updateAll(c);
        return ok;
    }

    /** For the Koban page. Shares the sync's lock: a sign-in can be renewed only once, so two at a time would end it. */
    static Supa.Tokens token(Context c) throws IOException, JSONException {
        Store s = new Store(c);
        Supa.Tokens t = s.tokens();
        if (t != null && t.good()) return t;
        synchronized (ONE) {
            if (s.tokens() == null) throw new Supa.Http(400, "sign-in lost");
            return client(s).fresh();
        }
    }

    static void run(Supa api, Store s) throws IOException, JSONException {
        push(api, s);
        pull(api, s);
    }

    /** Returns how many entries Koban did not accept. They stay on the phone, and never hold up the ones after them. */
    private static int push(Supa api, Store s) throws IOException, JSONException {
        JSONArray wait = s.pending();
        int refused = 0;
        for (int i = 0; i < wait.length(); i++) {
            JSONObject e = wait.getJSONObject(i);
            if (e.optString("id").equals(Save.held)) continue; // Undo and a note can still change it
            try {
                api.add(e);
            } catch (Supa.Http x) {
                // the database itself turned this entry down ("hint" is in its answers only); anything else is about the sign-in or the server
                if (!x.getMessage().contains("\"hint\"") || x.code != 400 && x.code != 403 && x.code != 409) throw x;
                refused++;
                continue;
            }
            s.sent(e);
        }
        return refused;
    }

    private static void pull(Supa api, Store s) throws IOException, JSONException {
        JSONObject cfg = api.config();
        if (cfg == null) throw new Supa.Http(403, "no plan");
        long now = System.currentTimeMillis(), t = Money.today(now);
        s.synced(cfg, api.rows(Money.iso(Money.since(cfg, t)), Money.iso(Money.until(t))), now);
    }
}
