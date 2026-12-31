package com.hikari9.koban;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

/** Draws the Koban envelope widget in dp, in the Option 3 look, and says which areas can be tapped. */
final class Painter {
    static final int INK = 0xff15121f, BLUE = 0xff2b4bff, MANGO = 0xffffc433, TOM = 0xffff5a3c, MINT = 0xff19c58b,
        PINK = 0xffffc9dd, SKY = 0xffc9e4ff, LIME = 0xffd5f6e8, BUTTER = 0xffffe9a8, MUTE = 0xff5d5866, RED = 0xffc8321a,
        WHITE = 0xffffffff;
    static final String DOTS = "\u20b1\u2022\u2022\u2022";
    static final int MAX_HITS = 16;

    static final String PEEK = "peek", EYE = "eye", PICK = "pick", ADD = "add", INCOME = "income", OPEN = "open", SITE = "site", MINUS = "minus", PLUS = "plus";

    static final class Hit {
        final String act, arg;
        final float l, t, r, b;
        Hit(String act, String arg, float l, float t, float r, float b) {
            this.act = act; this.arg = arg; this.l = l; this.t = t; this.r = r; this.b = b;
        }
    }

    static final class View {
        String ws = People.SHARED, name = "Shared";
        /** Whose workspace it is, by place among the people; it decides the colour. -1 for Shared. */
        int place = -1;
        /** There is more than one workspace, so the name is shown and can be tapped. */
        boolean many;

        /** Shows a workspace of a plan; the first one when the plan has none with that key, as after the sample. */
        View space(JSONObject cfg, String key) {
            List<People.Space> all = People.spaces(cfg);
            People.Space s = People.find(all, key);
            if (s == null) s = all.get(0);
            ws = s.k;
            name = s.n;
            place = People.place(cfg, s.k);
            many = all.size() > 1;
            return this;
        }

        Money.Week week;
        boolean show, sample;
        /** The buttons-only widget: never draws a number, so it needs no plan or sign-in to look right. */
        boolean buttons;
        /** Entries not sent yet, shown on the buttons-only widget. */
        int waiting;
        /** Shown instead of numbers when there are none yet, like "Sign in to see your week". */
        String message;
        /** Replaces the per-day line when the numbers are old or an entry still waits to be sent. */
        String notice;
    }

    private final Pen p;
    private final View v;
    private final float w, h;
    private final List<Hit> hits = new ArrayList<Hit>();

    private final Type t;

    private Painter(Pen p, View v, float w, float h) {
        this.p = p; this.v = v; this.w = w; this.h = h;
        t = new Type(p);
    }

    static List<Hit> draw(Pen p, View v, float w, float h) {
        Painter a = new Painter(p, v, w, h);
        a.paint();
        return a.hits;
    }

    static boolean isSmall(float w) { return w < 220; }
    static boolean isLarge(float w, float h) { return !isSmall(w) && h >= 250; }

    private void paint() {
        int bg = v.place == 1 ? PINK : v.place == 2 ? BUTTER : v.place == 3 ? LIME : WHITE;
        p.box(0, 0, w, h, Math.min(24, h / 2.6f), bg, INK, 2);
        if (v.buttons) { buttons(); return; }
        if (v.message != null || v.week == null) { message(); return; }
        hits.add(new Hit(PEEK, "", 0, 0, w, h));
        if (isSmall(w)) small(); else if (isLarge(w, h)) large(); else medium();
    }

    private String amt(double x) { return v.show ? Money.peso(x) : DOTS; }

    /** The big number. A minus only when over, so a hidden widget still says which way it went. */
    private String big() { return (v.week.left() < 0 ? "\u2212" : "") + amt(v.week.left()); }

    private void message() {
        hits.add(new Hit(OPEN, "", 0, 0, w, h));
        float s = Math.min(44, h * .34f), y = h / 2 - s / 2 - 12;
        logo(w / 2 - s / 2, y, s);
        String m = v.message == null ? "Open Koban" : v.message;
        float size = fit(m, Pen.BOLD, 14, w - 28, 10);
        text(m, w / 2 - width(m, Pen.BOLD, size) / 2, y + s + 22, Pen.BOLD, size, INK);
    }

