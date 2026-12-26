import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The phone app shows the published web address of the installation, so sign-in, permissions and updates are the ones of the
 * browser. Set it when the app is built: CWOS_WEB_ADDRESS=https://work.example.com npm run sync --workspace=apps/mobile.
 */
const address = process.env.CWOS_WEB_ADDRESS?.trim().replace(/\/+$/, '');
if (address && !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(address)) throw new Error('CWOS_WEB_ADDRESS has to be an https:// address without a path.');

const config = {
  appId: 'com.creativeworkos.app',
  appName: 'Creative Work OS',
  // Shown when no address was set, and while the address cannot be reached.
  webDir: 'www',
  server: {
    androidScheme: 'https',
    errorPath: 'index.html',
    ...(address ? { url: address } : {})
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
