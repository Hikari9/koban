package com.hikari9.koban;

import java.util.ArrayList;
import java.util.List;

/**
 * Draws the entry screen in pieces. Step one is the amount and its keys. Step two is a head, a row of quick picks that
 * moves sideways, the cards that scroll down, and the Saved bar over them. The website's entry sheet looks the same.
 */
final class Pad {
    static final String KEY = "key", CLOSE = "close", DAY = "day", KIND = "kind", CAT = "cat", NOTE = "note", FIND = "find", QUERY = "query", DONE = "done",
        NEXT = "next", BACK = "back", UNDO = "undo", ADDNOTE = "addnote", KEEP = "keep", AGAIN = "again";
    static final float HEAD = 60, TITHE = 34, QUICK = 55, CARD = 104, GAP = 6, SAVED = 150;
    static final int CREAM = 0xfffff6df, RED = 0xffb3260f;
    private static final int DIM = 0xffd9d4c7;
    private static final String NO_SIGNAL = "M 2 2 L 22 22 M 5.8 5.8 L 4.2 6.2 L 2.8 7 L 1.6 8.1 L 0.8 9.5 L 0.4 11.1 L 0.4 12.8 L 0.9 14.3 L 1.7 15.7 L 2.9 16.8 L 4.4 17.6 L 6 17.9 L 17.5 17.9 "
        + "M 21.5 16.6 L 21.9 15.7 L 22 14.6 L 21.9 13.6 L 21.6 12.7 L 21.1 11.8 L 20.4 11.1 L 19.6 10.5 L 18.6 10.1 L 17.6 10 L 16.6 10 L 15.7 9.9 L 15.3 8.9 L 14.8 8.1 L 14.1 7.3 L 13.4 6.6 L 12.6 6 L 11.7 5.5 L 10.7 5.2";
    /** Where a long word may break, with a hyphen. */
    private static final String[][] SOFT = {{"Reimbursement", "4"}, {"Reimbursement", "9"}, {"Entertainment", "9"}, {"Subscriptions", "8"}, {"Homeymoon", "5"}};

    private final Pen p;
    private final Type t;
    private final Entry s;
    private final float w;
    private final List<Painter.Hit> hits = new ArrayList<Painter.Hit>();
    /** Once something is saved, everything but its own card steps back. */
    private boolean faint;

    private Pad(Pen p, Entry s, float w) { this.p = p; this.s = s; this.w = w; t = new Type(p); }

    /** One piece: what can be tapped, and the size it needs in the direction it grows. */
    static final class Drawn {
        final List<Painter.Hit> hits;
        final float size;
        Drawn(List<Painter.Hit> hits, float size) { this.hits = hits; this.size = size; }
    }

    static Drawn one(Pen p, Entry s, float w, float h) { Pad a = new Pad(p, s, w); a.one(h); return new Drawn(a.hits, h); }
    static Drawn head(Pen p, Entry s, float w) { Pad a = new Pad(p, s, w); return new Drawn(a.hits, a.head()); }
    static Drawn quick(Pen p, Entry s) { Pad a = new Pad(p, s, 0); return new Drawn(a.hits, a.quick()); }
    static Drawn find(Pen p, Entry s, float w) { Pad a = new Pad(p, s, w); a.find(); return new Drawn(a.hits, QUICK); }
    static Drawn cards(Pen p, Entry s, float w) { Pad a = new Pad(p, s, w); return new Drawn(a.hits, a.cards()); }
    static Drawn saved(Pen p, Entry s, float w) { Pad a = new Pad(p, s, w); return new Drawn(a.hits, a.saved()); }

    private void hit(String act, String arg, float x, float y, float w, float h) { hits.add(new Painter.Hit(act, arg, x, y, x + w, y + h)); }

    private void mid(String x, float cx, float y, int font, float size, int color) { t.text(x, cx - t.width(x, font, size) / 2, y, font, size, color); }

