/**
 * Resolves the AI context for a request. Air quality is optional: if the user
 * has not shared a location, or the upstream is down, guidance still works.
 */
export function createContextResolver({ air, logger }) {
  return async function resolveContext(user, { lat, lon } = {}) {
    let airData = null;
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      try {
        airData = await air.getAirQuality(lat, lon);
      } catch (err) {
        logger.warn('air_context_unavailable', { reason: err.message });
      }
    }
    return { air: airData, lifestyle: user.lifestyle ?? {} };
  };
}
