package com.teosfer.app;

import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private FrameLayout offlineOverlay;
    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;
    private boolean wasOffline = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        );

        connectivityManager =
            (ConnectivityManager) getSystemService(
                Context.CONNECTIVITY_SERVICE
            );

        createOfflineOverlay();
        registerNetworkCallback();
        updateOfflineState();
    }

    private void createOfflineOverlay() {
        ViewGroup root =
            findViewById(android.R.id.content);

        if (root == null) {
            return;
        }

        offlineOverlay =
            new FrameLayout(this);

        offlineOverlay.setBackgroundColor(
            Color.rgb(11, 23, 40)
        );

        offlineOverlay.setVisibility(
            View.GONE
        );

        LinearLayout content =
            new LinearLayout(this);

        content.setOrientation(
            LinearLayout.VERTICAL
        );

        content.setGravity(
            Gravity.CENTER
        );

        int horizontalPadding =
            dp(32);

        content.setPadding(
            horizontalPadding,
            dp(32),
            horizontalPadding,
            dp(32)
        );

        FrameLayout.LayoutParams contentParams =
            new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT
            );

        contentParams.gravity =
            Gravity.CENTER;

        TextView icon =
            new TextView(this);

        icon.setText(
            "\u2601"
        );

        icon.setTextColor(
            Color.rgb(154, 196, 235)
        );

        icon.setTextSize(42);
        icon.setGravity(Gravity.CENTER);

        LinearLayout.LayoutParams iconParams =
            new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );

        iconParams.bottomMargin =
            dp(18);

        content.addView(
            icon,
            iconParams
        );

        TextView title =
            new TextView(this);

        title.setText(
            "\u0130nternet ba\u011flant\u0131s\u0131 yok"
        );

        title.setTextColor(
            Color.WHITE
        );

        title.setTextSize(22);

        title.setTypeface(
            Typeface.DEFAULT,
            Typeface.BOLD
        );

        title.setGravity(
            Gravity.CENTER
        );

        content.addView(
            title
        );

        TextView description =
            new TextView(this);

        description.setText(
            "TEOSFER'e devam etmek i\u00e7in "
            + "internet ba\u011flant\u0131n\u0131 kontrol et."
        );

        description.setTextColor(
            Color.rgb(184, 199, 217)
        );

        description.setTextSize(14);

        description.setGravity(
            Gravity.CENTER
        );

        description.setLineSpacing(
            0,
            1.15f
        );

        LinearLayout.LayoutParams descriptionParams =
            new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );

        descriptionParams.topMargin =
            dp(10);

        descriptionParams.bottomMargin =
            dp(26);

        content.addView(
            description,
            descriptionParams
        );

        Button retryButton =
            new Button(this);

        retryButton.setText(
            "Tekrar Dene"
        );

        retryButton.setTextColor(
            Color.WHITE
        );

        retryButton.setTextSize(14);

        retryButton.setAllCaps(false);

        retryButton.setTypeface(
            Typeface.DEFAULT,
            Typeface.BOLD
        );

        retryButton.setPadding(
            dp(24),
            0,
            dp(24),
            0
        );

        retryButton.setMinHeight(
            dp(48)
        );

        GradientDrawable buttonBackground =
            new GradientDrawable();

        buttonBackground.setColor(
            Color.rgb(22, 87, 200)
        );

        buttonBackground.setCornerRadius(
            dp(14)
        );

        retryButton.setBackground(
            buttonBackground
        );

        LinearLayout.LayoutParams buttonParams =
            new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(52)
            );

        buttonParams.leftMargin =
            dp(16);

        buttonParams.rightMargin =
            dp(16);

        retryButton.setOnClickListener(
            view -> {
                if (hasInternetConnection()) {
                    hideOfflineOverlay();

                    WebView webView =
                        getBridge() != null
                            ? getBridge().getWebView()
                            : null;

                    if (webView != null) {
                        webView.reload();
                    }
                } else {
                    showOfflineOverlay();
                }
            }
        );

        content.addView(
            retryButton,
            buttonParams
        );

        offlineOverlay.addView(
            content,
            contentParams
        );

        root.addView(
            offlineOverlay,
            new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        );

        offlineOverlay.bringToFront();
    }

    private void registerNetworkCallback() {
        if (connectivityManager == null) {
            return;
        }

        networkCallback =
            new ConnectivityManager.NetworkCallback() {

                @Override
                public void onAvailable(
                    Network network
                ) {
                    runOnUiThread(
                        () -> updateOfflineState()
                    );
                }

                @Override
                public void onLost(
                    Network network
                ) {
                    runOnUiThread(
                        () -> updateOfflineState()
                    );
                }

                @Override
                public void onCapabilitiesChanged(
                    Network network,
                    NetworkCapabilities capabilities
                ) {
                    runOnUiThread(
                        () -> updateOfflineState()
                    );
                }
            };

        try {
            connectivityManager
                .registerDefaultNetworkCallback(
                    networkCallback
                );
        } catch (Exception ignored) {
            // Uygulama akisini bozma.
        }
    }

    private boolean hasInternetConnection() {
        if (connectivityManager == null) {
            return false;
        }

        Network network =
            connectivityManager
                .getActiveNetwork();

        if (network == null) {
            return false;
        }

        NetworkCapabilities capabilities =
            connectivityManager
                .getNetworkCapabilities(
                    network
                );

        if (capabilities == null) {
            return false;
        }

        return capabilities.hasCapability(
            NetworkCapabilities.NET_CAPABILITY_INTERNET
        ) && capabilities.hasCapability(
            NetworkCapabilities.NET_CAPABILITY_VALIDATED
        );
    }

    private void updateOfflineState() {
        boolean online =
            hasInternetConnection();

        if (!online) {
            wasOffline = true;
            showOfflineOverlay();
            return;
        }

        boolean shouldReload =
            wasOffline;

        wasOffline = false;

        hideOfflineOverlay();

        if (shouldReload) {
            WebView webView =
                getBridge() != null
                    ? getBridge().getWebView()
                    : null;

            if (webView != null) {
                webView.reload();
            }
        }
    }

    private void showOfflineOverlay() {
        if (offlineOverlay == null) {
            return;
        }

        offlineOverlay.setVisibility(
            View.VISIBLE
        );

        offlineOverlay.bringToFront();
    }

    private void hideOfflineOverlay() {
        if (offlineOverlay == null) {
            return;
        }

        offlineOverlay.setVisibility(
            View.GONE
        );
    }

    private int dp(int value) {
        return Math.round(
            value
                * getResources()
                    .getDisplayMetrics()
                    .density
        );
    }

    @Override
    public void onDestroy() {
        if (
            connectivityManager != null &&
            networkCallback != null
        ) {
            try {
                connectivityManager
                    .unregisterNetworkCallback(
                        networkCallback
                    );
            } catch (Exception ignored) {
                // Activity kapanirken hata verme.
            }
        }

        super.onDestroy();
    }
}
