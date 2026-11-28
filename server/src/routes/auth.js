import { Router } from 'express';
import { unauthorized } from '../lib/errors.js';
import { loginSchema, parse, signupSchema } from '../lib/validation.js';
import { publicUser } from '../repositories/users.js';

export function createAuthRouter({ users, passwords, session, requireAuth, limiter }) {
  const router = Router();

  router.post('/signup', limiter, async (req, res) => {
    const { username, email, password } = parse(signupSchema, req.body);
    const passwordHash = await passwords.hash(password);
    const user = await users.create({ username, email, passwordHash });
    session.start(res, user);
    res.status(201).json({ user: publicUser(user) });
  });

  router.post('/login', limiter, async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const record = await users.findCredentialsByEmail(email);
    // Always run bcrypt, even for unknown emails, so timing reveals nothing.
    const valid = await passwords.verify(password, record?.passwordHash ?? null);
    if (!record || !valid) throw unauthorized('Email or password is incorrect.');
    session.start(res, record.user);
    res.json({ user: publicUser(record.user) });
  });

  router.post('/logout', (_req, res) => {
    session.end(res);
    res.status(204).end();
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: publicUser(req.user) });
  });

  return router;
}
