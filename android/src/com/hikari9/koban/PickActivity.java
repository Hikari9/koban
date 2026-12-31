package com.hikari9.koban;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.LinearLayout;
import java.util.List;

/** Picks the workspace a widget shows, when it is added and again when its name is tapped. */
public final class PickActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        final int id = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0);
        final Intent result = new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        setResult(RESULT_CANCELED, result);
        if (id == 0) { finish(); return; }
        final Store s = new Store(this);
        List<People.Space> all = People.spaces(s.config());
        if (s.signedIn() && s.config() != null && all.size() == 1) { choose(s, id, all.get(0).k, result); return; } // one budget: nothing to pick
        Ui u = new Ui(this);
        LinearLayout l = u.column();
        l.setBackground(u.card(Ui.CREAM, 26, false));
        l.setPadding(u.px(20), u.px(22), u.px(20), u.px(20));
        l.addView(u.text("Show which budget?", Pen.DISPLAY, 22, Painter.INK));
        int[] tint = {Painter.LIME, Painter.SKY, Painter.PINK, Painter.BUTTER, Painter.WHITE};
        for (int i = 0; i < all.size(); i++) {
            final String ws = all.get(i).k;
            u.add(l, u.button(all.get(i).n, tint[Math.min(i, tint.length - 1)], Painter.INK, new View.OnClickListener() {
                @Override public void onClick(View v) { choose(s, id, ws, result); }
            }), i == 0 ? 18 : 10);
        }
        if (!s.signedIn()) {
            u.add(l, u.text("Open the Koban app to sign in, so the widget can show your numbers.", Pen.BODY, 14, Painter.MUTE), 16);
        }
        setContentView(l);
        getWindow().setLayout(Math.min(u.px(360), getResources().getDisplayMetrics().widthPixels - u.px(40)), -2);
    }

    private void choose(Store s, int id, String ws, Intent result) {
        s.ws(id, ws);
        KobanWidget.update(this, id);
        Sync.kick(this);
        setResult(RESULT_OK, result);
        finish();
    }
}