    /** Expense and Income, each opening the calculator. Anywhere else opens Koban. */
    private void buttons() {
        hits.add(new Hit(SITE, "", 0, 0, w, h));
        float x = 12, iw = w - 2 * x, bh, y;
        if (isSmall(w) && h >= 128) { // stacked
            y = name(x + 2, 11, 20);
            bh = Math.min(56, (h - y - 8 - 12 - 8) / 2);
            float top = y + 8 + Math.max(0, (h - y - 8 - 12 - 8 - 2 * bh) / 2);
            action(x, top, iw + 2, bh, false, true);
            action(x, top + bh + 8, iw + 2, bh, true, true);
            hits.add(new Hit(MINUS, "", 0, top - 4, w, top + bh + 4));
            hits.add(new Hit(PLUS, "", 0, top + bh + 4, w, h));
            return;
        }
        float bx = x;
        if (h >= 92) {
            y = name(x + 2, 10, 20) + 8;
        } else { // one row high: the logo sits beside the buttons
            float s = Math.min(34, h - 22);
            logo(x, (h - s) / 2, s);
            if (v.waiting > 0) badge(x + s - 2, (h - s) / 2 + 2);
            bx = x + s + 10;
            y = Math.max(8, (h - 52) / 2);
        }
        bh = Math.min(96, h - y - (h >= 92 ? 12 : y - 1));
        if (h >= 92) y += (h - 12 - y - bh) / 2;
        float bw = (w - x - bx - 8) / 2;
        boolean words = bw >= 88;
        action(bx, y, bw + 1, bh, false, words);
        action(bx + bw + 8, y, bw + 1, bh, true, words);
        hits.add(new Hit(MINUS, "", bx - 4, y - 5, bx + bw + 4, h));
        hits.add(new Hit(PLUS, "", bx + bw + 4, y - 5, w, h));
    }

    private float name(float x, float y, float s) {
        logo(x, y, s);
        text("Koban", x + s + 7, y + s * .5f + 5.5f, Pen.DISPLAY, 16, INK);
        if (v.waiting > 0 && isSmall(w)) badge(x + 1, y + 2);
        else if (v.waiting > 0) {
            String n = v.waiting + " to send";
            text(n, w - 16 - width(n, Pen.BOLD, 11.5f), y + s * .5f + 4.5f, Pen.BOLD, 11.5f, RED);
        }
        return y + s;
    }

    /** Logo, name, days left and the eye. Returns the y below it. */
    private float header(float x, float y, boolean days) {
        float eye = 26;
        eye(w - x - eye / 2, y + eye / 2);
        hits.add(new Hit(EYE, "", w - x - eye - 8, 0, w, y + eye + 6));
        float lx = x;
        if (w >= 130) {
            logo(lx, y + 4, 18);
            lx += 24;
        }
        String name = !v.many ? "Koban" : isSmall(w) ? v.name : "Koban \u00b7 " + v.name;
        float right = w - x - eye - 8;
        if (v.sample) {
            float tw = width("SAMPLE", Pen.BOLD, 9) + 12;
            p.box(right - tw, y + 5, tw, 16, 8, MANGO, INK, 1.5f);
            text("SAMPLE", right - tw + 6, y + 16.3f, Pen.BOLD, 9, INK);
            right -= tw + 6;
        } else if (days) {
            String d = v.week.daysLeft == 1 ? "Last day" : v.week.daysLeft + " days left";
            float tw = width(d, Pen.BODY, 12);
            text(d, right - tw, y + 17.3f, Pen.BODY, 12, MUTE);
            right -= tw + 8;
        }
        text(clip(name, Pen.BOLD, 12.5f, right - lx), lx, y + 17.5f, Pen.BOLD, 12.5f, MUTE);
        if (v.many) hits.add(new Hit(PICK, "", 0, 0, Math.max(lx + 40, right), y + eye + 4));
        return y + eye;
    }

