import { expect, test } from 'vitest';
import { login, signup } from '../controllers/authController';
import { saveQuizHistory } from '../controllers/quizHistoryController';

function call(handler: any, body: unknown, session: unknown = {}) {
  const req: any = { body, session };
  let status = 200;
  let payload: any;
  const res: any = { status(code: number) { status = code; return this; }, json(data: unknown) { payload = data; return this; } };
  return Promise.resolve(handler(req, res, () => {})).then(() => ({ status, payload }));
}

test('login rejects an object in place of the email (NoSQL operator injection)', async () => {
  const result = await call(login, { email: { $ne: null }, password: 'x' });
  expect(result.status).toBe(400);
});

test('login rejects a non-string password', async () => {
  expect((await call(login, { email: 'a@example.test', password: { $ne: '' } })).status).toBe(400);
});

test('signup rejects non-string email, password and name', async () => {
  expect((await call(signup, { email: { $gt: '' }, password: 'Abcdef1!', name: 'n' })).status).toBe(400);
  expect((await call(signup, { email: 'a@example.test', password: ['x'], name: 'n' })).status).toBe(400);
  expect((await call(signup, { email: 'a@example.test', password: 'Abcdef1!', name: { $ne: 1 } })).status).toBe(400);
});

test('quiz history rejects an object conceptID', async () => {
  const body = {
    chat_id: 'c1',
    concepts: [{ conceptID: { $ne: null }, name: 'Limits' }],
    questions: [{ questionText: 'q', userAnswer: 'a', correctAnswer: 'a', explanation: 'e' }],
  };
  const result = await call(saveQuizHistory, body, { passport: { user: 'u1' } });
  expect(result.status).toBe(400);
  expect(result.payload.message).toMatch(/conceptID/);
});
