import { describe, expect, it } from 'vitest';
import { buildTestApp, CSRF, signedInAgent, VALID_SIGNUP } from '../testHelpers.js';

describe('/api/me', () => {
  it('updates username, avatar and lifestyle', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const res = await agent
      .patch('/api/me')
      .set(CSRF)
      .send({
        username: 'meera_new',
        avatar: 'data:image/jpeg;base64,/9j/4AAQ',
        lifestyle: { sensitive: ['elderly'], cooking: 'lpg', hasPurifier: true },
      });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      username: 'meera_new',
      avatar: 'data:image/jpeg;base64,/9j/4AAQ',
      lifestyle: { sensitive: ['elderly'], cooking: 'lpg', hasPurifier: true },
    });
  });

  it('requires the current password to change email', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const missing = await agent.patch('/api/me').set(CSRF).send({ email: 'new@example.com' });
    expect(missing.status).toBe(400);
    expect(missing.body.error.details[0].field).toBe('currentPassword');

    const wrong = await agent.patch('/api/me').set(CSRF).send({ email: 'new@example.com', currentPassword: 'nope1234' });
    expect(wrong.status).toBe(400);

    const ok = await agent
      .patch('/api/me')
      .set(CSRF)
      .send({ email: 'New@Example.com', currentPassword: VALID_SIGNUP.password });
    expect(ok.body.user.email).toBe('new@example.com');
  });

  it('does not ask for a password when the email is unchanged', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const res = await agent.patch('/api/me').set(CSRF).send({ email: VALID_SIGNUP.email });
    expect(res.status).toBe(200);
  });

  it('rejects unsafe avatars and unknown fields', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    expect((await agent.patch('/api/me').set(CSRF).send({ avatar: 'javascript:alert(1)' })).status).toBe(400);
    expect((await agent.patch('/api/me').set(CSRF).send({ tokenVersion: 5 })).status).toBe(400);
  });

  it('refuses a password change with the wrong current password', async () => {
    const { app } = buildTestApp();
    const { agent } = await signedInAgent(app);
    const res = await agent
      .put('/api/me/password')
      .set(CSRF)
      .send({ currentPassword: 'wrongPass1', newPassword: 'evenCleaner99!' });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('currentPassword');
  });

  it('deletes the account and all data after confirming the password', async () => {
    const { app, repos } = buildTestApp();
    const { agent } = await signedInAgent(app);
    await agent.post('/api/chats').set(CSRF).send({});

    expect((await agent.delete('/api/me').set(CSRF).send({ password: 'wrongPass1' })).status).toBe(400);
    const res = await agent.delete('/api/me').set(CSRF).send({ password: VALID_SIGNUP.password });
    expect(res.status).toBe(204);
    expect(repos._users.size).toBe(0);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
});
