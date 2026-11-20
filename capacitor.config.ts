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
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover' },
    // Edge-to-edge apps must opt in to resizing for the keyboard, or inputs end up behind it.
    Keyboard: { resize: 'body', resizeOnFullScreen: true },
  },
}

export default config