    private void small() {
        float x = 14, y = header(x, 11, false), iw = w - 2 * x;
        Money.Week k = v.week;
        float free = h - y - 12, btn = 34;
        boolean button = free >= 60 + btn + 8 && !k.envs.isEmpty();
        if (button) {
            float t = h - 12 - btn;
            action(x, t, iw + 2, btn, false, true);
            hits.add(new Hit(ADD, "", 0, t - 4, w, h));
            free -= btn + 8;
        }
        float size = fit(big(), Pen.DISPLAY, Math.min(38, Math.max(22, free * .36f)), iw, 16);
        float by = y + Math.max(4, (free - size * .82f - 47) / 2) + size * .82f;
        text(big(), x, by, Pen.DISPLAY, size, k.left() < 0 ? RED : INK);
        text(k.left() < 0 ? "over this week" : "left this week", x, by + 15, Pen.BODY, 11.5f, MUTE);
        float ry = by + 23;
        if (ry + 9 <= y + free + 4) bar(x, ry, iw, 9, k.used(), k.left() < 0);
        if (ry + 26 <= y + free + 4) {
            Money.Env bad = null;
            for (Money.Env e : k.envs) if (e.over() && (bad == null || -e.left() > -bad.left())) bad = e;
            String s;
            int c = MUTE;
            if (v.notice != null) s = v.notice;
            else if (bad != null) { s = bad.n + " " + amt(bad.left()) + " over"; c = RED; }
            else if (k.spent == 0) s = "Nothing spent yet";
            else s = k.daysLeft == 1 ? "Last day" : k.daysLeft + " days left";
            text(clip(s, Pen.BOLD, 11.5f, iw), x, ry + 24, Pen.BOLD, 11.5f, c);
        }
    }

    private void medium() {
        float x = 14, top = 11, y = header(x, top, true) + 6;
        Money.Week k = v.week;
        float gap = 10, col = (w - 2 * x - gap) / 2, bottom = h - 13;
        float free = bottom - y;
        // left: the number
        float size = fit(big(), Pen.DISPLAY, Math.min(40, Math.max(24, free * .36f)), col, 18);
        boolean extra = v.show && free > 104 && k.extra().length() > 0 && width(k.extra(), Pen.BODY, 11.5f) <= col;
        float block = size * .8f + 17 + 16 + (free > 86 ? 18 : 0) + (extra ? 15 : 0);
        float by = y + Math.max(0, (free - block) / 2) + size * .8f;
        text(big(), x, by, Pen.DISPLAY, size, k.left() < 0 ? RED : INK);
        String sub = k.left() < 0 ? "over for the week" : "safe to spend this week";
        if (width(sub, Pen.BODY, 12) > col) sub = k.left() < 0 ? "over this week" : "left this week";
        text(clip(sub, Pen.BODY, 12, col), x, by + 16, Pen.BODY, 12, MUTE);
        bar(x, by + 24, col, 10, k.used(), k.left() < 0);
        if (free > 86) {
            String s = v.notice != null ? v.notice : k.left() > 0 ? amt(k.left() / k.daysLeft) + " a day" : "Hold off until Monday";
            text(clip(s, Pen.BOLD, 12, col), x, by + 50, Pen.BOLD, 12, INK);
            if (extra) text(k.extra(), x, by + 65, Pen.BODY, 11.5f, MUTE);
        }
        // right: envelope buttons
        int[] tint = {LIME, BUTTER, SKY};
        int n = Math.min(Math.min(3, k.envs.size()), Math.max(1, (int) ((free + 6) / 34)));
        if (n == 0) return;
        float bh = Math.min(44, (free - 6 * (n - 1)) / n), bx = x + col + gap, yy = y + (free - (bh * n + 6 * (n - 1))) / 2;
        for (int i = 0; i < n; i++) {
            Money.Env e = k.envs.get(i);
            button(bx, yy, col, bh, e, tint[i]);
            hits.add(new Hit(ADD, e.k, bx, yy - 3, w, yy + bh + 3));
            yy += bh + 6;
        }
    }

