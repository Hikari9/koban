package com.hikari9.koban;

/** Text helpers over a Pen. DM Sans has no peso sign, so that one glyph always comes from the display font. */
final class Type {
    private final Pen p;

    Type(Pen p) { this.p = p; }

    void text(String s, float x, float y, int font, float size, int color) {
        int from = 0;
        for (int i = 0; i <= s.length(); i++) {
            boolean peso = i < s.length() && s.charAt(i) == '\u20b1';
            if (i < s.length() && !peso) continue;
            if (i > from) {
                String run = s.substring(from, i);
                p.text(run, x, y, font, size, color);
                x += p.width(run, font, size);
            }
            if (peso) {
                p.text("\u20b1", x, y, Pen.DISPLAY, size, color);
                x += p.width("\u20b1", Pen.DISPLAY, size);
            }
            from = i + 1;
        }
    }

    float width(String s, int font, float size) {
        float t = 0;
        int from = 0;
        for (int i = 0; i <= s.length(); i++) {
            boolean peso = i < s.length() && s.charAt(i) == '\u20b1';
            if (i < s.length() && !peso) continue;
            if (i > from) t += p.width(s.substring(from, i), font, size);
            if (peso) t += p.width("\u20b1", Pen.DISPLAY, size);
            from = i + 1;
        }
        return t;
    }

    float fit(String s, int font, float size, float max, float min) {
        while (size > min && width(s, font, size) > max) size -= .5f;
        return size;
    }

    String clip(String s, int font, float size, float max) {
        if (width(s, font, size) <= max) return s;
        while (s.length() > 1 && width(s + "\u2026", font, size) > max) s = s.substring(0, s.length() - 1);
        return s.trim() + "\u2026";
    }

    /** One line, or two broken at a space. */
    String[] wrap(String s, int font, float size, float max) {
        if (width(s, font, size) <= max) return new String[] {s};
        int cut = -1;
        for (int i = s.indexOf(' '); i > 0; i = s.indexOf(' ', i + 1)) if (width(s.substring(0, i), font, size) <= max) cut = i;
        if (cut < 0) return new String[] {clip(s, font, size, max)};
        return new String[] {s.substring(0, cut), clip(s.substring(cut + 1), font, size, max)};
    }
}
