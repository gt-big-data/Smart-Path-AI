import { Request, Response, NextFunction } from 'express';

/** Returns the signed-in user's id as a string, or null when the session is anonymous. */
export function sessionUserId(req: Request): string | null {
  const value = (req.session as any)?.passport?.user;
  const id = value && typeof value === 'object' ? value._id : value;
  return id ? String(id) : null;
}

/** Rejects requests that do not carry a signed-in session. */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!sessionUserId(req)) {
    res.status(401).json({ error: 'Unauthorized', message: 'Unauthorized' });
    return;
  }
  next();
}
