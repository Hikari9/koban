package com.hikari9.koban;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;
import android.graphics.drawable.RippleDrawable;
import android.content.res.ColorStateList;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Koban's look for the few screens this app has: cream, ink outlines, hard shadows. */
final class Ui {
    static final int CREAM = 0xfffff6df;
    final Context c;
    final float d;

    Ui(Context c) { this.c = c; d = c.getResources().getDisplayMetrics().density; }

    int px(float dp) { return Math.round(dp * d); }

    Drawable card(int fill, float r, boolean shadow) {
        GradientDrawable g = shape(fill, r);
        g.setStroke(px(2), Painter.INK);
        if (!shadow) return g;
        LayerDrawable l = new LayerDrawable(new Drawable[] {shape(Painter.INK, r), g});
        l.setLayerInset(0, px(3), px(4), 0, 0);
        l.setLayerInset(1, 0, 0, px(3), px(4));
        return l;
    }

    GradientDrawable shape(int fill, float r) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setCornerRadius(px(r));
        return g;
    }

    TextView text(String s, int font, float sp, int color) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTypeface(AndroidPen.faces(c)[font], Typeface.NORMAL);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setIncludeFontPadding(false);
        t.setLineSpacing(0, 1.15f);
        return t;
    }

    TextView button(String s, int fill, int color, View.OnClickListener on) {
        TextView t = text(s, Pen.BOLD, 16, color);
        t.setGravity(Gravity.CENTER);
        t.setBackground(tap(card(fill, 16, true)));
        t.setPadding(px(16), px(14), px(19), px(18));
        t.setOnClickListener(on);
        role(t);
        return t;
    }

    TextView chip(String s, int fill, int color, View.OnClickListener on) {
        TextView t = text(s, Pen.BOLD, 14, color);
        t.setGravity(Gravity.CENTER);
        t.setSingleLine();
        t.setBackground(tap(card(fill, 99, false)));
        t.setPadding(px(14), px(11), px(14), px(11));
        t.setOnClickListener(on);
        role(t);
        return t;
    }

    /** A category icon, sized to sit in front of a label. */
    Drawable icon(final String name, final float dp, final int color) {
        Drawable i = new Drawable() {
            @Override public void draw(Canvas x) {
                x.save();
                x.translate(getBounds().left, getBounds().top);
                x.scale(d, d);
                Icons.draw(new AndroidPen(c, x), name, dp / 2, dp / 2, dp, color, 1.8f);
                x.restore();
            }
            @Override public void setAlpha(int a) {}
            @Override public void setColorFilter(android.graphics.ColorFilter f) {}
            @Override public int getOpacity() { return android.graphics.PixelFormat.TRANSLUCENT; }
        };
        i.setBounds(0, 0, px(dp), px(dp));
        return i;
    }

    private Drawable tap(Drawable d) {
        return new RippleDrawable(ColorStateList.valueOf(0x22000000), d, null);
    }

    static void role(View v) {
        v.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public void onInitializeAccessibilityNodeInfo(View h, android.view.accessibility.AccessibilityNodeInfo i) {
                super.onInitializeAccessibilityNodeInfo(h, i);
                i.setClassName("android.widget.Button");
            }
        });
    }

    LinearLayout column() {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    LinearLayout row() {
        LinearLayout l = new LinearLayout(c);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }

    /** Adds a full-width child with space above it. */
    <T extends View> T add(LinearLayout to, T v, float top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = px(top);
        to.addView(v, p);
        return v;
    }

    <T extends View> T share(LinearLayout to, T v, float left) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        p.leftMargin = px(left);
        to.addView(v, p);
        return v;
    }
}
