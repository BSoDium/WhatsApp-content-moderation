import { expect, test } from 'vitest';
import { tailscaleAppUrl } from './tailscaleApp';

test('Android gets an intent for the Tailscale package, with its store page as the fallback', () => {
  const url = tailscaleAppUrl('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/150.0.0.0 Mobile Safari/537.36');
  expect(url).toBe(
    'intent://navigate/main/devices#Intent;scheme=tailscale;package=com.tailscale.ipn;S.browser_fallback_url=https%3A%2F%2Fplay.google.com%2Fstore%2Fapps%2Fdetails%3Fid%3Dcom.tailscale.ipn;end',
  );
});

test.each(['Macintosh; Intel Mac OS X 10_15_7', 'iPhone; CPU iPhone OS 26_0 like Mac OS X'])('%s gets the Tailscale link', (device) => {
  expect(tailscaleAppUrl(`Mozilla/5.0 (${device}) AppleWebKit/605.1.15`)).toBe('tailscale://navigate/main/devices');
});

test.each(['Windows NT 10.0; Win64; x64', 'X11; Linux x86_64'])('%s gets no link', (device) => {
  expect(tailscaleAppUrl(`Mozilla/5.0 (${device}) AppleWebKit/537.36`)).toBeNull();
});
