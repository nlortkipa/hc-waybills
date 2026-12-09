import type { CapacitorConfig } from '@capacitor/cli'

// The app is a shell around the website. It bundles only android-shell/: a first screen asking for the
// server address (e.g. 192.168.1.20:8080). MainActivity saves it and from then on opens that server and
// shows whatever it serves, so website updates reach the app with no new APK, and one APK works with
// any server. If the server can't be reached, offline.html retries or lets the address be changed.
const config: CapacitorConfig = {
  appId: 'ge.hc.portal',
  appName: 'HC Waybill',
  webDir: 'android-shell',
  // http: the first screen checks a plain-http address on the local network before saving it.
  server: { androidScheme: 'http' },
}

export default config
