package com.teosfer.app;

import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    private boolean confirmationNavigationReady;
    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;
    private FrameLayout offlineOverlay;
    private TextView offlineBanner;
    private TextView offlineTitle;
    private TextView offlineDescription;
    private Button retryButton;
    private boolean contentReady;
    private boolean pageFailed;
    private boolean recovering;
    private boolean loading;
    private boolean destroyed;
    private String failedUrl;
    private String failureMessage = "Sayfa yüklenemedi. Bağlantını kontrol edip tekrar deneyebilirsin.";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        registerPlugin(PlayIntegrityPlugin.class);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE);
        connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        createConnectionViews();
        installWebViewClient();
        registerNetworkCallback();
        updateConnectionViews();
        confirmationNavigationReady = true;
        openConfirmationReturn(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (confirmationNavigationReady) openConfirmationReturn(intent);
    }

    private void openConfirmationReturn(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;

        Uri link = intent.getData();

        if (link == null) return;

        boolean customAuthLink = "com.teosfer.app".equals(link.getScheme())
            && "auth".equals(link.getHost());
        boolean verifiedRecoveryLink = "https".equalsIgnoreCase(link.getScheme())
            && "teosfer-soru-bankasi.vercel.app".equalsIgnoreCase(link.getHost())
            && link.getPort() == -1
            && link.getUserInfo() == null
            && "/auth/recovery-open".equals(link.getPath());

        if (!customAuthLink && !verifiedRecoveryLink) return;

        if (getBridge() == null || getBridge().getWebView() == null) return;

        String serverUrl = getBridge().getServerUrl();
        if (serverUrl == null) return;

        Uri server = Uri.parse(serverUrl);

        if (!"https".equals(server.getScheme()) || server.getHost() == null) return;
        if (verifiedRecoveryLink && !server.getHost().equalsIgnoreCase(link.getHost())) return;

        String target;

        if (customAuthLink && "/confirmed".equals(link.getPath())) {
            // Email confirmation only returns to the configured TEOSFER sign-in page.
            target = server.buildUpon()
                .path("/sign-in")
                .clearQuery()
                .fragment(null)
                .build()
                .toString();
        } else if (verifiedRecoveryLink || (customAuthLink && "/recovery".equals(link.getPath()))) {
            String tokenHash = link.getQueryParameter("token_hash");
            String type = link.getQueryParameter("type");

            if (tokenHash == null
                    || tokenHash.isEmpty()
                    || !"recovery".equals(type)) {
                return;
            }

            // Only forward the expected recovery token to TEOSFER's own recovery route.
            target = server.buildUpon()
                .path("/auth/recovery")
                .clearQuery()
                .fragment(null)
                .appendQueryParameter("token_hash", tokenHash)
                .appendQueryParameter("type", "recovery")
                .build()
                .toString();
        } else {
            return;
        }

        getBridge().getWebView().post(
            () -> getBridge().getWebView().loadUrl(target)
        );

        intent.setData(null);
    }

    private void installWebViewClient() {
        if (getBridge() == null || getBridge().getWebView() == null) return;

        getBridge().getWebView().setWebViewClient(new BridgeWebViewClient(getBridge()) {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                recovering = pageFailed || recovering;
                pageFailed = false;
                loading = true;
                super.onPageStarted(view, url, favicon);
                updateConnectionViews();
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                super.onPageCommitVisible(view, url);
                // An error document can also finish loading. Never treat it as recovery.
                if (!pageFailed) {
                    contentReady = true;
                    recovering = false;
                    loading = false;
                    failedUrl = null;
                    updateConnectionViews();
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request,
                                        WebResourceError error) {
                if (request.isForMainFrame()) {
                    markPageFailed(request.getUrl().toString(),
                        "Sayfa yüklenemedi. Bağlantını kontrol edip tekrar deneyebilirsin.");
                }
                super.onReceivedError(view, request, error);
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request,
                                            WebResourceResponse response) {
                if (request.isForMainFrame()) {
                    markPageFailed(request.getUrl().toString(),
                        "Sayfa şu anda açılamıyor. Biraz sonra tekrar deneyebilirsin.");
                }
                super.onReceivedHttpError(view, request, response);
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                // Keep Android's default certificate rejection. Never bypass TLS validation.
                super.onReceivedSslError(view, handler, error);
                String url = error.getUrl();
                String currentUrl = view.getUrl();
                if (url != null && url.equals(currentUrl)) {
                    markPageFailed(url,
                        "Güvenli bağlantı kurulamadı. Cihazının tarihini ve bağlantını kontrol et.");
                }
            }
        });
    }

    private void markPageFailed(String url, String message) {
        pageFailed = true;
        recovering = false;
        loading = false;
        failedUrl = trustedAppUrl(url) ? url : null;
        failureMessage = message;
        updateConnectionViews();
    }

    private void createConnectionViews() {
        ViewGroup root = findViewById(android.R.id.content);
        if (root == null) return;

        offlineBanner = text("İnternet bağlantısı yok • Bağlantını kontrol et.", 13, Color.WHITE, true);
        offlineBanner.setBackgroundColor(Color.rgb(11, 23, 40));
        offlineBanner.setPadding(dp(16), dp(10), dp(16), dp(10));
        offlineBanner.setVisibility(View.GONE);
        FrameLayout.LayoutParams bannerParams = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP);
        root.addView(offlineBanner, bannerParams);

        offlineOverlay = new FrameLayout(this);
        offlineOverlay.setBackgroundColor(Color.rgb(11, 23, 40));
        offlineOverlay.setClickable(true);
        offlineOverlay.setFocusable(true);
        offlineOverlay.setVisibility(View.GONE);

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER);
        content.setPadding(dp(24), dp(24), dp(24), dp(24));

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.mipmap.ic_launcher);
        logo.setContentDescription("TEOSFER logosu");
        content.addView(logo, new LinearLayout.LayoutParams(dp(76), dp(76)));

        TextView brand = text("TEOSFER", 20, Color.WHITE, true);
        addText(content, brand, 12, 24);
        offlineTitle = text("İnternet bağlantısı yok", 22, Color.WHITE, true);
        addText(content, offlineTitle, 0, 10);
        offlineDescription = text("Bağlantını kontrol edip tekrar deneyebilirsin.",
            15, Color.rgb(184, 199, 217), false);
        addText(content, offlineDescription, 0, 24);

        retryButton = new Button(this);
        retryButton.setText("Tekrar dene");
        retryButton.setAllCaps(false);
        retryButton.setTextColor(Color.WHITE);
        retryButton.setTextSize(15);
        GradientDrawable background = new GradientDrawable();
        background.setColor(Color.rgb(22, 87, 200));
        background.setCornerRadius(dp(14));
        retryButton.setBackground(background);
        retryButton.setOnClickListener(view -> retryFailedPage());
        content.addView(retryButton, new LinearLayout.LayoutParams(dp(220), dp(52)));

        FrameLayout.LayoutParams contentParams = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        offlineOverlay.addView(content, contentParams);
        root.addView(offlineOverlay, new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private TextView text(String value, int size, int color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setGravity(Gravity.CENTER);
        if (bold) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return view;
    }

    private void addText(LinearLayout parent, TextView view, int top, int bottom) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.topMargin = dp(top);
        params.bottomMargin = dp(bottom);
        parent.addView(view, params);
    }

    private void retryFailedPage() {
        if (!hasInternetConnection()) {
            updateConnectionViews();
            return;
        }
        if (!pageFailed && contentReady && !recovering) {
            // Connectivity returning must not reload a live question or its pending writes.
            updateConnectionViews();
            return;
        }
        if (getBridge() == null || getBridge().getWebView() == null) return;
        String target = failedUrl;
        if (!trustedAppUrl(target)) target = getBridge().getServerUrl();
        if (!trustedAppUrl(target)) return;
        pageFailed = false;
        recovering = true;
        loading = true;
        updateConnectionViews();
        getBridge().getWebView().loadUrl(target);
    }

    private boolean trustedAppUrl(String value) {
        if (value == null || getBridge() == null) return false;
        String serverUrl = getBridge().getServerUrl();
        if (serverUrl == null) return false;
        Uri url = Uri.parse(value);
        Uri server = Uri.parse(serverUrl);
        return "https".equals(url.getScheme()) && url.getHost() != null
            && url.getHost().equalsIgnoreCase(server.getHost())
            && url.getPort() == server.getPort() && url.getUserInfo() == null;
    }

    private boolean hasInternetConnection() {
        if (connectivityManager == null) return false;
        Network network = connectivityManager.getActiveNetwork();
        if (network == null) return false;
        NetworkCapabilities capabilities = connectivityManager.getNetworkCapabilities(network);
        return capabilities != null
            && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }

    private void updateConnectionViews() {
        if (destroyed || offlineOverlay == null) return;
        boolean online = hasInternetConnection();
        boolean fullScreen = pageFailed || recovering || (!contentReady && !online);
        offlineBanner.setVisibility(!online && !fullScreen ? View.VISIBLE : View.GONE);
        offlineOverlay.setVisibility(fullScreen ? View.VISIBLE : View.GONE);
        if (!fullScreen) {
            if (!online) offlineBanner.bringToFront();
            return;
        }
        offlineTitle.setText(!online ? "İnternet bağlantısı yok"
            : loading ? "Bağlantı kuruluyor" : "Sayfa açılamadı");
        offlineDescription.setText(!online ? "Bağlantını kontrol edip tekrar deneyebilirsin."
            : loading ? "TEOSFER yükleniyor…" : failureMessage);
        retryButton.setEnabled(!loading || !online);
        retryButton.setText(loading && online ? "Yükleniyor…" : "Tekrar dene");
        offlineOverlay.bringToFront();
    }

    private void registerNetworkCallback() {
        if (connectivityManager == null) return;
        networkCallback = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(Network network) { refreshConnection(); }
            @Override
            public void onLost(Network network) { refreshConnection(); }
            @Override
            public void onCapabilitiesChanged(Network network, NetworkCapabilities capabilities) {
                refreshConnection();
            }
        };
        try {
            connectivityManager.registerDefaultNetworkCallback(networkCallback);
        } catch (SecurityException exception) {
            networkCallback = null;
        }
    }

    private void refreshConnection() {
        runOnUiThread(() -> {
            if (!destroyed) updateConnectionViews();
        });
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onResume() {
        super.onResume();
        updateConnectionViews();
    }

    @Override
    public void onDestroy() {
        destroyed = true;
        if (connectivityManager != null && networkCallback != null) {
            try {
                connectivityManager.unregisterNetworkCallback(networkCallback);
            } catch (IllegalArgumentException ignored) {
                // The callback may already have been unregistered by Android.
            }
        }
        super.onDestroy();
    }
}
