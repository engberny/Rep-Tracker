import "server-only";

// Looks up the districts for one street address with the free Census
// Geocoder. Privacy rules: the address goes to the Census Bureau and nowhere
// else, it is never logged, and only the district GEOIDs come back out.

const GEOCODER_URL = "https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress";

export async function geoidsForAddress(address: string): Promise<string[] | null> {
  const params = new URLSearchParams({
    address,
    benchmark: "Public_AR_Current",
    vintage: "Current_Current",
    format: "json",
  });
  const response = await fetch(`${GEOCODER_URL}?${params}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Census Geocoder returned ${response.status}`);

  const body = (await response.json()) as {
    result?: { addressMatches?: { geographies?: Record<string, { GEOID?: string }[]> }[] };
  };
  const match = body.result?.addressMatches?.[0];
  if (!match?.geographies) return null;

  // Layer names include the Congress or year ("119th Congressional
  // Districts", "2024 State Legislative Districts - Upper"), so match by
  // pattern instead of exact name.
  const geoids: string[] = [];
  for (const [layer, features] of Object.entries(match.geographies)) {
    if (/Congressional Districts/i.test(layer)) {
      for (const f of features) if (f.GEOID) geoids.push(f.GEOID);
    }
  }
  return geoids;
}
