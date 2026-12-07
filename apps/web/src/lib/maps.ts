export interface ParsedLocation {
  latitude: number;
  longitude: number;
  label: string;
}

export function parseGoogleMapsUrl(input: string): ParsedLocation | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Match @lat,lng pattern from Google Maps URLs
  const atMatch = trimmed.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    const placeMatch = trimmed.match(/\/place\/([^/]+)/);
    const label = placeMatch
      ? decodeURIComponent(placeMatch[1].replace(/\+/g, ' '))
      : `${Number(atMatch[1]).toFixed(2)}, ${Number(atMatch[2]).toFixed(2)}`;
    return {
      latitude: Number(atMatch[1]),
      longitude: Number(atMatch[2]),
      label,
    };
  }

  // Match ?q=lat,lng or ll=lat,lng
  const queryCoordMatch = trimmed.match(/[?&](?:q|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (queryCoordMatch) {
    return {
      latitude: Number(queryCoordMatch[1]),
      longitude: Number(queryCoordMatch[2]),
      label: `${Number(queryCoordMatch[1]).toFixed(2)}, ${Number(queryCoordMatch[2]).toFixed(2)}`,
    };
  }

  return null;
}

export async function geocodeLocationInput(input: string): Promise<ParsedLocation | null> {
  const fromMaps = parseGoogleMapsUrl(input);
  if (fromMaps) return fromMaps;

  const query = input.trim();
  if (!query) return null;

  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '1');

  try {
    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{
      lat: string;
      lon: string;
      display_name: string;
    }>;
    if (!rows.length) return null;
    const parts = rows[0].display_name.split(',').map((s) => s.trim());
    return {
      latitude: Number(rows[0].lat),
      longitude: Number(rows[0].lon),
      label: parts.slice(0, 2).join(', '),
    };
  } catch {
    return null;
  }
}
