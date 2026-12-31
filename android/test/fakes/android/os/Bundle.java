package android.os;
public class Bundle { public final java.util.Map<String, Object> m = new java.util.HashMap<>();
    public int getInt(String k) { return m.get(k) == null ? 0 : (Integer) m.get(k); } public void putInt(String k, int v) { m.put(k, v); }
    public String getString(String k) { return getString(k, null); } public String getString(String k, String d) { return m.get(k) == null ? d : (String) m.get(k); } public void putString(String k, String v) { m.put(k, v); }
    public long getLong(String k, long d) { return m.get(k) == null ? d : (Long) m.get(k); } public void putLong(String k, long v) { m.put(k, v); }
    public boolean getBoolean(String k, boolean d) { return m.get(k) == null ? d : (Boolean) m.get(k); } public boolean getBoolean(String k) { return Boolean.TRUE.equals(m.get(k)); } public void putBoolean(String k, boolean v) { m.put(k, v); } public void putBinder(String k, IBinder b) { m.put(k, b); } }
