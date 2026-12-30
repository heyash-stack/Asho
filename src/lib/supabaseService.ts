import { supabase } from './supabase';
import {
  AppSettings,
  CustomerProfile,
  CustomerRating,
  DeliveryPartner,
  Order,
  OrderStageTimestamps,
  OrderStatus,
  PartnerRegistration,
  PartnerRegistrationStatus,
  PartnerRegistrationType,
  PaymentMode,
  PaymentStatus,
  Product,
  PromoCode,
  PromoDiscountType,
  PromoValidationResult,
  RiderResponse,
  Store,
  UserAddress,
  UserProfile,
  UserRole,
} from '../types';
import { DEFAULT_CAFE_STORE_ID } from '../data/cafeCatalog';
import { CAFE_FIXED_COORDS } from '../utils/distance';
import { isPrimaryAdminEmail } from '../config/cafeLocation';
import {
  sanitizePhone,
  sanitizeRating,
  sanitizeSafeImageUrl,
  sanitizeText,
  sanitizeUpiRef,
  validateMenuImageFile,
} from '../utils/sanitize';

interface DbStoreRow {
  id: string;
  category: string;
  name_en: string;
  name_hi: string;
  owner_name: string;
  owner_email?: string | null;
  address_en: string;
  address_hi: string;
  phone: string;
  whatsapp: string;
  rating: number | string;
  reviews_count: number;
  eta_mins: string;
  distance_by_village: Record<string, string> | null;
  latitude?: number | null;
  longitude?: number | null;
  is_open: boolean;
  is_active?: boolean | null;
  verified: boolean;
  badge_en: string | null;
  badge_hi: string | null;
}

interface DbCafeRow {
  id: string;
  store_id?: string | null;
  name?: string | null;
  name_en?: string | null;
  name_hi?: string | null;
  area?: string | null;
  village?: string | null;
  locality?: string | null;
  location?: string | null;
  address?: string | null;
  address_en?: string | null;
  address_hi?: string | null;
  owner_name?: string | null;
  owner_email?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  rating?: number | string | null;
  reviews_count?: number | null;
  eta_mins?: string | null;
  prep_time?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  lat?: number | string | null;
  lng?: number | string | null;
  is_open?: boolean | null;
  is_active?: boolean | null;
  status?: string | null;
  verified?: boolean | null;
  badge_en?: string | null;
  badge_hi?: string | null;
  created_at?: string | null;
}

interface DbProductRow {
  id: string;
  store_id?: string | null;
  cafe_id?: string | null;
  category: string;
  name_en: string;
  name_hi: string;
  unit_en: string;
  unit_hi: string;
  price: number;
  mrp: number;
  emoji: string;
  image_url?: string | null;
  bg_tint: string;
  tag_en: string | null;
  tag_hi: string | null;
  is_bestseller: boolean;
  is_available?: boolean | null;
  in_stock?: boolean | null;
  search_keywords: string[] | null;
}

interface DbDeliveryPartnerRow {
  id: string;
  name: string;
  phone: string;
  avg_rating: number | string;
  total_ratings: number;
  is_active: boolean;
  is_online?: boolean | null;
  last_lat?: number | null;
  last_lng?: number | null;
  last_location_at?: string | null;
  created_at?: string;
}

interface DbCustomerRow {
  phone: string;
  name: string | null;
  avg_rating: number | string;
  total_ratings: number;
  is_defaulter: boolean;
  defaulter_reason: string | null;
  cod_enabled?: boolean | null;
  free_delivery_enabled?: boolean | null;
  updated_at?: string;
}

interface DbAppSettingsRow {
  id: string;
  free_delivery_enabled: boolean;
  delivery_rate_per_km: number;
  min_delivery_fee: number;
  cafe_latitude: number;
  cafe_longitude: number;
}

interface DbUserProfileRow {
  id: string;
  email?: string | null;
  phone?: string | null;
  full_name?: string | null;
  role: UserRole;
  store_id?: string | null;
  delivery_partner_id?: string | null;
  cod_enabled?: boolean | null;
  free_delivery_enabled?: boolean | null;
  referral_code?: string | null;
  referred_by?: string | null;
  wallet_balance?: number | string | null;
  created_at?: string;
}

interface DbPartnerRegistrationRow {
  id: string;
  user_id?: string | null;
  partner_type: PartnerRegistrationType;
  full_name: string;
  phone: string;
  email?: string | null;
  cafe_name?: string | null;
  cafe_address?: string | null;
  vehicle_type?: string | null;
  vehicle_number?: string | null;
  notes?: string | null;
  status: PartnerRegistrationStatus;
  admin_note?: string | null;
  created_at: string;
  reviewed_at?: string | null;
}

interface DbCustomerRatingRow {
  id: string;
  order_id: string;
  customer_phone: string;
  delivery_partner_id: string;
  rating: number;
  reason: string;
  created_at: string;
}

interface DbOrderItemRow {
  product_id: string;
  product_name_en: string;
  product_name_hi: string;
  unit_en: string;
  unit_hi: string;
  unit_price: number;
  quantity: number;
  category: string;
  store_id: string;
  store_name_en: string;
  store_name_hi: string;
  store_phone: string;
}

export interface DbOrderRow {
  id: string;
  user_id?: string | null;
  created_at: string;
  location_id: string;
  store_id?: string | null;
  delivery_partner_id?: string | null;
  rider_response?: RiderResponse | null;
  village_name_en: string;
  village_name_hi: string;
  address_name?: string | null;
  customer_name: string;
  customer_phone: string;
  landmark: string;
  payment_mode: 'cod' | 'upi';
  payment_status?: PaymentStatus | null;
  upi_ref?: string | null;
  payment_proof_url?: string | null;
  status?: string | null;
  stage?: string | null;
  stage_timestamps?: OrderStageTimestamps | null;
  subtotal: number;
  delivery_fee: number;
  distance_km?: number | string | null;
  customer_lat?: number | null;
  customer_lng?: number | null;
  free_delivery_applied?: boolean | null;
  promo_code?: string | null;
  discount_amount?: number | null;
  wallet_used?: number | string | null;
  scheduled_for?: string | null;
  delivery_otp?: string | null;
  total: number;
  eta_range: string;
  prep_time_minutes?: number | null;
  rider?: { id?: string; name?: string; phone?: string } | null;
  delivery_boy_rating?: number | null;
  delivery_boy_feedback?: string | null;
  order_items?: DbOrderItemRow[];
}

export function normalizeOrderStatus(raw?: string | null): OrderStatus {
  if (raw === 'accepted') return 'accepted';
  if (raw === 'preparing') return 'preparing';
  if (raw === 'ready' || raw === 'packed') return 'ready';
  if (raw === 'picked_up' || raw === 'out_for_delivery') return 'picked_up';
  if (raw === 'delivered') return 'delivered';
  if (raw === 'cancelled') return 'cancelled';
  return 'pending';
}

export function isChahaChillumCafe(store: Pick<Store, 'id' | 'cafeId' | 'name'>): boolean {
  const norm = store.name.en.trim().toLowerCase();
  return (
    store.id === DEFAULT_CAFE_STORE_ID ||
    store.cafeId === DEFAULT_CAFE_STORE_ID ||
    norm.includes('chahachillum') ||
    norm === 'asho town cafe'
  );
}

function extractShortArea(primaryArea?: string | null, fallbackAddress?: string | null): string {
  const direct = primaryArea?.trim();
  if (direct) return direct;
  const addr = fallbackAddress?.trim();
  if (!addr) return 'Awala Kot';
  const parts = addr
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const candidate = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  return candidate.replace(/\s+service\s+area$/i, '').trim() || candidate;
}

function parseOptionalCoord(val?: number | string | null): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const num = Number(val);
  return Number.isFinite(num) && num !== 0 ? num : undefined;
}

function mapStoreRow(row: DbStoreRow): Store {
  const rawEn = row.name_en === 'Asho Town Cafe' ? 'ChahaChillum Cafe' : row.name_en;
  const rawHi = row.name_en === 'Asho Town Cafe' ? 'चाहाचिलम कैफ़े' : row.name_hi;
  return {
    id: row.id,
    category: row.category,
    name: { en: rawEn, hi: rawHi },
    area: extractShortArea(null, row.address_en),
    ownerName: row.owner_name,
    ownerEmail: row.owner_email ?? undefined,
    address: { en: row.address_en, hi: row.address_hi },
    phone: row.phone,
    whatsapp: row.whatsapp,
    rating: Number(row.rating ?? 4.8),
    reviewsCount: row.reviews_count ?? 0,
    etaMins: row.eta_mins ?? '20 mins',
    distanceByVillage: row.distance_by_village ?? {},
    latitude: parseOptionalCoord(row.latitude),
    longitude: parseOptionalCoord(row.longitude),
    isOpen: row.is_open !== false,
    verified: row.verified !== false,
    ...(row.badge_en && row.badge_hi
      ? { badge: { en: row.badge_en, hi: row.badge_hi } }
      : {}),
  };
}

function mapCafeRow(row: DbCafeRow): Store {
  const rawName = (row.name_en || row.name || 'Cafe').trim();
  const normalizedEn = rawName === 'Asho Town Cafe' ? 'ChahaChillum Cafe' : rawName;
  const normalizedHi = (
    row.name_hi ||
    (normalizedEn === 'ChahaChillum Cafe' ? 'चाहाचिलम कैफ़े' : normalizedEn)
  ).trim();
  const shortArea = extractShortArea(
    row.area || row.village || row.locality || row.location,
    row.address_en || row.address
  );
  const addressEn = (row.address_en || row.address || shortArea || 'Awala Kot').trim();
  const addressHi = (row.address_hi || row.address || shortArea || 'अवला कोट').trim();
  const parsedRating = Number(row.rating);
  const safeRating =
    Number.isFinite(parsedRating) && parsedRating > 0 && parsedRating <= 5 ? parsedRating : 4.8;
  const cleanPhone = sanitizePhone(row.phone || '') || '7037313650';
  const cleanWhatsapp =
    (row.whatsapp || '').replace(/\D/g, '') || `91${cleanPhone}`;

  return {
    id: String(row.store_id || row.id),
    cafeId: String(row.id),
    category: 'cafe',
    name: { en: normalizedEn, hi: normalizedHi },
    area: shortArea,
    ownerName: row.owner_name?.trim() || 'Cafe Partner',
    ownerEmail: row.owner_email?.trim() || undefined,
    address: { en: addressEn, hi: addressHi },
    phone: cleanPhone,
    whatsapp: cleanWhatsapp,
    rating: safeRating,
    reviewsCount: row.reviews_count ?? 0,
    etaMins: row.eta_mins?.trim() || row.prep_time?.trim() || '20 mins',
    distanceByVillage: {},
    latitude: parseOptionalCoord(row.latitude ?? row.lat),
    longitude: parseOptionalCoord(row.longitude ?? row.lng),
    isOpen: row.is_open !== false,
    verified: row.verified !== false,
    ...(row.badge_en && row.badge_hi
      ? { badge: { en: row.badge_en, hi: row.badge_hi } }
      : {}),
  };
}

