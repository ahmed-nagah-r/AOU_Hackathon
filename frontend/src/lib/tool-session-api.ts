/** Authenticated fetch helpers for MCQ/diagram adaptive session endpoints. */

const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");

function authHeaders(accessToken: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${accessToken}`,
  };
}

export async function toolSessionFetch(
  path: string,
  accessToken: string,
  init?: RequestInit,
): Promise<Response> {
  return fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...authHeaders(accessToken),
      ...(init?.headers as Record<string, string> | undefined),
    },
    signal: init?.signal,
  });
}

export { API_BASE as TOOL_SESSION_API_BASE };
