export type PushStatus = 'hidden' | 'insecure' | 'needs-home-screen' | 'unsupported' | 'denied' | 'off' | 'on';

export interface PushEnvironment {
  secureContext: boolean;
  serviceWorkerOffered: boolean;
  registered: boolean;
  pushOffered: boolean;
  appleMobile: boolean;
  installed: boolean;
  permission: NotificationPermission;
  subscribed: boolean;
}

export function isAppleMobile(userAgent: string, maxTouchPoints: number): boolean {
  // An iPad calls itself a Macintosh, but no Mac has a touch screen.
  return /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes('Macintosh') && maxTouchPoints > 1);
}

export function pushStatus(env: PushEnvironment): PushStatus {
  if (!env.serviceWorkerOffered) return env.secureContext ? 'unsupported' : 'insecure';
  if (!env.registered) return 'hidden';
  if (!env.pushOffered) return env.appleMobile && !env.installed ? 'needs-home-screen' : 'unsupported';
  if (env.permission === 'denied') return 'denied';
  return env.permission === 'granted' && env.subscribed ? 'on' : 'off';
}