function mapProductRow(row: DbProductRow): Product {
  return {
    id: row.id,
    storeId: row.store_id || row.cafe_id || DEFAULT_CAFE_STORE_ID,
    category: row.category || 'Snacks',
    name: { en: row.name_en, hi: row.name_hi },
    unit: { en: row.unit_en, hi: row.unit_hi },
    price: row.price,
    mrp: row.mrp,
    emoji: row.emoji || '☕',
    imageUrl: sanitizeSafeImageUrl(row.image_url),
    bgTint: row.bg_tint || 'bg-[#FDF6EE]',
    ...(row.tag_en && row.tag_hi ? { tag: { en: row.tag_en, hi: row.tag_hi } } : {}),
    isBestseller: Boolean(row.is_bestseller),
    inStock: row.is_available !== false && row.in_stock !== false,
    searchKeywords: row.search_keywords ?? [],
  };
}

function mapDeliveryPartnerRow(row: DbDeliveryPartnerRow): DeliveryPartner {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    avgRating: Number(row.avg_rating ?? 5.0),
    totalRatings: row.total_ratings ?? 0,
    isActive: row.is_active !== false,
    is_online: Boolean(row.is_online),
    last_lat: row.last_lat ?? null,
    last_lng: row.last_lng ?? null,
    last_location_at: row.last_location_at ?? null,
    createdAt: row.created_at,
  };
}

function mapCustomerRow(row: DbCustomerRow): CustomerProfile {
  return {
    phone: row.phone,
    name: row.name ?? 'Customer',
    avgRating: Number(row.avg_rating ?? 5.0),
    totalRatings: row.total_ratings ?? 0,
    isDefaulter: Boolean(row.is_defaulter),
    defaulterReason: row.defaulter_reason,
    codEnabled: Boolean(row.cod_enabled),
    freeDeliveryEnabled: Boolean(row.free_delivery_enabled),
    updatedAt: row.updated_at,
  };
}

function mapUserProfileRow(row: DbUserProfileRow): UserProfile {
  return {
    id: row.id,
    email: row.email ?? null,
    phone: row.phone ?? null,
    fullName: row.full_name ?? null,
    role: row.role || 'customer',
    storeId: row.store_id ?? null,
    deliveryPartnerId: row.delivery_partner_id ?? null,
    codEnabled: Boolean(row.cod_enabled),
    freeDeliveryEnabled: Boolean(row.free_delivery_enabled),
    referralCode: row.referral_code ?? null,
    referredBy: row.referred_by ?? null,
    walletBalance: Math.max(0, Number(row.wallet_balance ?? 0)),
    createdAt: row.created_at,
  };
}

function mapPartnerRegistrationRow(row: DbPartnerRegistrationRow): PartnerRegistration {
  return {
    id: row.id,
    userId: row.user_id ?? null,
    partnerType: row.partner_type,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email ?? null,
    cafeName: row.cafe_name ?? null,
    cafeAddress: row.cafe_address ?? null,
    vehicleType: row.vehicle_type ?? null,
    vehicleNumber: row.vehicle_number ?? null,
    notes: row.notes ?? null,
    status: row.status,
    adminNote: row.admin_note ?? null,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at ?? null,
  };
}

