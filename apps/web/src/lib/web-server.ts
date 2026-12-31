/**
 * Headers for calls from the website's own server to the API. Without them the API would count
 * all visitors as one, because they all come from this server. Server only: the secret has no
 * NEXT_PUBLIC_ name, so it can never reach a browser.
 */
export function webServerHeaders(visitorIp?: string): Record<string, string> {
  const secret = process.env.WEB_PROXY_SECRET;
  if (!secret) return {};
  return { 'x-web-secret': secret, ...(visitorIp ? { 'x-visitor-ip': visitorIp } : {}) };
}
