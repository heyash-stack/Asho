import { supabase } from './supabase';
import {
  CategoryId,
  CustomerProfile,
  CustomerRating,
  DeliveryPartner,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  Store,
  Village,
} from '../types';
import { DEFAULT_CAFE_STORE_ID } from '../data/cafeCatalog';

interface DbStoreRow {
  id: string;
  category: string;
  name_en: string;
  name_hi: string;
  owner_name: string;
  owner_email?: string | null;
  passcode?: string | null;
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
  passcode: string;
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
    passcode: row.passcode ?? undefined,
    address: { en: row.address_en, hi: row.address_hi },
    phone: row.phone,
    whatsapp: row.whatsapp,
    rating: Number(row.rating ?? 4.8),
    reviewsCount: row.reviews_count ?? 0,
    etaMins: row.eta_mins ?? '15–25 mins',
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
    imageUrl: row.image_url || undefined,
    bgTint: row.bg_tint || 'bg-amber-50',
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
    passcode: row.passcode,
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
      en: row.order_items?.[0]?.store_name_en || 'Asho Town Cafe',
      hi: row.order_items?.[0]?.store_name_hi || 'अशो टाउन कैफ़े',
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
    etaRange: row.eta_range || '20–30 mins',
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
 * Loads all Cafe-first MVP data from Supabase in parallel.
 */
export async function fetchCafeMvpData(): Promise<CafeMvpBootstrap | null> {
  if (!supabase) return null;

  const [locRes, storeRes, prodRes, dpRes, custRes, ratingRes, orderRes] = await Promise.all([
    supabase
      .from('locations')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase.from('stores').select('*').order('created_at', { ascending: true }),
    supabase.from('products').select('*').order('created_at', { ascending: true }),
    supabase.from('delivery_partners').select('*').order('created_at', { ascending: true }),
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

  // Prefer cafe products (those with store_id set or cafe-* ids / cafe categories)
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
 * Uploads a Cafe menu photo directly to Supabase Storage bucket `menu-images`.
 */
export async function uploadMenuImage(
  file: File,
  storeId: string
): Promise<{ publicUrl: string | null; errorMessage?: string }> {
  if (!supabase) {
    return { publicUrl: null, errorMessage: 'Supabase not configured' };
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const safeExt = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext) ? ext : 'jpg';
  const storagePath = `${storeId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

  const { error } = await supabase.storage.from('menu-images').upload(storagePath, file, {
    contentType: file.type || 'image/jpeg',
    cacheControl: '3600',
    upsert: false,
  });

  if (error) {
    return { publicUrl: null, errorMessage: error.message };
  }

  const { data } = supabase.storage.from('menu-images').getPublicUrl(storagePath);
  return { publicUrl: data.publicUrl };
}

/**
 * Checks the `customers` table in Supabase to see if a phone number is flagged as a defaulter.
 */
export async function checkCustomerDefaulterInSupabase(
  phone: string
): Promise<CustomerProfile | null> {
  const clean = phone.replace(/\D/g, '').slice(-10);
  if (!supabase || clean.length !== 10) return null;

  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('phone', clean)
    .maybeSingle();

  if (error || !data) return null;
  return mapCustomerRow(data as DbCustomerRow);
}

export async function upsertCustomerInSupabase(
  phone: string,
  name: string
): Promise<void> {
  if (!supabase) return;
  const clean = phone.replace(/\D/g, '').slice(-10);
  if (clean.length !== 10) return;

  await supabase
    .from('customers')
    .upsert({ phone: clean, name, updated_at: new Date().toISOString() }, { onConflict: 'phone' });
}

export async function saveOrderToSupabase(
  order: Order
): Promise<{ savedToSupabase: boolean; errorMessage?: string }> {
  if (!supabase) return { savedToSupabase: false };

  await upsertCustomerInSupabase(order.customerPhone, order.customerName);

  const orderRow = {
    id: order.id,
    order_type: 'cart',
    location_id: order.villageId,
    store_id: order.storeId,
    delivery_partner_id: order.deliveryPartnerId ?? null,
    village_name_en: order.villageName.en,
    village_name_hi: order.villageName.hi,
    customer_name: order.customerName,
    customer_phone: order.customerPhone,
    landmark: order.landmark,
    payment_mode: order.paymentMode,
    payment_status: order.paymentStatus,
    upi_ref: order.upiRef ?? null,
    status: order.status,
    stage: order.status,
    stage_timestamps: order.stageTimestamps,
    subtotal: order.subtotal,
    delivery_fee: order.deliveryFee,
    total: order.total,
    eta_range: order.etaRange,
    rider: order.rider ?? {},
  };

  const { error: orderError } = await supabase.from('orders').insert(orderRow);
  if (orderError) {
    console.warn('Supabase order insert failed:', orderError.message);
    return { savedToSupabase: false, errorMessage: orderError.message };
  }

  if (order.items.length > 0) {
    const itemRows = order.items.map((item) => ({
      order_id: order.id,
      product_id: item.productId,
      store_id: item.storeId,
      product_name_en: item.name.en,
      product_name_hi: item.name.hi,
      unit_en: item.unit.en,
      unit_hi: item.unit.hi,
      category: item.category,
      store_name_en: item.storeName.en,
      store_name_hi: item.storeName.hi,
      store_phone: item.storePhone,
      unit_price: item.price,
      quantity: item.quantity,
    }));
    const { error: itemsError } = await supabase.from('order_items').insert(itemRows);
    if (itemsError) {
      console.warn('Supabase order_items insert failed:', itemsError.message);
    }
  }

  return { savedToSupabase: true };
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
    delivery_boy_rating?: number;
    delivery_boy_feedback?: string | null;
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
 * Customer rates the Delivery Partner (1-5 stars + optional feedback) after order is delivered.
 * Updates `orders` and recalculates `delivery_partners.avg_rating` and `total_ratings`.
 */
export async function submitDeliveryBoyRatingInSupabase(params: {
  orderId: string;
  deliveryPartnerId?: string | null;
  rating: number;
  feedback?: string;
}): Promise<{ ok: boolean; avgRating?: number; totalRatings?: number }> {
  if (!supabase) return { ok: false };

  const { error: orderErr } = await supabase
    .from('orders')
    .update({
      delivery_boy_rating: params.rating,
      delivery_boy_feedback: params.feedback?.trim() || null,
    })
    .eq('id', params.orderId);

  if (orderErr) return { ok: false };

  if (params.deliveryPartnerId) {
    const { data: ratedOrders } = await supabase
      .from('orders')
      .select('delivery_boy_rating')
      .eq('delivery_partner_id', params.deliveryPartnerId)
      .not('delivery_boy_rating', 'is', null);

    const ratings = (ratedOrders ?? [])
      .map((r) => Number((r as { delivery_boy_rating: number }).delivery_boy_rating))
      .filter((n) => n >= 1 && n <= 5);

    const totalRatings = ratings.length;
    const avgRating =
      totalRatings > 0
        ? Number((ratings.reduce((a, b) => a + b, 0) / totalRatings).toFixed(2))
        : 5.0;

    await supabase
      .from('delivery_partners')
      .update({ avg_rating: avgRating, total_ratings: totalRatings })
      .eq('id', params.deliveryPartnerId);

    return { ok: true, avgRating, totalRatings };
  }

  return { ok: true };
}

/**
 * Delivery Boy submits mandatory Customer Rating + Reason on Delivered or Cancelled/Refused.
 * Auto-Defaulter Rule: if rating <= 2 OR recalculated avg_rating < 2.5 -> is_defaulter = true.
 */
export async function submitCustomerRatingInSupabase(params: {
  orderId: string;
  customerPhone: string;
  customerName: string;
  deliveryPartnerId: string;
  rating: number;
  reason: string;
  nextStatus: 'delivered' | 'cancelled';
  stageTimestamps: Partial<Record<OrderStatus, string>>;
}): Promise<{
  ok: boolean;
  customer?: CustomerProfile;
  ratingEntry?: CustomerRating;
}> {
  if (!supabase) return { ok: false };

  const cleanPhone = params.customerPhone.replace(/\D/g, '').slice(-10);

  // 1. Update order status
  await updateOrderInSupabase(params.orderId, {
    status: params.nextStatus,
    stage_timestamps: params.stageTimestamps,
  });

  // 2. Insert rating row
  const { data: insertedRating } = await supabase
    .from('customer_ratings')
    .insert({
      order_id: params.orderId,
      customer_phone: cleanPhone,
      delivery_partner_id: params.deliveryPartnerId,
      rating: params.rating,
      reason: params.reason.trim(),
    })
    .select('*')
    .maybeSingle();

  // 3. Recalculate customer average rating & check Auto-Defaulter rule
  const { data: allRatings } = await supabase
    .from('customer_ratings')
    .select('rating')
    .eq('customer_phone', cleanPhone);

  const values = (allRatings ?? [])
    .map((r) => Number((r as { rating: number }).rating))
    .filter((n) => n >= 1 && n <= 5);

  const totalRatings = values.length || 1;
  const avgRating =
    values.length > 0
      ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2))
      : params.rating;

  const { data: existingCust } = await supabase
    .from('customers')
    .select('*')
    .eq('phone', cleanPhone)
    .maybeSingle();

  const shouldFlagDefaulter =
    params.rating <= 2 || avgRating < 2.5 || Boolean((existingCust as DbCustomerRow | null)?.is_defaulter);

  const defaulterReason =
    params.rating <= 2 || avgRating < 2.5
      ? params.reason.trim()
      : (existingCust as DbCustomerRow | null)?.defaulter_reason ?? null;

  const customerRow = {
    phone: cleanPhone,
    name: params.customerName,
    avg_rating: avgRating,
    total_ratings: totalRatings,
    is_defaulter: shouldFlagDefaulter,
    defaulter_reason: defaulterReason,
    updated_at: new Date().toISOString(),
  };

  await supabase.from('customers').upsert(customerRow, { onConflict: 'phone' });

  return {
    ok: true,
    customer: mapCustomerRow(customerRow),
    ratingEntry: insertedRating
      ? mapCustomerRatingRow(insertedRating as DbCustomerRatingRow)
      : undefined,
  };
}

export async function setCustomerDefaulterInSupabase(
  phone: string,
  name: string,
  isDefaulter: boolean,
  reason?: string | null
): Promise<{ ok: boolean }> {
  if (!supabase) return { ok: false };
  const clean = phone.replace(/\D/g, '').slice(-10);
  const { error } = await supabase.from('customers').upsert(
    {
      phone: clean,
      name,
      is_defaulter: isDefaulter,
      defaulter_reason: isDefaulter ? reason?.trim() || 'Flagged by Admin' : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'phone' }
  );
  return { ok: !error };
}

export async function upsertStoreInSupabase(
  store: Store
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };
  const { error } = await supabase.from('stores').upsert(
    {
      id: store.id,
      category: store.category || 'cafe',
      name_en: store.name.en,
      name_hi: store.name.hi,
      owner_name: store.ownerName,
      owner_email: store.ownerEmail ?? null,
      passcode: store.passcode ?? null,
      address_en: store.address.en,
      address_hi: store.address.hi,
      phone: store.phone,
      whatsapp: store.whatsapp,
      rating: store.rating,
      reviews_count: store.reviewsCount,
      eta_mins: store.etaMins,
      distance_by_village: store.distanceByVillage,
      is_open: store.isOpen,
      verified: store.verified,
      badge_en: store.badge?.en ?? null,
      badge_hi: store.badge?.hi ?? null,
    },
    { onConflict: 'id' }
  );
  return { ok: !error, errorMessage: error?.message };
}

export async function toggleStoreOpenInSupabase(
  storeId: string,
  isOpen: boolean
): Promise<{ ok: boolean }> {
  if (!supabase) return { ok: false };
  const { error } = await supabase.from('stores').update({ is_open: isOpen }).eq('id', storeId);
  return { ok: !error };
}

export async function upsertProductInSupabase(
  product: Product
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };
  const { error } = await supabase.from('products').upsert(
    {
      id: product.id,
      store_id: product.storeId || DEFAULT_CAFE_STORE_ID,
      category: product.category,
      name_en: product.name.en,
      name_hi: product.name.hi,
      unit_en: product.unit.en,
      unit_hi: product.unit.hi,
      price: product.price,
      mrp: product.mrp,
      emoji: product.emoji,
      image_url: product.imageUrl ?? null,
      bg_tint: product.bgTint,
      tag_en: product.tag?.en ?? null,
      tag_hi: product.tag?.hi ?? null,
      is_bestseller: Boolean(product.isBestseller),
      in_stock: product.inStock !== false,
      search_keywords: product.searchKeywords,
    },
    { onConflict: 'id' }
  );
  return { ok: !error, errorMessage: error?.message };
}

export async function toggleProductStockInSupabase(
  productId: string,
  inStock: boolean
): Promise<{ ok: boolean }> {
  if (!supabase) return { ok: false };
  const { error } = await supabase
    .from('products')
    .update({ in_stock: inStock })
    .eq('id', productId);
  return { ok: !error };
}

export async function deleteProductInSupabase(productId: string): Promise<{ ok: boolean }> {
  if (!supabase) return { ok: false };
  const { error } = await supabase.from('products').delete().eq('id', productId);
  return { ok: !error };
}

export async function upsertDeliveryPartnerInSupabase(
  partner: Omit<DeliveryPartner, 'id'> & { id?: string }
): Promise<{ ok: boolean; data?: DeliveryPartner; errorMessage?: string }> {
  if (!supabase) return { ok: false };

  const payload = {
    ...(partner.id && !partner.id.startsWith('local-') ? { id: partner.id } : {}),
    name: partner.name,
    phone: partner.phone,
    passcode: partner.passcode,
    avg_rating: partner.avgRating,
    total_ratings: partner.totalRatings,
    is_active: partner.isActive,
  };

  const { data, error } = await supabase
    .from('delivery_partners')
    .upsert(payload, { onConflict: 'phone' })
    .select('*')
    .maybeSingle();

  if (error) return { ok: false, errorMessage: error.message };
  return {
    ok: true,
    data: data ? mapDeliveryPartnerRow(data as DbDeliveryPartnerRow) : undefined,
  };
}

export async function deleteDeliveryPartnerInSupabase(
  partnerId: string
): Promise<{ ok: boolean }> {
  if (!supabase) return { ok: false };
  const { error } = await supabase.from('delivery_partners').delete().eq('id', partnerId);
  return { ok: !error };
}
