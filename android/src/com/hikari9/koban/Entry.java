package com.hikari9.koban;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONObject;

/** What the entry screen holds. Step one is the amount; step two is the page of cards, where a tap saves. */
final class Entry {
    /** The entry the last tap saved, while its bar shows. */
    static final class Did {
        JSONObject row;
        String cat, note = "", more = "";
        double v;
        /** The note is being typed. */
        boolean noting;
    }

    int step = 1;
    boolean income, finding;
    String query = "", day = "Today", msg = "", wait = "";
    /** The envelope whose button opened the screen, or null. */
    String from;
    final Calc calc = new Calc();
    Tiles tiles;
    Did did;

    double value() { return Math.max(0, calc.value()); }

    /** What the bars show on top of what is used: this amount, until it is saved. */
    double add() { return step == 2 && did == null ? value() : 0; }

    Tiles.Says says(Tiles.Tile t) { return tiles.says(t, add()); }

    /** The part to give first, as the website reminds on income. */
    String tithe() { return income && value() > 0 ? tithe(value()) : ""; }

    private String tithe(double v) { return "Tithe first: " + Money.cents(v * tiles.tithe / 100) + " to give"; }

    /** The cards that fit what was typed in Find. */
    List<Tiles.Tile> shown() {
        String q = finding ? query.trim().toLowerCase(Locale.US) : "";
        if (q.length() == 0) return tiles.cards;
        List<Tiles.Tile> out = new ArrayList<Tiles.Tile>();
        for (Tiles.Tile t : tiles.cards) if (t.cat.l.toLowerCase(Locale.US).contains(q)) out.add(t);
        return out;
    }

    boolean mine(Tiles.Tile t) { return from != null && from.equals(t.cat.env); }

    /** The row above the cards: the envelope's own categories when it started from one, then the latest. */
    List<Tiles.Tile> quick() {
        Set<Tiles.Tile> out = new LinkedHashSet<Tiles.Tile>();
        if (income) return new ArrayList<Tiles.Tile>();
        for (Tiles.Tile t : tiles.cards) if (mine(t)) out.add(t);
        for (String c : tiles.latest) out.add(tiles.find(c));
        return new ArrayList<Tiles.Tile>(out);
    }

    /** What the Saved bar says about money now. */
    String after() {
        if (income) return tithe(did.v);
        Tiles.Tile t = tiles.find(did.cat);
        if (t == null) return "";
        if (t.env == null) return tiles.knownMonth ? Money.peso(t.month) + " spent in " + tiles.month : "";
        Tiles.Says s = says(t);
        if (s.t.length() == 0) return "";
        return s.kind == Tiles.Says.OVER ? t.env.n + " is " + s.t + " over" : s.t + " left in " + t.env.n;
    }
}
