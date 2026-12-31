package com.hikari9.koban;

import java.awt.*;
import java.awt.geom.*;
import java.io.File;

final class AwtPen implements Pen {
    final Graphics2D g; final Font[] f = new Font[3];
    AwtPen(Graphics2D g, String assets) throws Exception {
        this.g = g; String[] n = {"display", "body", "bold"};
        for (int i = 0; i < 3; i++) f[i] = Font.createFont(Font.TRUETYPE_FONT, new File(assets, n[i] + ".ttf"));
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_FRACTIONALMETRICS, RenderingHints.VALUE_FRACTIONALMETRICS_ON);
        g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE);
    }
    void c(int c) { g.setColor(new Color(c, true)); }
    void s(float sw) { g.setStroke(new BasicStroke(sw, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND)); }
    public void box(float x, float y, float w, float h, float r, int fill, int stroke, float sw) {
        if (fill != 0) { c(fill); g.fill(new RoundRectangle2D.Float(x, y, w, h, 2 * r, 2 * r)); }
        if (stroke != 0) { c(stroke); s(sw); g.draw(new RoundRectangle2D.Float(x + sw / 2, y + sw / 2, w - sw, h - sw, 2 * r - sw, 2 * r - sw)); }
    }
    public void dash(float x, float y, float w, float h, float r, int color, float sw) {
        c(color); g.setStroke(new BasicStroke(sw, BasicStroke.CAP_BUTT, BasicStroke.JOIN_ROUND, 1, new float[] {5, 4}, 0)); g.draw(new RoundRectangle2D.Float(x + sw / 2, y + sw / 2, w - sw, h - sw, 2 * r - sw, 2 * r - sw));
    }
    public void circle(float cx, float cy, float r, int fill, int stroke, float sw) {
        Ellipse2D e = new Ellipse2D.Float(cx - r, cy - r, 2 * r, 2 * r);
        if (fill != 0) { c(fill); g.fill(e); } if (stroke != 0) { c(stroke); s(sw); g.draw(e); }
    }
    public void line(float a, float b, float x, float y, int color, float sw) { c(color); s(sw); g.draw(new Line2D.Float(a, b, x, y)); }
    public void arc(float cx, float cy, float rx, float ry, float st, float sweep, int color, float sw) {
        c(color); s(sw); g.draw(new Arc2D.Float(cx - rx, cy - ry, 2 * rx, 2 * ry, -st, -sweep, Arc2D.OPEN));
    }
    public void path(String d, float x, float y, float s, int color, float sw) {
        Path2D q = new Path2D.Float(); String[] a = d.split(" ");
        for (int i = 0; i < a.length; ) {
            char k = a[i++].charAt(0); if (k == 'Z') { q.closePath(); continue; }
            float[] v = new float[k == 'C' ? 6 : 2]; for (int j = 0; j < v.length; j++) v[j] = (j % 2 == 0 ? x : y) + Float.parseFloat(a[i++]) * s;
            if (k == 'M') q.moveTo(v[0], v[1]); else if (k == 'L') q.lineTo(v[0], v[1]); else q.curveTo(v[0], v[1], v[2], v[3], v[4], v[5]);
        }
        c(color); s(sw); g.draw(q);
    }
    public void text(String t, float x, float y, int font, float size, int color) { c(color); g.setFont(f[font].deriveFont(size)); g.drawString(t, x, y); }
    public float width(String t, int font, float size) { return (float) f[font].deriveFont(size).getStringBounds(t, g.getFontRenderContext()).getWidth(); }
}
