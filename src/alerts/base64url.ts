const BASE64URL = /^[A-Za-z0-9_-]+$/;

export function isBase64UrlOfBytes(value: unknown, bytes: number): value is string {
  return typeof value === 'string' && BASE64URL.test(value) && Buffer.from(value, 'base64url').length === bytes;
}
