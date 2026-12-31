package com.hikari9.koban;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.security.MessageDigest;
import java.security.SecureRandom;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Small Supabase client: Google sign-in with PKCE, token refresh, and the three calls the widget makes. */
final class Supa {
    /** Public by design, the same two values the website serves. Row-level security guards the data. */
    static final String URL_ = "https://ufodulvjbylfvlfhopse.supabase.co";
    static final String KEY = "sb_publishable_gFmdMJoGkztGmWICHl-K_g_oaiUHwRW";
    static final String RETURN = "koban://auth";

    static final class Tokens {
        String access, refresh, email;
        long expires;

        boolean good() { return expires >= System.currentTimeMillis() + 60000; }

        JSONObject json() throws JSONException {
            return new JSONObject().put("a", access).put("r", refresh).put("e", email).put("x", expires);
        }

        static Tokens of(JSONObject o) {
            Tokens t = new Tokens();
            t.access = o.optString("a");
            t.refresh = o.optString("r");
            t.email = o.optString("e");
            t.expires = o.optLong("x");
            return t.refresh.length() == 0 ? null : t;
        }
    }

    interface Saver { void save(Tokens t); }

    static final class Http extends IOException {
        final int code;
        Http(int code, String m) { super(m); this.code = code; }
    }

    private final String base, key;
    private final Saver saver;
    private Tokens t;

    Supa(String base, String key, Tokens t, Saver saver) {
        this.base = base; this.key = key; this.t = t; this.saver = saver;
    }

    // ---- sign-in ----

    static String verifier() {
        byte[] b = new byte[48];
        new SecureRandom().nextBytes(b);
        return b64(b);
    }

    static String challenge(String verifier) {
        try {
            return b64(MessageDigest.getInstance("SHA-256").digest(verifier.getBytes("US-ASCII")));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    static String b64(byte[] b) {
        String abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < b.length; i += 3) {
            int n = (b[i] & 255) << 16 | (i + 1 < b.length ? (b[i + 1] & 255) << 8 : 0) | (i + 2 < b.length ? b[i + 2] & 255 : 0);
            s.append(abc.charAt(n >> 18)).append(abc.charAt(n >> 12 & 63));
            if (i + 1 < b.length) s.append(abc.charAt(n >> 6 & 63));
            if (i + 2 < b.length) s.append(abc.charAt(n & 63));
        }
        return s.toString();
    }

    static String signInUrl(String base, String verifier) {
        return base + "/auth/v1/authorize?provider=google&redirect_to=" + enc(RETURN)
            + "&code_challenge=" + challenge(verifier) + "&code_challenge_method=s256";
    }

    Tokens exchange(String code, String verifier) throws IOException, JSONException {
        take(call("POST", "/auth/v1/token?grant_type=pkce",
            new JSONObject().put("auth_code", code).put("code_verifier", verifier).toString(), false, null));
        return t;
    }

    private void take(String body) throws JSONException {
        JSONObject o = new JSONObject(body);
        Tokens n = new Tokens();
        n.access = o.getString("access_token");
        n.refresh = o.getString("refresh_token");
        n.expires = System.currentTimeMillis() + 1000 * o.optLong("expires_in", 3600);
        JSONObject u = o.optJSONObject("user");
        n.email = u != null ? u.optString("email") : t != null ? t.email : "";
        t = n;
        saver.save(n);
    }

    private void refresh() throws IOException, JSONException {
        take(call("POST", "/auth/v1/token?grant_type=refresh_token",
            new JSONObject().put("refresh_token", t.refresh).toString(), false, null));
    }

    /** A sign-in good for at least another minute. */
    Tokens fresh() throws IOException, JSONException {
        if (!t.good()) refresh();
        return t;
    }

    void signOut() throws IOException {
        call("POST", "/auth/v1/logout?scope=local", "", true, null);
    }

    // ---- data ----

    /** The plan, or null when this account cannot see one. */
    JSONObject config() throws IOException, JSONException {
        JSONArray a = new JSONArray(authed("GET", "/rest/v1/rm_config?id=eq.main&select=data", null, null));
        return a.length() == 0 ? null : a.getJSONObject(0).getJSONObject("data");
    }

    /** The server gives at most 1,000 at a time. */
    JSONArray rows(String from, String to) throws IOException, JSONException {
        JSONArray all = new JSONArray();
        for (int at = 0; at < 10000; at += 1000) {
            JSONArray a = new JSONArray(authed("GET", "/rest/v1/rm_entries?select=id,d,cat,amount,cur,note,created_at&d=gte." + from + "&d=lte." + to
                + "&order=d.desc,id&limit=1000&offset=" + at, null, null));
            for (int i = 0; i < a.length(); i++) all.put(a.get(i));
            if (a.length() < 1000) break;
        }
        return all;
    }

    /** Safe to repeat: the id is made on the phone, so a second try cannot add the entry twice. */
    void add(JSONObject entry) throws IOException, JSONException {
        authed("POST", "/rest/v1/rm_entries?on_conflict=id", entry.toString(), "resolution=ignore-duplicates,return=minimal");
    }

    /** The newest version of this app above the given one, or null. The access token has to be fresh: only Sync renews a sign-in. */
    JSONObject release(int above) throws IOException, JSONException {
        JSONArray a = new JSONArray(call("GET", "/rest/v1/rm_android?code=gt." + above + "&select=code,name,notes,size,sha256&order=code.desc&limit=1", null, true, null));
        return a.length() == 0 ? null : a.getJSONObject(0);
    }

    /** That version's APK, in base64. */
    String apk(int code) throws IOException, JSONException {
        JSONArray a = new JSONArray(call("GET", "/rest/v1/rm_android?code=eq." + code + "&select=apk", null, true, null));
        if (a.length() == 0) throw new IOException("gone");
        return a.getJSONObject(0).getString("apk");
    }

    private String authed(String m, String path, String body, String prefer) throws IOException, JSONException {
        if (!t.good()) refresh();
        try {
            return call(m, path, body, true, prefer);
        } catch (Http e) {
            if (e.code != 401) throw e;
            refresh();
            return call(m, path, body, true, prefer);
        }
    }

    private String call(String m, String path, String body, boolean auth, String prefer) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(base + path).openConnection();
        try {
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setUseCaches(false);
            c.setRequestMethod(m);
            c.setRequestProperty("apikey", key);
            c.setRequestProperty("Accept", "application/json");
            if (auth) c.setRequestProperty("Authorization", "Bearer " + t.access);
            if (prefer != null) c.setRequestProperty("Prefer", prefer);
            if (body != null) {
                byte[] b = body.getBytes("UTF-8");
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                c.setFixedLengthStreamingMode(b.length);
                OutputStream o = c.getOutputStream();
                o.write(b);
                o.close();
            }
            int code = c.getResponseCode();
            InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
            String s = "";
            if (in != null) {
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                for (int n; (n = in.read(buf)) > 0;) o.write(buf, 0, n);
                in.close();
                s = o.toString("UTF-8");
            }
            if (code >= 400) throw new Http(code, s);
            return s;
        } finally {
            c.disconnect();
        }
    }

    static String enc(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8");
        } catch (java.io.UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }
}
