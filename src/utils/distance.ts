import { Coordinates, Village } from '../types';
import { DEFAULT_CAFE_COORDS } from '../config/cafeLocation';

/**
 * Fixed default geographic coordinates of ChahaChillum Cafe (Awala Kot).
 * Imported from `src/config/cafeLocation.ts` and overridable via Admin Dashboard.
 */
export const CAFE_FIXED_COORDS: Coordinates = DEFAULT_CAFE_COORDS;

export const DELIVERY_RATE_PER_KM = 10; // ₹10 per km
export const MIN_DELIVERY_FEE = 10; // Minimum ₹10 delivery charge when free delivery is OFF

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes great-circle distance in kilometers between two GPS points
 * using the Haversine formula.
 */
export function calculateHaversineKm(from: Coordinates, to: Coordinates): number {
  const R = 6371; // Earth radius in km
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return Number((R * c).toFixed(2));
}

/**
 * Calculates distance-based delivery fee at ₹10/km (rounded appropriately).
 * Returns ₹0 ONLY when Admin has explicitly enabled free delivery.
 */
export function calculateDistanceDeliveryFee(params: {
  distanceKm: number;
  freeDeliveryEnabled: boolean;
  ratePerKm?: number;
  minFee?: number;
}): number {
  if (params.freeDeliveryEnabled) return 0;
  const rate = params.ratePerKm ?? DELIVERY_RATE_PER_KM;
  const minFee = params.minFee ?? MIN_DELIVERY_FEE;
  const safeDistance = Number.isFinite(params.distanceKm) ? Math.max(0, params.distanceKm) : 1;
  return Math.max(minFee, Math.round(safeDistance * rate));
}

/**
 * Resolves the customer's exact distance in km from the Cafe using live GPS
 * coordinates (Haversine formula) whenever captured, or mapped village coordinates.
 */
export function resolveDeliveryDistanceKm(params: {
  cafeCoords?: Coordinates;
  village: Village | null;
  customerGps?: Coordinates | null;
}): { distanceKm: number; source: 'gps' | 'village' } | null {
  const origin = params.cafeCoords ?? CAFE_FIXED_COORDS;

  if (
    params.customerGps &&
    Number.isFinite(params.customerGps.lat) &&
    Number.isFinite(params.customerGps.lng) &&
    params.customerGps.lat >= -90 &&
    params.customerGps.lat <= 90 &&
    params.customerGps.lng >= -180 &&
    params.customerGps.lng <= 180
  ) {
    const gpsKm = calculateHaversineKm(origin, params.customerGps);
    if (Number.isFinite(gpsKm)) {
      return { distanceKm: gpsKm, source: 'gps' };
    }
  }

  if (params.village) {
    if (params.village.latitude != null && params.village.longitude != null) {
      return {
        distanceKm: calculateHaversineKm(origin, {
          lat: params.village.latitude,
          lng: params.village.longitude,
        }),
        source: 'village',
      };
    }
    if (params.village.distanceKm != null) {
      return { distanceKm: params.village.distanceKm, source: 'village' };
    }
    return { distanceKm: 1.5, source: 'village' };
  }

  return null;
}

/**
 * Finds the closest active village to a given GPS coordinate.
 */
export function findNearestVillage(coords: Coordinates, villages: Village[]): Village | null {
  let best: Village | null = null;
  let bestKm = Infinity;
  for (const v of villages) {
    if (v.latitude == null || v.longitude == null) continue;
    const km = calculateHaversineKm(coords, { lat: v.latitude, lng: v.longitude });
    if (km < bestKm) {
      bestKm = km;
      best = v;
    }
  }
  return best;
}
