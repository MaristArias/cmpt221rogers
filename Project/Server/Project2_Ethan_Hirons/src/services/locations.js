export const LOCATIONS = Object.freeze([
  { id: "nyc", name: "New York", region: "New York, US", latitude: 40.7128, longitude: -74.006 },
  { id: "bos", name: "Boston", region: "Massachusetts, US", latitude: 42.3601, longitude: -71.0589 },
  { id: "mia", name: "Miami", region: "Florida, US", latitude: 25.7617, longitude: -80.1918 },
  { id: "den", name: "Denver", region: "Colorado, US", latitude: 39.7392, longitude: -104.9903 },
  { id: "chi", name: "Chicago", region: "Illinois, US", latitude: 41.8781, longitude: -87.6298 },
  { id: "hou", name: "Houston", region: "Texas, US", latitude: 29.7604, longitude: -95.3698 },
  { id: "zag", name: "Zagreb", region: "Croatia", latitude: 45.815, longitude: 15.9819 }
]);

export function matchLocations(search) {
  const term = search.toLowerCase();
  return LOCATIONS.filter((location) =>
    (location.name + " " + location.region).toLowerCase().includes(term)
  );
}
