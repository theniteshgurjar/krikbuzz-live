import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthenticate, requireRole } from '../src/middleware/auth.js';
import { User } from '../src/models/User.js';
import { seedAdminFromEnv } from '../src/services/seedAdmin.js';
import { clearTestDb, makeTestEnv, startTestDb, stopTestDb } from './helpers/testDb.js';

describe('Authentication & RBAC (Phase 1)', () => {
  const env = makeTestEnv();
  let app;

  beforeAll(async () => {
    await startTestDb([User]);
    app = createApp(env, {
      mountExtraRoutes(expressApp) {
        const authenticate = createAuthenticate(env);
        expressApp.post('/api/test/admin-only', authenticate, requireRole('admin'), (_req, res) => {
          res.status(200).json({ ok: true });
        });
      },
    });
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('signs up a fan, normalizes email, hashes password, and excludes sensitive fields', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: '  Fan@Example.COM ',
      password: 'strongPassword123',
      name: '  Cricket Fan  ',
    });

    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toMatchObject({
      email: 'fan@example.com',
      name: 'Cricket Fan',
      role: 'fan',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.password).toBeUndefined();

    const stored = await User.findOne({ email: 'fan@example.com' }).select('+passwordHash');
    expect(stored).not.toBeNull();
    expect(stored.passwordHash).not.toBe('strongPassword123');
    expect(stored.passwordHash.startsWith('$2')).toBe(true);
  });

  it('never allows privilege escalation during public signup', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: 'attacker@example.com',
      password: 'strongPassword123',
      name: 'Not Admin',
      role: 'admin',
    });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('fan');

    const stored = await User.findOne({ email: 'attacker@example.com' });
    expect(stored.role).toBe('fan');
  });

  it('rejects duplicate email signups regardless of casing', async () => {
    await request(app).post('/api/auth/signup').send({
      email: 'dup@example.com',
      password: 'strongPassword123',
      name: 'First',
    });

    const res = await request(app).post('/api/auth/signup').send({
      email: 'DUP@Example.com',
      password: 'anotherPassword123',
      name: 'Second',
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('EMAIL_EXISTS');
  });

  it('validates signup payloads and returns 400', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: 'not-an-email',
      password: 'short',
      name: '',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('logs in with valid credentials and returns { token, user }', async () => {
    await request(app).post('/api/auth/signup').send({
      email: 'fan@example.com',
      password: 'strongPassword123',
      name: 'Cricket Fan',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'FAN@example.com',
      password: 'strongPassword123',
    });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user.email).toBe('fan@example.com');
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('rejects invalid login credentials with 401', async () => {
    await request(app).post('/api/auth/signup').send({
      email: 'fan@example.com',
      password: 'strongPassword123',
      name: 'Cricket Fan',
    });

    const wrongPwd = await request(app).post('/api/auth/login').send({
      email: 'fan@example.com',
      password: 'wrongPassword',
    });
    expect(wrongPwd.status).toBe(401);
    expect(wrongPwd.body.code).toBe('INVALID_CREDENTIALS');

    const unknownEmail = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'strongPassword123',
    });
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('authenticates /api/auth/me with Bearer JWT and rejects invalid/expired tokens', async () => {
    const signup = await request(app).post('/api/auth/signup').send({
      email: 'me@example.com',
      password: 'strongPassword123',
      name: 'Me User',
    });

    const ok = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${signup.body.token}`);
    expect(ok.status).toBe(200);
    expect(ok.body.user.email).toBe('me@example.com');

    const missing = await request(app).get('/api/auth/me');
    expect(missing.status).toBe(401);

    const invalid = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not.a.real.token');
    expect(invalid.status).toBe(401);
    expect(invalid.body.code).toBe('INVALID_TOKEN');

    const expiredToken = jwt.sign(
      { sub: signup.body.user.id, role: 'fan' },
      env.JWT_SECRET,
      { expiresIn: -10 },
    );
    const expired = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expired.status).toBe(401);
    expect(expired.body.code).toBe('TOKEN_EXPIRED');
  });

  it('blocks fans from admin-only routes and allows seeded admins', async () => {
    const fanRes = await request(app).post('/api/auth/signup').send({
      email: 'fan@example.com',
      password: 'strongPassword123',
      name: 'Ordinary Fan',
    });

    const fanDenied = await request(app)
      .post('/api/test/admin-only')
      .set('Authorization', `Bearer ${fanRes.body.token}`);
    expect(fanDenied.status).toBe(403);
    expect(fanDenied.body.code).toBe('FORBIDDEN');

    const noAuth = await request(app).post('/api/test/admin-only');
    expect(noAuth.status).toBe(401);

    const adminEnv = makeTestEnv({
      ADMIN_EMAIL: 'admin@krikbuzz.test',
      ADMIN_PASSWORD: 'adminPassword123!',
      ADMIN_NAME: 'Super Admin',
    });
    await seedAdminFromEnv(adminEnv);

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@krikbuzz.test',
      password: 'adminPassword123!',
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');

    const adminAllowed = await request(app)
      .post('/api/test/admin-only')
      .set('Authorization', `Bearer ${adminLogin.body.token}`);
    expect(adminAllowed.status).toBe(200);
    expect(adminAllowed.body).toEqual({ ok: true });
  });

  it('enforces auth rate limiting cleanly', async () => {
    const tightEnv = makeTestEnv({ AUTH_RATE_LIMIT_MAX: 2, AUTH_RATE_LIMIT_WINDOW_MS: 60000 });
    const limitedApp = createApp(tightEnv);

    const r1 = await request(limitedApp).post('/api/auth/login').send({ email: 'a@b.com', password: 'x' });
    const r2 = await request(limitedApp).post('/api/auth/login').send({ email: 'a@b.com', password: 'x' });
    const r3 = await request(limitedApp).post('/api/auth/login').send({ email: 'a@b.com', password: 'x' });

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(429);
    expect(r3.body.code).toBe('RATE_LIMITED');
  });

  it('handles malformed JSON safely with 400', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": invalid}');

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_JSON');
  });
});
