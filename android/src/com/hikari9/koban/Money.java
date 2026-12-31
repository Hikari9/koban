package com.hikari9.koban;

import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/** The same week maths as the website's renderWeek(), carry() and fund(): Monday to today, Manila time, pesos only. test/parity.js compares the two. */
final class Money {
    static final long DAY = 86400000L;
    static final long MANILA = 8 * 3600000L;

    static final class Env {
        String k, n, cat, w, ws, icon;
        /** cap is this week's budget, 0 for a paused envelope. fund is what it has for the week shown: that week's cap, carried and moved. */
        double cap, fund, carried, moved, spent;
        /** What is left for the week. Every screen and widget asks here. */
        double left() { return fund - spent; }
        boolean over() { return cap > 0 && spent > fund; }
        boolean near() { return cap > 0 && !over() && spent >= .8 * fund; }
        double used() { return share(spent); }
        /** How full the bar is once this much is spent. */
        double share(double s) { return cap <= 0 ? 0 : fund <= 0 ? 1 : Math.max(0, Math.min(1, s / fund)); }
        String extra() { return Money.extra(carried, moved); }
    }

    static final class Week {
        String ws;
        double fund, carried, moved, spent;
        int daysLeft;
        /** Envelopes with a cap, in plan order. Paused ones (cap 0) only count toward spent, as on the website. */
        final List<Env> envs = new ArrayList<Env>();
        double left() { return fund - spent; }
        double used() { return fund > 0 ? Math.max(0, Math.min(1, spent / fund)) : (spent > 0 || fund < 0 ? 1 : 0); }
        String extra() { return Money.extra(carried, moved); }
        Env find(String k) {
            for (Env e : envs) if (e.k.equals(k)) return e;
            return null;
        }
    }

    static final class Cat {
        String n, l, ws, icon, wallet = "", env = "";
        int color, used;
    }

    private Money() {}

    static long today(long now) { return (now + MANILA) / DAY; }

    /** Monday of the week that holds this day. Day 0 (Jan 1, 1970) was a Thursday. */
    static long monday(long day) { return day - (day + 3) % 7; }