    /** A colour as it is, or 45% of it over the cream behind. */
    private int ink(int c) {
        if (!faint) return c;
        int out = 0xff;
        for (int i = 16; i >= 0; i -= 8) out = out << 8 | Math.round(.45f * (c >> i & 255) + .55f * (CREAM >> i & 255));
        return out;
    }

    // ---- step one ----

    private void one(float h) {
        round(12, 13, 46);
        cross(35, 36);
        hit(CLOSE, "", 10, 11, 50, 50);
        float dw = Math.max(64, t.width(s.day, Pen.BOLD, 15) + 26 + 28), dx = w - 12 - dw;
        p.box(dx, 13, dw, 46, 23, Painter.WHITE, Painter.INK, 2);
        calendar(dx + 24, 36);
        t.text(s.day, dx + 40, 41.4f, Pen.BOLD, 15, Painter.INK);
        hit(DAY, "", dx - 2, 11, dw + 4, 50);
        float sx = 66, sw = dx - 8 - sx, half = (sw - 13) / 2;
        p.box(sx, 10, sw, 52, 26, Painter.WHITE, Painter.INK, 2);
        p.box(sx + 5 + (s.income ? half + 3 : 0), 15, half, 42, 21, s.income ? Painter.MINT : Painter.INK, 0, 0);
        mid("Expense", sx + 5 + half / 2, 41.4f, Pen.BOLD, t.fit("Expense", Pen.BOLD, 15, half - 8, 9), s.income ? Painter.INK : Painter.WHITE);
        mid("Income", sx + 8 + half * 1.5f, 41.4f, Pen.BOLD, t.fit("Income", Pen.BOLD, 15, half - 8, 9), Painter.INK);
        hit(KIND, "out", sx, 10, sw / 2, 52);
        hit(KIND, "in", sx + sw / 2, 10, sw / 2, 52);

        float kh = Math.max(46, Math.min(70, h * .086f)), foot = h - 12, ky = foot - 28 - 4 * kh - 3 * 7;
        wait(s.wait, foot - 10);
        keys(ky, kh);

        // the amount, in the middle of what is left
        float cy = (62 + ky) / 2;
        boolean sum = s.calc.hasOp();
        String big = sum ? Money.cents(s.value()) : "\u20b1" + s.calc.shown(), small = s.calc.shown() + " =", hint = s.msg.length() > 0 ? s.msg : s.income ? s.tithe() : from();
        float size = t.fit(big, Pen.DISPLAY, 60, w - 32, 24);
        if (sum) mid(tail(small, 14, w - 40), w / 2, cy - 38, Pen.BOLD, 14, Painter.MUTE);
        mid(big, w / 2, cy + size * .35f, Pen.DISPLAY, size, Painter.INK);
        if (hint.length() == 0) return;
        pill(hint, w / 2, cy + 40);
    }

    private String from() {
        Money.Env e = s.from == null ? null : s.tiles.env(s.from);
        if (e == null) return "";
        return "From " + e.n + (s.tiles.known ? " \u00b7 " + Money.peso(e.left()) + (Money.r2(e.left()) < 0 ? " over" : " left") : "");
    }

    /** Long sums keep their end, where the typing is. */
    private String tail(String x, float size, float max) {
        while (t.width(x, Pen.BOLD, size) > max && x.length() > 2) x = "\u2026" + x.substring(2);
        return x;
    }

    /** A note on lime, centred on cx. */
    private void pill(String x, float cx, float y) {
        x = t.clip(x, Pen.BOLD, 13, w - 52);
        float pw = t.width(x, Pen.BOLD, 13) + 28;
        p.box(cx - pw / 2, y, pw, 28, 14, Painter.LIME, Painter.INK, 2);
        mid(x, cx, y + 18.6f, Pen.BOLD, 13, Painter.INK);
    }

