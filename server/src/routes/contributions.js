import { Router } from 'express';
import { badRequest } from '../lib/errors.js';
import {
  contributionRangeSchema,
  contributionsPutSchema,
  isoDaySchema,
  parse,
} from '../lib/validation.js';

/** Latest calendar day anywhere on Earth (UTC+14), so no time zone is locked out of "today". */
export function latestAllowedDay(now = new Date()) {
  return new Date(now.getTime() + 14 * 3_600_000).toISOString().slice(0, 10);
}

export function createContributionsRouter({ contributions, now = () => new Date() }) {
  const router = Router();

  router.get('/', async (req, res) => {
    const { from, to } = parse(contributionRangeSchema, req.query);
    res.json({ contributions: await contributions.listRange(req.user.id, from, to) });
  });

  router.put('/:day', async (req, res) => {
    const day = parse(isoDaySchema, req.params.day);
    if (day > latestAllowedDay(now())) throw badRequest('You cannot log actions for a future date.');
    const { items } = parse(contributionsPutSchema, req.body);
    res.json({ day, contributions: await contributions.replaceDay(req.user.id, day, items) });
  });

  return router;
}
