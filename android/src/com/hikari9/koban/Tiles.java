package com.hikari9.koban;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The category cards of the entry screen: which there are, in which order, and what each says about money. The same as
 * cardsOf(), latest() and money() in the website's app.js, so keep them in step; test/parity.js compares the two.
 */
final class Tiles {
    static final int LATEST = 8;

    static final class Tile {
        Money.Cat cat;
        /** The envelope it comes out of, or null when it has none or that one is paused. */
        Money.Env env;
        boolean paused;
        double month;
        String icon;
    }

    /** What a card says: an amount, a word after it, and how full the bar is. f is used now, a is what this amount would add. No bar when f is below 0. */
    static final class Says {
        static final int PLAIN = 0, ZERO = 1, OFF = 2, OVER = 3, SHORT = 4;
        final String t, u;
        final int kind;
        final float f, a;
        Says(String t, String u, int kind, double f, double a) { this.t = t; this.u = u; this.kind = kind; this.f = (float) f; this.a = (float) a; }
        String all() { return u.length() == 0 ? t : t + " " + u; }
    }

    final List<Tile> cards = new ArrayList<Tile>();
    /** The categories the last few expenses went to, the newest first. */
    final List<String> latest = new ArrayList<String>();
    /** False when the phone does not hold the entries of the chosen day's week or month, so nothing is said about them. */
    final boolean known, knownMonth;
    final String mon, month;
    /** Percent of income to give first. */
    final double tithe;
    private final Map<String, Money.Env> envs = new HashMap<String, Money.Env>();

    Tiles(JSONObject cfg, JSONArray rows, JSONArray pending, boolean income, long day, long today) {
        known = Money.knows(day, today);
        knownMonth = day <= today && Money.first(Money.month(day)) >= today - 60;
        tithe = cfg.optDouble("tithePct", 10);
        mon = name(day, "MMM");
        month = name(day, "MMMM");
        List<JSONObject> lately = lately(rows, pending, today);
        Money.Book book = new Money.Book(cfg, rows, pending, today);
        for (People.Space s : People.spaces(cfg)) for (Money.Env e : book.week(s.k, day).envs) envs.put(e.k, e);
        Set<String> all = new java.util.HashSet<String>();
        JSONArray en = cfg.optJSONArray("env");
        for (int i = 0; en != null && i < en.length(); i++) if (en.optJSONObject(i) != null) all.add(en.optJSONObject(i).optString("k"));
        Map<String, Double> sums = book.month(day, income);
        Map<String, Tile> by = new HashMap<String, Tile>();
        for (Money.Cat c : Money.choices(cfg, new JSONArray(lately(rows, null, today)), income)) { // not what still waits: a card must not move right after a tap
            Tile t = new Tile();
            t.cat = c;
            t.env = income ? null : envs.get(c.env);
            t.paused = !income && t.env == null && all.contains(c.env);
            Double m = sums.get(c.n);
            t.month = m == null ? 0 : m;
            t.icon = c.icon;
            cards.add(t);
            by.put(c.n, t);
        }
        order(cfg, income);
        if (income) return;
        Collections.sort(lately, new Comparator<JSONObject>() {
            @Override public int compare(JSONObject a, JSONObject b) {
                int c = b.optString("d").compareTo(a.optString("d"));
                if (c == 0) c = made(b).compareTo(made(a));
                return c != 0 ? c : b.optString("id").compareTo(a.optString("id"));
            }
        });
        Set<String> seen = new LinkedHashSet<String>();
        for (JSONObject r : lately) { // what Koban logged by itself is not a pick
            if (seen.size() < LATEST && r.optDouble("amount", 0) < 0 && by.containsKey(r.optString("cat")) && !r.optString("id").startsWith("r_")) seen.add(r.optString("cat"));
        }
        latest.addAll(seen);
    }

    /** The order kept in the plan never moves by itself. A category that is not in it comes after the others, the most used first. Income goes by name. */
    private void order(JSONObject cfg, final boolean income) {
        final Map<String, Integer> at = new HashMap<String, Integer>();
        JSONArray o = cfg.optJSONArray("order");
        for (int i = 0; o != null && i < o.length(); i++) if (!at.containsKey(o.optString(i))) at.put(o.optString(i), i);
        Collections.sort(cards, new Comparator<Tile>() { // they come in most used first, and equal ones keep their place
            @Override public int compare(Tile a, Tile b) {
                if (income) return a.cat.l.compareToIgnoreCase(b.cat.l);
                return place(a) - place(b);
            }
            private int place(Tile t) { Integer i = at.get(t.cat.n); return i == null ? Integer.MAX_VALUE : i; }
        });
    }

    private static List<JSONObject> lately(JSONArray rows, JSONArray pending, long today) {
        List<JSONObject> out = new ArrayList<JSONObject>();
        String from = Money.iso(today - 60), to = Money.iso(today);
        for (JSONArray a : new JSONArray[] {rows, pending}) {
            for (int i = 0; a != null && i < a.length(); i++) {
                JSONObject r = a.optJSONObject(i);
                if (r != null && r.optString("d").compareTo(from) > 0 && r.optString("d").compareTo(to) <= 0) out.add(r);
            }
        }
        return out;
    }

    /** When an entry was made. One made on this phone has that in its id until Koban sends it back. */
    private static String made(JSONObject r) {
        String s = r.optString("created_at"), id = r.optString("id");
        if (s.length() >= 19) return s.substring(0, 19);
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
            f.setTimeZone(TimeZone.getTimeZone("UTC"));
            return id.length() > 8 && id.charAt(0) == 't' ? f.format(new Date(Long.parseLong(id.substring(1, 9), 36))) : "";
        } catch (NumberFormatException e) {
            return "";
        }
    }

    private static String name(long day, String how) {
        SimpleDateFormat f = new SimpleDateFormat(how, Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(day * Money.DAY));
    }

    Tile find(String cat) {
        for (Tile t : cards) if (t.cat.n.equals(cat)) return t;
        return null;
    }

    Money.Env env(String k) { return envs.get(k); }

    /** Left, over, or short when this amount is more than what is left. No envelope: what the month came to. */
    Says says(Tile t, double add) {
        if (t.paused) return new Says("Paused", "", Says.OFF, -1, 0);
        if (t.env == null) {
            if (!knownMonth) return new Says("", "", Says.ZERO, -1, 0);
            return t.month > 0 ? new Says(Money.peso(t.month), "in " + mon, Says.PLAIN, -1, 0) : new Says(Money.peso(0), "", Says.ZERO, -1, 0);
        }
        if (!known) return new Says("", "", Says.ZERO, -1, 0);
        double fund = t.env.fund, left = Money.r2(t.env.left()), f = fund > 0 ? Math.max(0, Math.min(1, (fund - left) / fund)) : 1, a = fund > 0 ? Math.min(1 - f, add / fund) : 0;
        if (left < 0) return new Says(Money.peso(left), "over", Says.OVER, 1, 0);
        if (add > left) return new Says(Money.peso(add - left), "short", Says.SHORT, f, a);
        return new Says(Money.peso(left), "left", Says.PLAIN, f, a);
    }
}
