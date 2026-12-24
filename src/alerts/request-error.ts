/** Names a failed fetch without its message, which can contain the URL. */
export function describeRequestError(err: unknown): string {
  const cause = err instanceof Error && err.cause instanceof Error && 'code' in err.cause ? String(err.cause.code) : undefined;
  return cause ?? (err instanceof Error ? err.name : 'request failed');
}
