package com.hikari9.koban;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;

final class AndroidPen implements Pen {
    private static Typeface[] faces;
    private final Canvas c;
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final RectF r = new RectF();

    AndroidPen(Context x, Canvas c) {
        this.c = c;
        faces(x);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
    }

    static synchronized Typeface[] faces(Context x) {
        if (faces == null) {
            faces = new Typeface[] {
                Typeface.createFromAsset(x.getAssets(), "display.ttf"),
                Typeface.createFromAsset(x.getAssets(), "body.ttf"),
                Typeface.createFromAsset(x.getAssets(), "bold.ttf")};
        }
        return faces;
    }

    private void fill(int color) { p.setStyle(Paint.Style.FILL); p.setColor(color); }
    private void stroke(int color, float sw) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(sw); p.setColor(color); }

    @Override public void box(float x, float y, float w, float h, float rad, int fill, int stroke, float sw) {
        if (fill != 0) {
            fill(fill);
            r.set(x, y, x + w, y + h);
            c.drawRoundRect(r, rad, rad, p);
        }
        if (stroke != 0) {
            stroke(stroke, sw);
            r.set(x + sw / 2, y + sw / 2, x + w - sw / 2, y + h - sw / 2);
            c.drawRoundRect(r, rad - sw / 2, rad - sw / 2, p);
        }
    }

    @Override public void dash(float x, float y, float w, float h, float rad, int color, float sw) {
        stroke(color, sw);
        p.setStrokeCap(Paint.Cap.BUTT);
        p.setPathEffect(new DashPathEffect(new float[] {5, 4}, 0));
        r.set(x + sw / 2, y + sw / 2, x + w - sw / 2, y + h - sw / 2);
        c.drawRoundRect(r, rad - sw / 2, rad - sw / 2, p);
        p.setPathEffect(null);
        p.setStrokeCap(Paint.Cap.ROUND);
    }

    @Override public void circle(float cx, float cy, float rad, int fill, int stroke, float sw) {
        if (fill != 0) { fill(fill); c.drawCircle(cx, cy, rad, p); }
        if (stroke != 0) { stroke(stroke, sw); c.drawCircle(cx, cy, rad, p); }
    }

    @Override public void line(float x1, float y1, float x2, float y2, int color, float sw) {
        stroke(color, sw);
        c.drawLine(x1, y1, x2, y2, p);
    }

    @Override public void arc(float cx, float cy, float rx, float ry, float start, float sweep, int color, float sw) {
        stroke(color, sw);
        r.set(cx - rx, cy - ry, cx + rx, cy + ry);
        c.drawArc(r, start, sweep, false, p);
    }

    @Override public void path(String d, float x, float y, float s, int color, float sw) {
        Path path = new Path();
        String[] a = d.split(" ");
        for (int i = 0; i < a.length; ) {
            char k = a[i++].charAt(0);
            if (k == 'Z') { path.close(); continue; }
            float[] v = new float[k == 'C' ? 6 : 2];
            for (int j = 0; j < v.length; j++) v[j] = (j % 2 == 0 ? x : y) + Float.parseFloat(a[i++]) * s;
            if (k == 'M') path.moveTo(v[0], v[1]);
            else if (k == 'L') path.lineTo(v[0], v[1]);
            else path.cubicTo(v[0], v[1], v[2], v[3], v[4], v[5]);
        }
        stroke(color, sw);
        c.drawPath(path, p);
    }

    @Override public void text(String s, float x, float baseline, int font, float size, int color) {
        fill(color);
        p.setTypeface(faces[font]);
        p.setTextSize(size);
        c.drawText(s, x, baseline, p);
    }

    @Override public float width(String s, int font, float size) {
        p.setTypeface(faces[font]);
        p.setTextSize(size);
        return p.measureText(s);
    }
}
