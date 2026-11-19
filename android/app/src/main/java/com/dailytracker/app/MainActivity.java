package com.dailytracker.app;

import android.os.Bundle;

import androidx.activity.EdgeToEdge;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Draw behind the status and navigation bars. Capacitor's SystemBars plugin (insetsHandling)
        // and the app's env(safe-area-inset-*) padding keep the top bar and tab bar clear of them.
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);
    }
}
