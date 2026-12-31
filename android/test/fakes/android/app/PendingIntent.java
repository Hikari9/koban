package android.app;
public class PendingIntent { public static final int FLAG_UPDATE_CURRENT = 1, FLAG_IMMUTABLE = 2; public final android.content.Intent i; public android.content.IntentSender getIntentSender() { return null; } PendingIntent(android.content.Intent i) { this.i = i; }
    public static PendingIntent getBroadcast(android.content.Context c, int r, android.content.Intent i, int f) { return new PendingIntent(i); } public static PendingIntent getActivity(android.content.Context c, int r, android.content.Intent i, int f) { return new PendingIntent(i); } }