function mapCustomerRatingRow(row: DbCustomerRatingRow): CustomerRating {
  return {
    id: row.id,
    orderId: row.order_id,
    customerPhone: row.customer_phone,
    deliveryPartnerId: row.delivery_partner_id,
    rating: row.rating,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

export function mapDbOrderRow(row: DbOrderRow, storeLookup?: Record<string, Store>): Order {
  const formattedTime = new Date(row.created_at).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const storeId = row.store_id || row.order_items?.[0]?.store_id || DEFAULT_CAFE_STORE_ID;
  const matchedStore = storeLookup?.[storeId];
  const status = normalizeOrderStatus(row.status || row.stage);

  return {
    id: row.id,
    userId: row.user_id ?? null,
    createdAt: formattedTime,
    createdAtIso: row.created_at,
    storeId,
    storeName: matchedStore?.name ?? {
      en: row.order_items?.[0]?.store_name_en || 'ChahaChillum Cafe',
      hi: row.order_items?.[0]?.store_name_hi || 'चाहाचिलम कैफ़े',
    },
    storePhone: matchedStore?.phone || row.order_items?.[0]?.store_phone || '7037313650',
    deliveryPartnerId: row.delivery_partner_id ?? null,
    rider_response: row.rider_response ?? null,
    villageId: row.location_id || 'live_gps',
    villageName: {
      en: row.address_name?.trim() || row.village_name_en || 'Detected Live Location',
      hi: row.address_name?.trim() || row.village_name_hi || 'लाइव लोकेशन',
    },
    addressName: row.address_name?.trim() || null,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    landmark: row.landmark,
    paymentMode: row.payment_mode,
    paymentStatus:
      row.payment_status ?? (row.payment_mode === 'cod' ? 'cod_pending' : 'pending'),
    upiRef: row.upi_ref ?? undefined,
    paymentProofUrl: sanitizeSafeImageUrl(row.payment_proof_url),
    status,
    stageTimestamps: row.stage_timestamps ?? {},
    items: (row.order_items ?? []).map((it) => ({
      productId: it.product_id,
      name: { en: it.product_name_en, hi: it.product_name_hi },
      unit: { en: it.unit_en, hi: it.unit_hi },
      price: it.unit_price,
      quantity: it.quantity,
      category: it.category,
      storeId: it.store_id,
      storeName: { en: it.store_name_en, hi: it.store_name_hi },
      storePhone: it.store_phone,
    })),
    subtotal: row.subtotal,
    deliveryFee: row.delivery_fee,
    distanceKm: row.distance_km != null ? Number(row.distance_km) : null,
    customerLat: row.customer_lat ?? null,
    customerLng: row.customer_lng ?? null,
    freeDeliveryApplied: Boolean(row.free_delivery_applied),
    promoCode: row.promo_code ?? null,
    discountAmount: row.discount_amount != null ? Number(row.discount_amount) : 0,
    walletUsed: row.wallet_used != null ? Number(row.wallet_used) : 0,
    scheduledFor: row.scheduled_for ?? null,
    deliveryOtp: row.delivery_otp ?? null,
    total: row.total,
    etaRange: row.eta_range || '20–25 mins',
    prep_time_minutes: row.prep_time_minutes ?? null,
    rider:
      row.rider && row.rider.name
        ? {
            id: row.delivery_partner_id ?? row.rider.id,
            name: row.rider.name,
            phone: row.rider.phone ?? '',
          }
        : null,
    deliveryBoyRating: row.delivery_boy_rating ?? null,
    deliveryBoyFeedback: row.delivery_boy_feedback ?? null,
  };
}

/**
 * Fetches the authenticated user's row from `public.profiles` by `id`, or creates it
 * with `role: 'customer'` (or `'admin'` if email is `ashisharya9611@gmail.com`) if missing.
 */
export async function fetchMyUserProfile(user: {
  id: string;
  email?: string | null;
  phone?: string | null;
  user_metadata?: Record<string, unknown>;
}): Promise<UserProfile | null> {
  if (!supabase || !user?.id) return null;

  const isAdminEmail = isPrimaryAdminEmail(user.email);
  const metaName =
    typeof user.user_metadata?.full_name === 'string'
      ? sanitizeText(user.user_metadata.full_name, 80)
      : null;
  const rawPhone =
    user.phone ||
    (typeof user.user_metadata?.phone === 'string' ? user.user_metadata.phone : '');
  const cleanPhone = sanitizePhone(rawPhone);

  const selectColsWithWallet =
    'id, email, full_name, phone, role, store_id, delivery_partner_id, cod_enabled, free_delivery_enabled, referral_code, referred_by, wallet_balance, created_at';
  const selectColsBase =
    'id, email, full_name, phone, role, store_id, delivery_partner_id, cod_enabled, free_delivery_enabled, created_at';

  // 1. Read directly from `public.profiles` (retry without wallet/referral cols if migration hasn't been applied yet)
  let { data, error } = await supabase
    .from('profiles')
    .select(selectColsWithWallet)
    .eq('id', user.id)
    .maybeSingle();

  if (
    error &&
    (error.message.toLowerCase().includes('wallet_balance') ||
      error.message.toLowerCase().includes('referral_code'))
  ) {
    const retry = await supabase
      .from('profiles')
      .select(selectColsBase)
      .eq('id', user.id)
      .maybeSingle();
    data = retry.data as typeof data;
    error = retry.error;
  }

  if (!error) {
    if (data) {
      const mapped = mapUserProfileRow(data as DbUserProfileRow);
      return isAdminEmail ? { ...mapped, role: 'admin' } : mapped;
    }

    // Row missing in `public.profiles` -> insert it automatically with `role: 'customer'` (or `'admin'` for primary admin)
    const defaultRole: UserRole = isAdminEmail ? 'admin' : 'customer';
    let { data: created, error: insertErr } = await supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          email: user.email?.trim().toLowerCase() ?? null,
          full_name: metaName || null,
          phone: cleanPhone.length === 10 ? cleanPhone : null,
          role: defaultRole,
          cod_enabled: false,
          free_delivery_enabled: false,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .select(selectColsWithWallet)
      .maybeSingle();

    if (
      insertErr &&
      (insertErr.message.toLowerCase().includes('wallet_balance') ||
        insertErr.message.toLowerCase().includes('referral_code'))
    ) {
      const retryCreate = await supabase
        .from('profiles')
        .upsert(
          {
            id: user.id,
            email: user.email?.trim().toLowerCase() ?? null,
            full_name: metaName || null,
            phone: cleanPhone.length === 10 ? cleanPhone : null,
            role: defaultRole,
            cod_enabled: false,
            free_delivery_enabled: false,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        )
        .select(selectColsBase)
        .maybeSingle();
      created = retryCreate.data as typeof created;
      insertErr = retryCreate.error;
    }

    if (!insertErr && created) {
      const mapped = mapUserProfileRow(created as DbUserProfileRow);
      return isAdminEmail ? { ...mapped, role: 'admin' } : mapped;
    }

    return {
      id: user.id,
      email: user.email ?? null,
      fullName: metaName,
      phone: cleanPhone.length === 10 ? cleanPhone : null,
      role: defaultRole,
      codEnabled: false,
      freeDeliveryEnabled: false,
      referralCode: null,
      referredBy: null,
      walletBalance: 0,
    };
  }

  // Transitional lookup on legacy `public.user_profiles` ONLY if `public.profiles` table hasn't been created yet
  const legacyRes = await supabase
    .from('user_profiles')
    .select('id, email, phone, role, store_id, delivery_partner_id, cod_enabled, free_delivery_enabled, created_at')
    .eq('id', user.id)
    .maybeSingle();

  if (!legacyRes.error && legacyRes.data) {
    const mapped = mapUserProfileRow(legacyRes.data as DbUserProfileRow);
    return isAdminEmail ? { ...mapped, role: 'admin' } : mapped;
  }

  return {
    id: user.id,
    email: user.email ?? null,
    fullName: metaName,
    phone: cleanPhone.length === 10 ? cleanPhone : null,
    role: isAdminEmail ? 'admin' : 'customer',
    codEnabled: false,
    freeDeliveryEnabled: false,
    referralCode: null,
    referredBy: null,
    walletBalance: 0,
  };
}

export interface CafeMvpBootstrap {
  stores: Store[] | null;
  products: Product[] | null;
  deliveryPartners: DeliveryPartner[] | null;
  customers: CustomerProfile[] | null;
  customerRatings: CustomerRating[] | null;
  orders: Order[] | null;
  appSettings: AppSettings | null;
  userProfiles: UserProfile[] | null;
  partnerRegistrations: PartnerRegistration[] | null;
}

/**
 * Fetches all active/approved rows from `public.cafes` ordered by `created_at` ascending.
 */
export async function fetchActiveCafesFromSupabase(): Promise<Store[] | null> {
  if (!supabase) return null;

  let { data, error } = await supabase
    .from('cafes')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: true });

  // If `public.cafes` uses `status` instead of `is_active`, retry without `.eq('is_active', true)`
  if (error && error.message.toLowerCase().includes('is_active')) {
    const retry = await supabase
      .from('cafes')
      .select('*')
      .order('created_at', { ascending: true });
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) return null;

  const activeRows = (data as DbCafeRow[]).filter((row) => {
    if (row.is_active === false) return false;
    if (row.status) {
      const st = String(row.status).trim().toLowerCase();
      if (['pending', 'rejected', 'inactive', 'disabled', 'suspended'].includes(st)) {
        return false;
      }
    }
    return true;
  });

  return activeRows.map(mapCafeRow);
}

export type OrdersQueryScope =
  | { mode: 'none' }
  | { mode: 'customer'; userId: string }
  | { mode: 'shop'; storeId: string }
  | { mode: 'delivery'; deliveryPartnerId?: string | null }
  | { mode: 'admin_all' };

/**
 * Loads live role-scoped data strictly from Supabase tables.
 * Customer views ONLY fetch catalog + orders filtered by `.eq('user_id', scope.userId)`.
 * Admin-wide tables (`customers`, `profiles`, `partner_registrations`, all `orders`)
 * are fetched ONLY when `scope.mode === 'admin_all'` (verified Admin on `/admin`).
 */
export async function fetchCafeMvpData(
  scope: OrdersQueryScope = { mode: 'none' }
): Promise<CafeMvpBootstrap | null> {
  if (!supabase) return null;

  const isStaffScope =
    scope.mode === 'admin_all' || scope.mode === 'shop' || scope.mode === 'delivery';

  const [
    cafesFromTable,
    storeRes,
    menuRes,
    dpRes,
    custRes,
    ratingRes,
    settingsRes,
    profilesRes,
    regsRes,
  ] = await Promise.all([
    fetchActiveCafesFromSupabase(),
    supabase
      .from('stores')
      .select('*')
      .order('created_at', { ascending: true }),
    supabase.from('menu_items').select('*').order('created_at', { ascending: true }),
    isStaffScope
      ? supabase
          .from('delivery_partners')
          .select(
            'id, name, phone, avg_rating, total_ratings, is_active, is_online, last_lat, last_lng, last_location_at, created_at'
          )
          .order('created_at', { ascending: true })
          .then(async (res) => {
            if (
              res.error &&
              (res.error.message.toLowerCase().includes('is_online') ||
                res.error.message.toLowerCase().includes('last_lat'))
            ) {
              return supabase!
                .from('delivery_partners')
                .select('id, name, phone, avg_rating, total_ratings, is_active, created_at')
                .order('created_at', { ascending: true });
            }
            return res;
          })
      : Promise.resolve({ data: null, error: null }),
    isStaffScope
      ? supabase.from('customers').select('*').order('updated_at', { ascending: false })
      : Promise.resolve({ data: null, error: null }),
    scope.mode === 'admin_all'
      ? supabase
          .from('customer_ratings')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100)
      : Promise.resolve({ data: null, error: null }),
    supabase.from('app_settings').select('*').eq('id', 'default').maybeSingle(),
    scope.mode === 'admin_all'
      ? supabase
          .from('profiles')
          .select('id, email, full_name, phone, role, store_id, delivery_partner_id, cod_enabled, free_delivery_enabled, created_at')
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: null, error: null }),
    scope.mode === 'admin_all'
      ? supabase
          .from('partner_registrations')
          .select('*')
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: null, error: null }),
  ]);

  // If `menu_items` hasn't been created yet on Supabase, query live `products` table instead
  let dbMenuRaw: DbProductRow[] | null =
    !menuRes.error && menuRes.data ? (menuRes.data as DbProductRow[]) : null;
  if (menuRes.error) {
    const legacyProdRes = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: true });
    if (!legacyProdRes.error && legacyProdRes.data) {
      dbMenuRaw = (legacyProdRes.data as DbProductRow[]).filter(
        (p) =>
          Boolean(p.store_id || p.cafe_id) ||
          p.id.startsWith('cafe-') ||
          !['kirana', 'medicines', 'fashion'].includes(p.category)
      );
    }
  }

  // If `profiles` table hasn't been created yet (Admin only), query live `user_profiles` table instead
  let dbProfilesRaw: DbUserProfileRow[] | null =
    scope.mode === 'admin_all' && !profilesRes.error && profilesRes.data
      ? (profilesRes.data as DbUserProfileRow[])
      : null;
  if (scope.mode === 'admin_all' && profilesRes.error) {
    const legacyProfilesRes = await supabase
      .from('user_profiles')
      .select('id, email, phone, role, store_id, delivery_partner_id, cod_enabled, free_delivery_enabled, created_at')
      .order('created_at', { ascending: false });
    if (!legacyProfilesRes.error && legacyProfilesRes.data) {
      dbProfilesRaw = legacyProfilesRes.data as DbUserProfileRow[];
    }
  }

  const mappedLegacyStores =
    !storeRes.error && storeRes.data
      ? (storeRes.data as DbStoreRow[])
          .filter((r) => r.is_active !== false)
          .map(mapStoreRow)
      : null;

  // Prefer live active rows from `public.cafes` (ordered by `created_at` ascending),
  // preserving active `ChahaChillum Cafe` if it resides in `public.stores` and hasn't been inserted into `public.cafes` yet.
  let resolvedCafes: Store[] | null = null;
  if (cafesFromTable !== null) {
    const enriched = cafesFromTable.map((cafe) => {
      const storeMatch = mappedLegacyStores?.find(
        (st) =>
          st.id === cafe.id ||
          st.name.en.trim().toLowerCase() === cafe.name.en.trim().toLowerCase()
      );
      if (!storeMatch) return cafe;
      return {
        ...storeMatch,
        ...cafe,
        id: cafe.id || storeMatch.id,
        area: cafe.area || storeMatch.area,
        isOpen: cafe.isOpen && storeMatch.isOpen,
        latitude: cafe.latitude ?? storeMatch.latitude,
        longitude: cafe.longitude ?? storeMatch.longitude,
      };
    });

    const hasDefaultCafe = enriched.some(isChahaChillumCafe);
    if (!hasDefaultCafe && mappedLegacyStores) {
      const chahaFromStores = mappedLegacyStores.find(isChahaChillumCafe);
      resolvedCafes = chahaFromStores ? [chahaFromStores, ...enriched] : enriched;
    } else {
      resolvedCafes = enriched;
    }
  } else if (mappedLegacyStores) {
    const cafeOnly = mappedLegacyStores.filter((s) => s.category === 'cafe');
    resolvedCafes = cafeOnly.length > 0 ? cafeOnly : mappedLegacyStores;
  }

  const storeLookup: Record<string, Store> = {};
  (resolvedCafes ?? []).forEach((s) => {
    storeLookup[s.id] = s;
    if (s.cafeId) storeLookup[s.cafeId] = s;
  });

  // Strictly scoped orders query (never fetches all orders for customers or logged-out users)
  const scopedOrders = await fetchOrdersFromSupabase(scope, storeLookup);

  const settingsRow = !settingsRes.error && settingsRes.data
    ? (settingsRes.data as DbAppSettingsRow)
    : null;

  return {
    stores: resolvedCafes,
    products: dbMenuRaw ? dbMenuRaw.map(mapProductRow) : null,
    deliveryPartners:
      !dpRes.error && dpRes.data
        ? (dpRes.data as DbDeliveryPartnerRow[]).map(mapDeliveryPartnerRow)
        : null,
    customers:
      !custRes.error && custRes.data
        ? (custRes.data as DbCustomerRow[]).map(mapCustomerRow)
        : null,
    customerRatings:
      !ratingRes.error && ratingRes.data
        ? (ratingRes.data as DbCustomerRatingRow[]).map(mapCustomerRatingRow)
        : null,
    orders: scopedOrders,
    appSettings: settingsRow
      ? {
          freeDeliveryEnabled: Boolean(settingsRow.free_delivery_enabled),
          deliveryRatePerKm: Number(settingsRow.delivery_rate_per_km ?? 10),
          minDeliveryFee: Number(settingsRow.min_delivery_fee ?? 10),
          cafeLat: Number(settingsRow.cafe_latitude ?? CAFE_FIXED_COORDS.lat),
          cafeLng: Number(settingsRow.cafe_longitude ?? CAFE_FIXED_COORDS.lng),
        }
      : null,
    userProfiles: dbProfilesRaw ? dbProfilesRaw.map(mapUserProfileRow) : null,
    partnerRegistrations:
      !regsRes.error && regsRes.data
        ? (regsRes.data as DbPartnerRegistrationRow[]).map(mapPartnerRegistrationRow)
        : null,
  };
}

/**
 * Fetches orders strictly filtered by the caller's authorized scope:
 * - `none`: returns `[]` without querying `public.orders`
 * - `customer`: `.eq('user_id', scope.userId)` ONLY
 * - `shop`: `.eq('store_id', scope.storeId)` ONLY
 * - `delivery`: assigned to partner OR unassigned `accepted` orders ready for pickup
 * - `admin_all`: all orders (ONLY invoked by verified Admin on `/admin` or ops panels)
 */
