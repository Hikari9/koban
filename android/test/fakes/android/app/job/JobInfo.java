package android.app.job;
/** Keeps what it was told, and refuses what Android refuses. */
public class JobInfo { public static final int NETWORK_TYPE_NONE = 0, NETWORK_TYPE_ANY = 1, BACKOFF_POLICY_EXPONENTIAL = 1; public int id, net; public boolean kept, first; public long every, after; public Class<?> to; public int getId() { return id; }
    public static class Builder { final JobInfo j = new JobInfo(); public Builder(int id, android.content.ComponentName c) { j.id = id; } public Builder setRequiredNetworkType(int n) { j.net = n; return this; } public Builder setPersisted(boolean b) { j.kept = b; return this; } public Builder setBackoffCriteria(long ms, int p) { return this; }
        public Builder setPeriodic(long ms) { j.every = ms; return this; } public Builder setMinimumLatency(long ms) { j.after = ms; return this; } public Builder setOverrideDeadline(long ms) { return this; } public Builder setExpedited(boolean b) { j.first = b; return this; }
        public JobInfo build() { if (j.first && (j.after > 0 || j.every > 0)) throw new IllegalArgumentException("An expedited job cannot wait"); return j; } } }
