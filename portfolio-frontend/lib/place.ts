// Place names for map points, such as "Södermalm, Stockholm", looked up on
// the server from OpenStreetMap's Nominatim. Prismic stores only coordinates.

import { logWarning } from "./serverAnalytics";

export type GeoPoint = { lat: number; lng: number };

// Nominatim allows at most one request a second, from a client that names
// itself: https://operations.osmfoundation.org/policies/nominatim/
const NOMINATIM = "https://nominatim.openstreetmap.org/reverse";
const USER_AGENT = "romori.dev (portfolio site)";
const SPACING_MS = 1100;

// Places don't move: keep each answer for 30 days.
const CACHE_SECONDS = 60 * 60 * 24 * 30;

/**
 * Looks up a name for each point, one request at a time. Returns names keyed
 * by `placeKey`. A point that can't be looked up is left out, so the map
 * still shows, just without a name.
 */
export async function lookUpPlaces(points: GeoPoint[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const unique = [...new Map(points.map((point) => [placeKey(point), point])).values()];

  for (const [index, point] of unique.entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, SPACING_MS));
    const name = await lookUpPlace(point);
    if (name) names.set(placeKey(point), name);
  }
  return names;
}

export function placeKey({ lat, lng }: GeoPoint): string {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

async function lookUpPlace({ lat, lng }: GeoPoint): Promise<string | null> {
  const url = `${NOMINATIM}?format=jsonv2&zoom=14&accept-language=en&lat=${lat}&lon=${lng}`;
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(5000),
      next: { revalidate: CACHE_SECONDS },
    });
    if (!response.ok) {
      logWarning("Place lookup failed", { status: response.status });
      return null;
    }
    const { address } = (await response.json()) as { address?: Record<string, string> };
    return address ? formatPlace(address) : null;
  } catch (error) {
    logWarning("Place lookup failed", { error: String(error) });
    return null;
  }
}

/** "Södermalm, Stockholm": the area, then the city. */
function formatPlace(address: Record<string, string>): string | null {
  const area = address.suburb ?? address.neighbourhood ?? address.quarter;
  const city = address.city ?? address.town ?? address.village ?? address.municipality;
  const parts = [area, city].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? [...new Set(parts)].join(", ") : null;
}