export async function fetchOrdersFromSupabase(
  scope: OrdersQueryScope,
  storeLookup?: Record<string, Store>
): Promise<Order[] | null> {
  if (!supabase) return null;
  if (scope.mode === 'none') return [];

  let query = supabase
    .from('orders')
    .select('*, order_items(*)')
    .order('created_at', { ascending: false });

  if (scope.mode === 'customer') {
    if (!scope.userId) return [];
    query = query.eq('user_id', scope.userId).limit(50);
  } else if (scope.mode === 'shop') {
    if (!scope.storeId) return [];
    query = query.eq('store_id', scope.storeId).limit(100);
  } else if (scope.mode === 'delivery') {
    if (!scope.deliveryPartnerId) return [];
    query = query
      .or(
        `delivery_partner_id.eq.${scope.deliveryPartnerId},and(status.eq.accepted,delivery_partner_id.is.null)`
      )
      .limit(100);
  } else {
    // `admin_all`
    query = query.limit(100);
  }

  const { data, error } = await query;
  if (error) return null;
  return ((data ?? []) as DbOrderRow[]).map((r) => mapDbOrderRow(r, storeLookup));
}

export async function fetchOrderByIdFromSupabase(
  orderId: string,
  scope: OrdersQueryScope,
  storeLookup?: Record<string, Store>
): Promise<Order | null> {
  if (!supabase || scope.mode === 'none') return null;

  let query = supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', orderId);

  if (scope.mode === 'customer') {
    if (!scope.userId) return null;
    query = query.eq('user_id', scope.userId);
  } else if (scope.mode === 'shop') {
    if (!scope.storeId) return null;
    query = query.eq('store_id', scope.storeId);
  }

  const { data, error } = await query.maybeSingle();
  if (error || !data) return null;
  return mapDbOrderRow(data as DbOrderRow, storeLookup);
}

/**
 * Validates file type (jpg/png/webp) and size (<= 2 MB) then uploads to `menu-images`.
 * Server-side Storage RLS enforces that ONLY authenticated cafe owners / admins can upload.
 */
export async function uploadMenuImage(
  file: File,
  storeId: string
): Promise<{ publicUrl: string | null; errorMessage?: string }> {
  const check = validateMenuImageFile(file);
  if (!check.valid) {
    return { publicUrl: null, errorMessage: check.error };
  }
  if (!supabase) {
    return { publicUrl: null, errorMessage: 'Supabase not configured' };
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const safeExt = ext === 'jpeg' ? 'jpg' : ext;
  const storagePath = `${storeId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

  const { error } = await supabase.storage.from('menu-images').upload(storagePath, file, {
    contentType: file.type,
    cacheControl: '3600',
    upsert: false,
  });

  if (error) {
    return { publicUrl: null, errorMessage: error.message };
  }

  const { data } = supabase.storage.from('menu-images').getPublicUrl(storagePath);
  return { publicUrl: sanitizeSafeImageUrl(data.publicUrl) ?? null };
}

/**
 * Validates & uploads a customer UPI payment screenshot (JPG/PNG/WEBP <= 2 MB) to `payment-proofs`.
 */
export async function uploadPaymentProof(
  file: File
): Promise<{ publicUrl: string | null; errorMessage?: string }> {
  const check = validateMenuImageFile(file);
  if (!check.valid) {
    return { publicUrl: null, errorMessage: check.error };
  }
  if (!supabase) {
    return { publicUrl: null, errorMessage: 'Supabase is not configured' };
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const safeExt = ext === 'jpeg' ? 'jpg' : ext;
  const storagePath = `proofs/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

  const { error } = await supabase.storage.from('payment-proofs').upload(storagePath, file, {
    contentType: file.type,
    cacheControl: '3600',
    upsert: false,
  });

  if (error) {
    return { publicUrl: null, errorMessage: error.message };
  }

  const { data } = supabase.storage.from('payment-proofs').getPublicUrl(storagePath);
  return { publicUrl: sanitizeSafeImageUrl(data.publicUrl) ?? null };
}

/**
 * Checks COD eligibility, per-user free delivery, and defaulter status via `check_cod_eligibility` RPC.
 */
export async function checkCustomerDefaulterInSupabase(
  phone: string
): Promise<CustomerProfile | null> {
  const clean = sanitizePhone(phone);
  if (!supabase || clean.length !== 10) return null;

  const { data, error } = await supabase.rpc('check_cod_eligibility', { p_phone: clean });
  if (!error && data) {
    const res = data as {
      is_defaulter?: boolean;
      cod_enabled?: boolean;
      free_delivery_enabled?: boolean;
      reason?: string | null;
    };
    return {
      phone: clean,
      name: 'Customer',
      avgRating: res.is_defaulter ? 1.5 : 5.0,
      totalRatings: 0,
      isDefaulter: Boolean(res.is_defaulter),
      defaulterReason: res.reason ?? null,
      codEnabled: Boolean(res.cod_enabled),
      freeDeliveryEnabled: Boolean(res.free_delivery_enabled),
    };
  }

  return null;
}

export interface VerifiedOrderRpcResult {
  savedToSupabase: boolean;
  serverOrder?: {
    id: string;
    subtotal: number;
    deliveryFee: number;
    distanceKm?: number | null;
    customerLat?: number | null;
    customerLng?: number | null;
    freeDeliveryApplied?: boolean;
    promoCode?: string | null;
    discountAmount?: number;
    walletUsed?: number;
    remainingWalletBalance?: number;
    scheduledFor?: string | null;
    deliveryOtp?: string | null;
    addressName?: string | null;
    paymentProofUrl?: string;
    total: number;
    paymentStatus: PaymentStatus;
    status: OrderStatus;
  };
  errorMessage?: string;
}

/**
 * Calls server-side PostgreSQL RPC `create_verified_order` so prices, Haversine ₹10/km delivery fees,
 * promo discounts, wallet balance redemption, scheduled delivery slot, Admin COD permissions, Admin free delivery controls, live coordinates, and totals are ALWAYS verified in DB.
 */
export async function createVerifiedOrderInSupabase(params: {
  locationId?: string | null;
  storeId: string;
  customerName: string;
  customerPhone: string;
  landmark: string;
  paymentMode: PaymentMode;
  upiRef?: string;
  paymentProofUrl?: string;
  promoCode?: string | null;
  useWallet?: boolean;
  scheduledFor?: string | null;
  items: { productId: string; quantity: number }[];
  customerLat: number;
  customerLng: number;
  addressName?: string | null;
}): Promise<VerifiedOrderRpcResult> {
  if (!supabase) {
    return { savedToSupabase: false, errorMessage: 'Supabase client is not configured.' };
  }

  const baseArgs = {
    p_location_id: params.locationId?.trim() || 'live_gps',
    p_store_id: params.storeId,
    p_customer_name: sanitizeText(params.customerName, 80),
    p_customer_phone: sanitizePhone(params.customerPhone),
    p_landmark: sanitizeText(params.landmark, 160),
    p_payment_mode: params.paymentMode,
    p_upi_ref: params.upiRef ? sanitizeUpiRef(params.upiRef) : null,
    p_items: params.items.map((it) => ({
      product_id: it.productId,
      quantity: Math.min(50, Math.max(1, Math.round(it.quantity))),
    })),
    p_customer_lat: params.customerLat,
    p_customer_lng: params.customerLng,
  };

  const withProofArgs = {
    ...baseArgs,
    p_payment_proof_url: sanitizeSafeImageUrl(params.paymentProofUrl) ?? null,
  };

  const cleanPromo = params.promoCode
    ? params.promoCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32)
    : null;

  const withPromoArgs = {
    ...withProofArgs,
    p_promo_code: cleanPromo || null,
  };

  const withWalletArgs = {
    ...withPromoArgs,
    p_use_wallet: Boolean(params.useWallet),
  };

  const withScheduledArgs = {
    ...withWalletArgs,
    p_scheduled_for: params.scheduledFor ?? null,
  };

  const cleanAddressName = params.addressName ? sanitizeText(params.addressName, 220) : null;

  let { data, error } = await supabase.rpc('create_verified_order', {
    ...withScheduledArgs,
    p_address_name: cleanAddressName || null,
  });

  // Backward-compatible retry if `address_name_reverse_geocode.sql` hasn't been applied yet (14-arg RPC)
  if (error && error.message.toLowerCase().includes('create_verified_order')) {
    const retry14 = await supabase.rpc('create_verified_order', withScheduledArgs);
    data = retry14.data;
    error = retry14.error;
  }

  // Backward-compatible retry if `scheduled_orders.sql` hasn't been applied yet (13-arg RPC)
  if (error && error.message.toLowerCase().includes('create_verified_order')) {
    const retry13 = await supabase.rpc('create_verified_order', withWalletArgs);
    data = retry13.data;
    error = retry13.error;
  }

  // Backward-compatible retry if `referrals_and_wallet.sql` hasn't been applied yet (12-arg RPC)
  if (error && error.message.toLowerCase().includes('create_verified_order')) {
    const retry12 = await supabase.rpc('create_verified_order', withPromoArgs);
    data = retry12.data;
    error = retry12.error;
  }

  // Backward-compatible retry if `promo_codes.sql` hasn't been applied yet (11-arg RPC)
  if (error && error.message.toLowerCase().includes('create_verified_order')) {
    const retry11 = await supabase.rpc('create_verified_order', withProofArgs);
    data = retry11.data;
    error = retry11.error;
  }

  // Backward-compatible retry if `lifecycle_v3.sql` hasn't been applied yet (10-arg RPC)
  if (error && error.message.toLowerCase().includes('create_verified_order')) {
    const retry10 = await supabase.rpc('create_verified_order', baseArgs);
    data = retry10.data;
    error = retry10.error;
  }

  if (error) {
    console.warn('create_verified_order RPC failed:', error.message);
    return { savedToSupabase: false, errorMessage: error.message };
  }

  const parsed = data as {
    id: string;
    subtotal: number;
    delivery_fee: number;
    distance_km?: number | null;
    customer_lat?: number | null;
    customer_lng?: number | null;
    free_delivery_applied?: boolean;
    promo_code?: string | null;
    discount_amount?: number | null;
    wallet_used?: number | string | null;
    remaining_wallet_balance?: number | string | null;
    scheduled_for?: string | null;
    delivery_otp?: string | null;
    address_name?: string | null;
    payment_proof_url?: string | null;
    total: number;
    payment_status: PaymentStatus;
    status: OrderStatus;
  };

  return {
    savedToSupabase: true,
    serverOrder: {
      id: parsed.id,
      subtotal: parsed.subtotal,
      deliveryFee: parsed.delivery_fee,
      distanceKm: parsed.distance_km != null ? Number(parsed.distance_km) : null,
      customerLat: parsed.customer_lat ?? params.customerLat ?? null,
      customerLng: parsed.customer_lng ?? params.customerLng ?? null,
      freeDeliveryApplied: Boolean(parsed.free_delivery_applied),
      promoCode: parsed.promo_code ?? null,
      discountAmount: parsed.discount_amount != null ? Number(parsed.discount_amount) : 0,
      walletUsed: parsed.wallet_used != null ? Number(parsed.wallet_used) : 0,
      remainingWalletBalance:
        parsed.remaining_wallet_balance != null
          ? Number(parsed.remaining_wallet_balance)
          : undefined,
      scheduledFor: parsed.scheduled_for ?? params.scheduledFor ?? null,
      deliveryOtp: parsed.delivery_otp ?? null,
      addressName: parsed.address_name ?? cleanAddressName ?? null,
      paymentProofUrl: sanitizeSafeImageUrl(parsed.payment_proof_url) ?? params.paymentProofUrl,
      total: parsed.total,
      paymentStatus: parsed.payment_status,
      status: normalizeOrderStatus(parsed.status),
    },
  };
}

