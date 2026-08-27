import type { CapacitorConfig } from '@capacitor/cli';

const serverUrl = (process.env.DAM_SERVER_URL || 'http://localhost:3580').replace(/\/$/, '');

const config: CapacitorConfig = {
  appId: 'com.joshclaw.damflood',
  appName: 'Dam Flood Prevention System',
  webDir: 'www',
  server: {
    url: serverUrl,
    cleartext: serverUrl.startsWith('http://'),
    allowNavigation: [new URL(serverUrl).hostname],
  },
};

export default config;
