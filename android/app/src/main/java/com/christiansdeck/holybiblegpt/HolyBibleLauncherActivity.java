package com.christiansdeck.holybiblegpt;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Bundle;

import androidx.annotation.Nullable;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

import com.google.androidbrowserhelper.trusted.LauncherActivity;
import com.google.androidbrowserhelper.trusted.TwaLauncher;

/**
 * Trusted Web Activity launcher for https://holybiblegpt.com.
 * Uses a WebView fallback with an offline page when no TWA browser is available.
 */
public class HolyBibleLauncherActivity extends LauncherActivity {

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
    }

    @Override
    protected TwaLauncher.FallbackStrategy getFallbackStrategy() {
        return new TwaLauncher.FallbackStrategy() {
            @Override
            public void launch(
                    Context context,
                    TrustedWebActivityIntentBuilder twaBuilder,
                    @Nullable String providerPackage,
                    @Nullable Runnable completionCallback) {
                Uri launchUrl = twaBuilder.getUri();
                if (!NetworkStatus.isOnline(context)) {
                    context.startActivity(OfflineActivity.createIntent(context, launchUrl));
                } else {
                    context.startActivity(OfflineWebViewFallbackActivity.createLaunchIntent(context, launchUrl));
                }
                if (completionCallback != null) {
                    completionCallback.run();
                }
            }
        };
    }

    static final class NetworkStatus {
        private NetworkStatus() {}

        static boolean isOnline(Context context) {
            ConnectivityManager manager = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (manager == null) {
                return true;
            }
            Network network = manager.getActiveNetwork();
            if (network == null) {
                return false;
            }
            NetworkCapabilities capabilities = manager.getNetworkCapabilities(network);
            return capabilities != null && (
                    capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                            || capabilities.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
                            || capabilities.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
                            || capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            );
        }
    }
}
