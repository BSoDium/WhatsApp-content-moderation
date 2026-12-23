/** Browsers only offer service workers over HTTPS or on localhost, so an app opened at a plain LAN address goes without one. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch((error: unknown) => console.warn('Could not register the service worker', error));
}
