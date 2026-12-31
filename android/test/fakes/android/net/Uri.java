package android.net;
public class Uri {
    final String s; Uri(String s) { this.s = s; }
    public static Uri parse(String s) { return new Uri(s); } public static String encode(String s) { return s.replace(" ", "%20"); }
    public String getScheme() { return java.net.URI.create(s).getScheme(); } public String getHost() { return java.net.URI.create(s).getHost(); }
    public String getQueryParameter(String k) { String q = java.net.URI.create(s).getQuery(); if (q != null) for (String p : q.split("&")) if (p.startsWith(k + "=")) return p.substring(k.length() + 1); return null; }
    public String toString() { return s; }
}
