package android.content.pm;
import java.io.*; import java.util.*;
/** Takes an install and remembers it; a test plays Android's answer. */
public class PackageInstaller { public static final String EXTRA_STATUS = "status"; public static final int STATUS_PENDING_USER_ACTION = -1, STATUS_SUCCESS = 0, STATUS_FAILURE = 1, STATUS_FAILURE_ABORTED = 3;
    public static final PackageInstaller ONE = new PackageInstaller(); public byte[] got; public int commits, quiet; public String name;
    public static class SessionParams { public static final int MODE_FULL_INSTALL = 1; int quiet; String name; public SessionParams(int m) {} public void setAppPackageName(String n) { name = n; } public void setSize(long n) {} public void setRequireUserAction(int n) { quiet = n; } }
    public static class SessionInfo { public int getSessionId() { return 1; } } public List<SessionInfo> getMySessions() { return new ArrayList<SessionInfo>(); } public void abandonSession(int i) {}
    public int createSession(SessionParams p) { quiet = p.quiet; name = p.name; return 5; } public Session openSession(int i) { return new Session(); }
    public class Session { final ByteArrayOutputStream o = new ByteArrayOutputStream(); public OutputStream openWrite(String n, long a, long b) { return o; } public void fsync(OutputStream o) {} public void commit(android.content.IntentSender s) { got = o.toByteArray(); commits++; } public void close() {} public void abandon() {} } }
