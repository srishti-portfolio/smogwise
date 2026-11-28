import { Router } from 'express';
import { coordsSchema, parse, placeSearchSchema } from '../lib/validation.js';

/**
 * POST (not GET) so coordinates travel in the body and never appear in URLs,
 * proxy logs or browser history.
 */
export function createAirRouter({ air }) {
  const router = Router();

  router.post('/current', async (req, res) => {
    const { lat, lon } = parse(coordsSchema, req.body);
    res.json(await air.getAirQuality(lat, lon));
  });

  router.post('/places', async (req, res) => {
    const { query } = parse(placeSearchSchema, req.body);
    res.json({ places: await air.searchPlaces(query) });
  });

  return router;
}
