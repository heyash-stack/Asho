import { supabase } from './supabase';
import {
  CategoryId,
  CustomerProfile,
  CustomerRating,
  DeliveryPartner,
  Order,
  OrderStatus,
  PaymentMode,
  PaymentStatus,
  Product,
  Store,
  UserProfile,
  UserRole,
  Village,
} from '../types';
import { DEFAULT_CAFE_STORE_ID } from '../data/cafeCatalog';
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
  is_open: boolean;
  verified: boolean;
  badge_en: string | null;
  badge_hi: string | null;
}

interface DbLocationRow {
  id: string;
  name_en: string;
  name_hi: string;
  area_tag_en: string;
  area_tag_hi: string;
  pincode: string;
  eta_range: string;
  delivery_fee: number;
  free_delivery_above: number;
  hub_name_en: string;
  hub_name_hi: string;
  mapped_stores: Record<CategoryId, string>;
  default_rider: {
    name: string;
    phone: string;
    vehicle: { en: string; hi: string };
  };
  is_default: boolean;
  sort_order: number;
}

interface DbProductRow {
  id: string;
  store_id?: string | null;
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
  in_stock: boolean;
  search_keywords: string[] | null;
}

interface DbDeliveryPartnerRow {
  id: string;
  name: string;
  phone: string;
  avg_rating: number | string;
  total_ratings: number;
  is_active: boolean;
  created_at?: string;
}

interface DbCustomerRow {
  phone: string;
  name: string | null;
  avg_rating: number | string;
  total_ratings: number;
  is_defaulter: boolean;
  defaulter_reason: string | null;
  updated_at?: string;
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
  created_at: string;
  location_id: string;
  store_id?: string | null;
  delivery_partner_id?: string | null;
  village_name_en: string;
  village_name_hi: string;
  customer_name: string;
  customer_phone: string;
  landmark: string;
  payment_mode: 'cod' | 'upi';
  payment_status?: PaymentStatus | null;
  upi_ref?: string | null;
  status?: string | null;
  stage?: string | null;
  stage_timestamps?: Partial<Record<OrderStatus, string>> | null;
  subtotal: number;
  delivery_fee: number;
  total: number;
  eta_range: string;
  rider?: { id?: string; name?: string; phone?: string } | null;
  delivery_boy_rating?: number | null;
  delivery_boy_feedback?: string | null;
  order_items?: DbOrderItemRow[];
}

export function normalizeOrderStatus(raw?: string | null): OrderStatus {
  if (raw === 'accepted') return 'accepted';
  if (raw === 'preparing' || raw === 'packed') return 'preparing';
  if (raw === 'out_for_delivery') return 'out_for_delivery';
  if (raw === 'delivered') return 'delivered';
  if (raw === 'cancelled') return 'cancelled';
  return 'pending';
}

function mapStoreRow(row: DbStoreRow): Store {
  return {
    id: row.id,
    category: row.category,
    name: { en: row.name_en, hi: row.name_hi },
    ownerName: row.owner_name,
    ownerEmail: row.owner_email ?? undefined,
    address: { en: row.address_en, hi: row.address_hi },
    phone: row.phone,
    whatsapp: row.whatsapp,
    rating: Number(row.rating ?? 4.8),
    reviewsCount: row.reviews_count ?? 0,
    etaMins: row.eta_mins ?? '20 mins',
    distanceByVillage: row.distance_by_village ?? {},
    isOpen: row.is_open !== false,
    verified: row.verified !== false,
    ...(row.badge_en && row.badge_hi
      ? { badge: { en: row.badge_en, hi: row.badge_hi } }
      : {}),
  };
}

function mapLocationRow(row: DbLocationRow): Village {
  return {
    id: row.id,
    name: { en: row.name_en, hi: row.name_hi },
    areaTag: { en: row.area_tag_en, hi: row.area_tag_hi },
    pincode: row.pincode,
    etaRange: row.eta_range,
    deliveryFee: row.delivery_fee,
    freeDeliveryAbove: row.free_delivery_above,
    hubName: { en: row.hub_name_en, hi: row.hub_name_hi },
    mappedStores: row.mapped_stores,
    defaultRider: row.default_rider,
  };
}

