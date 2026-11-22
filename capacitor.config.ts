import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.dailytracker.app',
  appName: 'Daily Tracker',
  webDir: 'dist',
  server: { androidScheme: 'https' },
  plugins: {
    // Edge-to-edge: Capacitor 8 draws the WebView under the system bars. With "css" it also exposes
    // --safe-area-inset-* variables; the app itself reads env(safe-area-inset-*) (viewport-fit=cover).
    // The page uses viewport-fit=cover; telling Capacitor up front avoids a layout jump at start.
    // "native": on WebViews older than Chrome 140 (most phones today) Capacitor pads the WebView away
    // from the status and navigation bars itself; newer ones get correct env(safe-area-inset-*).
    // ("css" additionally injects CSS variables, which crashes at start-up on those older WebViews
    // with "Error injecting safe area CSS", leaving the header under the status bar.)
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover' },
    // Edge-to-edge apps must opt in to resizing for the keyboard, or inputs end up behind it.
    // Hides the app in Recents and blocks screenshots. Off at start; the app turns it on only while the app lock is on.
    PrivacyScreen: { enable: false },
    Keyboard: { resize: 'body', resizeOnFullScreen: true },
  },
}

export default config
