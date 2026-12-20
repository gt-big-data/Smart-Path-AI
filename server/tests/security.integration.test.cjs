/** Authorization regression tests. Uses a fresh disposable MongoDB on loopback port 27028 only. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const express = require('express');
const User = require('../models/User').default;
const QuizHistory = require('../models/QuizHistory').default;
const chatRoutes = require('../routes/chatRoutes').default;
const graphRoutes = require('../routes/graphRoutes').default;
const quizHistoryRoutes = require('../routes/quizHistoryRoutes').default;

const uri = process.env.SECURITY_TEST_MONGO_URI;
if (!uri || !/^mongodb:\/\/127\.0\.0\.1:27028\/smartpath_security_test_[a-z0-9]+$/.test(uri)) {
  throw new Error('SECURITY_TEST_MONGO_URI must name a disposable database on localhost:27028');
}
let server, base, alice, bob, ownedDatabase = false;

before(async () => {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  assert.equal((await mongoose.connection.db.listCollections().toArray()).length, 0);
  ownedDatabase = true;
  alice = String((await User.create({ email: 'alice@example.test', chats: [{ chat_id: 'a1', title: 'Alice chat', messages: [] }] }))._id);
  bob = String((await User.create({ email: 'bob@example.test', chats: [{ chat_id: 'b1', title: 'Bob chat', messages: [] }] }))._id);
  await QuizHistory.create({ userID: alice, chatID: 'a1', concepts: [], questions: [] });
  await QuizHistory.create({ userID: bob, chatID: 'b1', concepts: [], questions: [] });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const user = req.headers['x-test-user'];
    req.session = user ? { passport: { user } } : {};
    next();
  });
  app.use('/chat', chatRoutes);
  app.use('/api', graphRoutes);
  app.use('/api/quiz-history', quizHistoryRoutes);
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (ownedDatabase) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

async function get(path, user) {
  const response = await fetch(base + path, { headers: user ? { 'X-Test-User': user } : {} });
  return { status: response.status, data: await response.json().catch(() => null) };
}

test('chat list requires a session and only returns the caller\'s own chats', async () => {
  assert.equal((await get(`/chat/${alice}/chats`)).status, 401);
  assert.equal((await get(`/chat/${alice}/chats`, bob)).status, 403);
  const own = await get(`/chat/${alice}/chats`, alice);
  assert.equal(own.status, 200);
  assert.deepEqual(own.data.map(c => c.chat_id), ['a1']);
});

test('"all quiz histories" never returns another user\'s records', async () => {
  assert.equal((await get('/api/quiz-history/admin/all')).status, 401);
  const res = await get('/api/quiz-history/admin/all', alice);
  assert.equal(res.status, 200);
  assert.equal(res.data.totalCount, 1);
  assert.deepEqual(res.data.quizHistories.map(q => q.userID), [alice]);
});

test('graph and AI endpoints reject anonymous callers', async () => {
  for (const path of [
    '/api/view-graph?graph_id=x', '/api/node-metadata?graph_id=x&concept_id=y',
    '/api/search-graph?graph_id=x&query=y', '/api/semantic-search-graph?graph_id=x&query=y',
  ]) assert.equal((await get(path)).status, 401, path);
  const post = await fetch(base + '/api/generate-conversation-response', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'hi', graph_id: 'x' }),
  });
  assert.equal(post.status, 401);
});
