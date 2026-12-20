import { Request, Response, NextFunction, RequestHandler } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function splitOrigins(...values: Array<string | undefined>): string[] {
  return values
    .filter((value): value is string => Boolean(value))
    .flatMap(value => value.split(','))
    .map(origin => origin.trim())
    .filter(Boolean);
}

/**
 * Origins allowed to send state-changing requests with the session cookie.
 * Union of the CORS list, the Google-login list and the client URL.
 */
export function allowedOrigins(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const configured = splitOrigins(env.CORS_ORIGINS, env.AUTH_ALLOWED_ORIGINS, env.CLIENT_URL);
  return new Set(configured.length ? configured : ['http://localhost:5173']);
}

/**
 * CSRF defence for cookie sessions. The session cookie is SameSite=None in production (the
 * frontend lives on another site), so the browser attaches it to cross-site form posts. A
 * cross-site form post cannot be blocked by CORS (it is a "simple" request), but browsers always
 * send an Origin header on it, so we reject any state-changing request whose Origin is not ours.
 *
 * Requests with no Origin header (curl, server-to-server, health checks) are allowed: browsers
 * send Origin on every cross-site POST/PUT/PATCH/DELETE, so a missing header is not a CSRF vector.
 */
export function createOriginCheck(env: NodeJS.ProcessEnv = process.env): RequestHandler {
  const allowed = allowedOrigins(env);
  return (req: Request, res: Response, next: NextFunction) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = req.get('origin');
    if (!origin) return next();
    if (allowed.has(origin)) return next();
    try {
      // Same-origin requests (frontend served by this server) carry our own host.
      if (new URL(origin).host === req.get('host')) return next();
    } catch {
      // fall through to rejection
    }
    return res.status(403).json({ message: 'Origin not allowed' });
  };
}