    private void wait(String x, float cy) {
        if (x.length() == 0) return;
        float tw = t.width(x, Pen.BODY, 13), l = (w - tw - 22) / 2;
        p.path(NO_SIGNAL, l, cy - 8, 16 / 24f, Painter.MUTE, 1.4f);
        t.text(x, l + 22, cy + 4.6f, Pen.BODY, 13, Painter.MUTE);
    }

    private void keys(float y, float kh) {
        String[][] rows = {{"7", "8", "9", Calc.DEL}, {"4", "5", "6", Calc.MINUS}, {"1", "2", "3", Calc.PLUS}, {".", "0"}};
        float gap = 7, kw = (w - 24 - 3 * gap) / 4;
        for (int i = 0; i < 4; i++) for (int j = 0; j < rows[i].length; j++) {
            String k = rows[i][j];
            float x = 12 + j * (kw + gap), ty = y + i * (kh + gap), cx = x + kw / 2, cy = ty + kh / 2;
            p.box(x, ty, kw, kh, 16, j == 3 ? Painter.BUTTER : Painter.WHITE, Painter.INK, 2);
            if (k.equals(Calc.DEL)) del(cx, cy);
            else if (k.equals(Calc.MINUS) || k.equals(Calc.PLUS)) {
                p.line(cx - 7, cy, cx + 7, cy, Painter.INK, 2.6f);
                if (k.equals(Calc.PLUS)) p.line(cx, cy - 7, cx, cy + 7, Painter.INK, 2.6f);
            } else mid(k, cx, cy + 7.8f, Pen.DISPLAY, 22, Painter.INK);
            hit(KEY, k, x - 3.5f, ty - 3.5f, kw + 7, kh + 7);
        }
        float x = 12 + 2 * (kw + gap), ty = y + 3 * (kh + gap), sw = 2 * kw + gap;
        boolean on = s.value() > 0;
        if (on) p.box(x + 2, ty + 3, sw, kh, 16, Painter.INK, 0, 0);
        p.box(x, ty, sw, kh, 16, on ? Painter.BLUE : DIM, Painter.INK, 2);
        mid("Pick category", x + sw / 2, ty + kh / 2 + 5.8f, Pen.DISPLAY, t.fit("Pick category", Pen.DISPLAY, 16, sw - 16, 11), on ? Painter.WHITE : Painter.MUTE);
        hit(NEXT, "", x - 3.5f, ty - 3.5f, sw + 7, kh + 7);
    }

    // ---- small drawings ----

    private void round(float x, float y, float d) { p.circle(x + d / 2, y + d / 2, d / 2, Painter.WHITE, 0, 0); p.circle(x + d / 2, y + d / 2, d / 2 - 1, 0, Painter.INK, 2); }

    private void cross(float x, float y) {
        p.line(x - 5, y - 5, x + 5, y + 5, Painter.INK, 2);
        p.line(x + 5, y - 5, x - 5, y + 5, Painter.INK, 2);
    }

    private void del(float x, float y) {
        float[] q = {-11, 0, -5, -8, 10, -8, 10, 8, -5, 8, -11, 0};
        for (int i = 0; i < 10; i += 2) p.line(x + q[i], y + q[i + 1], x + q[i + 2], y + q[i + 3], Painter.INK, 2.4f);
        p.line(x - .5f, y - 3, x + 5.5f, y + 3, Painter.INK, 2.4f);
        p.line(x + 5.5f, y - 3, x - .5f, y + 3, Painter.INK, 2.4f);
    }

    private void calendar(float x, float y) {
        p.box(x - 8.5f, y - 7.5f, 17, 16.5f, 3, 0, Painter.INK, 2);
        p.line(x - 7, y - 1.5f, x + 7, y - 1.5f, Painter.INK, 2);
        p.line(x - 3.6f, y - 9, x - 3.6f, y - 5.5f, Painter.INK, 2);
        p.line(x + 3.6f, y - 9, x + 3.6f, y - 5.5f, Painter.INK, 2);
    }

