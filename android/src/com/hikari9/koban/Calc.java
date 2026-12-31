package com.hikari9.koban;

/** The pocket calculator behind the amount: type 120+85, see 205, carry on. Times and divide go first. */
final class Calc {
    static final String DEL = "\u232b", PLUS = "+", MINUS = "\u2212", TIMES = "\u00d7", OVER = "\u00f7", EQ = "=";
    private static final String OPS = PLUS + MINUS + TIMES + OVER;
    String typed = "";
    /** The last key was =, so the next digit starts a new amount. */
    boolean fresh;

    void press(String k) {
        if (k.equals(DEL)) {
            if (typed.length() > 0) typed = fresh ? "" : typed.substring(0, typed.length() - 1);
            fresh = false;
            return;
        }
        if (k.equals(EQ)) {
            if (!hasOp()) return;
            double v = value();
            typed = v > 0 ? plain(v) : "";
            fresh = v > 0;
            return;
        }
        if (OPS.contains(k)) {
            fresh = false;
            while (typed.length() > 0 && (OPS.indexOf(last()) >= 0 || last() == '.')) typed = typed.substring(0, typed.length() - 1);
            if (typed.length() > 0 && typed.length() < 40) typed += k;
            return;
        }
        if (fresh) { typed = ""; fresh = false; }
        String n = typed.substring(start());
        String next = key(n, k);
        if (typed.length() < 40) typed = typed.substring(0, start()) + next;
    }

    private char last() { return typed.charAt(typed.length() - 1); }

    /** Where the number being typed begins. */
    private int start() {
        int i = typed.length();
        while (i > 0 && OPS.indexOf(typed.charAt(i - 1)) < 0) i--;
        return i;
    }

    boolean hasOp() {
        for (int i = 0; i < typed.length(); i++) if (OPS.indexOf(typed.charAt(i)) >= 0) return true;
        return false;
    }

    /** Pesos to the centavo. A sum that is unfinished counts as far as it goes; one that makes no sense is 0. */
    double value() {
        double sum = 0, term = 0;
        char op = '+';
        boolean minus = false;
        int from = 0;
        for (int i = 0; i <= typed.length(); i++) {
            if (i < typed.length() && OPS.indexOf(typed.charAt(i)) < 0) continue;
            if (i > from) {
                double n = value(typed.substring(from, i));
                if (op == '+' || op == '\u2212') {
                    sum += minus ? -term : term;
                    term = n;
                    minus = op == '\u2212';
                } else if (op == '\u00d7') term *= n;
                else term /= n;
            }
            if (i < typed.length()) op = typed.charAt(i);
            from = i + 1;
        }
        sum += minus ? -term : term;
        return Double.isNaN(sum) || Double.isInfinite(sum) || Math.abs(sum) >= 1e9 ? 0 : Math.round(sum * 100) / 100d;
    }

    static String plain(double v) { return Money.pesoExact(v).substring(1).replace(",", ""); }

    /** What was typed, with thousands separators. */
    String shown() {
        StringBuilder s = new StringBuilder();
        int from = 0;
        for (int i = 0; i <= typed.length(); i++) {
            if (i < typed.length() && OPS.indexOf(typed.charAt(i)) < 0) continue;
            if (i > from) {
                String n = typed.substring(from, i);
                s.append(pretty(n, value(n)));
            }
            if (i < typed.length()) s.append(typed.charAt(i));
            from = i + 1;
        }
        return s.length() == 0 ? "0" : s.toString();
    }

    // ---- one number as it is typed ----

    static String key(String s, String k) {
        if (k.equals("\u232b")) return s.length() == 0 ? s : s.substring(0, s.length() - 1);
        if (k.equals(".")) return s.contains(".") ? s : s.length() == 0 ? "0." : s + ".";
        if (s.matches(".*\\.\\d\\d") || s.replace(".", "").length() >= 8) return s;
        return (s.equals("0") ? "" : s) + k;
    }

    static double value(String s) { return s.length() == 0 || s.equals(".") ? 0 : Double.parseDouble(s); }

    /** Keeps typed zeros after the point, so 12.50 reads as typed. */
    static String pretty(String s, double v) {
        int dot = s.indexOf('.');
        String whole = Money.pesoExact(Math.floor(v)).substring(1);
        return dot < 0 ? whole : whole + s.substring(dot);
    }
}
