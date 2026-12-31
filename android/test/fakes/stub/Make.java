package stub;
public class Make {
    public static Object of(Class<?> c) {
        if (c.isInterface()) return null;
        try { java.lang.reflect.Field f = sun.misc.Unsafe.class.getDeclaredField("theUnsafe"); f.setAccessible(true); return ((sun.misc.Unsafe) f.get(null)).allocateInstance(c); }
        catch (Exception e) { throw new RuntimeException(c.getName(), e); }
    }
}
