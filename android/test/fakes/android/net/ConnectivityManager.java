package android.net;
public class ConnectivityManager { public static boolean online = true; public NetworkInfo getActiveNetworkInfo() { return online ? new NetworkInfo() : null; } }