    static String iso(long day) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(day * DAY));
    }

    static String shortDay(long day) {
        SimpleDateFormat f = new SimpleDateFormat("EEE, MMM d", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(day * DAY));
    }

    /** The day number of a date like 2026-12-28. */
    static long day(String iso) {
        int y = Integer.parseInt(iso.substring(0, 4)), m = Integer.parseInt(iso.substring(5, 7));
        return first(y * 12 + m - 1) + Integer.parseInt(iso.substring(8, 10)) - 1;
    }

    /** The month a day is in, counted from year 0. */
    static int month(long day) {
        int m = (int) Math.floor(day / 30.436875) + 1970 * 12;
        while (first(m) > day) m--;
        while (first(m + 1) <= day) m++;
        return m;
    }

    /** The day number of the 1st of a month. */
    static long first(int month) {
        int m = month % 12, y = month / 12 - (m < 2 ? 1 : 0), n = m < 2 ? m + 10 : m - 2; // years that start in March
        return 365L * y + y / 4 - y / 100 + y / 400 + (153 * n + 2) / 5 - 719468;
    }

    static boolean dated(String iso) { return iso.matches("\\d{4}-\\d\\d-\\d\\d"); }

    /** Where carrying over starts, or null when it is not on. */
    private static JSONObject roll(JSONObject cfg) {
        JSONObject o = cfg.optJSONObject("roll");
        return o != null && dated(o.optString("from")) ? o : null;
    }

    static double r2(double v) { return Math.round(v * 100) / 100.0; }

    /** The first day of entries the numbers need: 60 days for the entry screen, or the start of carrying over when that is earlier. The 45 days before it settle which repeats its first entries belong to. */
    static long since(JSONObject cfg, long today) {
        JSONObject roll = roll(cfg);
        return (roll == null ? today - 60 : Math.min(today - 60, day(roll.optString("from")))) - 45;
    }

    /** The last day: a payment made early can belong to a repeat that is still to come, so planned entries count here too. */
    static long until(long today) { return today + 82; }

    static Week week(JSONObject cfg, JSONArray rows, JSONArray pending, String ws, long now) {
        return week(cfg, rows, pending, ws, today(now), today(now));
    }

    static Week week(JSONObject cfg, JSONArray rows, JSONArray pending, String ws, long day, long today) {
        return new Book(cfg, rows, pending, today).week(ws, day);
    }

    /** The plan and the entries, ready to be added up: which entries count, and in which envelope. */
    static final class Book {
        private final JSONObject cfg, roll;
        private final long today, monday, from;
        private final List<Repeats.Tx> all;
        private final Repeats rep;
        private final Map<String, JSONObject> cats = new HashMap<String, JSONObject>();
        private final List<String> others;
        /** Spent by envelope and Monday, for the weeks before this one. */
        private final Map<String, Double> past = new HashMap<String, Double>();

        Book(JSONObject cfg, JSONArray rows, JSONArray pending, long today) {
            this.cfg = cfg;
            this.today = today;
            others = People.others(cfg);
            monday = Money.monday(today);
            roll = roll(cfg);
            from = roll == null ? Long.MAX_VALUE : Money.day(roll.optString("from"));
            JSONArray ca = cfg.optJSONArray("cats");
            for (int i = 0; ca != null && i < ca.length(); i++) {
                JSONObject o = ca.optJSONObject(i);
                if (o != null) cats.put(o.optString("n"), o);
            }
            all = Repeats.entries(rows, pending);
            rep = new Repeats(cfg.optJSONArray("rep"), all, since(cfg, today), today);
            for (Repeats.Tx t : all) {
                if (t.d < from || t.d >= monday || !spends(t)) continue;
                String q = env(t) + "/" + Money.monday(t.d);
                Double was = past.get(q);
                past.put(q, (was == null ? 0 : was) - t.a);
            }
        }

        private boolean spends(Repeats.Tx t) { return t.a < 0 && t.php && !rep.dup.contains(t.id); }

        /** The envelope an entry comes out of. Monthly bills come out of none. */
        private String env(Repeats.Tx t) {
            JSONObject c = cats.get(t.cat);
            return c == null || rep.bill.contains(t.id) ? "" : c.optString("env");
        }

        private boolean rolls(long w) { return w >= from && w <= monday; }

        /** The cap in force in the week of Monday w. */
        private double cap(JSONObject e, long w) {
            JSONArray caps = e.optJSONArray("caps");
            if (w >= monday || caps == null) return num(e, "cap");
            double c = 0;
            String on = iso(w);
            for (int i = 0; i < caps.length(); i++) {
                JSONArray x = caps.optJSONArray(i);
                if (x != null && x.optString(0).compareTo(on) <= 0) c = x.isNull(1) ? 0 : x.optDouble(1, 0);
            }
            return c;
        }

        private double moved(JSONObject e, long w) {
            JSONObject adj = e.optJSONObject("adj");
            return adj == null || !rolls(w) ? 0 : num(adj, iso(w));
        }

        /** What earlier weeks left over, or went over by. A paused week starts again from nothing. */
        private double carried(JSONObject e, long w) {
            if (!rolls(w)) return 0;
            JSONObject c0 = roll.optJSONObject("c");
            double c = c0 == null ? 0 : num(c0, e.optString("k"));
            for (long q = from; q < w; q += 7) {
                double p = cap(e, q);
                Double s = past.get(e.optString("k") + "/" + q);
                c = p == 0 ? 0 : r2(c + p + moved(e, q) - (s == null ? 0 : s));
            }
            return c;
        }

        /** What each category came to in the month of a day, up to today when that is this month. */
        Map<String, Double> month(long day, boolean income) {
            int m = Money.month(day);
            long a = first(m), z = m == Money.month(today) ? Math.max(today, day) : first(m + 1) - 1;
            Map<String, Double> sum = new HashMap<String, Double>();
            for (Repeats.Tx t : all) {
                if (t.d < a || t.d > z || !t.php || rep.dup.contains(t.id) || t.a < 0 == income) continue;
                Double was = sum.get(t.cat);
                sum.put(t.cat, (was == null ? 0 : was) + Math.abs(t.a));
            }
            return sum;
        }

        /** The week that holds a day: this week up to today, any other week whole, as the website's spentIn() counts it. */
        Week week(String ws, long day) {
            Week w = new Week();
            w.ws = ws;
            long m = Money.monday(day), t = m == monday && day <= today ? today : m + 6;
            w.daysLeft = (int) (m + 7 - t);
            Map<String, Env> by = new HashMap<String, Env>();
            JSONArray env = cfg.optJSONArray("env");
            for (int i = 0; env != null && i < env.length(); i++) {
                JSONObject o = env.optJSONObject(i);
                if (o == null || !ws.equals(orShared(o.optString("ws")))) continue;
                Env e = new Env();
                e.k = o.optString("k");
                e.n = o.optString("n");
                e.cat = o.optString("cat");
                e.w = o.optString("w");
                e.ws = ws;
                e.cap = Math.max(0, num(o, "cap"));
                double then = cap(o, m);
                if (then != 0) {
                    e.carried = carried(o, m);
                    e.moved = moved(o, m);
                    e.fund = r2(then + e.carried + e.moved);
                }
                by.put(e.k, e);
                w.fund += e.fund;
                w.carried += e.carried;
                w.moved += e.moved;
                if (e.cap > 0) w.envs.add(e);
            }
            for (Env e : w.envs) {
                JSONObject o = cats.get(e.cat);
                e.icon = Icons.pick(e.n, e.cat, o == null ? "" : o.optString("grp"), false, others);
            }
            for (Repeats.Tx x : all) {
                if (x.d < m || x.d > t || !spends(x)) continue;
                JSONObject c = cats.get(x.cat);
                Env e = c == null || !ws.equals(orShared(c.optString("ws"))) ? null : by.get(env(x));
                if (e == null) continue;
                e.spent -= x.a;
                w.spent -= x.a;
            }
            return w;
        }
    }

    /** Income categories for a workspace; every income category when the workspace has none. */
    static List<Cat> income(JSONObject cfg, String ws) {
        List<Cat> mine = new ArrayList<Cat>(), all = new ArrayList<Cat>();
        List<String> others = People.others(cfg);
        JSONArray inc = cfg.optJSONArray("inc"), cats = cfg.optJSONArray("cats");
        for (int i = 0; inc != null && i < inc.length(); i++) {
            for (int j = 0; cats != null && j < cats.length(); j++) {
                JSONObject o = cats.optJSONObject(j);
                if (o == null || !o.optString("n").equals(inc.optString(i))) continue;
                Cat c = new Cat();
                c.n = o.optString("n");
                c.l = o.optString("l", c.n);
                c.ws = orShared(o.optString("ws"));
                c.icon = Icons.pick(c.l, c.n, o.optString("grp"), true, others);
                all.add(c);
                if (c.ws.equals(ws)) mine.add(c);
            }
        }
        return mine.isEmpty() ? all : mine;
    }

    /** Every category for the calculator, the ones used most lately first, whichever workspace they belong to. */
    static List<Cat> choices(JSONObject cfg, JSONArray rows, boolean income) {
        java.util.Set<String> inc = new java.util.HashSet<String>();
        List<String> others = People.others(cfg);
        JSONArray in = cfg.optJSONArray("inc"), cats = cfg.optJSONArray("cats"), env = cfg.optJSONArray("env");
        for (int i = 0; in != null && i < in.length(); i++) inc.add(in.optString(i));
        Map<String, String> wallet = new HashMap<String, String>();
        for (int i = 0; env != null && i < env.length(); i++) {
            JSONObject o = env.optJSONObject(i);
            if (o != null) wallet.put(o.optString("k"), o.optString("w"));
        }
        final Map<String, Integer> used = new HashMap<String, Integer>();
        for (int i = 0; rows != null && i < rows.length(); i++) {
            JSONObject r = rows.optJSONObject(i);
            if (r == null) continue;
            Integer n = used.get(r.optString("cat"));
            used.put(r.optString("cat"), n == null ? 1 : n + 1);
        }
        List<Cat> out = new ArrayList<Cat>();
        for (int i = 0; cats != null && i < cats.length(); i++) {
            JSONObject o = cats.optJSONObject(i);
            if (o == null || inc.contains(o.optString("n")) != income) continue;
            Cat c = new Cat();
            c.n = o.optString("n");
            c.l = o.optString("l", c.n);
            c.ws = orShared(o.optString("ws"));
            String w = income ? null : wallet.get(o.optString("env"));
            c.wallet = w == null ? "" : w;
            c.env = income ? "" : o.optString("env");
            Integer times = used.get(c.n);
            c.used = times == null ? 0 : times;
            c.color = color(c.l, o.optString("grp"), others);
            c.icon = Icons.pick(c.l, c.n, o.optString("grp"), income, others);
            out.add(c);
        }
        java.util.Collections.sort(out, new java.util.Comparator<Cat>() {
            @Override public int compare(Cat a, Cat b) { return b.used - a.used; }
        });
        return out;
    }

    /** The phone surely holds entries from the last 60 days, so it can only say what is left for those weeks. */
    static boolean knows(long day, long today) { return day <= today && monday(day) >= today - 60; }

    // What a word in a category's name says about its colour, the same list as HUES in the website's app.js; the empty one stands for the other people's names. Anything else goes by the group.
    private static final String[][] HUES = {{"emergency w", "save"}, {"repair", "big"}, {"meals with", "food"}, {"", "wife"}, {"dates ", "wife"}, {"honeymoon", "travel"}, {"homeymoon", "travel"},
        {"wedding", "big"}, {"tuition", "big"}, {"coffee", "food"}, {"treat", "food"}, {"tip ", "give"}, {"tips ", "give"}, {"gift", "give"}, {"health", "life"}, {"salary", "save"}, {"stock", "save"},
        {"freelance", "subs"}, {"toiletr", "home"}};

    /** The colour of a category's card. */
    static int color(String label, String grp, List<String> others) {
        String t = " " + People.words(label) + " ";
        for (String[] h : HUES) if (h[0].length() == 0 ? People.named(t, others) : t.contains(" " + h[0])) return color(h[1]);
        return color(grp);
    }

    /** The website's colour for each group of categories. */
    static int color(String grp) {
        String[] g = {"home", "food", "car", "life", "give", "save", "wife", "subs", "travel", "big"};
        int[] c = {0xffc9e4ff, 0xffffc433, 0xff9fb0ff, 0xffffc9dd, 0xffffe9a8, 0xff19c58b, 0xffff9fbf, 0xffd9d2e6, 0xff8fdcff, 0xffff8a70};
        for (int i = 0; i < g.length; i++) if (g[i].equals(grp)) return c[i];
        return 0xffece6d6;
    }

    static String orShared(String s) { return s == null || s.length() == 0 || "null".equals(s) ? "shared" : s; }

    static double num(JSONObject o, String k) {
        double v = o.optDouble(k, 0);
        return Double.isNaN(v) ? 0 : v;
    }

    /** Whole pesos, no sign. */
    static String peso(double v) {
        return "\u20b1" + new DecimalFormat("#,##0", DecimalFormatSymbols.getInstance(Locale.US)).format(Math.round(Math.abs(v)));
    }

    /** Money from last week or moved between envelopes, in the website's words; nothing for less than half a peso. */
    static String extra(double carried, double moved) {
        String a = Math.abs(carried) < .5 ? "" : sign(carried) + " last week", b = Math.abs(moved) < .5 ? "" : sign(moved) + " moved";
        return a + (a.length() > 0 && b.length() > 0 ? ", " : "") + b;
    }

    private static String sign(double v) { return (v < 0 ? "\u2212" : "+") + peso(v); }

    /** Centavos only when there are some, and then both digits, as the website writes an amount that was typed. */
    static String cents(double v) {
        boolean whole = Math.round(Math.abs(v) * 100) % 100 == 0;
        return "\u20b1" + new DecimalFormat(whole ? "#,##0" : "#,##0.00", DecimalFormatSymbols.getInstance(Locale.US)).format(Math.abs(v));
    }

    static String pesoExact(double v) {
        return "\u20b1" + new DecimalFormat("#,##0.##", DecimalFormatSymbols.getInstance(Locale.US)).format(Math.abs(v));
    }

    static JSONObject entry(String cat, String wallet, double signed, String note, long day, long now, String rand) {
        JSONObject r = new JSONObject();
        try {
            r.put("id", "t" + Long.toString(now, 36) + rand);
            r.put("d", iso(day));
            r.put("cat", cat);
            r.put("amount", signed);
            r.put("note", note);
            r.put("account", wallet);
            r.put("cur", "PHP");
            r.put("orig", signed);
            r.put("source", "app");
        } catch (org.json.JSONException e) {
            throw new IllegalStateException(e);
        }
        return r;
    }

    /** Made-up plan and entries for trying the widget before signing in. */
    static JSONObject sampleConfig() {
        try {
            return new JSONObject("{\"people\":{\"one@example.com\":\"Sam\",\"two@example.com\":\"Maya\"},\"env\":["
                + "{\"k\":\"groc\",\"n\":\"Groceries\",\"cat\":\"g\",\"cap\":2000,\"ws\":\"shared\"},"
                + "{\"k\":\"car\",\"n\":\"Car & gas\",\"cat\":\"c\",\"cap\":1500,\"ws\":\"shared\"},"
                + "{\"k\":\"meal\",\"n\":\"Couple meals\",\"cat\":\"m\",\"cap\":1000,\"ws\":\"shared\"},"
                + "{\"k\":\"date\",\"n\":\"Dates\",\"cat\":\"d\",\"cap\":500,\"ws\":\"shared\"},"
                + "{\"k\":\"need\",\"n\":\"Needs\",\"cat\":\"n\",\"cap\":1000,\"ws\":\"sam\"},"
                + "{\"k\":\"fun\",\"n\":\"Guilt-free\",\"cat\":\"f\",\"cap\":500,\"ws\":\"sam\"},"
                + "{\"k\":\"aneed\",\"n\":\"Needs\",\"cat\":\"an\",\"cap\":1000,\"ws\":\"maya\"},"
                + "{\"k\":\"afun\",\"n\":\"Guilt-free\",\"cat\":\"af\",\"cap\":500,\"ws\":\"maya\"}],"
                + "\"cats\":[{\"n\":\"g\",\"l\":\"Groceries\",\"grp\":\"food\",\"env\":\"groc\"},{\"n\":\"c\",\"l\":\"Car & gas\",\"grp\":\"car\",\"env\":\"car\"},{\"n\":\"m\",\"l\":\"Couple meals\",\"grp\":\"food\",\"env\":\"meal\"},{\"n\":\"d\",\"l\":\"Dates\",\"grp\":\"life\",\"env\":\"date\"},"
                + "{\"n\":\"n\",\"l\":\"Commute\",\"grp\":\"car\",\"env\":\"need\",\"ws\":\"sam\"},{\"n\":\"f\",\"l\":\"Coffee\",\"grp\":\"life\",\"env\":\"fun\",\"ws\":\"sam\"},{\"n\":\"an\",\"l\":\"Maya needs\",\"grp\":\"food\",\"env\":\"aneed\",\"ws\":\"maya\"},{\"n\":\"af\",\"l\":\"Maya guilt-free\",\"grp\":\"life\",\"env\":\"afun\",\"ws\":\"maya\"},"
                + "{\"n\":\"sm\",\"l\":\"Solo meals\",\"grp\":\"food\",\"env\":\"need\",\"ws\":\"sam\"},{\"n\":\"mo\",\"l\":\"Movies\",\"grp\":\"life\",\"env\":\"fun\",\"ws\":\"sam\"},"
                + "{\"n\":\"b\",\"l\":\"Bills & home\",\"grp\":\"home\"},{\"n\":\"sub\",\"l\":\"Subscriptions\",\"grp\":\"subs\",\"ws\":\"sam\"},{\"n\":\"ti\",\"l\":\"Tithe\",\"grp\":\"give\"},{\"n\":\"tr\",\"l\":\"Out of town\",\"grp\":\"travel\"},{\"n\":\"sv\",\"l\":\"Insurance & savings\",\"grp\":\"save\"},"
                + "{\"n\":\"Salary\",\"l\":\"Salary\",\"env\":\"\",\"ws\":\"sam\"},{\"n\":\"Freelance\",\"l\":\"Freelance\"}],\"inc\":[\"Salary\",\"Freelance\"]}");
        } catch (org.json.JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    static JSONArray sampleRows(long now) {
        long m = monday(today(now));
        JSONArray a = new JSONArray();
        a.put(entry("g", "", -900, "", m, now, "s1"));
        a.put(entry("c", "", -300, "", m, now, "s2"));
        a.put(entry("m", "", -1250, "", m, now, "s3"));
        a.put(entry("n", "", -350, "", m, now, "s4"));
        a.put(entry("f", "", -450, "", m, now, "s5"));
        return a;
    }
}
