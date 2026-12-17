/**
 * Google's text-recognition library reports usage statistics to Google through a small upload
 * service. Reading text works entirely on the phone without it, so the service is left out of the app.
 */
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

const SERVICE = 'com.google.android.datatransport.runtime.backends.TransportBackendDiscovery';

module.exports = function withoutUsageStats(config) {
  return withAndroidManifest(config, (cfg) => {
    AndroidConfig.Manifest.ensureToolsAvailable(cfg.modResults);
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.service = (app.service ?? []).filter((s) => s.$['android:name'] !== SERVICE);
    app.service.push({ $: { 'android:name': SERVICE, 'tools:node': 'remove' } });
    return cfg;
  });
};
