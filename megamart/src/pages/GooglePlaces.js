const GOOGLE_KEY = process.env.REACT_APP_GOOGLE_KEY;

// Convert place → latitude/longitude
export async function getCoordinates(place) {
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
    place
  )}&key=${GOOGLE_KEY}`;

  const res = await fetch(url);
  const data = await res.json();

  if (!data.results.length) return null;

  return data.results[0].geometry.location;
}

// Get nearby grocery stores
export async function getNearbyStores(lat, lng) {
  const url = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${lat},${lng}&radius=5000&type=supermarket&key=${GOOGLE_KEY}`;

  const res = await fetch(url);
  const data = await res.json();

  return data.results;
}
