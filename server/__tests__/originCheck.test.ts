import { expect, test } from 'vitest';
import { createOriginCheck } from '../utils/originCheck';

const env = { CORS_ORIGINS: 'https://app.example.test, http://localhost:5173', AUTH_ALLOWED_ORIGINS: 'https://other.example.test' } as NodeJS.ProcessEnv;

function run(method: string, headers: Record<string, string>, e = env) {
  const req: any = { method, get: (name: string) => headers[name.toLowerCase()] };
  let status = 200;
  let nextCalled = false;
  const res: any = { status(code: number) { status = code; return this; }, json() { return this; } };
  createOriginCheck(e)(req, res, () => { nextCalled = true; });
  return { status, nextCalled };
}

test('allows POST from a configured origin (CORS list and auth list)', () => {
  expect(run('POST', { origin: 'https://app.example.test' }).nextCalled).toBe(true);
  expect(run('POST', { origin: 'https://other.example.test' }).nextCalled).toBe(true);
});

test('rejects POST/PUT/PATCH/DELETE from an unknown origin with 403', () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const result = run(method, { origin: 'https://evil.example', host: 'api.example.test' });
    expect(result).toEqual({ status: 403, nextCalled: false });
  }
});

test('safe methods are never blocked', () => {
  expect(run('GET', { origin: 'https://evil.example' }).nextCalled).toBe(true);
  expect(run('OPTIONS', { origin: 'https://evil.example' }).nextCalled).toBe(true);
});

test('requests without an Origin header (curl, server-to-server) are allowed', () => {
  expect(run('POST', {}).nextCalled).toBe(true);
});

test('same-origin requests (frontend served by this server) are allowed', () => {
  expect(run('POST', { origin: 'https://api.example.test', host: 'api.example.test' }).nextCalled).toBe(true);
});

test('a lookalike origin and a malformed origin are rejected', () => {
  expect(run('POST', { origin: 'https://app.example.test.evil.example', host: 'api.example.test' }).status).toBe(403);
  expect(run('POST', { origin: 'null', host: 'api.example.test' }).status).toBe(403);
});

test('falls back to the localhost dev origin when nothing is configured', () => {
  expect(run('POST', { origin: 'http://localhost:5173' }, {} as NodeJS.ProcessEnv).nextCalled).toBe(true);
  expect(run('POST', { origin: 'https://evil.example', host: 'x' }, {} as NodeJS.ProcessEnv).status).toBe(403);
});
