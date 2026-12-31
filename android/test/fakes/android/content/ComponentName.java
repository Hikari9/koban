package android.content;
public class ComponentName { final String c; public ComponentName(Context x, Class<?> c) { this.c = c.getName(); } public String getClassName() { return c; } }
