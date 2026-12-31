package com.hikari9.koban;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.text.format.DateFormat;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Date;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** The envelope widget. Its three entries in the widget picker only differ in their starting size; Buttons is the one without amounts. */
public class KobanWidget extends AppWidgetProvider {
    public static final class Small extends KobanWidget {}
    public static final class Large extends KobanWidget {}
    /** No amounts: just Expense and Income. */
    public static final class Buttons extends KobanWidget {}

    static final Class<?>[] KINDS = {KobanWidget.class, Small.class, Large.class, Buttons.class};

    private static final int[] SLOT = {R.id.s0, R.id.s1, R.id.s2, R.id.s3, R.id.s4, R.id.s5, R.id.s6, R.id.s7,
        R.id.s8, R.id.s9, R.id.s10, R.id.s11, R.id.s12, R.id.s13, R.id.s14, R.id.s15};
    private static final int[] TAP = {R.id.t0, R.id.t1, R.id.t2, R.id.t3, R.id.t4, R.id.t5, R.id.t6, R.id.t7,
        R.id.t8, R.id.t9, R.id.t10, R.id.t11, R.id.t12, R.id.t13, R.id.t14, R.id.t15};

    /** Peek and eye taps. Kept apart and private, so no other app can uncover the amounts. */
    public static final class Taps extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            final Context app = c.getApplicationContext();
            final int id = i.getIntExtra("id", 0);
            if (id == 0) return;
            Store s = new Store(app);
            long now = System.currentTimeMillis();
            if (Painter.EYE.equals(i.getAction())) {
                s.toggleEye(id, now);
            } else if (Painter.PEEK.equals(i.getAction()) && !s.pinned(id)) {
                if (s.shown(id, now)) {
                    s.peek(id, 0);
                } else {
                    s.peek(id, now + Store.PEEK_MS);
                    hideLater(app, id);
                }
            }
            update(app, id);
            if (!"hide".equals(i.getAction()) && now - s.syncedAt() > 60000) Sync.kick(app);
        }
    }

    /** The handler hides on time while the process lives; the alarm does if Android has stopped it. */
    private static void hideLater(final Context c, final int id) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent hide = PendingIntent.getBroadcast(c, 0,
            new Intent("hide", Uri.parse("koban://widget/" + id + "/hide"), c, Taps.class).putExtra("id", id), FLAGS);
        am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + Store.PEEK_MS + 200, hide);
        new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override public void run() { update(c, id); }
        }, Store.PEEK_MS + 100);
    }

    static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) update(c, id);
        Sync.kick(c);
        Updater.schedule(c);
    }

    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { update(c, id); }

    @Override public void onDeleted(Context c, int[] ids) {
        for (int id : ids) new Store(c).forget(id);
    }

    static int[] all(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] out = new int[0];
        for (Class<?> k : KINDS) {
            int[] a = m.getAppWidgetIds(new ComponentName(c, k));
            int[] n = java.util.Arrays.copyOf(out, out.length + a.length);
            System.arraycopy(a, 0, n, out.length, a.length);
            out = n;
        }
        return out;
    }

    static void updateAll(Context c) {
        for (int id : all(c)) update(c, id);
    }

    static void update(Context c, int id) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        android.appwidget.AppWidgetProviderInfo info = m.getAppWidgetInfo(id);
        boolean buttons = info != null && info.provider != null && Buttons.class.getName().equals(info.provider.getClassName());
        Painter.View v = buttons ? new Painter.View() : view(c, id);
        v.buttons = buttons;
        if (buttons) v.waiting = Sync.sending ? 0 : new Store(c).waits();
        Bundle o = m.getAppWidgetOptions(id);
        int wp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), hp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        int wl = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH), hl = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
        if (wp <= 0 || hp <= 0) {
            float d = c.getResources().getDisplayMetrics().density;
            wp = info == null ? 320 : Math.round(info.minWidth / d);
            hp = info == null ? 160 : Math.round(info.minHeight / d);
        }
        RemoteViews port = views(c, id, v, wp, hp, 1300000);
        boolean same = wl <= 0 || hl <= 0 || (wl == wp && hl == hp);
        m.updateAppWidget(id, same ? port : new RemoteViews(views(c, id, v, wl, hl, 700000), port));
    }

    static Painter.View view(Context c, int id) {
        Store s = new Store(c);
        long now = System.currentTimeMillis();
        Painter.View v = new Painter.View();
        v.sample = s.sample();
        if (!s.signedIn() && !v.sample) { v.message = "Sign in to see your week"; return v; }
        JSONObject cfg = s.config();
        if (cfg == null) { v.message = s.error() == null ? "Getting your week" : "Tap to finish setting up"; return v; }
        v.space(cfg, s.ws(id));
        JSONArray wait = s.pending();
        v.week = Money.week(cfg, s.rows(), wait, v.ws, now);
        v.show = s.shown(id, now);
        if (wait.length() > 0 && !Sync.sending) v.notice = Sync.ENDED.equals(s.error()) ? "Sign in to send " + wait.length() : wait.length() + " waiting to send";
        else if (!v.sample && now - s.syncedAt() > 3 * 3600000L) v.notice = "As of " + when(c, s.syncedAt(), now);
        return v;
    }

    static String when(Context c, long at, long now) {
        return Money.today(at) == Money.today(now) ? DateFormat.getTimeFormat(c).format(new Date(at))
            : DateFormat.format("MMM d", at).toString();
    }

    private static RemoteViews views(Context c, int id, Painter.View v, int w, int h, int maxPixels) {
        float density = c.getResources().getDisplayMetrics().density;
        float k = (float) Math.min(density, Math.sqrt(maxPixels / (double) (w * h)));
        Bitmap b = Bitmap.createBitmap(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        cv.scale(k, k);
        List<Painter.Hit> hits = Painter.draw(new AndroidPen(c, cv), v, w, h);
        RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.widget);
        r.setImageViewBitmap(R.id.art, b);
        for (int i = 0; i < SLOT.length; i++) {
            if (i >= hits.size()) { r.setViewVisibility(SLOT[i], View.GONE); continue; }
            Painter.Hit t = hits.get(i);
            r.setViewVisibility(SLOT[i], View.VISIBLE);
            r.setViewPadding(SLOT[i], px(t.l, density), px(t.t, density), px(w - t.r, density), px(h - t.b, density));
            r.setOnClickPendingIntent(TAP[i], intent(c, id, v, t));
            r.setContentDescription(TAP[i], label(v, t));
        }
        return r;
    }

    private static int px(float dp, float density) { return Math.max(0, Math.round(dp * density)); }

    private static PendingIntent intent(Context c, int id, Painter.View v, Painter.Hit t) {
        Uri u = Uri.parse("koban://widget/" + id + "/" + t.act + "/" + v.ws + "/" + Uri.encode(t.arg));
        if (t.act.equals(Painter.PEEK) || t.act.equals(Painter.EYE)) {
            return PendingIntent.getBroadcast(c, 0, new Intent(t.act, u, c, Taps.class).putExtra("id", id)
                .addFlags(Intent.FLAG_RECEIVER_FOREGROUND), FLAGS);
        }
        Class<?> to = t.act.equals(Painter.PICK) ? PickActivity.class : t.act.equals(Painter.OPEN) ? MainActivity.class
            : t.act.equals(Painter.SITE) ? OpenActivity.class
            : CalcActivity.class;
        Intent i = new Intent(t.act, u, c, to).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).putExtra("ws", v.ws).putExtra("env", t.arg)
            .putExtra("income", t.act.equals(Painter.INCOME) || t.act.equals(Painter.PLUS));
        return PendingIntent.getActivity(c, 0, i, FLAGS);
    }

    private static String label(Painter.View v, Painter.Hit t) {
        if (t.act.equals(Painter.EYE)) return v.show ? "Hide amounts" : "Show amounts";
        if (t.act.equals(Painter.PICK)) return "Koban, " + v.name + ". Change workspace";
        if (t.act.equals(Painter.INCOME) || t.act.equals(Painter.PLUS)) return "Add income";
        if (t.act.equals(Painter.MINUS)) return "Add an expense";
        if (t.act.equals(Painter.SITE)) return "Open Koban";
        if (t.act.equals(Painter.OPEN)) return v.message != null ? v.message : "Open Koban";
        if (t.act.equals(Painter.ADD)) {
            Money.Env e = v.week.find(t.arg);
            return e == null ? "Add an expense" : "Subtract from " + e.n;
        }
        return v.show ? Money.peso(v.week.left()) + (v.week.left() < 0 ? " over this week" : " left this week") : "Amounts hidden. Show for 10 seconds";
    }
}
