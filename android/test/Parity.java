package com.hikari9.koban;

import java.nio.file.*;
import org.json.*;

/** Reads plans and entries, one case a line, and prints what the app makes of each. test/parity.js compares that with the website. */
public class Parity {
    public static void main(String[] a) throws Exception {
        StringBuilder out = new StringBuilder();
        for (String line : Files.readAllLines(Paths.get(a[0]))) {
            JSONObject c = new JSONObject(line), cfg = c.getJSONObject("cfg"), o = new JSONObject(), weeks = new JSONObject();
            long today = Money.day(c.getString("today")), m = Money.monday(today);
            JSONArray all = c.getJSONArray("rows"), rows = new JSONArray(); // only what the phone would have fetched
            for (int i = 0; i < all.length(); i++) {
                long d = Money.day(all.getJSONObject(i).getString("d"));
                if (d >= Money.since(cfg, today) && d <= Money.until(today)) rows.put(all.get(i));
            }
            Money.Book b = new Money.Book(cfg, rows, c.optJSONArray("pending"), today);
            for (long w = m - 56; w <= m; w += 7) {
                JSONObject one = new JSONObject();
                for (People.Space s : People.spaces(cfg)) {
                    String ws = s.k; Money.Week k = b.week(ws, w == m ? today : w);
                    one.put("ws " + ws, Money.r2(k.left()));
                    for (Money.Env e : k.envs) one.put(e.k, new JSONArray().put(Money.r2(e.fund)).put(Money.r2(e.carried)).put(Money.r2(e.moved)).put(Money.r2(e.spent)));
                }
                weeks.put(Money.iso(w), one);
            }
            for (int k = 0; k < 2; k++) { // the cards of the entry screen, with 100 typed: name, what it says, the two parts of its bar
                Tiles t = new Tiles(cfg, rows, c.optJSONArray("pending"), k == 1, today, today);
                JSONArray cards = new JSONArray();
                for (Tiles.Tile q : t.cards) { Tiles.Says s = t.says(q, 100); cards.put(new JSONArray().put(q.cat.n).put(s.all()).put(Math.round(s.f * 100)).put(Math.round(s.a * 100)).put(String.format("#%06x", q.cat.color & 0xffffff))); }
                o.put(k == 1 ? "inc" : "exp", cards).put(k == 1 ? "none" : "latest", new JSONArray(t.latest));
            }
            JSONArray who = new JSONArray(); for (People.Space s : People.spaces(cfg)) who.put(new JSONArray().put(s.k).put(s.n).put(s.of).put(People.place(cfg, s.k))); o.put("who", who).put("others", new JSONArray(People.others(cfg)));
            java.util.List<Repeats.Tx> tx = Repeats.entries(rows, c.optJSONArray("pending"));
            Repeats r = new Repeats(cfg.optJSONArray("rep"), tx, Money.since(cfg, today), today);
            o.put("weeks", weeks).put("dup", new JSONArray(new java.util.TreeSet<String>(r.dup))).put("bill", new JSONArray(new java.util.TreeSet<String>(r.bill)));
            out.append(o).append('\n');
        }
        System.out.write(out.toString().getBytes("UTF-8"));
        System.out.flush();
    }
}