    private void lens(float x, float y) {
        p.circle(x - 1, y - 1, 6.7f, 0, Painter.INK, 2);
        p.line(x + 4, y + 4, x + 7.6f, y + 7.6f, Painter.INK, 2);
    }

    // ---- step two ----

    private float head() {
        String amt = Money.cents(s.value());
        float words = t.width("Tap to save", Pen.BODY, 13) + (s.finding ? 76 : 132); // what the hint and the buttons need beside the amount
        float size = t.fit(amt, Pen.DISPLAY, 24, Math.min(w - 190, w - words), 14), aw = t.width(amt, Pen.DISPLAY, size) + 46;
        p.box(12, 11, aw, 46, 16, Painter.INK, 0, 0);
        p.box(10, 8, aw, 46, 16, Painter.WHITE, Painter.INK, 2);
        p.line(31, 26, 26, 31, Painter.INK, 2);
        p.line(26, 31, 31, 36, Painter.INK, 2);
        t.text(amt, 40, 31 + size * .35f, Pen.DISPLAY, size, Painter.INK);
        hit(BACK, "", 8, 6, aw + 6, 52);
        float x = 10 + aw + 10, right = w - 10;
        if (!s.finding) {
            round(w - 56, 8, 46);
            lens(w - 33, 31);
            hit(FIND, "", w - 58, 6, 50, 50);
            right = w - 66;
        }
        String kind = s.income ? "Income" : "Expense", day = s.day.equals("Today") || s.day.equals("Yesterday") ? s.day.toLowerCase(java.util.Locale.US) : s.day;
        float ks = 14, ds = 13;
        if (t.width(kind, Pen.BOLD, ks) + t.width(", " + day, Pen.BODY, ds) > right - x && day.indexOf(", ") > 0) day = day.substring(day.indexOf(", ") + 2); // a narrow phone: the date without its weekday
        while (t.width(kind, Pen.BOLD, ks) + t.width(", " + day, Pen.BODY, ds) > right - x && ds > 10.5f) { ks -= .5f; ds -= .5f; }
        float kw = t.width(kind, Pen.BOLD, ks);
        boolean told = s.msg.length() > 0; // something went wrong: it gets both lines
        if (told) {
            float ms = 13.5f;
            String[] l;
            do l = t.wrap(s.msg, Pen.BOLD, ms -= .5f, right - x); while (ms > 9 && l[l.length - 1].endsWith("\u2026"));
            for (int i = 0; i < l.length; i++) t.text(l[i], x, l.length == 1 ? 35.5f : 27 + 17 * i, Pen.BOLD, ms, Painter.INK);
        } else t.text(t.clip(kind, Pen.BOLD, ks, right - x), x, 27, Pen.BOLD, ks, Painter.INK);
        if (!told && right - x - kw > 24) t.text(t.clip(", " + day, Pen.BODY, ds, right - x - kw), x + kw, 27, Pen.BODY, ds, Painter.MUTE);
        String say = s.did != null ? "Saved" : s.from != null && !s.income && s.tiles.env(s.from) != null ? "From " + s.tiles.env(s.from).n : t.width("Tap a card to save", Pen.BODY, 13) <= right - x ? "Tap a card to save" : "Tap to save";
        if (!told) t.text(t.clip(say, Pen.BODY, 13, right - x), x, 44, Pen.BODY, 13, Painter.MUTE);
        if (!s.income || s.did != null) return HEAD;
        String tithe = t.clip(s.tithe(), Pen.BOLD, 13, w - 48);
        pill(tithe, 10 + (t.width(tithe, Pen.BOLD, 13) + 28) / 2, HEAD);
        return HEAD + TITHE;
    }

