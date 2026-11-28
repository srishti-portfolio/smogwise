/** ~1 km precision: enough to find your district, too coarse to find your home. */
export const roundCoord = (value) => Math.round(value * 100) / 100;

export const GEO_OPTIONS = Object.freeze({
  enableHighAccuracy: false, // faster, uses less battery, and we round anyway
  timeout: 12_000,
  maximumAge: 10 * 60 * 1000,
});

/** Promise wrapper around the Geolocation API that rounds before anything leaves the device. */
export function getPosition(geolocation, options = GEO_OPTIONS) {
  return new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: roundCoord(coords.latitude), lon: roundCoord(coords.longitude) }),
      reject,
      options,
    );
  });
}

export const GEO_DENIED = 1;

export function describeGeoError(error) {
  switch (error?.code) {
    case 1:
      return 'Location access is turned off. You can search for your city instead, or allow location in your browser settings.';
    case 2:
      return 'Your position is unavailable right now. Try again, or search for your city.';
    case 3:
      return 'Finding your location took too long. Try again, or search for your city.';
    default:
      return error?.message || 'We could not get your location.';
  }
}
