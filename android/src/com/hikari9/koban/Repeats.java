package com.hikari9.koban;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Which entries the envelopes leave out because of a repeat: monthly and yearly bills, and the second copy of one payment.
 * The same rules as fits(), matchUp() and RX() in the website's app.js, with the same names. Only reads: the website logs repeats.
 */
final class Repeats {
    /** An entry, with its day as a number. */
    static final class Tx {
        String id, cat, note;
        long d;
        double a;
        boolean php;
    }

    private static final class Occ {
        JSONObject r;
        long d;
        String key;
        double x;
        Tx t, twin, maybe;
        boolean own;
    }

    private static final class Near {
        int f;
        long gap;
        Occ o;
        Tx t;
    }

    /** Ids of second copies, never counted, and of bills, which stay out of the weekly envelopes. */
    final Set<String> dup = new HashSet<String>(), bill = new HashSet<String>();

    /** Entries in the website's order: by date, then id, then what still waits on this phone. */
    static List<Tx> entries(JSONArray rows, JSONArray pending) {
        List<Tx> out = new ArrayList<Tx>();
        Set<String> seen = new HashSet<String>();
        for (int pass = 0; pass < 2; pass++) {
            JSONArray a = pass == 0 ? rows : pending;
            for (int i = 0; a != null && i < a.length(); i++) {
                JSONObject r = a.optJSONObject(i);
                if (r == null) continue;
                Tx t = new Tx();
                t.id = r.optString("id");
                if (t.id.length() > 0 && !seen.add(t.id)) continue;
                if (!Money.dated(r.optString("d"))) continue; // it belongs to no week
                t.d = Money.day(r.optString("d"));
                t.cat = r.optString("cat");
                t.note = words(r.isNull("note") ? "" : r.optString("note"));
                t.a = Money.num(r, "amount");
                t.php = "PHP".equals(r.optString("cur", "PHP"));
                out.add(t);
            }
            if (pass == 0) Collections.sort(out, new Comparator<Tx>() {
                @Override public int compare(Tx a, Tx b) { return a.d != b.d ? (a.d < b.d ? -1 : 1) : a.id.compareTo(b.id); }
            });
        }
        return out;
    }

    /** from: the first day whose entries this phone surely holds. */
    Repeats(JSONArray rep, List<Tx> all, long from, long today) {
        if (rep == null || rep.length() == 0) return;
        List<JSONObject> rules = new ArrayList<JSONObject>();
        long a = Long.MAX_VALUE;
        for (int i = 0; i < rep.length(); i++) {
            JSONObject r = rep.optJSONObject(i);
            if (r == null || !Money.dated(r.optString("on"))) continue;
            rules.add(r);
            a = Math.min(a, Money.day(r.optString("on")));
        }
        if (rules.isEmpty()) return;
        a = Math.max(a, from + 20);
        long b = today + 62;
        Map<String, Tx> byId = new HashMap<String, Tx>();
        Map<String, List<Tx>> pool = new HashMap<String, List<Tx>>(), names = new HashMap<String, List<Tx>>();
        for (Tx t : all) {
            byId.put(t.id, t);
            if (t.d < a - 20 || t.d > b + 20) continue;
            put(pool, t.cat, t);
            if (t.note.length() > 0) put(names, t.note, t);
        }
        List<Occ> out = new ArrayList<Occ>();
        Map<String, Occ> took = new HashMap<String, Occ>();
        for (JSONObject r : rules) {
            for (long d : dates(r, a, b)) {
                Occ o = new Occ();
                o.r = r;
                o.d = d;
                o.key = Money.iso(d);
                String id = "r_" + r.optString("k") + "_" + o.key.replace("-", "");
                if (yes(r.optJSONObject("skip"), o.key) && !byId.containsKey(id)) continue;
                o.x = amount(r, d, o.key);
                o.t = byId.get(id);
                o.own = o.t != null;
                if (o.t == null) o.t = byId.get(at(r, "link", o.key));
                if (o.t != null) took.put(o.t.id, o);
                out.add(o);
            }
        }
        for (Occ o : out) {
            Tx t = o.own ? byId.get(at(o.r, "same", o.key)) : null;
            if (t != null && !took.containsKey(t.id) && !yes(o.r.optJSONObject("two"), t.id)) { o.twin = t; took.put(t.id, o); }
        }
        List<Near> near = new ArrayList<Near>();
        for (Occ o : out) {
            if (o.t != null && !o.own) continue;
            double x = o.own ? o.t.a : o.x;
            Set<Tx> may = new LinkedHashSet<Tx>();
            add(may, pool.get(o.r.optString("cat")));
            add(may, names.get(words(text(o.r, "note"))));
            add(may, names.get(words(text(o.r, "n"))));
            for (Tx t : may) {
                if (took.containsKey(t.id) || t.id.startsWith("r_")) continue;
                int f = fits(o.r, o.d, x, t, o.own);
                if (f == 0) continue;
                Near n = new Near();
                n.f = f;
                n.gap = Math.abs(t.d - o.d);
                n.o = o;
                n.t = t;
                near.add(n);
            }
        }
        Collections.sort(near, new Comparator<Near>() {
            @Override public int compare(Near p, Near q) { return p.f != q.f ? q.f - p.f : p.gap < q.gap ? -1 : p.gap > q.gap ? 1 : 0; }
        });
        for (Near n : near) {
            Occ o = n.o;
            if (took.containsKey(n.t.id) || o.twin != null || o.maybe != null || (o.t != null && !o.own)) continue;
            if (o.own) o.twin = n.t; else if (n.f == 2) o.t = n.t; else o.maybe = n.t;
            took.put(n.t.id, o);
        }
        for (Map.Entry<String, Occ> e : took.entrySet()) {
            Occ o = e.getValue();
            String id = e.getKey();
            boolean twin = o.twin != null && o.twin.id.equals(id);
            if (monthly(o.r) && (twin || o.t != null && o.t.id.equals(id))) bill.add(id);
            if (twin) dup.add(id);
        }
    }