/**
 * Public-safe validation of a referral code during signup (`validate_referral_code` RPC).
 */
export async function validateReferralCodeInSupabase(
  code: string
): Promise<{ valid: boolean; code?: string; referrerName?: string; message: string }> {
  if (!supabase) return { valid: false, message: 'Supabase is not connected.' };
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  if (clean.length < 4) {
    return { valid: false, message: 'Enter a valid referral code (e.g. ASHO-A1B2C3).' };
  }

  const { data, error } = await supabase.rpc('validate_referral_code', { p_code: clean });
  if (error || !data) {
    return {
      valid: false,
      message: error?.message || 'Unable to verify referral code right now.',
    };
  }
  const parsed = data as {
    valid?: boolean;
    code?: string;
    referrer_name?: string;
    message?: string;
  };
  return {
    valid: Boolean(parsed.valid),
    code: parsed.code,
    referrerName: parsed.referrer_name,
    message: parsed.message || (parsed.valid ? 'Referral code valid!' : 'Referral code not found.'),
  };
}

export interface DeliveryPartnerTodaySummary {
  deliveriesCompleted: number;
  deliveryFeeEarned: number;
  codCashCollected: number;
  codOrdersCount: number;
}

/**
 * Queries Supabase `public.orders` for all orders delivered today by the logged-in
 * delivery partner (or all delivered orders today when viewed by Admin without a partner ID).
 */
export async function fetchDeliveryPartnerTodaySummary(params: {
  deliveryPartnerId?: string | null;
}): Promise<{ ok: boolean; data: DeliveryPartnerTodaySummary; errorMessage?: string }> {
  const empty: DeliveryPartnerTodaySummary = {
    deliveriesCompleted: 0,
    deliveryFeeEarned: 0,
    codCashCollected: 0,
    codOrdersCount: 0,
  };
  if (!supabase) return { ok: false, data: empty, errorMessage: 'Supabase is not connected.' };

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTodayIso = startOfToday.toISOString();

  let query = supabase
    .from('orders')
    .select('id, delivery_fee, total, payment_mode, status, updated_at')
    .eq('status', 'delivered')
    .gte('updated_at', startOfTodayIso);

  if (params.deliveryPartnerId) {
    query = query.eq('delivery_partner_id', params.deliveryPartnerId);
  }

  const { data, error } = await query;
  if (error || !data) {
    return { ok: false, data: empty, errorMessage: error?.message };
  }

  const rows = data as {
    id: string;
    delivery_fee?: number | null;
    total?: number | null;
    payment_mode?: string | null;
  }[];

  let deliveryFeeEarned = 0;
  let codCashCollected = 0;
  let codOrdersCount = 0;

  for (const row of rows) {
    deliveryFeeEarned += Math.max(0, Number(row.delivery_fee ?? 0));
    if (row.payment_mode === 'cod') {
      codCashCollected += Math.max(0, Number(row.total ?? 0));
      codOrdersCount += 1;
    }
  }

  return {
    ok: true,
    data: {
      deliveriesCompleted: rows.length,
      deliveryFeeEarned,
      codCashCollected,
      codOrdersCount,
    },
  };
}

/**
 * Delivery Partner claims a `ready` order as `picked_up` or marks it `delivered` / `cancelled`.
 */
export async function deliveryPartnerUpdateOrderInSupabase(
  orderId: string,
  nextStatus: 'picked_up' | 'delivered' | 'cancelled'
): Promise<{ ok: boolean; deliveryPartnerId?: string | null; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not configured' };

  const { data, error } = await supabase.rpc('delivery_partner_update_order', {
    p_order_id: orderId,
    p_next_status: nextStatus,
  });

  if (error) {
    // Fallback to direct table update if `lifecycle_v3.sql` RPC isn't installed yet
    const direct = await updateOrderInSupabase(orderId, { status: nextStatus });
    if (!direct.ok) {
      return { ok: false, errorMessage: error.message };
    }
    return { ok: true };
  }

  const res = data as { delivery_partner_id?: string | null } | null;
  return { ok: true, deliveryPartnerId: res?.delivery_partner_id ?? null };
}

export async function riderRespondToAssignmentInSupabase(
  orderId: string,
  response: 'accepted' | 'declined'
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not configured.' };

  const { error } = await supabase.rpc('rider_respond_to_assignment', {
    p_order_id: orderId,
    p_response: response,
  });

  if (!error) {
    return { ok: true };
  }

  // Direct fallback if RPC hasn't been installed yet
  const patch =
    response === 'accepted'
      ? { rider_response: 'accepted' as RiderResponse }
      : {
          rider_response: 'declined' as RiderResponse,
          delivery_partner_id: null,
          rider: {},
        };

  const fallback = await supabase
    .from('orders')
    .update(patch)
    .eq('id', orderId)
    .select('id')
    .maybeSingle();

  if (fallback.error || !fallback.data) {
    return { ok: false, errorMessage: error.message || fallback.error?.message };
  }
  return { ok: true };
}

export async function updateOrderInSupabase(
  orderId: string,
  patch: {
    status?: OrderStatus;
    stage?: OrderStatus;
    stage_timestamps?: OrderStageTimestamps;
    store_id?: string;
    delivery_partner_id?: string | null;
    rider_response?: RiderResponse | null;
    rider?: { id?: string; name: string; phone: string } | Record<string, never>;
    payment_status?: PaymentStatus;
    upi_ref?: string | null;
    prep_time_minutes?: number | null;
  }
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };
  const payload = {
    ...patch,
    ...(patch.status ? { stage: patch.status } : {}),
  };
  const { error } = await supabase.from('orders').update(payload).eq('id', orderId);
  if (error) {
    console.warn('Supabase order update failed:', error.message);
    return { ok: false, errorMessage: error.message };
  }
  return { ok: true };
}

/**
 * Customer rates the Delivery Partner via server-verified `rate_delivery_partner` RPC.
 */
export async function submitDeliveryBoyRatingInSupabase(params: {
  orderId: string;
  rating: number;
  feedback?: string;
}): Promise<{ ok: boolean; avgRating?: number; totalRatings?: number; errorMessage?: string }> {
  if (!supabase) return { ok: false };

  const { data, error } = await supabase.rpc('rate_delivery_partner', {
    p_order_id: params.orderId,
    p_rating: sanitizeRating(params.rating),
    p_feedback: params.feedback ? sanitizeText(params.feedback, 240) : null,
  });

  if (error) {
    return { ok: false, errorMessage: error.message };
  }

  const res = data as { avg_rating?: number; total_ratings?: number } | null;
  return {
    ok: true,
    avgRating: res?.avg_rating,
    totalRatings: res?.total_ratings,
  };
}

/**
 * Delivery Partner submits mandatory Customer Rating + Reason via server-verified RPC
 * which enforces the Auto-Defaulter rule atomically on PostgreSQL.
 */
export async function submitCustomerRatingInSupabase(params: {
  orderId: string;
  rating: number;
  reason: string;
  nextStatus: 'delivered' | 'cancelled';
  otp?: string | null;
}): Promise<{ ok: boolean; avgRating?: number; isDefaulter?: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };

  const cleanOtp = params.otp ? params.otp.replace(/\D/g, '').slice(0, 4) : null;

  const { data, error } = await supabase.rpc('submit_customer_rating_and_status', {
    p_order_id: params.orderId,
    p_rating: sanitizeRating(params.rating),
    p_reason: sanitizeText(params.reason, 200),
    p_next_status: params.nextStatus,
    p_otp: cleanOtp || null,
  });

  if (error) {
    return { ok: false, errorMessage: error.message };
  }

  const res = data as { avg_rating?: number; is_defaulter?: boolean } | null;
  return {
    ok: true,
    avgRating: res?.avg_rating,
    isDefaulter: res?.is_defaulter,
  };
}

export async function setCustomerDefaulterInSupabase(
  phone: string,
  name: string,
  isDefaulter: boolean,
  reason?: string | null
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };
  const clean = sanitizePhone(phone);
  const { error } = await supabase.from('customers').upsert(
    {
      phone: clean,
      name: sanitizeText(name || 'Customer', 80),
      is_defaulter: isDefaulter,
      defaulter_reason: isDefaulter ? sanitizeText(reason || 'Flagged by Admin', 200) : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'phone' }
  );
  return { ok: !error, errorMessage: error?.message };
}

export async function upsertStoreInSupabase(
  store: Store
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not connected.' };
  const cleanNameEn = sanitizeText(store.name.en, 80);
  const cleanNameHi = sanitizeText(store.name.hi, 80);
  const cleanOwner = sanitizeText(store.ownerName, 80);
  const cleanOwnerEmail = store.ownerEmail ? sanitizeText(store.ownerEmail, 120) : null;
  const cleanAddrEn = sanitizeText(store.address.en, 160);
  const cleanAddrHi = sanitizeText(store.address.hi, 160);
  const cleanPhone = sanitizePhone(store.phone);
  const cleanWhatsapp = store.whatsapp.replace(/\D/g, '').slice(0, 15);
  const cleanEta = sanitizeText(store.etaMins, 30);

  const { error } = await supabase.from('stores').upsert(
    {
      id: store.id,
      category: store.category || 'cafe',
      name_en: cleanNameEn,
      name_hi: cleanNameHi,
      owner_name: cleanOwner,
      owner_email: cleanOwnerEmail,
      address_en: cleanAddrEn,
      address_hi: cleanAddrHi,
      phone: cleanPhone,
      whatsapp: cleanWhatsapp,
      rating: store.rating,
      reviews_count: store.reviewsCount,
      eta_mins: cleanEta,
      distance_by_village: store.distanceByVillage,
      is_open: store.isOpen,
      verified: store.verified,
    },
    { onConflict: 'id' }
  );

  // Also keep `public.cafes` in sync (non-fatal if table/columns differ)
  if (!error) {
    const cafePayload = {
      store_id: store.id,
      name: cleanNameEn,
      name_en: cleanNameEn,
      name_hi: cleanNameHi,
      area: store.area || extractShortArea(null, cleanAddrEn),
      address: cleanAddrEn,
      owner_name: cleanOwner,
      owner_email: cleanOwnerEmail,
      phone: cleanPhone,
      whatsapp: cleanWhatsapp,
      rating: store.rating,
      eta_mins: cleanEta,
      is_open: store.isOpen,
      is_active: true,
      updated_at: new Date().toISOString(),
    };

    const existingCafe = await supabase
      .from('cafes')
      .select('id')
      .or(store.cafeId ? `id.eq.${store.cafeId},store_id.eq.${store.id}` : `store_id.eq.${store.id}`)
      .maybeSingle();

    if (!existingCafe.error && existingCafe.data) {
      await supabase
        .from('cafes')
        .update(cafePayload)
        .eq('id', (existingCafe.data as { id: string }).id);
    } else if (!existingCafe.error) {
      await supabase.from('cafes').insert(cafePayload);
    }
  }

  return { ok: !error, errorMessage: error?.message };
}

