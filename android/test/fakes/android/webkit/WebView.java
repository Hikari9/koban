package android.webkit;
import android.content.Context;
/** A page that runs nothing: it notes what it is asked and gives the answers a test puts in says. */
public class WebView extends android.widget.FrameLayout {
    public static WebView last; public String url; public Object app; public WebViewClient client; public final java.util.List<String> ran = java.util.Collections.synchronizedList(new java.util.ArrayList<String>()); public final java.util.Queue<String> says = new java.util.concurrent.ConcurrentLinkedQueue<String>();
    public WebView(Context c) { super(c); last = this; }
    public WebSettings getSettings() { return new WebSettings(); } public void setWebChromeClient(WebChromeClient c) {} public void setWebViewClient(WebViewClient c) { client = c; } public void addJavascriptInterface(Object o, String n) { app = o; }
    public void loadUrl(String u) { url = u; } public String getUrl() { return url; } public void onResume() {} public void onPause() {} public void destroy() {} public boolean postDelayed(Runnable r, long ms) { r.run(); return true; }
    public void evaluateJavascript(String s, ValueCallback<String> r) { ran.add(s); String a = says.poll(); if (r != null) r.onReceiveValue(a == null ? "null" : a); }
}
