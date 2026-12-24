/// <reference lib="webworker" />
import { isGatewayStatus } from '../lib/serverReachability';
import { outageNotification } from './outageNotification';
import { renewSubscription } from './renewSubscription';

declare const self: ServiceWorkerGlobalScope;
// Filled in by the plugin in serviceWorkerPlugin.ts.
declare const __PRECACHE__: { version: string; files: string[] };

const PRECACHE = __PRECACHE__;
const CACHE_PREFIX = 'app-shell-';
const CACHE_NAME = `${CACHE_PREFIX}${PRECACHE.version}`;
const PAGE = '/';
const FILES = new Set(PRECACHE.files);
// With Tailscale off the request usually hangs rather than fails, and the page stays blank until this runs out.
const PAGE_TIMEOUT_MS = 3000;

async function precache(): Promise<void> {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll([PAGE, ...FILES].map((url) => new Request(url, { cache: 'reload' })));
  await self.skipWaiting();
}

async function dropOldCaches(): Promise<void> {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map((name) => caches.delete(name)));
  await self.clients.claim();
}

// The timeout covers the wait for headers only: aborting later would cut a slow page off halfway.
async function fetchPage(request: Request): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PAGE_TIMEOUT_MS);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Network first, so an updated server is never hidden behind the stored page.
async function respondWithPage(request: Request): Promise<Response> {
  const stored = await caches.match(PAGE, { cacheName: CACHE_NAME });
  if (!stored) return fetch(request);
  try {
    const response = await fetchPage(request);
    return isGatewayStatus(response.status) ? stored : response;
  } catch {
    return stored;
  }
}

async function respondWithFile(request: Request): Promise<Response> {
  return (await caches.match(request, { cacheName: CACHE_NAME })) ?? fetch(request);
}

async function openApp(): Promise<void> {
  const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (open) await open.focus();
  else await self.clients.openWindow(PAGE);
}

self.addEventListener('install', (event) => event.waitUntil(precache()));
self.addEventListener('activate', (event) => event.waitUntil(dropOldCaches()));

// Everything not named here goes straight to the network. That includes all of /api: contacts, messages and photos must never be stored on the device.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate' && url.pathname === PAGE) event.respondWith(respondWithPage(request));
  else if (FILES.has(url.pathname)) event.respondWith(respondWithFile(request));
});

self.addEventListener('push', (event) => {
  const { title, options } = outageNotification(event.data?.text());
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openApp());
});

self.addEventListener('pushsubscriptionchange', (event) => event.waitUntil(renewSubscription(self.registration.pushManager, event.oldSubscription?.endpoint)));
