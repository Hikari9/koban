package com.hikari9.koban;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import org.json.JSONException;
import org.json.JSONObject;

/** The full Koban as a screen of this app: the live website, signed in by the app, with no browser around it. */
public final class AppActivity extends Activity {
    static final String SITE = "https://koban-nu.vercel.app";
    private static final int LIGHT_BARS = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | 0x10; // 0x10: dark icons on the navigation bar, Android 8+

    private Ui u;
    private Store store;
    private FrameLayout root;
    private LinearLayout bar;
    private WebView web;
    View cover;
    private String email = "";
    private long away;
    private boolean front;
    private volatile boolean here; // the page on show is Koban's own; read off the main thread

    static void open(Activity a) {
        a.startActivity(new Intent(a, AppActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        a.overridePendingTransition(0, 0);
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        u = new Ui(this);
        store = new Store(this);
        if (!store.signedIn()) { setup(false); finish(); return; }
        getWindow().setNavigationBarColor(Ui.CREAM);
        root = new FrameLayout(this);
        root.setBackgroundColor(Ui.CREAM);
        root.setSystemUiVisibility(LIGHT_BARS);
        try {
            web = page();
        } catch (RuntimeException e) { // no working WebView on this phone
            browser();
            finish();
            return;
        }
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        LinearLayout all = u.column();
        bar = u.row();
        all.addView(bar, new LinearLayout.LayoutParams(-1, -2));
        all.addView(root, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(all);
        bar();
        load();
    }

    private WebView page() {
        WebView v = new WebView(this);
        v.setBackgroundColor(Ui.CREAM);
        v.setVerticalScrollBarEnabled(false);
        v.setHorizontalScrollBarEnabled(false);
        WebSettings s = v.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        v.setWebChromeClient(new WebChromeClient());
        v.setWebViewClient(new Client());
        v.addJavascriptInterface(new Bridge(), "KobanApp");
        return v;
    }

    /** One line above Koban, only when an update needs a tap. */
    private void bar() {
        bar.removeAllViews();
        String s = Updater.bar(this);
        bar.setVisibility(s == null ? View.GONE : View.VISIBLE);
        if (s == null) return;
        bar.setBackgroundColor(Painter.BUTTER);
        bar.setPadding(u.px(16), u.px(8), u.px(8), u.px(8));
        bar.addView(u.text(Updater.allowed(this) && Updater.state != null ? Updater.state : s, Pen.BOLD, 14, Painter.INK), new LinearLayout.LayoutParams(0, -2, 1));
        bar.addView(u.chip(Updater.button(this), Painter.WHITE, Painter.INK, new View.OnClickListener() {
            @Override public void onClick(View v) { Updater.tap(AppActivity.this); }
        }));
        android.widget.TextView no = u.text("\u00d7", Pen.BOLD, 22, Painter.INK);
        no.setGravity(Gravity.CENTER);
        no.setContentDescription("Not now");
        no.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { Updater.close(AppActivity.this); bar(); }
        });
        Ui.role(no);
        bar.addView(no, new LinearLayout.LayoutParams(u.px(44), u.px(44)));
    }

    private void load() {
        Supa.Tokens t = store.tokens();
        email = t == null ? "" : t.email;
        cover(null);
        here = true;
        web.loadUrl(SITE + "/");
    }

    // ---- what the page can ask for ----

    /** Only Koban's own page gets an answer. Calls are checked on the main thread; the two that cannot wait for it go by here. */
    public final class Bridge {
        @JavascriptInterface public void token() {
            ours(new Runnable() { @Override public void run() { giveToken(); } });
        }
        @JavascriptInterface public void failed() {
            ours(new Runnable() { @Override public void run() { failed_(); } });
        }
        @JavascriptInterface public void settings() {
            ours(new Runnable() { @Override public void run() { setup(false); } });
        }
        @JavascriptInterface public void signOut() {
            ours(new Runnable() { @Override public void run() { setup(true); finish(); } });
        }
        /** The widgets' entries still waiting to be sent, as a JSON list. They are the app's to send: the page only shows them. */
        @JavascriptInterface public String waiting() { return here && store.signedIn() ? store.pending().toString() : "[]"; }
        /** How many changes made in the page still wait to be sent, so that signing out can ask first. */
        @JavascriptInterface public void unsent(int n) { if (here) store.unsent(n); }
    }

    private void ours(final Runnable r) {
        runOnUiThread(new Runnable() {
            @Override public void run() { if (web != null && !isDestroyed() && ours(web.getUrl())) r.run(); }
        });
    }

    static boolean ours(String url) { return url != null && (url.equals(SITE) || url.startsWith(SITE + "/")); }

    private void giveToken() {
        final Context app = getApplicationContext();
        new Thread(new Runnable() {
            @Override public void run() {
                String js = null;
                boolean ended = false;
                try {
                    Supa.Tokens t = Sync.token(app);
                    js = "__koban.token(" + new JSONObject().put("t", t.access).put("x", t.expires).put("e", t.email) + ")";
                } catch (Supa.Http e) {
                    ended = e.code == 400 || e.code == 401 || e.code == 403;
                } catch (IOException e) {
                    // offline: the page may have its own copy to show, or else the retry screen
                } catch (JSONException e) {
                    // not an answer from Supabase, as behind a hotel sign-in page: the same
                }
                final String say = js;
                final boolean over = ended;
                ours(new Runnable() {
                    @Override public void run() {
                        if (say != null) web.evaluateJavascript(say, null);
                        else if (over) { store.error(Sync.ENDED); setup(false); finish(); }
                        else offline(true);
                    }
                });
            }
        }).start();
    }

    /** No connection. The page stays if it is showing the copy kept on the phone, which can take it a moment to open. */
    private void offline(final boolean again) {
        web.evaluateJavascript("!!(window.__koban&&__koban.offline())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String shows) {
                if ("true".equals(shows) || web == null) return;
                if (!again) { failed_(); return; }
                web.postDelayed(new Runnable() {
                    @Override public void run() { ours(new Runnable() { @Override public void run() { offline(false); } }); }
                }, 1000);
            }
        });
    }

    /** Sign-in, widgets and the rest of the app's own settings. */
    private void setup(boolean signOut) {
        startActivity(new Intent(this, MainActivity.class).putExtra("setup", true).putExtra("out", signOut).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    // ---- loading and errors ----

    /** Covers the page: the logo alone while it loads, or what went wrong. */
    private void cover(String wrong) {
        if (cover != null) root.removeView(cover);
        FrameLayout f = new FrameLayout(this);
        f.setBackgroundColor(Ui.CREAM);
        f.setClickable(true);
        LinearLayout l = u.column();
        l.setGravity(Gravity.CENTER_HORIZONTAL);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.logo);
        l.addView(logo, new LinearLayout.LayoutParams(u.px(72), u.px(72)));
        if (wrong != null) {
            android.widget.TextView t = u.text("Koban did not load", Pen.DISPLAY, 24, Painter.INK), m = u.text(wrong, Pen.BODY, 15, Painter.MUTE);
            t.setGravity(Gravity.CENTER);
            m.setGravity(Gravity.CENTER);
            u.add(l, t, 18);
            u.add(l, m, 8);
            u.add(l, u.button("Try again", Painter.BLUE, Painter.WHITE, new View.OnClickListener() {
                @Override public void onClick(View v) { load(); }
            }), 22);
            u.add(l, u.button("Widgets and sign-in", Painter.WHITE, Painter.INK, new View.OnClickListener() {
                @Override public void onClick(View v) { setup(false); }
            }), 10);
        }
        FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(wrong == null ? -2 : -1, -2, Gravity.CENTER);
        p.leftMargin = p.rightMargin = wrong == null ? 0 : u.px(28);
        f.addView(l, p);
        cover = f;
        root.addView(f, new FrameLayout.LayoutParams(-1, -1));
    }

    private void failed_() {
        cover("Check your connection, then try again. You can still add entries from the widget; they send later.");
    }

    private final class Client extends WebViewClient {
        private boolean bad;

        @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap i) { bad = false; here = ours(url); }

        @Override public void onPageCommitVisible(WebView v, String url) {
            if (!bad && cover != null) { root.removeView(cover); cover = null; }
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            if (!r.getUrl().toString().equals(SITE + "/config.js")) return null;
            try {
                return new WebResourceResponse("application/javascript", "utf-8", new ByteArrayInputStream(script(getAssets().open("page.js")).getBytes("UTF-8")));
            } catch (IOException e) {
                return null;
            }
        }

        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { wrong(r); }
        @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) { wrong(r); }
        private void wrong(WebResourceRequest r) { if (r.isForMainFrame()) { bad = true; failed_(); } }

        /** Links to other sites go to the browser. */
        @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
            if (ours(url)) return false;
            if (url.startsWith("https://") || url.startsWith("http://") || url.startsWith("mailto:")) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (ActivityNotFoundException e) {
                    // nothing on this phone opens it
                }
            }
            return true;
        }

        /** Android 8+: Android ended the page to free memory. Without this the whole app would end with it. */
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            if (v == web) {
                root.removeView(v);
                web = null;
                if (front) recreate(); else finish();
            }
            v.destroy();
            return true;
        }
    }

    static String script(InputStream in) throws IOException {
        java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
        byte[] b = new byte[8192];
        for (int n; (n = in.read(b)) > 0;) o.write(b, 0, n);
        in.close();
        return o.toString("UTF-8").replace("%URL%", Supa.URL_).replace("%KEY%", Supa.KEY);
    }

    // ---- coming and going ----

    @Override protected void onResume() {
        super.onResume();
        front = true;
        if (web == null) return;
        if (!store.signedIn()) { finish(); return; }
        web.onResume();
        bar(); // Android's own switch may have changed meanwhile
        final long ms = away == 0 ? 0 : System.currentTimeMillis() - away;
        away = 0;
        Supa.Tokens t = store.tokens();
        if (t != null && !t.email.equals(email)) { load(); return; } // someone else signed in meanwhile
        final Context app = getApplicationContext();
        if (store.waits() > 0) {
            new Thread(new Runnable() {
                @Override public void run() {
                    Sync.now(app);
                    ours(new Runnable() { @Override public void run() { caught(ms); } });
                }
            }).start();
        } else if (ms > 0) caught(ms);
    }

    private void caught(long ms) {
        if (cover == null) web.evaluateJavascript("window.__koban&&__koban.resume(" + ms + ")", null);
    }

    @Override protected void onPause() {
        super.onPause();
        front = false;
        away = System.currentTimeMillis();
        if (web != null) web.onPause();
    }

    @Override protected void onStart() {
        super.onStart();
        Updater.changed = new Runnable() {
            @Override public void run() {
                runOnUiThread(new Runnable() { @Override public void run() { if (web != null) bar(); } });
            }
        };
        Updater.shown(this);
    }

    /** What was added or changed here should show on the widgets too. */
    @Override protected void onStop() {
        super.onStop();
        Updater.changed = null;
        Updater.gone(this);
        if (web != null) Sync.kick(this);
    }

    @Override protected void onDestroy() {
        super.onDestroy();
        if (web == null) return;
        root.removeView(web);
        web.destroy();
        web = null;
    }

    /** Closes a sheet, then goes to This week, then leaves, keeping the page ready for next time. */
    @Override public void onBackPressed() {
        if (cover != null || web == null) { moveTaskToBack(true); return; }
        web.evaluateJavascript("!!(window.__koban&&__koban.back())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String did) { if (!"true".equals(did)) moveTaskToBack(true); }
        });
    }

    private void browser() {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(SITE)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (ActivityNotFoundException e) {
            android.widget.Toast.makeText(this, "This phone has no browser.", android.widget.Toast.LENGTH_LONG).show();
        }
    }
}
