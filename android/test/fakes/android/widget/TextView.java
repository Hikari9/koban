package android.widget;
import java.util.*;
public class TextView extends android.view.View { public static final List<TextView> all = new ArrayList<>(); String t = ""; OnClickListener on;
    public TextView(android.content.Context c) { super(c); all.add(this); }
    public void setText(CharSequence s) { t = String.valueOf(s); } public CharSequence getText() { return t; } public void setOnClickListener(OnClickListener l) { on = l; } public void setTypeface(android.graphics.Typeface f) {} public void setTypeface(android.graphics.Typeface f, int s) {} public void setTextSize(float s) {} public void setTextColor(int c) {} public void setIncludeFontPadding(boolean b) {} public void setLineSpacing(float a, float b) {} public void setGravity(int g) {} public void setSingleLine() {} public void setCompoundDrawables(android.graphics.drawable.Drawable a, android.graphics.drawable.Drawable b, android.graphics.drawable.Drawable c, android.graphics.drawable.Drawable d) {} public void setCompoundDrawablePadding(int p) {}
    public void setTextSize(int u, float s) {} public void setImeOptions(int i) {} android.text.TextWatcher watch; OnEditorActionListener enter; public interface OnEditorActionListener { boolean onEditorAction(TextView v, int id, android.view.KeyEvent e); }
    public void addTextChangedListener(android.text.TextWatcher w) { watch = w; } public void setOnEditorActionListener(OnEditorActionListener l) { enter = l; }
    /** Types into a field as the phone's keyboard would. */
    public void type(String s) { setText(s); if (watch != null) watch.afterTextChanged(((EditText) this).getText()); } public boolean enter() { return enter.onEditorAction(this, 6, null); }
    public static TextView find(String s) { for (int i = all.size() - 1; i >= 0; i--) if (all.get(i).t.startsWith(s)) return all.get(i); throw new AssertionError("nothing on screen says " + s); }
    public static void press(String s) { TextView v = find(s); v.on.onClick(v); } }
