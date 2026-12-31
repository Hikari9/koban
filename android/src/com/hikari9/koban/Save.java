package com.hikari9.koban;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import org.json.JSONObject;

/**
 * Saving from an entry screen. entry() puts it on the phone, so it is safe from then on. While its Saved bar shows it is
 * held: note() and undo() can still change it, and nothing sends it. go() lets it go, and returns without waiting for the network.
 */
final class Save {
    static final String LATER = "Not sent yet. Sends when there is signal.", ENDED = "Open Koban and sign in again to send it.", SAMPLE = "A sample, so it stays on this phone.";
    /** The id of the entry that is held, or null. When Android ends the app this is gone, and Sync.later() sends the entry. */
    static volatile String held;

    /** Returns what else to say, or nothing. Throws IllegalStateException when the phone could not keep the entry. */
    static String entry(Context any, JSONObject e) {
        Context c = any.getApplicationContext();
        Store s = new Store(c);
        held = e.optString("id"); // first, so a sync at work leaves it alone
        try {
            s.addEntry(e);
        } catch (RuntimeException x) {
            held = null;
            throw x;
        }
        if (!s.signedIn()) return SAMPLE;
        Sync.later(c);
        return Sync.ENDED.equals(s.error()) ? ENDED : online(c) ? "" : LATER;
    }

    static void note(Context c, JSONObject e) { new Store(c).change(e.optString("id"), e); }

    /** Takes back the entry that is held. */
    static void undo(Context any) {
        final Context c = any.getApplicationContext();
        String id = held;
        if (id == null) return;
        new Store(c).change(id, null);
        held = null;
        new Thread(new Runnable() {
            @Override public void run() { KobanWidget.updateAll(c); } // one may have counted it meanwhile
        }, "undo").start();
    }

    /** The bar is gone: send it. */
    static void go(Context any) {
        if (held == null) return;
        held = null;
        final Context c = any.getApplicationContext();
        Store s = new Store(c);
        if (!s.signedIn()) {
            KobanWidget.updateAll(c);
            return;
        }
        Sync.sending = online(c) && !Sync.ENDED.equals(s.error());
        Sync.soon(c); // sends it even if Android stops the app right after this
        new Thread(new Runnable() {
            @Override public void run() {
                KobanWidget.updateAll(c);
                Sync.send(c);
            }
        }, "send").start();
    }

    static boolean online(Context c) {
        ConnectivityManager m = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
        NetworkInfo n = m == null ? null : m.getActiveNetworkInfo();
        return n != null && n.isConnected();
    }
}
