// Coordinates are NOAA station points, rather than claims about town centers.
// Each tide table names its exact, independently verified prediction station.
export const locations = Object.freeze([
  { id: "key-largo", name: "Key Largo", latitude: 25.3083, longitude: -80.2767, station: { id: "8723519", name: "Ocean Reef Harbor, Key Largo", setting: "north end of Key Largo" } },
  { id: "islamorada", name: "Islamorada", latitude: 24.9383, longitude: -80.61, station: { id: "8723797", name: "Islamorada, Whale Harbor Channel", setting: "Whale Harbor Channel" } },
  { id: "marathon", name: "Marathon", latitude: 24.711, longitude: -81.1065, station: { id: "8723970", name: "Vaca Key, Florida Bay", setting: "Florida Bay side of Marathon" } },
  { id: "big-pine-key", name: "Big Pine Key", latitude: 24.6967, longitude: -81.3483, station: { id: "8724193", name: "Bogie Channel Landing, Big Pine Key", setting: "Bogie Channel" } },
  { id: "key-west", name: "Key West", latitude: 24.5557, longitude: -81.8079, station: { id: "8724580", name: "Key West", setting: "Key West harbor" } },
]);

export function getLocation(id) {
  return locations.find((location) => location.id === id) ?? locations[0];
}
