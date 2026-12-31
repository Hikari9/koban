package com.hikari9.koban;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Who shares the plan and which workspaces it has. The same as spacesOf(), orderOf() and othersOf() in the website's
 * app.js, where the rules are written down, so change both; test/parity.js compares them. No name is ever part of the app.
 */
final class People {
    static final String SHARED = "shared";

    /** A workspace: the key its envelopes and categories carry, its name, and the email of whose it is. */
    static final class Space {
        final String k, n, of;
        Space(String k, String n, String of) { this.k = k; this.n = n; this.of = of; }
    }

    private static final class Person {
        final String e, n;
        Person(String e, String n) { this.e = e; this.n = n; }
    }

    private People() {}

    /** Shared first. Never empty, also without a plan. */
    static List<Space> spaces(JSONObject cfg) {
        List<Space> out = new ArrayList<Space>();
        out.add(new Space(SHARED, "Shared", ""));
        if (cfg == null) return out;
        List<Person> all = people(cfg);
        JSONArray a = cfg.optJSONArray("spaces");
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            String k = o == null ? "" : text(o, "k"), n = o == null ? "" : text(o, "n");
            if (k.length() == 0) continue;
            if (k.equals(SHARED)) out.set(0, new Space(SHARED, n.length() == 0 ? "Shared" : n, ""));
            else if (find(out, k) == null) out.add(new Space(k, n.length() == 0 ? k : n, text(o, "of")));
        }
        for (String k : used(cfg)) {
            if (find(out, k) != null) continue;
            Person whose = null;
            for (Person p : all) if (whose == null && slug(k).length() > 0 && free(out, p) && slug(p.n).startsWith(slug(k))) whose = p;
            out.add(new Space(k, whose == null ? k.substring(0, 1).toUpperCase(Locale.US) + k.substring(1) : whose.n, whose == null ? "" : whose.e));
        }
        if (all.size() > 1) for (Person p : all) if (free(out, p)) out.add(new Space(key(p.n, out), p.n, p.e));
        return out;
    }

    static Space find(List<Space> all, String k) {
        for (Space s : all) if (s.k.equals(k)) return s;
        return null;
    }

    /** The names of everyone but the first, as plain words in small letters: a category called after one of them gets the heart and the pink. */
    static List<String> others(JSONObject cfg) {
        List<String> out = new ArrayList<String>();
        for (Person p : order(cfg)) out.add(words(p.n));
        if (!out.isEmpty()) out.remove(0);
        for (Iterator<String> i = out.iterator(); i.hasNext();) if (i.next().length() == 0) i.remove();
        return out;
    }

    /** The place of a workspace's owner among the people, which decides its colour: 0 is the first, -1 nobody's. */
    static int place(JSONObject cfg, String k) {
        Space s = find(spaces(cfg), k);
        List<Person> all = cfg == null ? new ArrayList<Person>() : order(cfg);
        for (int i = 0; s != null && i < all.size(); i++) if (all.get(i).e.equals(s.of)) return i;
        return -1;
    }

    /** Names in a sentence: "Shared, Ana and Ben". */
    static String list(List<Space> all) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < all.size(); i++) b.append(i == 0 ? "" : i == all.size() - 1 ? " and " : ", ").append(all.get(i).n);
        return b.toString();
    }

    static String words(String s) { return s.toLowerCase(Locale.US).replaceAll("[^a-z]+", " ").trim(); }

    /** True when a text, already as " plain words ", holds one of the names. */
    static boolean named(String words, List<String> names) {
        for (String n : names) if (words.contains(" " + n + " ")) return true;
        return false;
    }

    private static List<Person> people(JSONObject cfg) {
        List<Person> out = new ArrayList<Person>();
        JSONObject o = cfg.optJSONObject("people");
        if (o == null) return out;
        for (Iterator<?> i = o.keys(); i.hasNext();) {
            String e = String.valueOf(i.next()), n = text(o, e).trim();
            if (n.length() > 0) out.add(new Person(e, n));
        }
        Collections.sort(out, new Comparator<Person>() {
            @Override public int compare(Person a, Person b) { return a.e.compareTo(b.e); }
        });
        return out;
    }

    /** Everyone in the order of their workspaces. */
    private static List<Person> order(JSONObject cfg) {
        final List<Space> at = spaces(cfg);
        List<Person> out = people(cfg);
        Collections.sort(out, new Comparator<Person>() {
            @Override public int compare(Person a, Person b) { return place(a) - place(b); }
            private int place(Person p) {
                for (int i = 0; i < at.size(); i++) if (at.get(i).of.equals(p.e)) return i;
                return at.size();
            }
        });
        return out;
    }

    /** The workspace keys in use, in the order they are first met. */
    private static List<String> used(JSONObject cfg) {
        List<String> out = new ArrayList<String>();
        for (String list : new String[] {"env", "cats"}) {
            JSONArray a = cfg.optJSONArray(list);
            for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null) add(out, text(a.optJSONObject(i), "ws"));
        }
        JSONArray a = cfg.optJSONArray("auto");
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONArray x = a.optJSONArray(i);
            if (x != null && !x.isNull(3)) add(out, x.optString(3));
        }
        return out;
    }

    private static void add(List<String> out, String k) { if (k.length() > 0 && !out.contains(k)) out.add(k); }

    private static boolean free(List<Space> all, Person p) {
        for (Space s : all) if (s.of.equals(p.e)) return false;
        return true;
    }

    private static String key(String n, List<Space> all) {
        String s = slug(n).length() == 0 ? "person" : slug(n), k = s;
        for (int i = 2; find(all, k) != null; i++) k = s + i;
        return k;
    }

    private static String slug(String s) { return s.toLowerCase(Locale.US).replaceAll("[^a-z0-9]+", ""); }

    private static String text(JSONObject o, String k) { return o.isNull(k) ? "" : o.optString(k); }
}