export async function toggleStoreOpenInSupabase(
  storeId: string,
  isOpen: boolean,
  cafeId?: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not connected.' };
  const { error } = await supabase.from('stores').update({ is_open: isOpen }).eq('id', storeId);

  // Keep `public.cafes.is_open` synchronized too
  if (cafeId) {
    await supabase.from('cafes').update({ is_open: isOpen }).eq('id', cafeId);
  } else {
    await supabase.from('cafes').update({ is_open: isOpen }).eq('store_id', storeId);
  }

  return { ok: !error, errorMessage: error?.message };
}

/**
 * Admin-only: Removes or deactivates a cafe across `public.cafes` and `public.stores`
 * so it immediately disappears from the Home screen and active cafe lists.
 */
export async function removeCafeInSupabase(
  store: Pick<Store, 'id' | 'cafeId' | 'name'>
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not connected.' };

  const targetCafeId = store.cafeId || store.id;
  const targetStoreId = store.id;

  // 1. Prefer server-side SECURITY DEFINER RPC (handles FK orders cleanly + unlinks profiles)
  const rpcRes = await supabase.rpc('admin_remove_cafe', {
    p_cafe_id: targetCafeId,
    p_store_id: targetStoreId,
  });

  if (!rpcRes.error) {
    return { ok: true };
  }

  // 2. Fallback to direct RLS-authorized delete/deactivate on `public.cafes` & `public.stores`
  let anySuccess = false;
  let lastError: string | undefined = rpcRes.error.message;

  const cafeDel = await supabase.from('cafes').delete().eq('id', targetCafeId);
  if (!cafeDel.error) {
    anySuccess = true;
  } else {
    const cafeDeact = await supabase
      .from('cafes')
      .update({ is_active: false, is_open: false })
      .eq('id', targetCafeId);
    if (!cafeDeact.error) {
      anySuccess = true;
    } else {
      lastError = cafeDeact.error.message;
    }
  }

  const storeDel = await supabase.from('stores').delete().eq('id', targetStoreId);
  if (!storeDel.error) {
    anySuccess = true;
  } else {
    const storeDeact = await supabase
      .from('stores')
      .update({ is_active: false, is_open: false })
      .eq('id', targetStoreId);
    if (!storeDeact.error) {
      anySuccess = true;
    } else if (!anySuccess) {
      lastError = storeDeact.error.message;
    }
  }

  return anySuccess ? { ok: true } : { ok: false, errorMessage: lastError };
}

export async function upsertProductInSupabase(
  product: Product
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not configured.' };
  const available = product.inStock !== false;
  const baseRow = {
    id: product.id,
    store_id: product.storeId || DEFAULT_CAFE_STORE_ID,
    category: sanitizeText(product.category, 40),
    name_en: sanitizeText(product.name.en, 80),
    name_hi: sanitizeText(product.name.hi, 80),
    unit_en: sanitizeText(product.unit.en, 60),
    unit_hi: sanitizeText(product.unit.hi, 60),
    price: Math.max(1, Math.round(product.price)),
    mrp: Math.max(1, Math.round(product.mrp)),
    emoji: product.emoji.slice(0, 4),
    image_url: sanitizeSafeImageUrl(product.imageUrl) ?? null,
    bg_tint: product.bgTint,
    is_bestseller: Boolean(product.isBestseller),
    in_stock: available,
    search_keywords: product.searchKeywords.map((k) => sanitizeText(k, 40)).filter(Boolean),
  };
  const rowWithAvailability = { ...baseRow, is_available: available };

  let { error } = await supabase
    .from('menu_items')
    .upsert(rowWithAvailability, { onConflict: 'id' });
  if (error && error.message.toLowerCase().includes('is_available')) {
    const retry = await supabase.from('menu_items').upsert(baseRow, { onConflict: 'id' });
    error = retry.error;
  }
  if (error && error.message.toLowerCase().includes('menu_items')) {
    let legacy = await supabase
      .from('products')
      .upsert(rowWithAvailability, { onConflict: 'id' });
    if (legacy.error && legacy.error.message.toLowerCase().includes('is_available')) {
      legacy = await supabase.from('products').upsert(baseRow, { onConflict: 'id' });
    }
    error = legacy.error;
  }
  return { ok: !error, errorMessage: error?.message };
}

export async function toggleProductStockInSupabase(
  productId: string,
  isAvailable: boolean
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not configured.' };
  let { error } = await supabase
    .from('menu_items')
    .update({ is_available: isAvailable, in_stock: isAvailable })
    .eq('id', productId);

  if (error && error.message.toLowerCase().includes('is_available')) {
    const retry = await supabase
      .from('menu_items')
      .update({ in_stock: isAvailable })
      .eq('id', productId);
    error = retry.error;
  }

  if (error && error.message.toLowerCase().includes('menu_items')) {
    let legacy = await supabase
      .from('products')
      .update({ is_available: isAvailable, in_stock: isAvailable })
      .eq('id', productId);
    if (legacy.error && legacy.error.message.toLowerCase().includes('is_available')) {
      legacy = await supabase
        .from('products')
        .update({ in_stock: isAvailable })
        .eq('id', productId);
    }
    error = legacy.error;
  }
  return { ok: !error, errorMessage: error?.message };
}

export async function deleteProductInSupabase(
  productId: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not configured.' };
  let { error } = await supabase.from('menu_items').delete().eq('id', productId);
  if (error && error.message.toLowerCase().includes('menu_items')) {
    const legacy = await supabase.from('products').delete().eq('id', productId);
    error = legacy.error;
  }
  return { ok: !error, errorMessage: error?.message };
}

export async function upsertDeliveryPartnerInSupabase(
  partner: Omit<DeliveryPartner, 'id'> & { id?: string }
): Promise<{ ok: boolean; data?: DeliveryPartner; errorMessage?: string }> {
  if (!supabase) return { ok: false };

  const payload = {
    ...(partner.id && !partner.id.startsWith('local-') ? { id: partner.id } : {}),
    name: sanitizeText(partner.name, 80),
    phone: sanitizePhone(partner.phone),
    passcode: '***AUTH_MANAGED***', // Auth handled strictly by Supabase Auth + user_profiles RBAC
    avg_rating: partner.avgRating,
    total_ratings: partner.totalRatings,
    is_active: partner.isActive,
  };

  const { data, error } = await supabase
    .from('delivery_partners')
    .upsert(payload, { onConflict: 'phone' })
    .select('id, name, phone, avg_rating, total_ratings, is_active, is_online, created_at')
    .maybeSingle();

  if (error) return { ok: false, errorMessage: error.message };
  return {
    ok: true,
    data: data ? mapDeliveryPartnerRow(data as DbDeliveryPartnerRow) : undefined,
  };
}

export async function fetchDeliveryPartnerOnlineStatus(
  partnerId: string
): Promise<{ ok: boolean; isOnline?: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not configured.' };
  const { data, error } = await supabase
    .from('delivery_partners')
    .select('is_online')
    .eq('id', partnerId)
    .maybeSingle();

  if (error) {
    return { ok: false, errorMessage: error.message };
  }
  return {
    ok: true,
    isOnline: Boolean((data as { is_online?: boolean | null } | null)?.is_online),
  };
}

export async function setDeliveryPartnerOnlineStatusInSupabase(
  partnerId: string,
  isOnline: boolean
): Promise<{ ok: boolean; isOnline?: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not configured.' };

  const { data, error } = await supabase.rpc('set_my_delivery_online_status', {
    p_is_online: isOnline,
    p_partner_id: partnerId,
  });

  if (!error) {
    const res = data as { is_online?: boolean } | null;
    return { ok: true, isOnline: res?.is_online ?? isOnline };
  }

  // Direct fallback if the RPC hasn't been installed yet (e.g., admin session)
  const fallback = await supabase
    .from('delivery_partners')
    .update({ is_online: isOnline })
    .eq('id', partnerId)
    .select('is_online')
    .maybeSingle();

  if (fallback.error) {
    return { ok: false, errorMessage: error.message || fallback.error.message };
  }
  if (!fallback.data) {
    return { ok: false, errorMessage: error.message || 'Could not update availability.' };
  }
  return {
    ok: true,
    isOnline: Boolean((fallback.data as { is_online?: boolean | null }).is_online),
  };
}

export interface RiderLocationSnapshot {
  last_lat: number;
  last_lng: number;
  last_location_at: string;
}

export async function updateDeliveryPartnerLocationInSupabase(
  partnerId: string,
  lat: number,
  lng: number
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not configured.' };
  const { error } = await supabase.rpc('update_my_delivery_location', {
    p_lat: lat,
    p_lng: lng,
    p_partner_id: partnerId,
  });
  if (!error) return { ok: true };

  const fallback = await supabase
    .from('delivery_partners')
    .update({
      last_lat: lat,
      last_lng: lng,
      last_location_at: new Date().toISOString(),
    })
    .eq('id', partnerId);

  if (fallback.error) {
    return { ok: false, errorMessage: error.message || fallback.error.message };
  }
  return { ok: true };
}

export async function fetchOrderRiderLocation(
  orderId: string
): Promise<RiderLocationSnapshot | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('get_order_rider_location', {
    p_order_id: orderId,
  });
  if (error || !data) return null;
  const row = data as Partial<RiderLocationSnapshot>;
  if (
    typeof row.last_lat !== 'number' ||
    typeof row.last_lng !== 'number' ||
    typeof row.last_location_at !== 'string'
  ) {
    return null;
  }
  return {
    last_lat: row.last_lat,
    last_lng: row.last_lng,
    last_location_at: row.last_location_at,
  };
}

