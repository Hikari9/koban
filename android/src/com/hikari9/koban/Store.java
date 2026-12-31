package com.hikari9.koban;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.Key;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** What the phone keeps. Sign-in and money data are encrypted with a key that never leaves the phone. */
final class Store {
    static final long PEEK_MS = 10000;
    private static final Object LOCK = new Object();
    /** Waiting entries by id as they read once opened, since the phone's key is slow and many can wait after a day without signal. */
    static final ConcurrentMap<String, String> opened = new ConcurrentHashMap<String, String>();
    private final SharedPreferences p, q;

    /** What waits to be sent has a small file of its own, one line an entry: saving never rereads or rewrites the others, so it is quick and cannot lose them. */
    Store(Context c) {
        p = c.getApplicationContext().getSharedPreferences("koban", Context.MODE_PRIVATE);
        q = c.getApplicationContext().getSharedPreferences("koban-waiting", Context.MODE_PRIVATE);
        if (p.contains("pend")) moveOld();
    }

    // ---- account ----

    Supa.Tokens tokens() {
        try {
            String s = secret("tok");
            return s == null ? null : Supa.Tokens.of(new JSONObject(s));
        } catch (JSONException e) {
            return null;
        }
    }

    void tokens(Supa.Tokens t) {
        try {
            secret("tok", t == null ? null : t.json().toString());
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    boolean signedIn() { return p.contains("tok"); }
    boolean sample() { return !signedIn() && p.getBoolean("sample", false); }

    String verifier() { return p.getString("ver", null); }
    void verifier(String v) { p.edit().putString("ver", v).commit(); }

    String error() { return p.getString("err", null); }
    void error(String e) { p.edit().putString("err", e).apply(); }

    /** Drops the account and every number, but keeps which workspace each widget shows. */
    void clear() {
        synchronized (LOCK) {
            p.edit().remove("tok").remove("cfg").remove("rows").remove("pend").remove("at").remove("sample").remove("ver").remove("err").remove("lastout").remove("lastin").remove("unsent").commit();
            q.edit().clear().commit();
            opened.clear();
        }
    }

    void startSample(long now) {
        clear();
        synchronized (LOCK) {
            p.edit().putBoolean("sample", true).commit();
            secret("cfg", Money.sampleConfig().toString());
            secret("rows", Money.sampleRows(now).toString());
        }
    }

    // ---- numbers ----

    JSONObject config() {
        try {
            String s = secret("cfg");
            return s == null ? null : new JSONObject(s);
        } catch (JSONException e) {
            return null;
        }
    }

    JSONArray rows() { return array("rows"); }

    /** Entries saved here that Koban does not have yet, oldest first. */
    JSONArray pending() {
        List<String> ids = new ArrayList<String>(q.getAll().keySet());
        Collections.sort(ids); // an id starts with the time it was made
        JSONArray out = new JSONArray();
        for (String id : ids) {
            String s = opened.get(id);
            if (s == null) {
                s = open(q.getString(id, null));
                if (s == null) continue;
                String now = opened.putIfAbsent(id, s); // changed meanwhile, as by a note
                if (now != null) s = now;
            }
            try {
                out.put(new JSONObject(s));
            } catch (JSONException e) {
                // not one of ours
            }
        }
        return out;
    }

    int waits() { return q.getAll().size(); }

    private void keep(JSONObject e) {
        String id = e.optString("id"), s = e.toString();
        if (!q.edit().putString(id, seal(s)).commit()) throw new IllegalStateException("Could not save on this phone");
        opened.put(id, s);
    }

    /** Up to version 1.4 they were one list, inside the main file. */
    private void moveOld() {
        synchronized (LOCK) {
            String s = secret("pend");
            if (s == null) return; // unreadable just now, or already moved: leave it
            try {
                JSONArray a = new JSONArray(s);
                for (int i = 0; i < a.length(); i++) keep(a.getJSONObject(i));
                p.edit().remove("pend").commit();
            } catch (JSONException e) {
                // stays where it is
            }
        }
    }

    long syncedAt() { return p.getLong("at", 0); }

    /** Changes made in the Koban page that it has not sent yet. The page keeps and sends them; this is only the count. */
    int unsent() { return p.getInt("unsent", 0); }
    void unsent(int n) {
        synchronized (LOCK) { if (n > 0 && signedIn()) p.edit().putInt("unsent", n).commit(); else p.edit().remove("unsent").commit(); }
    }

    void synced(JSONObject cfg, JSONArray rows, long now) {
        synchronized (LOCK) {
            secret("cfg", cfg.toString());
            secret("rows", rows.toString());
            p.edit().putLong("at", now).remove("err").commit();
        }
    }

    /** Sample entries stay on the phone in "rows"; only a signed-in account ever queues something to send. */
    void addEntry(JSONObject e) {
        if (signedIn()) { keep(e); return; } // no lock: a sync at work must not hold up a save
        synchronized (LOCK) {
            JSONArray a = rows();
            a.put(e);
            secret("rows", a.toString());
        }
    }

    /** Changes an entry that nothing has sent yet, or takes it back when e is null. */
    void change(String id, JSONObject e) {
        if (signedIn()) {
            if (e != null) { keep(e); return; }
            if (!q.edit().remove(id).commit()) throw new IllegalStateException("Could not save on this phone");
            opened.remove(id);
            return;
        }
        synchronized (LOCK) {
            JSONArray was = rows(), now = new JSONArray();
            for (int i = 0; i < was.length(); i++) {
                JSONObject r = was.optJSONObject(i);
                if (!id.equals(r.optString("id"))) now.put(r); else if (e != null) now.put(e);
            }
            secret("rows", now.toString());
        }
    }

    void sent(JSONObject e) {
        synchronized (LOCK) {
            String id = e.optString("id");
            JSONArray rows = rows();
            boolean there = false; // it is when the app was stopped halfway through this the last time
            for (int i = 0; i < rows.length() && !there; i++) there = id.equals(rows.optJSONObject(i).optString("id"));
            if (!there) secret("rows", rows.put(e).toString());
            q.edit().remove(id).commit();
            opened.remove(id);
        }
    }

    private JSONArray array(String k) {
        try {
            String s = secret(k);
            return s == null ? new JSONArray() : new JSONArray(s);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    // ---- widgets ----

    String ws(int id) { return p.getString("ws" + id, "shared"); }
    void ws(int id, String ws) { p.edit().putString("ws" + id, ws).commit(); }

    boolean pinned(int id) { return p.getBoolean("eye" + id, false); }

    /** Hidden unless the eye is on or a tap in the last 10 seconds asked to see them. */
    boolean shown(int id, long now) {
        long left = p.getLong("peek" + id, 0) - now;
        return pinned(id) || (left > 0 && left <= PEEK_MS);
    }

    void toggleEye(int id, long now) {
        boolean on = shown(id, now);
        p.edit().putBoolean("eye" + id, !on).remove("peek" + id).commit();
    }

    void peek(int id, long until) { p.edit().putLong("peek" + id, until).commit(); }

    void forget(int id) { p.edit().remove("ws" + id).remove("eye" + id).remove("peek" + id).apply(); }

    // ---- encryption ----

    private void secret(String k, String v) {
        if (v == null) p.edit().remove(k).commit(); else p.edit().putString(k, seal(v)).commit();
    }

    private String secret(String k) { return open(p.getString(k, null)); }

    private static String seal(String v) {
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key());
            byte[] iv = c.getIV(), ct = c.doFinal(v.getBytes("UTF-8")), all = new byte[1 + iv.length + ct.length];
            all[0] = (byte) iv.length;
            System.arraycopy(iv, 0, all, 1, iv.length);
            System.arraycopy(ct, 0, all, 1 + iv.length, ct.length);
            return Base64.encodeToString(all, Base64.NO_WRAP);
        } catch (Exception e) {
            throw new IllegalStateException("Could not save on this phone", e);
        }
    }

    private static String open(String s) {
        if (s == null) return null;
        try {
            byte[] all = Base64.decode(s, Base64.NO_WRAP);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, all, 1, all[0]));
            return new String(c.doFinal(all, 1 + all[0], all.length - 1 - all[0]), "UTF-8");
        } catch (Exception e) {
            return null; // the phone's key is gone, as after a restore: the same as never saved
        }
    }

    private static synchronized Key key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        Key k = ks.getKey("koban", null);
        if (k != null) return k;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder("koban", KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return g.generateKey();
    }
}
