package com.christiansdeck.holybiblegpt;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * WebView fallback used when no browser on the device supports Trusted Web Activity.
 * Loads https://holybiblegpt.com and shows a branded offline page if the load fails.
 */
public class OfflineWebViewFallbackActivity extends Activity {
    public static final String EXTRA_LAUNCH_URL = "launchUrl";
    private static final String OFFLINE_URL = "file:///android_asset/offline.html";

    private WebView webView;
    private Uri launchUrl;

    public static Intent createLaunchIntent(android.content.Context context, Uri launchUrl) {
        Intent intent = new Intent(context, OfflineWebViewFallbackActivity.class);
        intent.putExtra(EXTRA_LAUNCH_URL, launchUrl != null ? launchUrl.toString() : "https://holybiblegpt.com/");
        return intent;
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        String rawUrl = getIntent().getStringExtra(EXTRA_LAUNCH_URL);
        launchUrl = Uri.parse(rawUrl != null ? rawUrl : "https://holybiblegpt.com/");
        if (!"https".equalsIgnoreCase(launchUrl.getScheme())
                || launchUrl.getHost() == null
                || !launchUrl.getHost().equalsIgnoreCase("holybiblegpt.com")) {
            launchUrl = Uri.parse("https://holybiblegpt.com/");
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) {
                    return true;
                }
                if ("file".equalsIgnoreCase(uri.getScheme()) && OFFLINE_URL.equals(uri.toString())) {
                    return false;
                }
                if ("https".equalsIgnoreCase(uri.getScheme())
                        && uri.getHost() != null
                        && uri.getHost().equalsIgnoreCase("holybiblegpt.com")) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                    // Stay in the fallback if no handler exists.
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    view.loadUrl(OFFLINE_URL);
                }
            }
        });

        FrameLayout container = new FrameLayout(this);
        container.setBackgroundColor(Color.BLACK);
        container.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(container);

        if (!HolyBibleLauncherActivity.NetworkStatus.isOnline(this)) {
            webView.loadUrl(OFFLINE_URL);
        } else {
            webView.loadUrl(launchUrl.toString());
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
