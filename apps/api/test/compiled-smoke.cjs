const { MongoMemoryServer } = require('mongodb-memory-server');
const { randomBytes } = require('node:crypto');
const assert = require('node:assert/strict');
async function run() {
  const mongo = await MongoMemoryServer.create();
  Object.assign(process.env, { NODE_ENV: 'test', MONGODB_URI: mongo.getUri(), SESSION_SECRET: randomBytes(40).toString('hex'), ADMIN_ORIGIN: 'http://localhost:5174', WEB_ORIGIN: 'http://localhost:5173' });
  const { createApp } = require('../dist/app');
  const { Store } = require('../dist/store');
  const { seed } = require('../dist/seed');
  let app;
  try {
    app = await createApp();
    await seed(app.get(Store));
    await app.listen(0, '127.0.0.1');
    const base = `http://127.0.0.1:${app.getHttpServer().address().port}/api/v1`;
    const portfolio = await (await fetch(`${base}/public/portfolio`)).json();
    assert.equal(portfolio.projects.length, 3);
    const send = body => fetch(`${base}/public/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await send({ name: 'Compiled test', email: 'compiled@example.test', message: 'Compiled runtime contact check.', locale: 'en', website: '' })).status, 201);
    assert.equal((await send({ name: 'x', email: 'invalid', message: 'short' })).status, 422);
    assert.equal(await app.get(Store).models.messages.countDocuments(), 1);
    console.log('PASS compiled runtime: published data, DTO validation, real contact persistence');
  } finally { await app?.close(); await mongo.stop(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
