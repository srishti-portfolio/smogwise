import { Router } from 'express';
import { coordsSchema, optionalCoordsSchema, parse, planSchema } from '../lib/validation.js';

export function createAssistRouter({ ai, resolveContext, limiter }) {
  const router = Router();
  router.use(limiter);

  router.post('/suggestions', async (req, res) => {
    const coords = parse(coordsSchema, req.body);
    res.json(await ai.suggestions(await resolveContext(req.user, coords)));
  });

  router.post('/plan', async (req, res) => {
    const { mode, ...coords } = parse(planSchema, req.body);
    res.json({ mode, ...(await ai.plan(await resolveContext(req.user, coords), mode)) });
  });

  router.post('/actions', async (req, res) => {
    const coords = parse(optionalCoordsSchema, req.body ?? {});
    res.json(await ai.actions(await resolveContext(req.user, coords)));
  });

  return router;
}