function mapProductRow(row: DbProductRow): Product {
  return {
    id: row.id,
    storeId: row.store_id || DEFAULT_CAFE_STORE_ID,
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
    inStock: row.in_stock !== false,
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
    updatedAt: row.updated_at,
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
    createdAt: formattedTime,
    createdAtIso: row.created_at,
    storeId,
    storeName: matchedStore?.name ?? {
      en: row.order_items?.[0]?.store_name_en || 'ChahaChillum Cafe',
      hi: row.order_items?.[0]?.store_name_hi || 'चाहाचिलम कैफ़े',
    },
    storePhone: matchedStore?.phone || row.order_items?.[0]?.store_phone || '9000000301',
    deliveryPartnerId: row.delivery_partner_id ?? null,
    villageId: row.location_id,
    villageName: { en: row.village_name_en, hi: row.village_name_hi },
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    landmark: row.landmark,
    paymentMode: row.payment_mode,
    paymentStatus:
      row.payment_status ?? (row.payment_mode === 'cod' ? 'cod_pending' : 'pending'),
    upiRef: row.upi_ref ?? undefined,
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
    total: row.total,
    etaRange: row.eta_range || '20–25 mins',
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
 * Fetches the authenticated user's authoritative database role from `public.user_profiles`.
 * Never trusts client-side state or JWT metadata alone.
 */
export async function fetchMyUserProfile(userId: string): Promise<UserProfile | null> {
  if (!supabase || !userId) return null;

  const { data, error } = await supabase
    .from('user_profiles')
    .select('id, email, phone, role, store_id, delivery_partner_id')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) {
    return {
      id: userId,
      role: 'customer',
    };
  }

  return {
    id: data.id as string,
    email: (data.email as string | null) ?? null,
    phone: (data.phone as string | null) ?? null,
    role: ((data.role as UserRole) || 'customer'),
    storeId: (data.store_id as string | null) ?? null,
    deliveryPartnerId: (data.delivery_partner_id as string | null) ?? null,
  };
}

export interface CafeMvpBootstrap {
  locations: Village[] | null;
  defaultLocationId: string | null;
  stores: Store[] | null;
  products: Product[] | null;
  deliveryPartners: DeliveryPartner[] | null;
  customers: CustomerProfile[] | null;
  customerRatings: CustomerRating[] | null;
  orders: Order[] | null;
}

/**
 * Loads role-scoped Cafe MVP data from Supabase (enforced by strict RLS).
 * Explicitly omits any secret/passcode columns from SELECT projections.
 */
export async function fetchCafeMvpData(): Promise<CafeMvpBootstrap | null> {
  if (!supabase) return null;

  const [locRes, storeRes, prodRes, dpRes, custRes, ratingRes, orderRes] = await Promise.all([
    supabase
      .from('locations')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('stores')
      .select(
        'id, category, name_en, name_hi, owner_name, owner_email, address_en, address_hi, phone, whatsapp, rating, reviews_count, eta_mins, distance_by_village, is_open, verified, badge_en, badge_hi'
      )
      .order('created_at', { ascending: true }),
    supabase.from('products').select('*').order('created_at', { ascending: true }),
    supabase
      .from('delivery_partners')
      .select('id, name, phone, avg_rating, total_ratings, is_active, created_at')
      .order('created_at', { ascending: true }),
    supabase.from('customers').select('*').order('updated_at', { ascending: false }),
    supabase
      .from('customer_ratings')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('orders')
      .select('*, order_items(*)')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  const mappedStores =
    !storeRes.error && storeRes.data && storeRes.data.length > 0
      ? (storeRes.data as DbStoreRow[]).map(mapStoreRow)
      : null;

  const storeLookup: Record<string, Store> = {};
  (mappedStores ?? []).forEach((s) => {
    storeLookup[s.id] = s;
  });

  const dbLocations =
    !locRes.error && locRes.data && locRes.data.length > 0
      ? (locRes.data as DbLocationRow[])
      : null;

  const dbProductsRaw =
    !prodRes.error && prodRes.data && prodRes.data.length > 0
      ? (prodRes.data as DbProductRow[])
      : null;

  const cafeProducts = dbProductsRaw
    ? dbProductsRaw
        .filter(
          (p) =>
            Boolean(p.store_id) ||
            p.id.startsWith('cafe-') ||
            !['kirana', 'medicines', 'fashion'].includes(p.category)
        )
        .map(mapProductRow)
    : null;

  return {
    locations: dbLocations ? dbLocations.map(mapLocationRow) : null,
    defaultLocationId: dbLocations?.find((l) => l.is_default)?.id ?? dbLocations?.[0]?.id ?? null,
    stores: mappedStores,
    products: cafeProducts && cafeProducts.length > 0 ? cafeProducts : null,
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
    orders:
      !orderRes.error && orderRes.data
        ? (orderRes.data as DbOrderRow[]).map((r) => mapDbOrderRow(r, storeLookup))
        : null,
  };
}

export async function fetchOrdersFromSupabase(
  storeLookup?: Record<string, Store>
): Promise<Order[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) return null;
  return ((data ?? []) as DbOrderRow[]).map((r) => mapDbOrderRow(r, storeLookup));
}

export async function fetchOrderByIdFromSupabase(
  orderId: string,
  storeLookup?: Record<string, Store>
): Promise<Order | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', orderId)
    .maybeSingle();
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
 * Checks COD eligibility safely via `check_cod_eligibility` RPC (never exposes other customers).
 */
export async function checkCustomerDefaulterInSupabase(
  phone: string
): Promise<CustomerProfile | null> {
  const clean = sanitizePhone(phone);
  if (!supabase || clean.length !== 10) return null;

  const { data, error } = await supabase.rpc('check_cod_eligibility', { p_phone: clean });
  if (!error && data) {
    const res = data as { is_defaulter?: boolean; reason?: string | null };
    return {
      phone: clean,
      name: 'Customer',
      avgRating: res.is_defaulter ? 1.5 : 5.0,
      totalRatings: 0,
      isDefaulter: Boolean(res.is_defaulter),
      defaulterReason: res.reason ?? null,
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
    total: number;
    paymentStatus: PaymentStatus;
    status: OrderStatus;
  };
  errorMessage?: string;
}

/**
 * Calls server-side PostgreSQL RPC `create_verified_order` so prices, delivery fees,
 * defaulter COD blocks, and totals are ALWAYS computed strictly from database records.
 * Frontend prices/totals are NEVER sent or trusted.
 */
export async function createVerifiedOrderInSupabase(params: {
  locationId: string;
  storeId: string;
  customerName: string;
  customerPhone: string;
  landmark: string;
  paymentMode: PaymentMode;
  upiRef?: string;
  items: { productId: string; quantity: number }[];
}): Promise<VerifiedOrderRpcResult> {
  if (!supabase) return { savedToSupabase: false };

  const { data, error } = await supabase.rpc('create_verified_order', {
    p_location_id: params.locationId,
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
  });

  if (error) {
    console.warn('create_verified_order RPC failed:', error.message);
    return { savedToSupabase: false, errorMessage: error.message };
  }

  const parsed = data as {
    id: string;
    subtotal: number;
    delivery_fee: number;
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
      total: parsed.total,
      paymentStatus: parsed.payment_status,
      status: normalizeOrderStatus(parsed.status),
    },
  };
}

export async function updateOrderInSupabase(
  orderId: string,
  patch: {
    status?: OrderStatus;
    stage?: OrderStatus;
    stage_timestamps?: Partial<Record<OrderStatus, string>>;
    store_id?: string;
    delivery_partner_id?: string | null;
    rider?: { id?: string; name: string; phone: string } | Record<string, never>;
    payment_status?: PaymentStatus;
    upi_ref?: string | null;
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
}): Promise<{ ok: boolean; avgRating?: number; isDefaulter?: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };

  const { data, error } = await supabase.rpc('submit_customer_rating_and_status', {
    p_order_id: params.orderId,
    p_rating: sanitizeRating(params.rating),
    p_reason: sanitizeText(params.reason, 200),
    p_next_status: params.nextStatus,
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
  if (!supabase) return { ok: false };
  const { error } = await supabase.from('stores').upsert(
    {
      id: store.id,
      category: store.category || 'cafe',
      name_en: sanitizeText(store.name.en, 80),
      name_hi: sanitizeText(store.name.hi, 80),
      owner_name: sanitizeText(store.ownerName, 80),
      owner_email: store.ownerEmail ? sanitizeText(store.ownerEmail, 120) : null,
      address_en: sanitizeText(store.address.en, 160),
      address_hi: sanitizeText(store.address.hi, 160),
      phone: sanitizePhone(store.phone),
      whatsapp: store.whatsapp.replace(/\D/g, '').slice(0, 15),
      rating: store.rating,
      reviews_count: store.reviewsCount,
      eta_mins: sanitizeText(store.etaMins, 30),
      distance_by_village: store.distanceByVillage,
      is_open: store.isOpen,
      verified: store.verified,
    },
    { onConflict: 'id' }
  );
  return { ok: !error, errorMessage: error?.message };
}

export async function toggleStoreOpenInSupabase(
  storeId: string,
  isOpen: boolean
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };
  const { error } = await supabase.from('stores').update({ is_open: isOpen }).eq('id', storeId);
  return { ok: !error, errorMessage: error?.message };
}

export async function upsertProductInSupabase(
  product: Product
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };
  const { error } = await supabase.from('products').upsert(
    {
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
      in_stock: product.inStock !== false,
      search_keywords: product.searchKeywords.map((k) => sanitizeText(k, 40)).filter(Boolean),
    },
    { onConflict: 'id' }
  );
  return { ok: !error, errorMessage: error?.message };
}

export async function toggleProductStockInSupabase(
  productId: string,
  inStock: boolean
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };
  const { error } = await supabase
    .from('products')
    .update({ in_stock: inStock })
    .eq('id', productId);
  return { ok: !error, errorMessage: error?.message };
}

export async function deleteProductInSupabase(
  productId: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };
  const { error } = await supabase.from('products').delete().eq('id', productId);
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
    .select('id, name, phone, avg_rating, total_ratings, is_active, created_at')
    .maybeSingle();

  if (error) return { ok: false, errorMessage: error.message };
  return {
    ok: true,
    data: data ? mapDeliveryPartnerRow(data as DbDeliveryPartnerRow) : undefined,
  };
}

export async function deleteDeliveryPartnerInSupabase(
  partnerId: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };
  const { error } = await supabase.from('delivery_partners').delete().eq('id', partnerId);
  return { ok: !error, errorMessage: error?.message };
}