    private void large() {
        float x = 16, y = header(x, 12, true) + 4, iw = w - 2 * x;
        Money.Week k = v.week;
        float size = fit(big(), Pen.DISPLAY, 36, iw * .55f, 20);
        float by = y + size * .85f;
        text(big(), x, by, Pen.DISPLAY, size, k.left() < 0 ? RED : INK);
        float ax = x + width(big(), Pen.DISPLAY, size) + 10, aw = w - x - ax;
        text(clip(k.left() < 0 ? "over for the week" : "safe to spend", Pen.BODY, 12, aw), ax, by - 14, Pen.BODY, 12, MUTE);
        String s = v.notice != null ? v.notice : k.left() > 0 ? amt(k.left() / k.daysLeft) + " a day" : "Hold off until Monday";
        text(clip(s, Pen.BOLD, 12, aw), ax, by + 1, Pen.BOLD, 12, INK);
        y = by + 10;
        float btn = 40, bottom = h - 14 - btn, area = bottom - 10 - y;
        int fits = Math.max(1, (int) (area / 34)), n = Math.min(k.envs.size(), Math.min(fits, 10));
        boolean more = n < k.envs.size();
        float rh = n == 0 ? 0 : Math.min(58, area / n);
        for (int i = 0; i < n; i++) {
            Money.Env e = k.envs.get(i);
            float ry = y + i * rh, pad = (rh - 30) / 2;
            boolean rest = more && i == n - 1;
            if (rest) {
                String r = "and " + (k.envs.size() - n + 1) + " more in Koban";
                text(r, x, ry + pad + 18, Pen.BOLD, 12, MUTE);
                hits.add(new Hit(SITE, "", 0, ry, w, ry + rh));
                continue;
            }
            String r = amt(e.left()) + (e.left() < 0 ? " over" : " left");
            float rw = width(r, Pen.BOLD, 12.5f);
            text(r, w - x - rw, ry + pad + 13, Pen.BOLD, 12.5f, e.left() < 0 ? RED : MUTE);
            Icons.draw(p, e.icon, x + 7.5f, ry + pad + 7.8f, 16, INK, 1.6f);
            text(clip(e.n, Pen.DISPLAY, 14, iw - rw - 30), x + 21, ry + pad + 13, Pen.DISPLAY, 14, INK);
            float after = x + 21 + width(e.n, Pen.DISPLAY, 14) + 7; // money from last week, when amounts show and the name leaves room
            if (v.show && after + width(e.extra(), Pen.BODY, 11) + 8 <= w - x - rw) text(e.extra(), after, ry + pad + 12.5f, Pen.BODY, 11, MUTE);
            bar(x, ry + pad + 19, iw, 8.5f, e.used(), e.over());
            hits.add(new Hit(ADD, e.k, 0, ry, w, ry + rh));
        }
        float bw = (iw - 10) / 2;
        action(x, bottom, bw, btn, false, true);
        action(x + bw + 10, bottom, bw, btn, true, true);
        hits.add(new Hit(ADD, "", 0, bottom - 5, x + bw + 5, h));
        hits.add(new Hit(INCOME, "", x + bw + 5, bottom - 5, w, h));
    }

    // ---- parts ----

    private void button(float x, float y, float bw, float bh, Money.Env e, int fill) {
        p.box(x, y, bw, bh, Math.min(13, bh / 2), fill, INK, 2);
        float mid = y + bh / 2, lx = x + 10;
        int c = e.over() ? RED : INK;
        p.line(x + bw - 19, mid, x + bw - 11, mid, c, 2.4f);
        if (bw >= 130 || width(e.n, Pen.BOLD, 12.5f) <= bw - 53) { // no icon where it would cut a short name
            Icons.draw(p, e.icon, lx + 7.5f, mid, 16, c, 1.6f);
            lx += 20;
        }
        text(clip(e.n, Pen.BOLD, 12.5f, x + bw - 23 - lx), lx, mid + 4.4f, Pen.BOLD, 12.5f, c);
    }