    private void find() {
        p.box(10, 2, w - 76, 50, 25, Painter.WHITE, Painter.INK, 2);
        hit(QUERY, "", 28, 4, w - 76 - 36, 46);
        round(w - 60, 2, 50);
        cross(w - 35, 27);
        hit(DONE, "", w - 60, 2, 50, 50);
    }

    private float quick() {
        faint = s.did != null;
        p.circle(19, 27, 7.5f, 0, ink(Painter.MUTE), 1.6f);
        p.line(19, 22.5f, 19, 27, ink(Painter.MUTE), 1.6f);
        p.line(19, 27, 22, 28.5f, ink(Painter.MUTE), 1.6f);
        float x = 34;
        for (Tiles.Tile q : s.quick()) {
            Tiles.Says m = s.says(q);
            float cw = Math.max(76, 26 + Math.max(t.width(q.cat.l, Pen.BOLD, 14), says(m, 0, 0, 999, false)));
            if (s.mine(q)) p.box(x + 2, 5, cw, 50, 16, ink(Painter.INK), 0, 0);
            p.box(x, 2, cw, 50, 16, ink(q.cat.color), ink(Painter.INK), 2);
            boolean two = m.t.length() > 0;
            t.text(q.cat.l, x + 13, two ? 23.4f : 32, Pen.BOLD, 14, ink(Painter.INK));
            if (two) says(m, x + 13, 40, 999, true);
            if (s.did == null) hit(CAT, q.cat.n, x - 1, 0, cw + 2, 54);
            x += cw + GAP;
        }
        return x + 4;
    }

    /** The line about money on its baseline y, and its width. A warning is a pill in a red no card uses. */
    private float says(Tiles.Says m, float x, float y, float max, boolean draw) {
        if (m.kind == Tiles.Says.OVER || m.kind == Tiles.Says.SHORT) {
            boolean over = m.kind == Tiles.Says.OVER;
            float size = t.fit(m.all(), Pen.BOLD, 13, max - 12, 9), tw = t.width(m.all(), Pen.BOLD, size);
            if (draw) {
                p.box(x, y - 12.2f, tw + 12, 16, 8, ink(over ? RED : Painter.WHITE), ink(RED), 1.5f);
                t.text(m.all(), x + 6, y, Pen.BOLD, size, ink(over ? Painter.WHITE : RED));
            }
            return tw + 12;
        }
        boolean plain = m.kind == Tiles.Says.ZERO;
        int font = plain ? Pen.BODY : Pen.BOLD;
        float size = 13, tw, u;
        do {
            tw = t.width(m.t, font, size);
            u = m.u.length() == 0 ? 0 : t.width(" " + m.u, Pen.BODY, size);
        } while (tw + u > max && (size -= .5f) > 9);
        if (draw) {
            t.text(m.t, x, y, font, size, ink(Painter.INK));
            if (u > 0) t.text(" " + m.u, x + tw, y, Pen.BODY, size, ink(Painter.INK));
        }
        return tw + u;
    }

    private float cards() {
        List<Tiles.Tile> show = s.shown();
        float cw = (w - 20 - 2 * GAP) / 3, y = 7; // room for the ring around a saved card
        int just = -1;
        for (int i = 0; i < show.size(); i++) {
            if (s.did != null && show.get(i).cat.n.equals(s.did.cat)) { just = i; continue; }
            faint = s.did != null;
            card(show.get(i), 10 + i % 3 * (cw + GAP), y + i / 3 * (CARD + GAP), cw, false);
        }
        faint = false;
        if (just >= 0) card(show.get(just), 10 + just % 3 * (cw + GAP), y + just / 3 * (CARD + GAP), cw, true); // last, so its ring lies over the others
        if (show.isEmpty()) t.text("No category has that in its name.", 14, 30, Pen.BODY, 15, Painter.MUTE);
        int rows = (show.size() + 2) / 3;
        return y + Math.max(48, rows * (CARD + GAP) - GAP) + (s.did != null ? SAVED : 10);
    }

