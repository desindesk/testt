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
    }
  }
} satisfies Record<string, unknown>;

export type MobileCapacitorConfig = typeof config;
export type CapacitorCliType = CapacitorConfig;
export default config;