export async function deleteDeliveryPartnerInSupabase(
  partnerId: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };
  const { error } = await supabase.from('delivery_partners').delete().eq('id', partnerId);
  return { ok: !error, errorMessage: error?.message };
}

/**
 * Admin-only global settings update (free delivery toggle, delivery rate, cafe coordinates).
 */
export async function updateAppSettingsInSupabase(
  patch: Partial<AppSettings>,
  activeStoreId?: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };
  const payload: Record<string, unknown> = {
    id: 'default',
    updated_at: new Date().toISOString(),
  };
  if (patch.freeDeliveryEnabled !== undefined) {
    payload.free_delivery_enabled = patch.freeDeliveryEnabled;
  }
  if (patch.deliveryRatePerKm !== undefined) {
    payload.delivery_rate_per_km = patch.deliveryRatePerKm;
  }
  if (patch.minDeliveryFee !== undefined) {
    payload.min_delivery_fee = patch.minDeliveryFee;
  }
  if (patch.cafeLat !== undefined && Number.isFinite(patch.cafeLat)) {
    payload.cafe_latitude = patch.cafeLat;
  }
  if (patch.cafeLng !== undefined && Number.isFinite(patch.cafeLng)) {
    payload.cafe_longitude = patch.cafeLng;
  }

  const { error } = await supabase
    .from('app_settings')
    .upsert(payload, { onConflict: 'id' });

  if (!error && patch.cafeLat !== undefined && patch.cafeLng !== undefined && activeStoreId) {
    // Also keep the active cafe store row in sync (non-fatal if columns aren't migrated yet)
    await supabase
      .from('stores')
      .update({ latitude: patch.cafeLat, longitude: patch.cafeLng })
      .eq('id', activeStoreId);
  }

  return { ok: !error, errorMessage: error?.message };
}

/**
 * Admin-only RPC to toggle COD, Free Delivery, or Defaulter flag on a user & customer record.
 */
export async function adminUpdateUserControlsInSupabase(params: {
  userId?: string | null;
  phone?: string | null;
  name?: string | null;
  codEnabled?: boolean;
  freeDeliveryEnabled?: boolean;
  isDefaulter?: boolean;
  defaulterReason?: string | null;
}): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };
  const { error } = await supabase.rpc('admin_update_user_controls', {
    p_user_id: params.userId ?? null,
    p_phone: params.phone ? sanitizePhone(params.phone) : null,
    p_name: params.name ? sanitizeText(params.name, 80) : null,
    p_cod_enabled: params.codEnabled ?? null,
    p_free_delivery_enabled: params.freeDeliveryEnabled ?? null,
    p_is_defaulter: params.isDefaulter ?? null,
    p_defaulter_reason: params.defaulterReason ? sanitizeText(params.defaulterReason, 200) : null,
  });
  return { ok: !error, errorMessage: error?.message };
}

/**
 * Submits a new Cafe Owner or Delivery Partner registration with `status: 'pending'`.
 */
export async function submitPartnerRegistrationInSupabase(params: {
  userId?: string | null;
  partnerType: PartnerRegistrationType;
  fullName: string;
  phone: string;
  email?: string;
  cafeName?: string;
  cafeAddress?: string;
  vehicleType?: string;
  vehicleNumber?: string;
  notes?: string;
}): Promise<{ ok: boolean; data?: PartnerRegistration; errorMessage?: string }> {
  if (!supabase) return { ok: false };

  const payload = {
    user_id: params.userId ?? null,
    partner_type: params.partnerType,
    full_name: sanitizeText(params.fullName, 80),
    phone: sanitizePhone(params.phone),
    email: params.email ? sanitizeText(params.email, 120).toLowerCase() : null,
    cafe_name: params.cafeName ? sanitizeText(params.cafeName, 100) : null,
    cafe_address: params.cafeAddress ? sanitizeText(params.cafeAddress, 180) : null,
    vehicle_type: params.vehicleType ? sanitizeText(params.vehicleType, 50) : null,
    vehicle_number: params.vehicleNumber
      ? sanitizeText(params.vehicleNumber, 30).toUpperCase()
      : null,
    notes: params.notes ? sanitizeText(params.notes, 240) : null,
    status: 'pending' as const,
  };

  const { data, error } = await supabase
    .from('partner_registrations')
    .insert(payload)
    .select('*')
    .maybeSingle();

  if (error) {
    return { ok: false, errorMessage: error.message };
  }

  return {
    ok: true,
    data: data ? mapPartnerRegistrationRow(data as DbPartnerRegistrationRow) : undefined,
  };
}

/**
 * Admin-only RPC to Approve or Reject a pending partner registration.
 * Approving automatically provisions the Store or Delivery Partner & upgrades user_profiles.role.
 */
export async function reviewPartnerRegistrationInSupabase(params: {
  registrationId: string;
  decision: 'approved' | 'rejected';
  adminNote?: string;
}): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };

  const { error } = await supabase.rpc('review_partner_registration', {
    p_registration_id: params.registrationId,
    p_decision: params.decision,
    p_admin_note: params.adminNote ? sanitizeText(params.adminNote, 240) : null,
  });

  return { ok: !error, errorMessage: error?.message };
}

interface DbUserAddressRow {
  id: string;
  user_id: string;
  village_name: string;
  landmark: string;
  instructions?: string | null;
  lat?: number | null;
  lng?: number | null;
  is_default: boolean;
  created_at?: string;
  updated_at?: string;
}

