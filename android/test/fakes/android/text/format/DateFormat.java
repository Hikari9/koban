package android.text.format;
public class DateFormat { public static java.text.DateFormat getTimeFormat(android.content.Context c) { return new java.text.SimpleDateFormat("h:mm a", java.util.Locale.US); } public static CharSequence format(CharSequence f, long t) { return new java.text.SimpleDateFormat(f.toString(), java.util.Locale.US).format(new java.util.Date(t)); } }