    private void card(Tiles.Tile q, float x, float y, float cw, boolean just) {
        Tiles.Says m = s.says(q);
        boolean off = m.kind == Tiles.Says.OFF;
        if (just) {
            p.box(x - 6, y - 6, cw + 12, CARD + 12, 22, Painter.INK, 0, 0);
            p.box(x - 3, y - 3, cw + 6, CARD + 6, 19, CREAM, 0, 0);
        }
        p.box(x, y, cw, CARD, 16, ink(q.cat.color), off ? 0 : ink(Painter.INK), 2);
        if (off) p.dash(x, y, cw, CARD, 16, ink(Painter.INK), 2);
        Icons.draw(p, q.icon, x + 9 + 14, y + 7 + 14, 28, ink(Painter.INK), 28 / 24f * 2);
        float left = x + 9, room = cw - 16, bottom = y + CARD - 8;
        boolean bar = m.f >= 0;
        if (bar) bar(m, left, bottom - 8, room - 2);
        float base = s.income ? bottom - 4 : bottom - 14; // cards without a bar keep its room, so names and money line up across a row
        if (m.t.length() > 0) says(m, m.kind == Tiles.Says.OVER || m.kind == Tiles.Says.SHORT ? left - 3 : left, base, room + 2, true);
        String[] l = lines(q.cat.l, room);
        for (int i = 0; i < l.length; i++) t.text(l[i], left, base - 18 - 15 * (l.length - 1 - i), Pen.BOLD, 13, ink(Painter.INK));
        if (just) {
            float tw = t.width("Saved", Pen.BOLD, 11) + 16;
            p.box(x + cw - tw, y, tw, 19, 10, Painter.INK, 0, 0);
            p.box(x + cw - 12, y + 9, 12, 10, 0, Painter.INK, 0, 0);
            p.box(x + cw - tw, y, 12, 9, 0, Painter.INK, 0, 0);
            t.text("Saved", x + cw - tw + 8, y + 13.4f, Pen.BOLD, 11, Painter.WHITE);
        }
        if (s.did == null) hit(CAT, q.cat.n, x, y, cw, CARD);
    }

    /** Solid is used now, stripes are what this amount would add, red is over or short. */
    private void bar(Tiles.Says m, float x, float y, float bw) {
        int ink = ink(Painter.INK), red = ink(RED), white = ink(Painter.WHITE);
        float in = bw - 3, f = in * m.f, a = in * m.a;
        p.box(x, y, bw, 8, 4, white, 0, 0);
        int solid = m.kind == Tiles.Says.OVER ? red : ink;
        if (f > 0) {
            p.box(x + 1.5f, y + 1.5f, Math.max(2, f), 5, Math.min(2.5f, Math.max(2, f) / 2), solid, 0, 0);
            if (f > 5 && f < in - 2.5f) p.box(x + 1.5f + f / 2, y + 1.5f, f / 2, 5, 0, solid, 0, 0); // a straight end while there is room after it
        }
        for (float q = f; q < f + a - .2f; q += 3) p.box(x + 1.5f + q, y + 1.5f, Math.min(1.5f, f + a - q), 5, 0, m.kind == Tiles.Says.SHORT ? red : ink, 0, 0);
        p.box(x, y, bw, 8, 4, 0, ink, 1.5f);
    }

    /** A name on one line, or on two: broken at a space, after a hyphen, or inside a long word. */
    private String[] lines(String n, float max) {
        if (t.width(n, Pen.BOLD, 13) <= max) return new String[] {n};
        String a = null, b = null;
        for (int i = 1; i < n.length(); i++) {
            boolean space = n.charAt(i) == ' ', soft = false;
            for (String[] q : SOFT) if (n.startsWith(q[0], i - Integer.parseInt(q[1]))) soft = true;
            if (!space && !soft && n.charAt(i - 1) != '-') continue;
            String head = n.substring(0, i) + (soft ? "-" : "");
            if (t.width(head, Pen.BOLD, 13) > max) break;
            a = head;
            b = n.substring(space ? i + 1 : i);
        }
        if (a == null) return new String[] {t.clip(n, Pen.BOLD, 13, max)};
        return new String[] {a, t.clip(b, Pen.BOLD, 13, max)};
    }

