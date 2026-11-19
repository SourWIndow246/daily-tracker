import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.dailytracker.app',
  appName: 'Daily Tracker',
  webDir: 'dist',
  server: { androidScheme: 'https' },
  plugins: {
    // Edge-to-edge: Capacitor 8 draws the WebView under the system bars. With "css" it also exposes
    // --safe-area-inset-* variables; the app itself reads env(safe-area-inset-*) (viewport-fit=cover).
    SystemBars: { insetsHandling: 'css' },
  },
}

export default config
