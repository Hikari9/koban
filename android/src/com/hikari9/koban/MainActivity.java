package com.hikari9.koban;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/** Sign-in and widget setup. Once that is done, the app's icon goes straight on to Koban itself. */
public final class MainActivity extends Activity {
    private Ui u;
    private Store store;
    private String busy, said;
    private boolean left;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        u = new Ui(this);
        store = new Store(this);
        Intent i = getIntent();
        if (b == null && Intent.ACTION_MAIN.equals(i.getAction()) && store.signedIn() && !stuck()) { open(); return; }
        if (b == null) { back(i); out(i); }
        draw();
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        back(i);
        out(i);
        draw();
    }

    /** Something only this screen can put right. */
    private boolean stuck() { return Sync.ENDED.equals(store.error()) || Sync.REFUSED.equals(store.error()); }

    private void open() {
        AppActivity.open(this);
        finish();
    }

    /** Sign out was tapped inside Koban. Unsent entries are asked about here first. */
    private void out(Intent i) {
        if (!i.getBooleanExtra("out", false) || !store.signedIn()) return;
        i.removeExtra("out");
        if (store.unsent() > 0) said = "Some changes in Koban were not sent yet. Open Koban with a connection to send them; Sign out drops them.";
        else if (store.waits() > 0) said = "Some entries were not sent yet. Update now sends them; Sign out drops them.";
        else signOut();
    }

    @Override protected void onResume() {
        super.onResume();
        if (left && busy == null && store.verifier() != null) {
            said = "Not signed in yet. If a page said Almost done, tap Back to the Koban app there, or try again.";
        }
        left = false;
        draw();
    }

    @Override protected void onStart() {
        super.onStart();
        Updater.changed = new Runnable() {
            @Override public void run() {
                runOnUiThread(new Runnable() { @Override public void run() { if (busy == null && !isDestroyed()) draw(); } });
            }
        };
        Updater.shown(this);
    }

    @Override protected void onStop() {
        super.onStop();
        Updater.changed = null;
        Updater.gone(this);
        left = true;
    }

    // ---- sign-in ----

    private void signIn() {
        String v = Supa.verifier();
        store.verifier(v);
        said = null;
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(Supa.signInUrl(Supa.URL_, v)));
        Bundle x = new Bundle();
        x.putBinder("android.support.customtabs.extra.SESSION", null); // opens as a tab over this app where the browser can
        i.putExtras(x);
        try {
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            said = "This phone has no browser to sign in with.";
            draw();
        }
    }

    /** Google and Supabase return here as koban://auth?code=... */
    private void back(Intent i) {
        Uri d = i == null ? null : i.getData();
        if (d == null || !"koban".equals(d.getScheme()) || !"auth".equals(d.getHost())) return;
        final String v = store.verifier(), code = d.getQueryParameter("code");
        if (v == null) return; // not a sign-in this app started
        store.verifier(null);
        if (code == null) {
            String e = d.getQueryParameter("error_description");
            said = e != null && e.toLowerCase(java.util.Locale.US).contains("database error") ? "That account cannot use Koban." : "Google did not finish the sign-in. Try again.";
            return;
        }
        busy = "Signing you in\u2026";
        final Context app = getApplicationContext();
        work(new Runnable() {
            @Override public void run() {
                try {
                    final Supa.Tokens[] got = new Supa.Tokens[1];
                    new Supa(Supa.URL_, Supa.KEY, null, new Supa.Saver() {
                        @Override public void save(Supa.Tokens t) { got[0] = t; }
                    }).exchange(code, v);
                    Supa.Tokens old = store.tokens();
                    if (old == null || !old.email.equals(got[0].email)) { store.clear(); forgetPage(); }
                    store.tokens(got[0]);
                    store.error(null);
                    Sync.now(app);
                } catch (Exception e) {
                    said = "The sign-in did not finish. Check your connection and try again.";
                }
            }
        });
    }

    private void work(final Runnable r) {
        new Thread(new Runnable() {
            @Override public void run() {
                r.run();
                runOnUiThread(new Runnable() {
                    @Override public void run() { busy = null; if (!isDestroyed()) draw(); }
                });
            }
        }).start();
    }

    // ---- screen ----

    private void draw() {
        final boolean in = store.signedIn(), sample = store.sample(), again = in && Sync.ENDED.equals(store.error());
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(Ui.CREAM);
        sv.setFillViewport(true);
        LinearLayout l = u.column();
        l.setPadding(u.px(22), u.px(36), u.px(22), u.px(36));
        sv.addView(l);

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.logo);
        l.addView(logo, new LinearLayout.LayoutParams(u.px(64), u.px(64)));
        u.add(l, u.text("Koban", Pen.DISPLAY, 40, Painter.INK), 14);

        String line = busy != null ? busy : said != null ? said
            : again ? Sync.ENDED
            : in ? signedLine()
            : sample ? "You're looking at made-up numbers. Sign in to see yours."
            : "Sign in with your Koban Google account, then put the widget on your home screen.";
        TextView t = u.text(line, Pen.BODY, 16, said != null || again ? Painter.RED : Painter.MUTE);
        u.add(l, t, 8);
        if (busy != null) { setContentView(sv); return; }

        if (!in || again) {
            u.add(l, u.button("Continue with Google", Painter.INK, Painter.WHITE, new View.OnClickListener() {
                @Override public void onClick(View v) { signIn(); }
            }), 22);
        }
        if (in && !again) {
            u.add(l, u.button("Open Koban", Painter.MANGO, Painter.INK, new View.OnClickListener() {
                @Override public void onClick(View v) { open(); }
            }), 22);
        }
        if (in || sample) {
            preview(l);
            u.add(l, u.button("Add widget to home screen", Painter.BLUE, Painter.WHITE, new View.OnClickListener() {
                @Override public void onClick(View v) { pin(KobanWidget.class); }
            }), 16);
            u.add(l, u.button("Add buttons-only widget", Painter.WHITE, Painter.INK, new View.OnClickListener() {
                @Override public void onClick(View v) { pin(KobanWidget.Buttons.class); }
            }), 10);
            u.add(l, u.text("Tap the widget to see amounts for 10 seconds, or the eye to keep them on." + switches(), Pen.BODY, 14, Painter.MUTE), 12);
        } else {
            u.add(l, u.button("Try it with sample numbers", Painter.WHITE, Painter.INK, new View.OnClickListener() {
                @Override public void onClick(View v) {
                    said = null;
                    store.startSample(System.currentTimeMillis());
                    KobanWidget.updateAll(MainActivity.this);
                    draw();
                }
            }), 12);
        }
        if (in) {
            LinearLayout row = u.row();
            u.share(row, u.chip("Update now", Painter.WHITE, Painter.INK, new View.OnClickListener() {
                @Override public void onClick(View v) {
                    busy = "Updating\u2026";
                    said = null;
                    draw();
                    work(new Runnable() {
                        @Override public void run() { Sync.now(getApplicationContext()); }
                    });
                }
            }), 0);
            u.share(row, u.chip("Sign out", Painter.WHITE, Painter.INK, new View.OnClickListener() {
                private boolean sure;
                @Override public void onClick(View v) {
                    int wait = store.waits() + store.unsent();
                    if (wait > 0 && !sure) {
                        sure = true;
                        ((TextView) v).setText("Drop " + wait + " unsent?");
                        return;
                    }
                    signOut();
                }
            }), 8);
            u.add(l, row, 14);
            versions(l);
        }
        setContentView(sv);
    }

    /** Nothing to switch when the plan has one workspace. */
    private String switches() {
        java.util.List<People.Space> all = People.spaces(store.config());
        return all.size() < 2 ? "" : " Tap its name to switch between " + People.list(all) + ".";
    }

    private void versions(LinearLayout l) {
        String s = Updater.state != null ? Updater.state : Updater.ask(this);
        u.add(l, u.text("Koban " + Updater.self(this).versionName + (s != null ? ". " + s : ". It updates itself."), Pen.BODY, 14, Painter.MUTE), 22);
        LinearLayout row = u.row();
        row.addView(u.chip(Updater.button(this).replace("Check", "Look for a new version").replace("Allow", "Allow updates"), Painter.WHITE, Painter.INK, new View.OnClickListener() {
            @Override public void onClick(View v) { Updater.tap(MainActivity.this); }
        }));
        u.add(l, row, 10);
    }

    private String signedLine() {
        Supa.Tokens t = store.tokens();
        String who = "Signed in" + (t == null || t.email == null || t.email.length() == 0 ? "" : " as " + t.email) + ". ";
        if (store.error() != null) return who + store.error();
        return who + (store.syncedAt() == 0 ? "Getting your week\u2026" : "Updated " + KobanWidget.when(this, store.syncedAt(), System.currentTimeMillis()) + ".");
    }

    private void preview(LinearLayout l) {
        if (store.config() == null) return;
        Painter.View v = KobanWidget.view(this, 0);
        v.show = true;
        int w = Math.min(420, Math.round(getResources().getDisplayMetrics().widthPixels / u.d) - 44), h = 168;
        Bitmap b = Bitmap.createBitmap(u.px(w), u.px(h), Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        c.scale(u.d, u.d);
        Painter.draw(new AndroidPen(this, c), v, w, h);
        ImageView i = new ImageView(this);
        i.setImageBitmap(b);
        i.setContentDescription(v.week == null ? v.message : Money.peso(v.week.left()) + (v.week.left() < 0 ? " over" : " left") + (v.many ? " in " + v.name : "") + " this week");
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(u.px(w), u.px(h));
        p.topMargin = u.px(20);
        l.addView(i, p);
    }

    /** AppWidgetManager.requestPinAppWidget is Android 8+, newer than the SDK this is compiled with. */
    private void pin(Class<?> kind) {
        boolean ok = false;
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                AppWidgetManager m = AppWidgetManager.getInstance(this);
                ok = Boolean.TRUE.equals(AppWidgetManager.class
                    .getMethod("requestPinAppWidget", ComponentName.class, Bundle.class, android.app.PendingIntent.class)
                    .invoke(m, new ComponentName(this, kind), null, null));
            } catch (Exception e) {
                ok = false;
            }
        }
        if (!ok) Toast.makeText(this, "Hold an empty spot on your home screen, tap Widgets, then find Koban.", Toast.LENGTH_LONG).show();
    }

    /** Drops what the Koban page kept on this phone. */
    private void forgetPage() {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    android.webkit.WebStorage.getInstance().deleteAllData();
                } catch (RuntimeException e) {
                    // no WebView on this phone, so nothing of the page is kept either
                }
            }
        });
    }

    private void signOut() {
        busy = "Signing out\u2026";
        draw();
        work(new Runnable() {
            @Override public void run() {
                try {
                    if (store.tokens() != null) Sync.client(store).signOut();
                } catch (Exception e) {
                    // offline: this phone still forgets the account below
                }
                store.clear();
                forgetPage();
                KobanWidget.updateAll(getApplicationContext());
            }
        });
    }
}
