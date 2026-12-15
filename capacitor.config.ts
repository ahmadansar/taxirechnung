import type { CapacitorConfig } from '@capacitor/cli'

// Android + iPhone apps of Taxi Rechnung. Build the web files with `npm run build:native`,
// then `npx cap sync`. Store builds run on GitHub Actions (.github/workflows/android.yml, ios.yml).
const config: CapacitorConfig = {
  appId: 'de.meinerechnungs.app', // = Play Store package ID / App Store bundle ID – never change
  appName: 'Taxi Rechnung',
  webDir: 'dist-native',
  backgroundColor: '#111111',
  android: {
    // same scheme as the web: localStorage / logins live under https://localhost
    allowMixedContent: false,
  },
  ios: {
    contentInset: 'never',
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
      style: 'DEFAULT', // follows light / dark mode like the app
    },
  },
}

export default config
