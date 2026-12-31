package android.webkit;
public class WebStorage { public static int wiped; public static WebStorage getInstance() { return new WebStorage(); } public void deleteAllData() { wiped++; } }
