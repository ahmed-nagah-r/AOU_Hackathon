/**
 * WebSocket origin for backend streams.
 *
 * With `NEXT_PUBLIC_API_URL` unset the app is served same-origin behind nginx,
 * so the socket must follow the page's host and use `wss:` under HTTPS.
 */
export function getWsBase(): string {
  const api = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
  if (api) {
    return api.replace(/^https/, "wss").replace(/^http/, "ws");
  }
  if (typeof window === "undefined") {
    return "";
  }
  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  return `${protocol}://${window.location.host}`;
}
