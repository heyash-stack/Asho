import { sanitizeText } from './sanitize';

interface NominatimAddress {
  road?: string;
  pedestrian?: string;
  neighbourhood?: string;
  suburb?: string;
  hamlet?: string;
  village?: string;
  town?: string;
  city?: string;
  county?: string;
  state_district?: string;
  state?: string;
  postcode?: string;
}

interface NominatimResponse {
  display_name?: string;
  address?: NominatimAddress;
}

/**
 * Formats an OpenStreetMap Nominatim response into a clean, concise human-readable
 * location label (e.g., "Main Road, Awala Kot, Nainital"), falling back to `display_name`.
 */
function formatNominatimAddress(data: NominatimResponse): string | null {
  const addr = data.address;
  if (addr) {
    const primaryRoad = addr.road || addr.pedestrian || addr.neighbourhood;
    const locality = addr.hamlet || addr.village || addr.suburb || addr.town || addr.city;
    const districtOrState =
      addr.city && addr.city !== locality
        ? addr.city
        : addr.town && addr.town !== locality
        ? addr.town
        : addr.state_district || addr.county || addr.state;

    const parts: string[] = [];
    for (const part of [primaryRoad, locality, districtOrState]) {
      const cleaned = part?.trim();
      if (cleaned && !parts.some((p) => p.toLowerCase() === cleaned.toLowerCase())) {
        parts.push(cleaned);
      }
    }

    if (parts.length >= 2) {
      return sanitizeText(parts.join(', '), 200);
    }
    if (parts.length === 1 && addr.state && addr.state.toLowerCase() !== parts[0].toLowerCase()) {
      return sanitizeText(`${parts[0]}, ${addr.state}`, 200);
    }
  }

  if (data.display_name && data.display_name.trim().length > 0) {
    // Trim overly long Nominatim display_name strings cleanly to first 3–4 meaningful parts
    const segments = data.display_name
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const concise = segments.slice(0, 4).join(', ');
    return sanitizeText(concise || data.display_name, 200);
  }

  return null;
}

/**
 * Reverse geocodes GPS coordinates via the free OpenStreetMap Nominatim API.
 * Always keeps failures non-fatal and returns a clean human-readable string (never raw lat/lng).
 */
export async function reverseGeocodeCoords(lat: number, lon: number): Promise<string> {
  const fallback = 'Detected Live Location';

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return fallback;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6500);

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lon)}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return fallback;
    }

    const data = (await res.json()) as NominatimResponse;
    return formatNominatimAddress(data) || fallback;
  } catch {
    return fallback;
  } finally {
    clearTimeout(timeoutId);
  }
}
