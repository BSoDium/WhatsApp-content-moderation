const MAC_MANIFEST = '/manifest-mac.webmanifest';

// Chrome puts the maskable icon both in the Mac Dock and on Android, and a glyph large enough for the Dock gets too close to the edge of a round Android icon.
export function applyMacManifest(): void {
  if (!navigator.userAgent.includes('Macintosh')) return;
  document.querySelector('link[rel="manifest"]')?.setAttribute('href', MAC_MANIFEST);
}
