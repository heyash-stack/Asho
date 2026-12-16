import { Coordinates } from '../types';

/**
 * Exact default coordinates & location metadata for ChahaChillum Cafe.
 * Used as the Haversine origin point for the ₹10/km delivery fee calculation
 * and for Google Maps pickup/store navigation links.
 * Can be overridden dynamically via Admin Dashboard (`public.app_settings` / `public.stores`).
 */
export const DEFAULT_CAFE_LOCATION = {
  name: 'ChahaChillum Cafe',
  address: {
    en: 'Main Market, Awala Kot',
    hi: 'मेन मार्केट, अवला कोट',
  },
  latitude: 29.3942263,
  longitude: 79.2919727,
} as const;

export const DEFAULT_CAFE_COORDS: Coordinates = {
  lat: DEFAULT_CAFE_LOCATION.latitude,
  lng: DEFAULT_CAFE_LOCATION.longitude,
};

export const DEFAULT_DISPATCH_WHATSAPP = '917037313650';

/**
 * Primary Admin email guaranteed full `/admin` access alongside `profiles.role === 'admin'`.
 */
export const PRIMARY_ADMIN_EMAIL = 'ashisharya9611@gmail.com';

export function isPrimaryAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL);
}

/**
 * Generates a universal Google Maps link opening a pin at the given coordinates.
 */
export function buildGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}
