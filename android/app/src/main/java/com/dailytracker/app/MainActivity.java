package com.dailytracker.app;

import android.os.Bundle;

import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Draw behind the status and navigation bars. Capacitor's SystemBars plugin (insetsHandling)
        // and the app's env(safe-area-inset-*) padding keep the top bar and tab bar clear of them.
        // Official hand-off from the launch screen: shows the system splash, then switches to the
        // app theme named by postSplashScreenTheme (no title bar, app background). Must run first.
        SplashScreen.installSplashScreen(this);
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);
    }
}
