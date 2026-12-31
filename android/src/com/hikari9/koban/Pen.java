package com.hikari9.koban;

/** The few drawing calls the widget needs, so the same painter runs on the phone and in the desktop test. */
interface Pen {
    int DISPLAY = 0, BODY = 1, BOLD = 2;

    /** Rounded rectangle; a colour of 0 skips the fill or the stroke. The stroke sits inside the bounds. */
    void box(float x, float y, float w, float h, float r, int fill, int stroke, float sw);

    /** A dashed outline, inside the bounds as box() draws its stroke. */
    void dash(float x, float y, float w, float h, float r, int color, float sw);

    void circle(float cx, float cy, float r, int fill, int stroke, float sw);

    void line(float x1, float y1, float x2, float y2, int color, float sw);

    void arc(float cx, float cy, float rx, float ry, float start, float sweep, int color, float sw);

    /** An outline in M, L, C and Z commands, moved to x, y and scaled. The stroke width is in dp, not scaled. */
    void path(String d, float x, float y, float scale, int color, float sw);

    void text(String s, float x, float baseline, int font, float size, int color);

    float width(String s, int font, float size);
}
