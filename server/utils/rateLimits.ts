import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { Request } from 'express';
import { sessionUserId } from './requireAuth';

const WINDOW_MS = 15 * 60 * 1000;

// Signed-in users are counted per account so a shared campus/office IP does not
// throttle everyone at once; anonymous callers are counted per IP.
const keyByUserOrIp = (req: Request): string => {
  const user = sessionUserId(req);
  return user ? `user:${user}` : `ip:${ipKeyGenerator(req.ip ?? '')}`;
};

const tooMany = { error: 'Too many requests, please try again later.' };

/** Broad ceiling for the whole API; high enough that normal UI polling never reaches it. */
export const apiLimiter = rateLimit({
  windowMs: WINDOW_MS, limit: 3000, keyGenerator: keyByUserOrIp,
  standardHeaders: 'draft-7', legacyHeaders: false, message: tooMany,
});

/** Login/signup brute-force guard. Successful logins do not count against the limit. */
export const authLimiter = rateLimit({
  windowMs: WINDOW_MS, limit: 30, skipSuccessfulRequests: true,
  keyGenerator: (req) => `ip:${ipKeyGenerator(req.ip ?? '')}`,
  standardHeaders: 'draft-7', legacyHeaders: false, message: tooMany,
});

/** Endpoints that trigger paid AI work (PDF processing, exam generation, chat). */
export const expensiveLimiter = rateLimit({
  windowMs: WINDOW_MS, limit: 200, keyGenerator: keyByUserOrIp,
  standardHeaders: 'draft-7', legacyHeaders: false, message: tooMany,
});
