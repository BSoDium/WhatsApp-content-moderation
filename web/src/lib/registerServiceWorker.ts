const ACTIVATION_TIMEOUT_MS = 20_000;

let registering: Promise<unknown> = Promise.resolve();

/** Browsers only offer service workers over HTTPS or on localhost, so an app opened at a plain LAN address goes without one. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  registering = navigator.serviceWorker.register('/sw.js').catch((error: unknown) => console.warn('Could not register the service worker', error));
}

/** Undefined where nothing registers one, such as the live demo. `navigator.serviceWorker.ready` would never settle there. */
export async function currentRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (!('serviceWorker' in navigator)) return undefined;
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  await registering;
  return navigator.serviceWorker.getRegistration();
}

/** Subscribing needs an active worker, and on a first visit it is still storing the app's files. */
export async function activeRegistration(): Promise<ServiceWorkerRegistration> {
  const registration = await currentRegistration();
  if (!registration) throw new Error('The app has no service worker');
  if (registration.active) return registration;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The app is still being installed. Try again in a moment.')), ACTIVATION_TIMEOUT_MS);
    navigator.serviceWorker.ready.then((ready) => {
      clearTimeout(timer);
      resolve(ready);
    }, reject);
  });
}
