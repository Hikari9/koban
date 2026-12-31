package com.hikari9.koban;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** Where a tap on the widget goes: the full Koban once signed in, the setup screen before that. Shows nothing itself. */
public final class OpenActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (new Store(this).signedIn()) AppActivity.open(this);
        else startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finish();
    }
}