function mapUserAddressRow(row: DbUserAddressRow): UserAddress {
  return {
    id: row.id,
    userId: row.user_id,
    villageName: row.village_name,
    landmark: row.landmark,
    instructions: row.instructions ?? null,
    lat: row.lat ?? null,
    lng: row.lng ?? null,
    isDefault: Boolean(row.is_default),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Fetches all saved landmark addresses for the authenticated user from `public.user_addresses`.
 */
export async function fetchUserAddressesFromSupabase(userId: string): Promise<UserAddress[]> {
  if (!supabase || !userId) return [];

  const { data, error } = await supabase
    .from('user_addresses')
    .select('id, user_id, village_name, landmark, instructions, lat, lng, is_default, created_at, updated_at')
    .eq('user_id', userId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: false });

  if (error || !data) {
    if (error) console.warn('fetchUserAddressesFromSupabase failed:', error.message);
    return [];
  }

  return (data as DbUserAddressRow[]).map(mapUserAddressRow);
}

/**
 * Inserts a new saved landmark address into `public.user_addresses` (RLS enforces `user_id = auth.uid()`).
 */
export async function saveUserAddressInSupabase(params: {
  userId: string;
  villageName: string;
  landmark: string;
  instructions?: string;
  lat?: number | null;
  lng?: number | null;
  isDefault?: boolean;
}): Promise<{ ok: boolean; data?: UserAddress; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not connected.' };

  const cleanVillage = sanitizeText(params.villageName, 80);
  const cleanLandmark = sanitizeText(params.landmark, 160);
  const cleanInstructions = params.instructions ? sanitizeText(params.instructions, 200) : null;
  if (!cleanVillage || cleanLandmark.length < 3) {
    return { ok: false, errorMessage: 'Village name and landmark (min 3 chars) are required.' };
  }

  const validLat =
    params.lat != null && Number.isFinite(params.lat) && params.lat >= -90 && params.lat <= 90
      ? Number(params.lat.toFixed(6))
      : null;
  const validLng =
    params.lng != null && Number.isFinite(params.lng) && params.lng >= -180 && params.lng <= 180
      ? Number(params.lng.toFixed(6))
      : null;

  if (params.isDefault) {
    await supabase
      .from('user_addresses')
      .update({ is_default: false, updated_at: new Date().toISOString() })
      .eq('user_id', params.userId)
      .eq('is_default', true);
  }

  const { data, error } = await supabase
    .from('user_addresses')
    .insert({
      user_id: params.userId,
      village_name: cleanVillage,
      landmark: cleanLandmark,
      instructions: cleanInstructions || null,
      lat: validLat,
      lng: validLng,
      is_default: Boolean(params.isDefault),
    })
    .select('id, user_id, village_name, landmark, instructions, lat, lng, is_default, created_at, updated_at')
    .maybeSingle();

  if (error || !data) {
    return { ok: false, errorMessage: error?.message || 'Could not save address.' };
  }

  return { ok: true, data: mapUserAddressRow(data as DbUserAddressRow) };
}

/**
 * Marks one saved address as default for the authenticated user in `public.user_addresses`.
 */
export async function setDefaultUserAddressInSupabase(
  userId: string,
  addressId: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not connected.' };

  await supabase
    .from('user_addresses')
    .update({ is_default: false, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .neq('id', addressId)
    .eq('is_default', true);

  const { error } = await supabase
    .from('user_addresses')
    .update({ is_default: true, updated_at: new Date().toISOString() })
    .eq('id', addressId)
    .eq('user_id', userId);

  return { ok: !error, errorMessage: error?.message };
}

/**
 * Deletes a saved address from `public.user_addresses` (RLS enforces `user_id = auth.uid()`).
 */
export async function deleteUserAddressInSupabase(
  addressId: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not connected.' };

  const { error } = await supabase.from('user_addresses').delete().eq('id', addressId);
  return { ok: !error, errorMessage: error?.message };
}

// ----------------------------------------------------------------------------
// PROMO CODES (`public.promo_codes`) — ADMIN CRUD & CHECKOUT VALIDATION
// ----------------------------------------------------------------------------
interface DbPromoCodeRow {
  code: string;
  discount_type: PromoDiscountType;
  discount_value: number;
  min_order_value: number;
  max_uses?: number | null;
  current_uses?: number | null;
  is_active: boolean;
  first_order_only: boolean;
  created_at?: string;
}

function mapPromoCodeRow(row: DbPromoCodeRow): PromoCode {
  return {
    code: row.code,
    discountType: row.discount_type,
    discountValue: Number(row.discount_value ?? 0),
    minOrderValue: Number(row.min_order_value ?? 0),
    maxUses: row.max_uses != null ? Number(row.max_uses) : null,
    currentUses: Number(row.current_uses ?? 0),
    isActive: row.is_active !== false,
    firstOrderOnly: Boolean(row.first_order_only),
    createdAt: row.created_at,
  };
}

export async function fetchPromoCodesFromSupabase(): Promise<PromoCode[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('promo_codes')
    .select('code, discount_type, discount_value, min_order_value, max_uses, current_uses, is_active, first_order_only, created_at')
    .order('created_at', { ascending: false });

  if (error || !data) {
    if (error && !error.message.toLowerCase().includes('promo_codes')) {
      console.warn('fetchPromoCodesFromSupabase failed:', error.message);
    }
    return [];
  }

  return (data as DbPromoCodeRow[]).map(mapPromoCodeRow);
}

export async function createPromoCodeInSupabase(params: {
  code: string;
  discountType: PromoDiscountType;
  discountValue: number;
  minOrderValue: number;
  maxUses: number | null;
  isActive: boolean;
  firstOrderOnly: boolean;
}): Promise<{ ok: boolean; data?: PromoCode; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not connected.' };

  const cleanCode = params.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  if (cleanCode.length < 2) {
    return { ok: false, errorMessage: 'Promo code must be at least 2 characters (letters/numbers).' };
  }
  const safeVal =
    params.discountType === 'free_delivery'
      ? 0
      : Math.max(1, Math.round(params.discountValue));
  if (params.discountType === 'percentage' && safeVal > 100) {
    return { ok: false, errorMessage: 'Percentage discount cannot exceed 100%.' };
  }

  const { data, error } = await supabase
    .from('promo_codes')
    .upsert(
      {
        code: cleanCode,
        discount_type: params.discountType,
        discount_value: safeVal,
        min_order_value: Math.max(0, Math.round(params.minOrderValue || 0)),
        max_uses: params.maxUses && params.maxUses > 0 ? Math.round(params.maxUses) : null,
        is_active: Boolean(params.isActive),
        first_order_only: Boolean(params.firstOrderOnly),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'code' }
    )
    .select('code, discount_type, discount_value, min_order_value, max_uses, current_uses, is_active, first_order_only, created_at')
    .maybeSingle();

  if (error || !data) {
    return { ok: false, errorMessage: error?.message || 'Could not save promo code.' };
  }

  return { ok: true, data: mapPromoCodeRow(data as DbPromoCodeRow) };
}

export async function togglePromoCodeActiveInSupabase(
  code: string,
  isActive: boolean
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not connected.' };

  const { error } = await supabase
    .from('promo_codes')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('code', code);

  return { ok: !error, errorMessage: error?.message };
}

export async function deletePromoCodeInSupabase(
  code: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false, errorMessage: 'Supabase is not connected.' };

  const { error } = await supabase.from('promo_codes').delete().eq('code', code);
  return { ok: !error, errorMessage: error?.message };
}

/**
 * Validates a promo code against Supabase (`validate_promo_code` RPC, with live table fallback)
 * and calculates the exact discount amount to deduct from the final total.
 */
export async function validatePromoCodeInSupabase(params: {
  code: string;
  subtotal: number;
  deliveryFee: number;
  customerPhone?: string;
}): Promise<PromoValidationResult> {
  if (!supabase) {
    return { valid: false, discountAmount: 0, message: 'Supabase is not connected.' };
  }

  const cleanCode = params.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  if (cleanCode.length < 2) {
    return { valid: false, discountAmount: 0, message: 'Please enter a valid promo code.' };
  }

  const { data, error } = await supabase.rpc('validate_promo_code', {
    p_code: cleanCode,
    p_subtotal: Math.max(0, Math.round(params.subtotal)),
    p_delivery_fee: Math.max(0, Math.round(params.deliveryFee)),
    p_customer_phone: params.customerPhone ? sanitizePhone(params.customerPhone) : null,
  });

  if (!error && data) {
    const parsed = data as {
      valid?: boolean;
      code?: string;
      discount_type?: PromoDiscountType;
      discount_value?: number;
      discount_amount?: number;
      min_order_value?: number;
      first_order_only?: boolean;
      message?: string;
    };
    return {
      valid: Boolean(parsed.valid),
      code: parsed.code,
      discountType: parsed.discount_type,
      discountValue: parsed.discount_value,
      discountAmount: Math.max(0, Number(parsed.discount_amount ?? 0)),
      minOrderValue: parsed.min_order_value,
      firstOrderOnly: parsed.first_order_only,
      message: parsed.message || (parsed.valid ? 'Promo code applied!' : 'Invalid promo code.'),
    };
  }

  // Fallback to direct live `promo_codes` table lookup if RPC isn't installed yet
  const { data: row, error: tableErr } = await supabase
    .from('promo_codes')
    .select('code, discount_type, discount_value, min_order_value, max_uses, current_uses, is_active, first_order_only')
    .eq('code', cleanCode)
    .maybeSingle();

  if (tableErr) {
    return { valid: false, discountAmount: 0, message: tableErr.message };
  }
  if (!row) {
    return { valid: false, discountAmount: 0, message: 'Promo code not found.' };
  }

  const p = mapPromoCodeRow(row as DbPromoCodeRow);
  if (!p.isActive) {
    return { valid: false, discountAmount: 0, message: 'This promo code is currently inactive.' };
  }
  if (p.maxUses != null && p.currentUses >= p.maxUses) {
    return { valid: false, discountAmount: 0, message: 'This promo code has reached its usage limit.' };
  }
  if (params.subtotal < p.minOrderValue) {
    return {
      valid: false,
      discountAmount: 0,
      message: `Minimum order of ₹${p.minOrderValue} required for ${p.code}.`,
    };
  }

  const discountAmount =
    p.discountType === 'flat'
      ? Math.min(p.discountValue, Math.max(0, params.subtotal))
      : p.discountType === 'percentage'
      ? Math.min(Math.max(0, params.subtotal), Math.round((params.subtotal * p.discountValue) / 100))
      : Math.max(0, params.deliveryFee);

  return {
    valid: true,
    code: p.code,
    discountType: p.discountType,
    discountValue: p.discountValue,
    discountAmount,
    minOrderValue: p.minOrderValue,
    firstOrderOnly: p.firstOrderOnly,
    message: `${p.code} applied! You save ₹${discountAmount}.`,
  };
}

// ----------------------------------------------------------------------------
// ADMIN CUSTOM NOTIFICATIONS / BROADCAST (Separate from automatic order alerts)
// ----------------------------------------------------------------------------

export interface UniqueOrderCustomer {
  phone: string;
  name: string;
  ordersCount: number;
  lastOrderAt: string;
  hasPushSubscription: boolean;
}

export interface CustomBroadcastResult {
  ok: boolean;
  targetedPhones?: number;
  matchedSubscriptions?: number;
  sent?: number;
  failed?: number;
  pruned?: number;
  errorMessage?: string;
}

/**
 * Fetches unique customers (`phone`, `name`) who have placed at least one order
 * in `public.orders`, annotated with whether they currently have a browser push
 * subscription in `public.push_subscriptions`.
 */
export async function fetchUniqueOrderCustomersFromSupabase(): Promise<{
  ok: boolean;
  customers: UniqueOrderCustomer[];
  errorMessage?: string;
}> {
  if (!supabase) {
    return { ok: false, customers: [], errorMessage: 'Supabase is not connected.' };
  }

  // Strictly verify Admin identity before allowing an all-orders customer scan
  const { data: sessionData } = await supabase.auth.getUser();
  const caller = sessionData?.user;
  if (!caller) {
    return { ok: false, customers: [], errorMessage: 'Admin sign-in required.' };
  }
  let isAdminUser = isPrimaryAdminEmail(caller.email);
  if (!isAdminUser) {
    const { data: prof } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', caller.id)
      .maybeSingle();
    isAdminUser = (prof as { role?: string } | null)?.role === 'admin';
  }
  if (!isAdminUser) {
    return { ok: false, customers: [], errorMessage: 'Admin privileges required.' };
  }

  const [ordersRes, pushSubsRes] = await Promise.all([
    supabase
      .from('orders')
      .select('customer_phone, customer_name, created_at')
      .order('created_at', { ascending: false })
      .limit(1000),
    supabase.from('push_subscriptions').select('phone'),
  ]);

  if (ordersRes.error) {
    return { ok: false, customers: [], errorMessage: ordersRes.error.message };
  }

  const pushPhones = new Set<string>();
  if (!pushSubsRes.error && pushSubsRes.data) {
    for (const row of pushSubsRes.data as { phone?: string | null }[]) {
      const clean = sanitizePhone(row.phone || '');
      if (clean.length === 10) pushPhones.add(clean);
    }
  }

  const byPhone = new Map<string, UniqueOrderCustomer>();
  for (const row of (ordersRes.data ?? []) as {
    customer_phone?: string | null;
    customer_name?: string | null;
    created_at?: string | null;
  }[]) {
    const cleanPhone = sanitizePhone(row.customer_phone || '');
    if (cleanPhone.length !== 10) continue;

    const cleanName = sanitizeText(row.customer_name || '', 80) || 'Customer';
    const existing = byPhone.get(cleanPhone);

    if (!existing) {
      byPhone.set(cleanPhone, {
        phone: cleanPhone,
        name: cleanName,
        ordersCount: 1,
        lastOrderAt: row.created_at || new Date().toISOString(),
        hasPushSubscription: pushPhones.has(cleanPhone),
      });
    } else {
      existing.ordersCount += 1;
      if (existing.name === 'Customer' && cleanName !== 'Customer') {
        existing.name = cleanName;
      }
    }
  }

  return {
    ok: true,
    customers: Array.from(byPhone.values()),
  };
}

/**
 * Invokes the `send-push-notification` Supabase Edge Function in `custom_broadcast`
 * mode targeting ONLY the selected phone numbers' `push_subscriptions` tokens.
 */
export async function sendCustomPushBroadcastInSupabase(params: {
  phones: string[];
  title: string;
  message: string;
  url?: string;
}): Promise<CustomBroadcastResult> {
  if (!supabase) {
    return { ok: false, errorMessage: 'Supabase is not connected.' };
  }

  const cleanTitle = sanitizeText(params.title, 100);
  const cleanMessage = sanitizeText(params.message, 400);
  const cleanPhones = Array.from(
    new Set(params.phones.map((p) => sanitizePhone(p)).filter((p) => p.length === 10))
  );

  if (cleanTitle.length < 2 || cleanMessage.length < 2) {
    return { ok: false, errorMessage: 'Please enter both a Title and a Message.' };
  }
  if (cleanPhones.length === 0) {
    return { ok: false, errorMessage: 'Please select at least one customer.' };
  }

  const { data, error } = await supabase.functions.invoke('send-push-notification', {
    body: {
      mode: 'custom_broadcast',
      phones: cleanPhones,
      title: cleanTitle,
      message: cleanMessage,
      url: params.url || '/',
    },
  });

  if (error) {
    return {
      ok: false,
      errorMessage: error.message || 'Failed to call send-push-notification Edge Function.',
    };
  }

  const res = (data ?? {}) as {
    ok?: boolean;
    error?: string;
    targetedPhones?: number;
    matchedSubscriptions?: number;
    sent?: number;
    failed?: number;
    pruned?: number;
  };

  if (res.error) {
    return { ok: false, errorMessage: res.error };
  }

  return {
    ok: Boolean(res.ok ?? true),
    targetedPhones: res.targetedPhones ?? cleanPhones.length,
    matchedSubscriptions: res.matchedSubscriptions ?? 0,
    sent: res.sent ?? 0,
    failed: res.failed ?? 0,
    pruned: res.pruned ?? 0,
  };
}
