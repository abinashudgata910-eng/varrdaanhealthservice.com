import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.vardaanhealthservice.app',
  appName: 'Vardaan Health',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // When publishing with a hosted backend (for /api/* auth & Maps proxy),
    // set url to your production HTTPS deployment or proxy API base URL.
    allowNavigation: [
      'vardaanhealthservice.com',
      '*.vardaanhealthservice.com',
      '*.firebaseapp.com',
      'accounts.google.com',
    ],
  },
  android: {
    backgroundColor: '#FFFFFF',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    backgroundColor: '#FFFFFF',
    contentInset: 'automatic',
    preferredContentMode: 'mobile',
    allowsLinkPreview: false,
  },
};

export default config;
