package com.hikari9.koban;

import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.File;
import java.util.*;
import javax.imageio.ImageIO;
import org.json.JSONObject;

/** Renders the real widget painter to PNGs. Usage: Shots <assets dir> <out dir> */
public final class Shots {
    public static void main(String[] a) throws Exception {
        long now = 1798188600000L; // Fri Dec 25, 2026, Manila
        Object[][] C = {
            {"small", "sam", 158f, 158f}, {"small-min", "shared", 110f, 110f}, {"small-tall", "maya", 150f, 200f},
            {"medium", "shared", 330f, 158f}, {"medium-tall", "sam", 360f, 210f}, {"medium-min", "shared", 250f, 110f},
            {"large", "shared", 330f, 330f}, {"large-tall", "shared", 360f, 420f}, {"large-min", "shared", 250f, 250f}};
        for (Object[] c : C) for (int show = 0; show < 2; show++) {
            Painter.View v = new Painter.View(); v.space(Money.sampleConfig(), (String) c[1]); v.show = show == 1; v.sample = ((String) c[0]).equals("medium-min");
            v.week = Money.week(Money.sampleConfig(), Money.sampleRows(now), null, v.ws, now);
            shot(a, c[0] + (show == 1 ? "-shown" : "-hidden"), v, (Float) c[2], (Float) c[3]);
        }
        JSONObject carry = Money.sampleConfig().put("roll", new JSONObject("{\"from\":\"2026-12-21\",\"c\":{\"groc\":350,\"car\":-1600,\"date\":120,\"need\":200}}")); carry.getJSONArray("env").getJSONObject(0).put("adj", new JSONObject("{\"2026-12-21\":-100}"));
        for (Object[] c : C) for (int show = 0; show < 2; show++) { Painter.View v = new Painter.View(); v.space(Money.sampleConfig(), (String) c[1]); v.show = show == 1; v.week = Money.week(carry, Money.sampleRows(now), null, v.ws, now); shot(a, "carried-" + c[0] + (show == 1 ? "-shown" : "-hidden"), v, (Float) c[2], (Float) c[3]); }
        Painter.View m = new Painter.View(); m.message = "Sign in to see your week"; shot(a, "signin", m, 330, 158); shot(a, "signin-small", m, 110, 110);
        Painter.View b = new Painter.View(); b.buttons = true; float[][] Q = {{330, 158}, {330, 72}, {330, 110}, {158, 158}, {158, 72}, {110, 110}, {110, 40}, {250, 50}, {360, 210}, {158, 128}};
        for (float[] q : Q) shot(a, "buttons-" + (int) q[0] + "x" + (int) q[1], b, q[0], q[1]);
        b.waiting = 2; for (float[] q : new float[][] {{330, 72}, {330, 158}, {158, 158}}) shot(a, "waiting-" + (int) q[0] + "x" + (int) q[1], b, q[0], q[1]);
        String[] ic = Icons.names(); BufferedImage im = new BufferedImage(1000, 760, BufferedImage.TYPE_INT_ARGB); Graphics2D ig = im.createGraphics(); ig.setColor(Color.WHITE); ig.fillRect(0, 0, 1000, 760); AwtPen ip = new AwtPen(ig, a[0]);
        for (int i = 0; i < ic.length; i++) { float x = 50 + i % 10 * 100, y = 50 + i / 10 * 125; Icons.draw(ip, ic[i], x, y, 64, Painter.INK, 5); ip.text(ic[i], x - 46, y + 55, Pen.BODY, 11, Painter.INK); }
        ImageIO.write(im, "png", new File(a[1], "icons.png"));
        JSONObject cfg = a.length > 2 ? new JSONObject(new String(java.nio.file.Files.readAllBytes(new File(a[2]).toPath()), "UTF-8")) : null;
        for (float[] z : new float[][] {{393, 780}, {360, 640}, {320, 560}, {411, 860}}) for (int i = 0; i < SCREENS.length; i++) screen(a, cfg, SCREENS[i], z[0], z[1], now);
    }
    /** Name, keys typed, the envelope it came from, the card tapped, then flags: 1 step one, i income, f find, n note being typed, w a note is there, x no signal, m scrolled down, o another week, u a day the phone knows nothing about, p two envelopes paused, ! a save that failed (with f: no match). */
    static final String[][] SCREENS = {{"amount", "175+85", null, null, "1"}, {"amount-empty", "", null, null, "1"}, {"amount-long", "1234567.50+1234567.50+99", null, null, "1x"}, {"amount-envelope", "", "fun", null, "1"}, {"amount-income", "35000", null, null, "1i"},
        {"cards", "260", null, null, ""}, {"cards-down", "260", null, null, "m"}, {"cards-short", "2600.50", null, null, ""}, {"cards-envelope", "90", "fun", null, ""}, {"cards-income", "35000", null, null, "i"}, {"saved", "260", null, "sv", "m"}, {"saved-over", "2600", null, "g", ""}, {"saved-income", "35000", null, "Salary", "i"},
        {"note", "260", null, "g", "n"}, {"noted", "260", null, "c", "wx"}, {"find", "260", null, null, "f"}, {"find-none", "260", null, null, "f!"}, {"last-week", "240", null, null, "o"}, {"unknown-week", "240", null, null, "u"}, {"paused", "240", null, "g", "p"}, {"not-saved", "1234567.50", null, null, "!"}};
    static void screen(String[] a, JSONObject own, String[] q, float w, float h, long now) throws Exception {
        String f = q[4]; long today = Money.today(now), day = f.contains("o") ? today - 7 : f.contains("u") ? today + 2 : today; Entry s = new Entry(); s.income = f.contains("i"); s.step = f.contains("1") ? 1 : 2; s.finding = f.contains("f"); if (s.finding) s.query = f.contains("!") ? "qwxz" : "in"; s.from = q[2];
        JSONObject cfg = own != null ? own : Money.sampleConfig(); org.json.JSONArray rows = own != null ? own.getJSONArray("rows") : Money.sampleRows(now), wait = new org.json.JSONArray(); if (f.contains("p")) for (int k = 1; k < 3; k++) cfg.getJSONArray("env").getJSONObject(k).put("cap", 0); if (f.equals("!")) s.msg = "Not saved. Try again."; s.day = day == today ? "Today" : Money.shortDay(day); if (f.contains("x")) s.wait = "3 waiting to send";
        for (char k : q[1].toCharArray()) s.calc.press(String.valueOf(k)); s.tiles = new Tiles(cfg, rows, wait, s.income, day, today);
        if (q[3] != null) { Entry.Did d = new Entry.Did(); d.cat = q[3]; for (Tiles.Tile t : s.tiles.cards) if (own != null && t.cat.l.equals(own.optString(q[3]))) d.cat = t.cat.n; d.v = s.value(); d.noting = f.contains("n"); if (f.contains("w")) d.note = "Gas on the way home from the province"; if (f.contains("x")) d.more = Save.LATER; d.row = Money.entry(d.cat, "", s.income ? d.v : -d.v, d.note, day, now, "zzzz"); s.did = d; s.tiles = new Tiles(cfg, rows, wait.put(d.row), s.income, day, today); }
        String name = "entry-" + q[0] + "-" + (int) w + "x" + (int) h; int k = 3; BufferedImage im = new BufferedImage((int) (w * k), (int) (h * k), BufferedImage.TYPE_INT_ARGB); Graphics2D g = im.createGraphics(); g.setColor(new Color(Pad.CREAM)); g.fillRect(0, 0, im.getWidth(), im.getHeight()); g.scale(k, k); AwtPen p = new AwtPen(g, a[0]), dry = new AwtPen(new BufferedImage(9, 9, BufferedImage.TYPE_INT_ARGB).createGraphics(), a[0]);
        java.awt.geom.AffineTransform at = g.getTransform();
        if (s.step == 1) inside(name, Pad.one(p, s, w, h).hits, w, h);
        else {
            Pad.Drawn d = Pad.head(p, s, w); inside(name, d.hits, w, d.size); float y = d.size; g.translate(0, y);
            if (s.finding) { d = Pad.find(p, s, w); inside(name, d.hits, w, d.size); y += d.size; for (Painter.Hit t : d.hits) if (t.act.equals(Pad.QUERY)) p.text(s.query, t.l, (t.t + t.b) / 2 + 5.6f, Pen.BODY, 16, Painter.INK); }
            else if (!s.income) { d = Pad.quick(p, s); inside(name, d.hits, d.size, Pad.QUICK); y += Pad.QUICK; }
            g.setTransform(at); d = Pad.cards(dry, s, w); inside(name, d.hits, w, d.size); g.setClip(0, Math.round(y), Math.round(w), Math.round(h - y)); g.translate(0, y - (f.contains("m") ? Math.max(0, d.size - (h - y)) : 0)); Pad.cards(p, s, w); g.setTransform(at); g.setClip(null);
            if (s.did != null) { float sh = Pad.saved(dry, s, w).size; g.translate(0, h - 8 - sh); d = Pad.saved(p, s, w); inside(name, d.hits, w, d.size); for (Painter.Hit t : d.hits) if (t.act.equals(Pad.NOTE)) p.text("What was it?", t.l, (t.t + t.b) / 2 + 5.6f, Pen.BODY, 16, Painter.MUTE); }
        }
        ImageIO.write(im, "png", new File(a[1], name + ".png"));
    }
    static void inside(String name, java.util.List<Painter.Hit> hits, float w, float h) {
        for (Painter.Hit t : hits) if (t.l < 0 || t.t < 0 || t.r > w + .5 || t.b > h + .5 || t.r - t.l < 40 || t.b - t.t < 40) throw new AssertionError(name + " bad hit " + t.act + t.arg + " " + t.l + "," + t.t + "," + t.r + "," + t.b);
    }
    static void shot(String[] a, String name, Painter.View v, float w, float h) throws Exception {
        int k = 3; BufferedImage im = new BufferedImage((int) (w * k), (int) (h * k), BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = im.createGraphics(); g.scale(k, k);
        java.util.List<Painter.Hit> hits = Painter.draw(new AwtPen(g, a[0]), v, w, h);
        if (hits.size() > Painter.MAX_HITS) throw new AssertionError(name + " has " + hits.size() + " hits");
        for (Painter.Hit t : hits) if (t.l < 0 || t.t < 0 || t.r > w + .5 || t.b > h + .5 || t.r <= t.l || t.b <= t.t) throw new AssertionError(name + " bad hit " + t.act + " " + t.l + "," + t.t + "," + t.r + "," + t.b);
        ImageIO.write(im, "png", new File(a[1], name + ".png"));
    }
}
