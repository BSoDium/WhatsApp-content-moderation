import { isGatewayStatus, reportConnectionTrouble } from './serverReachability';

type ApiOptions = Omit<RequestInit, 'headers'> & { headers?: Record<string, string> };

async function fetchReportingTrouble(path: string, options: ApiOptions): Promise<Response> {
  try {
    const res = await fetch(path, options);
    if (isGatewayStatus(res.status)) reportConnectionTrouble();
    return res;
  } catch (error: unknown) {
    reportConnectionTrouble();
    throw error;
  }
}

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const res = await fetchReportingTrouble(path, options);
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
      ? body.error
      : `Request failed (${res.status})`;
    throw new Error(error);
  }
  return body as T;
}
