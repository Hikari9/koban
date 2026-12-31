package android.appwidget;
import java.util.*; import android.widget.RemoteViews; import android.os.Bundle;
public class AppWidgetManager { public static final String EXTRA_APPWIDGET_ID = "appWidgetId", OPTION_APPWIDGET_MIN_WIDTH = "a", OPTION_APPWIDGET_MAX_WIDTH = "b", OPTION_APPWIDGET_MIN_HEIGHT = "c", OPTION_APPWIDGET_MAX_HEIGHT = "d";
    public static final AppWidgetManager ONE = new AppWidgetManager(); public final Map<Integer, RemoteViews> out = new HashMap<>(); public final Bundle opts = new Bundle(); public int updates;
    public static AppWidgetManager getInstance(android.content.Context c) { return ONE; } public Bundle getAppWidgetOptions(int id) { return opts; } public Class<?> kind; public AppWidgetProviderInfo getAppWidgetInfo(int id) { if (id != 8) return null; AppWidgetProviderInfo i = new AppWidgetProviderInfo(); i.provider = new android.content.ComponentName(null, kind); return i; }
    int n; public int[] getAppWidgetIds(android.content.ComponentName c) { return n++ % 3 == 0 ? new int[] {7} : new int[0]; }
    public void updateAppWidget(int id, RemoteViews v) { out.put(id, v); updates++; } }
