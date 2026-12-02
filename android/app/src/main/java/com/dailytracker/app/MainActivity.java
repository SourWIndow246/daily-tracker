package com.dailytracker.app;

import android.content.Intent;
import android.content.res.Configuration;
import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import androidx.webkit.ScriptHandler;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.dailytracker.app.widget.WidgetBridgePlugin;
import com.getcapacitor.BridgeActivity;

import java.util.Collections;

public class MainActivity extends BridgeActivity {
    private ScriptHandler osThemeScript;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Draw behind the status and navigation bars. Capacitor's SystemBars plugin (insetsHandling)
        // and the app's env(safe-area-inset-*) padding keep the top bar and tab bar clear of them.
        // Official hand-off from the launch screen: shows the system splash, then switches to the
        // app theme named by postSplashScreenTheme (no title bar, app background). Must run first.
        SplashScreen.installSplashScreen(this);
        EdgeToEdge.enable(this);

        // Home-screen widget and the shortcut replay guard: both must run before super.onCreate.
        dropReplayedLaunchData();
        registerPlugin(WidgetBridgePlugin.class);
        registerPlugin(com.dailytracker.app.steps.PhoneStepsPlugin.class);
        // End of widget block.

        // Health Connect plugin (steps, sleep, weight; Kotlin, in ./healthconnect). App-local, so it
        // is registered here, before super.onCreate, rather than by `cap sync`.
        registerPlugin(com.dailytracker.app.healthconnect.HealthConnectPlugin.class);
        super.onCreate(savedInstanceState);
        applyOsTheme(getResources().getConfiguration());
    }

    @Override
    public void onResume() {
        super.onResume();
        applyOsTheme(getResources().getConfiguration());
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applyOsTheme(newConfig); // uiMode is in configChanges, so the activity is not recreated
    }

    /**
     * Reopening the app from Recents after Android killed it replays the task's first intent, which
     * for a long-press shortcut is the dailytracker://open/... URL, so "Log water" would add a second
     * glass. Android marks that replay with FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY; the URL is dropped
     * then, before Capacitor reads it (Bridge keeps getIntent().getData() as the launch URL).
     */
    private void dropReplayedLaunchData() {
        Intent launch = getIntent();
        if (launch != null && (launch.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
            setIntent(new Intent(launch).setData(null));
        }
    }

    /**
     * The WebView's prefers-color-scheme does not follow the phone's dark mode here, so tell the
     * page directly. html[data-os-theme] is set before any page script runs (no light flash) and
     * updated live when the phone switches; tokens.css reads it when the app theme is "system".
     */
    private void applyOsTheme(Configuration config) {
        if (getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        boolean dark =
            (config.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        String js = "document.documentElement.setAttribute('data-os-theme','"
            + (dark ? "dark" : "light") + "');";
        try {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                if (osThemeScript != null) osThemeScript.remove();
                osThemeScript =
                    WebViewCompat.addDocumentStartJavaScript(webView, js, Collections.singleton("*"));
            }
        } catch (RuntimeException ignored) {
            // Older WebView: the live update below still applies once the page is up.
        }
        webView.evaluateJavascript(js, null);
    }
}