    /** The bar that says what was saved, over the cards. */
    private float saved() {
        Entry.Did d = s.did;
        if (d == null) return 0;
        Tiles.Tile q = s.tiles.find(d.cat);
        String title = "Saved " + Money.cents(d.v) + " to " + (q == null ? d.cat : q.cat.l), line = s.after() + (d.note.length() > 0 && !d.noting ? (s.after().length() > 0 ? " \u00b7 " : "") + "Note: " + d.note : "");
        float bw = w - 16, tx = 70, room = w - 8 - 12 - tx;
        List<String> text = new ArrayList<String>();
        for (String x : new String[] {line, d.more}) if (x.length() > 0) for (String y : t.wrap(x, Pen.BODY, 13, room - (x == d.more ? 22 : 0))) text.add(y);
        float ts = t.fit(title, Pen.DISPLAY, 17, room, 14);
        String[] big = t.wrap(title, Pen.DISPLAY, ts, room); // a long name goes on a second line on a narrow phone
        float tall = 21 * big.length, th = tall + 17 * text.size(), top = Math.max(40, th), h = 10 + top + 10 + 44 + 10, y = 0;
        p.box(8, y, bw, h, 20, Painter.INK, 0, 0);
        float iy = y + 10 + (top - 40) / 2, ty = y + 10 + (top - th) / 2;
        p.box(20, iy, 40, 40, 12, q == null ? Painter.WHITE : q.cat.color, 0, 0);
        if (q != null) Icons.draw(p, q.icon, 40, iy + 20, 20, Painter.INK, 20 / 24f * 2);
        for (int i = 0; i < big.length; i++) t.text(big[i], tx, ty + 15.6f + 21 * i, Pen.DISPLAY, ts, Painter.WHITE);
        int first = text.size() - (d.more.length() == 0 ? 0 : t.wrap(d.more, Pen.BODY, 13, room - 22).length);
        for (int i = 0; i < text.size(); i++) {
            boolean more = i >= first;
            if (i == first && more) p.path(NO_SIGNAL, tx, ty + tall + 17 * i, 16 / 24f, Painter.WHITE, 1.4f);
            t.text(text.get(i), tx + (more ? 22 : 0), ty + tall + 17 * i + 12.6f, Pen.BODY, 13, Painter.WHITE);
        }
        float by = y + 10 + top + 10, in = bw - 20;
        if (d.noting) {
            float dw = (in - 6) / 3.4f, fw = in - 6 - dw;
            p.box(18, by, fw, 44, 14, Painter.WHITE, 0, 0);
            hit(NOTE, "", 30, by + 1, fw - 24, 42);
            button("Done", KEEP, 18 + fw + 6, by, dw, true);
            return h;
        }
        String[][] b = {{"Undo", UNDO}, {d.note.length() > 0 ? "Edit note" : "Add a note", ADDNOTE}, {"Add another", AGAIN}};
        float one = (in - 12) / 3;
        for (int i = 0; i < 3; i++) button(b[i][0], b[i][1], 18 + i * (one + 6), by, one, i == 2);
        return h;
    }

    private void button(String x, String act, float l, float y, float bw, boolean main) {
        p.box(l, y, bw, 44, 14, main ? Painter.WHITE : 0, Painter.WHITE, 2);
        mid(x, l + bw / 2, y + 27, Pen.BOLD, t.fit(x, Pen.BOLD, 14, bw - 12, 10), main ? Painter.INK : Painter.WHITE);
        hit(act, "", l, y, bw, 44);
    }
}
