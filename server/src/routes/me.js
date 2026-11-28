import { Router } from 'express';
import { badRequest } from '../lib/errors.js';
import {
  deleteAccountSchema,
  parse,
  passwordChangeSchema,
  profileUpdateSchema,
} from '../lib/validation.js';
import { publicUser } from '../repositories/users.js';

export function createMeRouter({ users, passwords, session }) {
  const router = Router();

  async function assertPassword(userId, plain, field) {
    const hash = await users.getPasswordHash(userId);
    if (!(await passwords.verify(plain, hash))) {
      throw badRequest('Your password is incorrect.', [{ field, message: 'Incorrect password.' }]);
    }
  }

  router.patch('/', async (req, res) => {
    const { currentPassword, ...updates } = parse(profileUpdateSchema, req.body);
    if (updates.email && updates.email !== req.user.email) {
      if (!currentPassword) {
        throw badRequest('Enter your current password to change your email.', [
          { field: 'currentPassword', message: 'Required to change email.' },
        ]);
      }
      await assertPassword(req.user.id, currentPassword, 'currentPassword');
    }
    const user = await users.update(req.user.id, updates);
    res.json({ user: publicUser(user) });
  });

  router.put('/password', async (req, res) => {
    const { currentPassword, newPassword } = parse(passwordChangeSchema, req.body);
    await assertPassword(req.user.id, currentPassword, 'currentPassword');
    const user = await users.updatePassword(req.user.id, await passwords.hash(newPassword));
    // token_version was bumped: every other device is signed out; re-issue ours.
    session.start(res, user);
    res.json({ user: publicUser(user) });
  });

  router.delete('/', async (req, res) => {
    const { password } = parse(deleteAccountSchema, req.body);
    await assertPassword(req.user.id, password, 'password');
    await users.remove(req.user.id); // cascades to chats, messages and contributions
    session.end(res);
    res.status(204).end();
  });

  return router;
}
