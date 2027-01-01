package com.christiansdeck.holybiblegpt;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Button;
import android.widget.TextView;

/**
 * Shown when the device has no network and no Trusted Web Activity browser
 * can open the cached site. Retry returns to the launcher.
 */
public class OfflineActivity extends Activity {
    public static final String EXTRA_LAUNCH_URL = "launchUrl";

    public static Intent createIntent(Context context, Uri launchUrl) {
        Intent intent = new Intent(context, OfflineActivity.class);
        intent.putExtra(EXTRA_LAUNCH_URL, launchUrl != null ? launchUrl.toString() : "https://holybiblegpt.com/");
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return intent;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_offline);

        TextView detail = findViewById(R.id.offline_detail);
        detail.setText(R.string.offline_detail);

        Button retry = findViewById(R.id.offline_retry);
        retry.setOnClickListener(v -> {
            Intent relaunch = new Intent(this, HolyBibleLauncherActivity.class);
            String launchUrl = getIntent().getStringExtra(EXTRA_LAUNCH_URL);
            if (launchUrl != null) {
                relaunch.setAction(Intent.ACTION_VIEW);
                relaunch.setData(Uri.parse(launchUrl));
            }
            relaunch.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(relaunch);
            finish();
        });
    }
}
