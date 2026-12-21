import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import express from 'express';
import type { Server } from 'http';

// Replace the controller so an authorised request never reaches multer, Mongo or the AI server.
vi.mock('../controllers/uploadController', () => ({
  upload: { single: () => (_req: any, _res: any, next: any) => next() },
  processPdf: vi.fn((_req: any, res: any) => res.status(204).end()),
  cancelProcessing: vi.fn((_req: any, res: any) => res.status(204).end()),
}));

import uploadRoutes from '../routes/uploadRoutes';
import { processPdf } from '../controllers/uploadController';

let server: Server;
let base: string;

beforeAll(async () => {
  const app = express();
  app.use((req, _res, next) => {
    const user = req.headers['x-test-user'];
    (req as any).session = user ? { passport: { user } } : {};
    next();
  });
  app.use('/upload', uploadRoutes);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});

afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));

test('anonymous PDF upload is rejected with 401 before any processing starts', async () => {
  vi.mocked(processPdf).mockClear();
  const response = await fetch(`${base}/upload/process-pdf`, { method: 'POST' });
  expect(response.status).toBe(401);
  expect(response.headers.get('content-type')).not.toMatch(/event-stream/);
  expect(processPdf).not.toHaveBeenCalled();
});

test('an empty session object (no passport user) is also rejected', async () => {
  const response = await fetch(`${base}/upload/process-pdf`, { method: 'POST', headers: { 'x-test-user': '' } });
  expect(response.status).toBe(401);
});

test('a signed-in user reaches the upload handler', async () => {
  vi.mocked(processPdf).mockClear();
  const response = await fetch(`${base}/upload/process-pdf`, { method: 'POST', headers: { 'x-test-user': 'user-1' } });
  expect(response.status).toBe(204);
  expect(processPdf).toHaveBeenCalledTimes(1);
});