    /** Expense or Income: a round minus or plus with the word beside it, or under it when there is room. */
    private void action(float x, float y, float bw, float bh, boolean plus, boolean words) {
        p.box(x + 2, y + 3, bw - 2, bh - 3, 14, INK, 0, 0);
        p.box(x, y, bw - 2, bh - 3, 14, plus ? MINT : TOM, INK, 2);
        float cx = x + (bw - 2) / 2, cy = y + (bh - 3) / 2;
        String s = plus ? "Income" : "Expense";
        int c = plus ? INK : WHITE;
        if (!words) { sign(cx, cy, Math.min(13, Math.min(bh / 2 - 7, bw / 2 - 9)), plus); return; }
        if (bh >= 78) {
            sign(cx, cy - 13, 15, plus);
            float size = fit(s, Pen.DISPLAY, 17, bw - 14, 11);
            text(s, cx - width(s, Pen.DISPLAY, size) / 2, cy + 24, Pen.DISPLAY, size, c);
            return;
        }
        float r = bh > 46 ? 10.5f : 8.5f, size = fit("Expense", Pen.DISPLAY, bh > 46 ? 17 : 15, bw - 18 - 2 * r - 6, 10), tw = width(s, Pen.DISPLAY, size);
        float left = cx - (2 * r + 6 + tw) / 2;
        sign(left + r, cy, r, plus);
        text(s, left + 2 * r + 6, cy + size * .353f, Pen.DISPLAY, size, c);
    }

    /** How many entries still wait to be sent. */
    private void badge(float cx, float cy) {
        String n = v.waiting > 9 ? "9+" : String.valueOf(v.waiting);
        p.circle(cx, cy, 8, MANGO, INK, 1.5f);
        text(n, cx - width(n, Pen.BOLD, 9) / 2, cy + 3.2f, Pen.BOLD, 9, INK);
    }

    private void sign(float cx, float cy, float r, boolean plus) {
        float a = r * .46f, sw = Math.max(1.8f, r * .19f);
        p.circle(cx, cy, r, WHITE, INK, Math.max(1.5f, r * .14f));
        p.line(cx - a, cy, cx + a, cy, INK, sw);
        if (plus) p.line(cx, cy - a, cx, cy + a, INK, sw);
    }

    private void bar(float x, float y, float bw, float bh, double used, boolean over) {
        p.box(x, y, bw, bh, bh / 2, WHITE, 0, 0);
        float in = (float) ((bw - 4) * used);
        if (in > 0) p.box(x + 2, y + 2, Math.max(bh - 4, in), bh - 4, (bh - 4) / 2, over ? TOM : INK, 0, 0);
        p.box(x, y, bw, bh, bh / 2, 0, INK, 2);
    }

    private void logo(float x, float y, float s) {
        float u = s / 40, sw = Math.max(1, 2 * u);
        p.box(x + u, y + u, 38 * u, 38 * u, 11 * u, BLUE, INK, sw);
        p.circle(x + 20 * u, y + 20 * u, 11 * u, MANGO, INK, sw);
        p.arc(x + 20 * u, y + 20.5f * u, 5.2f * u, 4 * u, 20, 140, INK, Math.max(1, 2.2f * u));
    }

    private void eye(float cx, float cy) {
        p.circle(cx, cy, 13, 0x1415121f, 0, 0);
        int c = v.show ? INK : MUTE;
        // two shallow arcs meeting at the corners
        p.arc(cx, cy + 5.2f, 9.2f, 9.6f, 213, 114, c, 1.7f);
        p.arc(cx, cy - 5.2f, 9.2f, 9.6f, 33, 114, c, 1.7f);
        p.circle(cx, cy, 2.4f, c, 0, 0);
        if (!v.show) p.line(cx - 6.8f, cy - 6.8f, cx + 6.8f, cy + 6.8f, c, 1.8f);
    }

    // ---- text ----

    private void text(String s, float x, float y, int font, float size, int color) { t.text(s, x, y, font, size, color); }
    private float width(String s, int font, float size) { return t.width(s, font, size); }
    private float fit(String s, int font, float size, float max, float min) { return t.fit(s, font, size, max, min); }
    private String clip(String s, int font, float size, float max) { return t.clip(s, font, size, max); }
}
