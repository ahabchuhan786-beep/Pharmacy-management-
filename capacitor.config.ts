import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'Com.pharmaflow.app',
  appName: 'Pharmaflow',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    allowNavigation: [
      'celestial-icon-0xctm.firebaseapp.com',
      'celestial-icon-0xctm.web.app',
      'accounts.google.com',
      '*.google.com',
    ],
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
