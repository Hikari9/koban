package android.widget;
import java.util.*;
public class RemoteViews { public final Map<Integer, android.app.PendingIntent> clicks = new LinkedHashMap<>(); public final Map<Integer, String> labels = new LinkedHashMap<>(); public final Map<Integer, int[]> pads = new LinkedHashMap<>(); public RemoteViews land, port;
    public RemoteViews(String p, int l) {} public RemoteViews(RemoteViews a, RemoteViews b) { land = a; port = b; }
    public void setImageViewBitmap(int i, android.graphics.Bitmap b) {} public void setViewVisibility(int i, int v) {} public void setViewPadding(int i, int l, int t, int r, int b) { pads.put(i, new int[] {l, t, r, b}); }
    public void setOnClickPendingIntent(int i, android.app.PendingIntent p) { clicks.put(i, p); } public void setContentDescription(int i, CharSequence s) { labels.put(i, s.toString()); } }
