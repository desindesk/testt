import type { CapacitorConfig } from '@capacitor/cli';

const config = {
  appId: 'com.creativeworkos.app',
  appName: 'Creative Work OS',
  webDir: '../web/dist',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    CapacitorSQLite: {
      iosIsEncryption: true,
      androidIsEncryption: true
    },
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 0,
      backgroundColor: '#FFFFFF',
      darkModeBackgroundColor: '#0B1120',
      showSpinner: false
    }
  }
} satisfies Record<string, unknown>;

export type MobileCapacitorConfig = typeof config;
export type CapacitorCliType = CapacitorConfig;
export default config;