    /** Is entry t the payment that rule r expects on day d, for amount x? 2 yes, 1 maybe, 0 no. */
    private static int fits(JSONObject r, long d, double x, Tx t, boolean typed) {
        if (!t.php || t.a * x <= 0 || yes(r.optJSONObject("two"), t.id)) return 0;
        long gap = Math.abs(t.d - d);
        boolean wk = !monthly(r), vary = yes(r, "vary"), named = false, near = false;
        String n = t.note;
        for (String y : new String[] {words(text(r, "note")), words(text(r, "n"))}) {
            if (y.length() == 0) continue;
            named |= n.equals(y);
            near |= y.contains(n) || n.contains(y);
        }
        named &= n.length() > 0;
        boolean other = n.length() > 0 && !near, cat = t.cat.equals(r.optString("cat")), exact = Math.abs(t.a - x) < .005;
        if (gap <= 3 && (named || cat && !other) && (exact || vary && named && !typed)) return 2;
        if (named && gap <= (wk ? 3 : vary ? 14 : 7)) return 1;
        if (cat && exact && gap <= (wk || other ? 3 : 7)) return 1;
        return 0;
    }

    private static boolean monthly(JSONObject r) { return "mo".equals(r.optString("every")) || "yr".equals(r.optString("every")); }

    /** The rule's dates from a to b. */
    static List<Long> dates(JSONObject r, long a, long b) {
        List<Long> out = new ArrayList<Long>();
        long on = Money.day(r.optString("on"));
        String every = r.optString("every"), end = text(r, "end");
        a = Math.max(a, on);
        if (Money.dated(end)) b = Math.min(b, Money.day(end));
        if ("wk".equals(every) || "2wk".equals(every)) {
            int s = "wk".equals(every) ? 7 : 14;
            for (long d = on + (a - on + s - 1) / s * s; d <= b; d += s) out.add(d);
            return out;
        }
        int day = r.optInt("day", 0), step = "yr".equals(every) ? 12 : 1;
        if (day == 0) day = (int) (on - Money.first(Money.month(on))) + 1;
        for (int m = Money.month(on); Money.first(m) <= b; m += step) {
            long d = Money.first(m) + Math.min(day, Money.first(m + 1) - Money.first(m)) - 1;
            if (d >= a && d <= b) out.add(d);
        }
        return out;
    }

    /** What the rule expects on a date: its own amount, one set for that date, or a month's total shared by its weekly dates. */
    private static double amount(JSONObject r, long d, String key) {
        JSONObject one = r.optJSONObject("one");
        if (one != null && !one.isNull(key)) return Money.num(one, key);
        double a = Money.num(r, "a");
        if (!yes(r, "split") || !"wk".equals(r.optString("every"))) return a;
        int m = Money.month(d), n = 0;
        long q = Money.first(m);
        for (q += (d - q) % 7; Money.month(q) == m; q += 7) n++;
        return Money.r2(a / n);
    }

    static String words(String s) { return s.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", " ").trim(); }

    private static String text(JSONObject o, String k) { return o.isNull(k) ? "" : o.optString(k); }

    private static String at(JSONObject r, String map, String key) {
        JSONObject o = r.optJSONObject(map);
        return o == null || o.isNull(key) ? "" : o.optString(key);
    }

    /** Set, and not to 0, false or nothing. */
    private static boolean yes(JSONObject o, String k) {
        if (o == null || o.isNull(k)) return false;
        Object v = o.opt(k);
        return v instanceof Boolean ? (Boolean) v : v instanceof Number ? ((Number) v).doubleValue() != 0 : String.valueOf(v).length() > 0;
    }

    private static void put(Map<String, List<Tx>> m, String k, Tx t) {
        List<Tx> l = m.get(k);
        if (l == null) m.put(k, l = new ArrayList<Tx>());
        l.add(t);
    }

    private static void add(Set<Tx> s, List<Tx> l) { if (l != null) s.addAll(l); }
}
