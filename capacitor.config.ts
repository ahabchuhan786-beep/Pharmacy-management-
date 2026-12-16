import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.akpharmacy.management',
  appName: 'PharmaFlow',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    allowNavigation: [
      'celestial-icon-0xctm.firebaseapp.com',
      'celestial-icon-0xctm.web.app',
      'accounts.google.com',
      '*.google.com',
      'github.com',
      '*.github.com',
      'login.microsoftonline.com',
      'login.live.com',
      '*.microsoftonline.com',
    ],
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
