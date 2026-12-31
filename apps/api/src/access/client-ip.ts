import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { NextFunction, Request, Response } from 'express';

const hash = (s: string) => createHash('sha256').update(s).digest();
const webServer = new WeakSet<Request>();

/** The website's server asking for itself (a page for everybody), not for one visitor. */
export const isWebServer = (req: Request): boolean => webServer.has(req);

/**
 * Logins and pages come from the website's server, so without help every visitor would share its
 * address and its limits. It proves who it is with a secret and says who the visitor is.
 */
export function clientIpMiddleware(secret: string) {
  const want = hash(secret);
  return (req: Request, _res: Response, next: NextFunction): void => {
    const got = req.headers['x-web-secret'];
    const ip = req.headers['x-visitor-ip'];
    delete req.headers['x-web-secret']; // never in a log
    if (secret && typeof got === 'string' && timingSafeEqual(hash(got), want)) {
      if (typeof ip === 'string' && isIP(ip))
        Object.defineProperty(req, 'ip', { value: ip, configurable: true });
      else webServer.add(req);
    }
    next();
  };
}
