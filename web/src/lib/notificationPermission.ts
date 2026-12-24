const CLICK_WAIT_MS = 500;

/**
 * Has to be called directly in the user's tap: Safari ignores a request made
 * later. The glass switch flips on pointerup, which a browser may not count as
 * a tap yet, so the request then waits for the click that follows.
 */
export function requestNotificationPermission(): Promise<NotificationPermission> {
  if (navigator.userActivation?.isActive !== false) return Notification.requestPermission();
  return new Promise((resolve, reject) => {
    function ask() {
      clearTimeout(timer);
      window.removeEventListener('click', ask, true);
      Notification.requestPermission().then(resolve, reject);
    }
    const timer = setTimeout(ask, CLICK_WAIT_MS);
    window.addEventListener('click', ask, true);
  });
}
