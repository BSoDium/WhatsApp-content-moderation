const ANDROID_PACKAGE = 'com.tailscale.ipn';
const ANDROID_STORE_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;
// Tailscale's own link to its main screen. Android only accepts this full form, from version 1.104.
const MAIN_SCREEN = 'navigate/main/devices';

const APPLE_URL = `tailscale://${MAIN_SCREEN}`;
const ANDROID_URL = `intent://${MAIN_SCREEN}#Intent;scheme=tailscale;package=${ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(ANDROID_STORE_URL)};end`;

/** The address that opens the Tailscale app, or null where it is not known to answer to one (Windows, Linux). On Android the store page opens instead when the app is missing or too old. */
export function tailscaleAppUrl(userAgent: string): string | null {
  if (userAgent.includes('Android')) return ANDROID_URL;
  // An iPad also calls itself a Macintosh.
  if (/Macintosh|iPhone|iPad/.test(userAgent)) return APPLE_URL;
  return null;
}
