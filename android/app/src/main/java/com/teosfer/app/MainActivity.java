package com.teosfer.app;

import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final long BRAND_SPLASH_DURATION_MS = 1100L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        );

        showTeosferBrandSplash();
    }

    private void showTeosferBrandSplash() {
        FrameLayout root = findViewById(android.R.id.content);

        if (root == null) {
            return;
        }

        FrameLayout splash = new FrameLayout(this);
        splash.setBackgroundColor(Color.rgb(244, 247, 251));
        splash.setClickable(true);
        splash.setFocusable(true);

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.teosfer_splash_logo);
        logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        logo.setAdjustViewBounds(true);

        FrameLayout.LayoutParams logoParams =
            new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dpToPx(220)
            );

        logoParams.gravity = Gravity.CENTER;
        logoParams.leftMargin = dpToPx(36);
        logoParams.rightMargin = dpToPx(36);

        splash.addView(logo, logoParams);

        FrameLayout.LayoutParams splashParams =
            new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            );

        root.addView(splash, splashParams);

        splash.postDelayed(() -> {
            splash.animate()
                .alpha(0f)
                .setDuration(180L)
                .withEndAction(() -> root.removeView(splash))
                .start();
        }, BRAND_SPLASH_DURATION_MS);
    }

    private int dpToPx(int dp) {
        return Math.round(
            dp * getResources().getDisplayMetrics().density
        );
    }
}