package com.hikari9.koban;

import android.app.Activity;
import android.app.DatePickerDialog;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.drawable.RippleDrawable;
import android.os.Bundle;
import android.text.Editable;
import android.text.InputFilter;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.DatePicker;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Random;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The entry screen every widget button opens. First the amount, then one page of category cards where a tap saves. */
public final class CalcActivity extends Activity {
    final Entry st = new Entry();
    private Ui u;
    private Store store;
    private JSONObject cfg;
    private JSONArray rows, pending;
    private long day;
    /** The screen is closing, so a late tap does nothing. */
    private boolean over;
    private EditText note, find;
    private Sheet one, head, quick, bar, cards, saved;
    private LinearLayout two;
    private ScrollView down;
    private HorizontalScrollView across;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        u = new Ui(this);
        store = new Store(this);
        cfg = store.config();
        if (cfg == null || !(store.signedIn() || store.sample())) {
            startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            finish();
            return;
        }
        day = Money.today(System.currentTimeMillis());
        st.income = getIntent().getBooleanExtra("income", false);
        st.from = getIntent().getStringExtra("env");
        if (st.from != null && st.from.length() == 0) st.from = null;
        if (b != null) {
            st.income = b.getBoolean("income", st.income);
            st.calc.typed = b.getString("typed", "");
            st.step = b.getInt("step") == 2 ? 2 : 1;
            day = b.getLong("day", day);
        }
        load();
        build();
        show();
    }

    @Override protected void onStart() { super.onStart(); Updater.front++; }

    @Override protected void onStop() {
        super.onStop();
        Updater.front--;
        if (st.did == null) return;
        letGo(); // whoever comes back finds an empty screen, since what was saved is on its way
        fresh();
        show();
    }

    @Override protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        b.putString("typed", st.did == null ? st.calc.typed : ""); // never offered again once saved
        b.putInt("step", st.did == null ? st.step : 1);
        b.putBoolean("income", st.income);
        b.putLong("day", day);
    }

    /** Reads what this phone has. */
    private void load() {
        rows = store.rows();
        pending = store.pending();
        add();
        long today = Money.today(System.currentTimeMillis());
        st.day = day == today ? "Today" : day == today - 1 ? "Yesterday" : Money.shortDay(day);
        int n = store.signedIn() ? store.waits() : 0;
        st.wait = n > 0 && !Sync.sending ? n + " waiting to send" : store.signedIn() && !Save.online(this) ? "No signal. Entries still save." : "";
    }

    /** Works out what every card says, for the week and month of the chosen day. Nothing is read here, so a tap on a card answers at once. */
    private void add() {
        JSONArray wait = pending;
        if (st.did != null) {
            wait = new JSONArray();
            for (int i = 0; i < pending.length(); i++) wait.put(pending.opt(i));
            wait.put(st.did.row);
        }
        st.tiles = new Tiles(cfg, rows, wait, st.income, day, Money.today(System.currentTimeMillis()));
    }

    private void build() {
        AndroidPen.faces(this);
        note = field(500);
        note.setHint("What was it?");
        note.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override public boolean onEditorAction(TextView v, int id, KeyEvent e) {
                if (e == null || e.getAction() != KeyEvent.ACTION_UP) keepNote();
                return true;
            }
        });
        find = field(40);
        find.setHint("Find a category");
        find.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int c, int d) {}
            @Override public void onTextChanged(CharSequence s, int a, int c, int d) {}
            @Override public void afterTextChanged(Editable e) {
                if (!st.finding) return;
                st.query = e.toString();
                cards.redraw();
                down.scrollTo(0, 0);
            }
        });
        find.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override public boolean onEditorAction(TextView v, int id, KeyEvent e) {
                typing().hideSoftInputFromWindow(find.getWindowToken(), 0); // Enter never saves: only a tap on a card does
                return true;
            }
        });

        FrameLayout all = new FrameLayout(this);
        all.setBackgroundColor(Pad.CREAM);
        all.setFocusableInTouchMode(true); // so no text field starts out with the cursor
        one = new Sheet(this) {
            @Override Pad.Drawn paint(Pen p, float w, float h) { return Pad.one(p, st, w, h); }
        };
        all.addView(one, new FrameLayout.LayoutParams(-1, -1));

        two = u.column();
        head = new Sheet(this) {
            @Override Pad.Drawn paint(Pen p, float w, float h) { return Pad.head(p, st, w); }
        };
        head.grows = Sheet.DOWN;
        two.addView(head, new LinearLayout.LayoutParams(-1, -2));
        bar = new Sheet(this) {
            @Override Pad.Drawn paint(Pen p, float w, float h) { return Pad.find(p, st, w); }
        };
        bar.grows = Sheet.DOWN;
        bar.field(Pad.QUERY, find);
        two.addView(bar, new LinearLayout.LayoutParams(-1, -2));
        quick = new Sheet(this) {
            @Override Pad.Drawn paint(Pen p, float w, float h) { return Pad.quick(p, st); }
        };
        quick.grows = Sheet.ACROSS;
        across = new HorizontalScrollView(this);
        across.setHorizontalScrollBarEnabled(false);
        across.addView(quick, new FrameLayout.LayoutParams(-2, -1));
        two.addView(across, new LinearLayout.LayoutParams(-1, u.px(Pad.QUICK)));
        cards = new Sheet(this) {
            @Override Pad.Drawn paint(Pen p, float w, float h) { return Pad.cards(p, st, w); }
        };
        cards.grows = Sheet.DOWN;
        down = new ScrollView(this);
        down.addView(cards, new FrameLayout.LayoutParams(-1, -2));
        two.addView(down, new LinearLayout.LayoutParams(-1, 0, 1));
        all.addView(two, new FrameLayout.LayoutParams(-1, -1));

        saved = new Sheet(this) {
            @Override Pad.Drawn paint(Pen p, float w, float h) { return Pad.saved(p, st, w); }
        };
        saved.grows = Sheet.DOWN;
        saved.field(Pad.NOTE, note);
        FrameLayout.LayoutParams at = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM);
        at.bottomMargin = u.px(8);
        all.addView(saved, at);
        setContentView(all);
    }

    private EditText field(int max) {
        EditText f = new EditText(this);
        f.setTypeface(AndroidPen.faces(this)[Pen.BODY]);
        f.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 16); // the drawing around it is in dp too
        f.setTextColor(Painter.INK);
        f.setHintTextColor(Painter.MUTE);
        f.setSingleLine();
        f.setImeOptions(EditorInfo.IME_ACTION_DONE);
        f.setFilters(new InputFilter[] {new InputFilter.LengthFilter(max)});
        f.setBackground(null);
        f.setPadding(0, 0, 0, 0);
        return f;
    }

    private void show() {
        boolean cardsOn = st.step == 2;
        one.setVisibility(cardsOn ? View.GONE : View.VISIBLE);
        two.setVisibility(cardsOn ? View.VISIBLE : View.GONE);
        bar.setVisibility(st.finding ? View.VISIBLE : View.GONE);
        across.setVisibility(st.finding || st.income ? View.GONE : View.VISIBLE);
        saved.setVisibility(cardsOn && st.did != null ? View.VISIBLE : View.GONE);
        if (!cardsOn) { one.redraw(); return; }
        for (Sheet s : new Sheet[] {head, bar, quick, cards, saved}) s.redraw();
    }

    void tap(Painter.Hit t) {
        if (over) return;
        String a = t.act;
        if (!a.equals(Pad.KEY)) st.msg = "";
        if (a.equals(Pad.KEY)) {
            st.msg = "";
            st.calc.press(t.arg);
        } else if (a.equals(Pad.CLOSE)) {
            over = true;
            finish();
            return;
        } else if (a.equals(Pad.DAY)) {
            pickDay();
            return;
        } else if (a.equals(Pad.KIND)) {
            if (t.arg.equals("in") == st.income) return;
            st.income = !st.income;
            add();
        } else if (a.equals(Pad.NEXT)) {
            if (st.value() <= 0) st.msg = "Type an amount first";
            else {
                st.step = 2;
                down.scrollTo(0, 0);
                across.scrollTo(0, 0);
            }
        } else if (a.equals(Pad.BACK)) {
            back();
        } else if (a.equals(Pad.FIND)) {
            st.finding = true;
            st.query = "";
            find.setText("");
            down.scrollTo(0, 0);
            show();
            type(find);
            return;
        } else if (a.equals(Pad.DONE)) {
            stopFinding();
        } else if (a.equals(Pad.CAT)) {
            save(t.arg);
        } else if (a.equals(Pad.UNDO)) {
            undo();
        } else if (a.equals(Pad.ADDNOTE)) {
            if (st.did == null) return;
            st.did.noting = true;
            note.setText(st.did.note);
            show();
            type(note);
            return;
        } else if (a.equals(Pad.KEEP)) {
            keepNote();
            return;
        } else if (a.equals(Pad.AGAIN)) {
            letGo();
            fresh();
        }
        show();
    }

    private InputMethodManager typing() { return (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE); }

    /** Puts the cursor in a field and brings up the phone's keyboard. */
    private void type(final EditText f) {
        f.post(new Runnable() { // after the field is on screen
            @Override public void run() {
                if (f == find ? !st.finding : st.did == null || !st.did.noting) return;
                f.requestFocus();
                typing().showSoftInput(f, 0);
            }
        });
    }

    private void stopFinding() {
        if (!st.finding) return;
        st.finding = false;
        st.query = "";
        typing().hideSoftInputFromWindow(find.getWindowToken(), 0);
        find.clearFocus();
    }

    /** From the cards to the amount: to fix it, or for the next entry when this one is saved. */
    private void back() {
        stopFinding();
        if (st.did == null) { st.step = 1; return; }
        letGo();
        fresh();
    }

    @Override public void onBackPressed() {
        if (st.step == 1) { over = true; super.onBackPressed(); return; }
        st.msg = "";
        if (st.finding) stopFinding();
        else if (st.did == null) st.step = 1;
        else if (st.did.noting) { keepNote(); return; }
        else {
            letGo();
            over = true;
            super.onBackPressed();
            return;
        }
        show();
    }

    private void pickDay() {
        final Calendar c = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        c.setTimeInMillis(day * Money.DAY);
        new DatePickerDialog(this, new DatePickerDialog.OnDateSetListener() {
            @Override public void onDateSet(DatePicker v, int y, int m, int d) { on(y, m, d); }
        }, c.get(Calendar.YEAR), c.get(Calendar.MONTH), c.get(Calendar.DAY_OF_MONTH)).show();
    }

    void on(int y, int m, int d) {
        Calendar c = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        c.clear();
        c.set(y, m, d);
        day = c.getTimeInMillis() / Money.DAY;
        st.msg = "";
        load();
        show();
    }

    // ---- saving ----

    private void save(String cat) {
        double v = st.value();
        Tiles.Tile t = st.tiles.find(cat);
        if (st.did != null || t == null || v <= 0) return;
        String rand = Integer.toString(36 * 36 * 36 * 36 + new Random().nextInt(36 * 36 * 36 * 36), 36);
        Entry.Did d = new Entry.Did();
        d.row = Money.entry(cat, t.cat.wallet, st.income ? v : -v, "", day, System.currentTimeMillis(), rand);
        d.cat = cat;
        d.v = v;
        try {
            d.more = Save.entry(this, d.row);
        } catch (RuntimeException x) {
            st.msg = "Not saved. Try again.";
            return;
        }
        st.did = d;
        stopFinding();
        add();
        across.scrollTo(0, 0);
    }

    private void undo() {
        if (st.did == null) return;
        try {
            Save.undo(this);
        } catch (RuntimeException x) {
            return; // still saved, and the bar still says so
        }
        st.did = null;
        st.msg = "Undone. Nothing was saved.";
        add();
    }

    private void keepNote() {
        Entry.Did d = st.did;
        if (d == null || !d.noting) return;
        d.noting = false;
        typing().hideSoftInputFromWindow(note.getWindowToken(), 0);
        note.clearFocus();
        String s = note.getText().toString().trim();
        if (!s.equals(d.note)) {
            try {
                d.row.put("note", s);
                Save.note(this, d.row);
                d.note = s;
            } catch (JSONException x) {
                throw new IllegalStateException(x);
            } catch (RuntimeException x) {
                d.more = "The note did not save. Try again.";
            }
        }
        show();
    }

    /** The bar goes, so the entry can be sent. */
    private void letGo() {
        keepNote();
        st.did = null;
        Save.go(this);
    }

    /** Ready for the next entry, on the same day. */
    private void fresh() {
        st.calc.typed = "";
        st.calc.fresh = false;
        st.step = 1;
        load();
    }

    /** One drawing with real, invisible buttons and text fields laid over it, so touch, ripples and screen readers work as usual. */
    abstract static class Sheet extends FrameLayout {
        static final int DOWN = 1, ACROSS = 2;
        private final CalcActivity a;
        private final float d;
        private List<Painter.Hit> taps = new ArrayList<Painter.Hit>();
        private final List<View> buttons = new ArrayList<View>();
        private final List<String> acts = new ArrayList<String>();
        private final List<View> fields = new ArrayList<View>();
        /** Set when the sheet sits in a scroller and takes the size its drawing needs in that direction. */
        int grows;

        Sheet(CalcActivity a) {
            super(a);
            this.a = a;
            d = a.u.d;
            setWillNotDraw(false);
        }

        abstract Pad.Drawn paint(Pen p, float w, float h);

        void field(String act, View v) {
            acts.add(act);
            fields.add(v);
            addView(v);
        }

        void redraw() {
            requestLayout();
            place();
            invalidate();
        }

        private Pad.Drawn sketch(float w, float h) { return paint(new AndroidPen(getContext(), new Canvas()), w, h); }

        @Override protected void onMeasure(int ws, int hs) {
            if (grows == DOWN) hs = exactly(sketch(MeasureSpec.getSize(ws) / d, 0).size);
            if (grows == ACROSS) ws = exactly(sketch(0, 0).size);
            super.onMeasure(ws, hs);
        }

        private int exactly(float dp) { return MeasureSpec.makeMeasureSpec(Math.round(dp * d), MeasureSpec.EXACTLY); }

        @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
            super.onSizeChanged(w, h, ow, oh);
            post(new Runnable() { // adding views inside a layout pass is not allowed
                @Override public void run() { place(); }
            });
        }

        @Override protected void onDraw(Canvas c) {
            super.onDraw(c);
            c.save();
            c.scale(d, d);
            paint(new AndroidPen(getContext(), c), getWidth() / d, getHeight() / d);
            c.restore();
        }

        /** Moves the buttons to where the drawing now has them, making more when it has more. */
        private void place() {
            if (getWidth() == 0 || getHeight() == 0) return;
            Pad.Drawn q = sketch(getWidth() / d, getHeight() / d);
            List<Painter.Hit> now = new ArrayList<Painter.Hit>();
            boolean[] on = new boolean[fields.size()];
            for (Painter.Hit t : q.hits) {
                int f = acts.indexOf(t.act);
                if (f < 0) { now.add(t); continue; }
                on[f] = true;
                put(fields.get(f), t);
            }
            for (int i = 0; i < on.length; i++) fields.get(i).setVisibility(on[i] ? VISIBLE : GONE);
            taps = now;
            for (int i = 0; i < now.size(); i++) {
                if (i == buttons.size()) {
                    final int n = i;
                    View v = a.button(new OnClickListener() {
                        @Override public void onClick(View x) {
                            x.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                            if (n < taps.size()) a.tap(taps.get(n));
                        }
                    });
                    buttons.add(v);
                    addView(v);
                }
                View v = buttons.get(i);
                put(v, now.get(i));
                v.setVisibility(VISIBLE);
                v.setContentDescription(a.label(now.get(i)));
            }
            for (int i = now.size(); i < buttons.size(); i++) buttons.get(i).setVisibility(GONE);
        }

        private void put(View v, Painter.Hit t) {
            ViewGroup.MarginLayoutParams was = (ViewGroup.MarginLayoutParams) v.getLayoutParams();
            int w = Math.round((t.r - t.l) * d), h = Math.round((t.b - t.t) * d), x = Math.round(t.l * d), y = Math.round(t.t * d);
            if (was != null && was.width == w && was.height == h && was.leftMargin == x && was.topMargin == y) return;
            LayoutParams p = new LayoutParams(w, h);
            p.leftMargin = x;
            p.topMargin = y;
            v.setLayoutParams(p);
        }
    }

    private View button(View.OnClickListener on) {
        View v = u.text("", Pen.BODY, 1, 0);
        v.setBackground(new RippleDrawable(ColorStateList.valueOf(0x22000000), null, u.shape(0xffffffff, 16)));
        v.setOnClickListener(on);
        Ui.role(v);
        return v;
    }

    /** What a screen reader says. */
    String label(Painter.Hit t) {
        if (t.act.equals(Pad.CLOSE)) return "Close";
        if (t.act.equals(Pad.DAY)) return "Date, " + st.day;
        if (t.act.equals(Pad.KIND)) return t.arg.equals("in") ? "Income" + (st.income ? ", on" : "") : "Expense" + (st.income ? "" : ", on");
        if (t.act.equals(Pad.NEXT)) return "Pick category";
        if (t.act.equals(Pad.BACK)) return "Back to fix the amount, " + Money.cents(st.value());
        if (t.act.equals(Pad.FIND)) return "Find a category";
        if (t.act.equals(Pad.DONE)) return "Close find";
        if (t.act.equals(Pad.UNDO)) return "Undo";
        if (t.act.equals(Pad.ADDNOTE)) return st.did != null && st.did.note.length() > 0 ? "Edit note" : "Add a note";
        if (t.act.equals(Pad.KEEP)) return "Done";
        if (t.act.equals(Pad.AGAIN)) return "Add another";
        if (t.act.equals(Pad.CAT)) {
            Tiles.Tile q = st.tiles.find(t.arg);
            return q == null ? t.arg : q.cat.l + (st.says(q).t.length() == 0 ? "" : ", " + st.says(q).all()) + ". Save";
        }
        String[][] say = {{Calc.DEL, "Delete"}, {Calc.PLUS, "plus"}, {Calc.MINUS, "minus"}, {".", "point"}};
        for (String[] s : say) if (s[0].equals(t.arg)) return s[1];
        return t.arg;
    }
}
