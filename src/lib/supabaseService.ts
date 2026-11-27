import { supabase } from './supabase';
import { CategoryId, Order, OrderStage, PaymentStatus, Product, Store, Village } from '../types';

interface DbStoreRow {
  id: string;
  category: CategoryId;
  name_en: string;
  name_hi: string;
  owner_name: string;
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
  category: CategoryId;
  name_en: string;
  name_hi: string;
  unit_en: string;
  unit_hi: string;
  price: number;
  mrp: number;
  emoji: string;
  bg_tint: string;
  tag_en: string | null;
  tag_hi: string | null;
  is_urgent: boolean;
  rx_required: boolean;
  is_bestseller: boolean;
  in_stock: boolean;
  search_keywords: string[] | null;
}

function mapStoreRow(row: DbStoreRow): Store {
  return {
    id: row.id,
    category: row.category,
    name: { en: row.name_en, hi: row.name_hi },
    ownerName: row.owner_name,
    address: { en: row.address_en, hi: row.address_hi },
    phone: row.phone,
    whatsapp: row.whatsapp,
    rating: Number(row.rating),
    reviewsCount: row.reviews_count,
    etaMins: row.eta_mins,
    distanceByVillage: row.distance_by_village ?? {},
    isOpen: row.is_open,
    verified: row.verified,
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
    category: row.category,
    name: { en: row.name_en, hi: row.name_hi },
    unit: { en: row.unit_en, hi: row.unit_hi },
    price: row.price,
    mrp: row.mrp,
    emoji: row.emoji,
    bgTint: row.bg_tint,
    ...(row.tag_en && row.tag_hi ? { tag: { en: row.tag_en, hi: row.tag_hi } } : {}),
    isUrgent: row.is_urgent,
    rxRequired: row.rx_required,
    isBestseller: row.is_bestseller,
    inStock: row.in_stock ?? true,
    searchKeywords: row.search_keywords ?? [],
  };
}

export interface SupabaseCatalogResult {
  locations: Village[];
  stores: Record<string, Store>;
  products: Product[];
  defaultLocationId: string | null;
}

/**
 * Fetches active locations, partner stores, and products from Supabase.
 * Returns null if Supabase is not configured or returns an error/empty dataset.
 */
export async function fetchCatalogFromSupabase(): Promise<SupabaseCatalogResult | null> {
  if (!supabase) return null;

  const [locRes, storeRes, prodRes] = await Promise.all([
    supabase
      .from('locations')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('name_en', { ascending: true }),
    supabase.from('stores').select('*'),
    supabase.from('products').select('*').order('id', { ascending: true }),
  ]);

  if (locRes.error || storeRes.error || prodRes.error) {
    console.warn('Supabase catalog fetch failed; using local fallback data.', {
      locationsError: locRes.error?.message,
      storesError: storeRes.error?.message,
      productsError: prodRes.error?.message,
    });
    return null;
  }

  const dbLocations = (locRes.data ?? []) as DbLocationRow[];
  const dbStores = (storeRes.data ?? []) as DbStoreRow[];
  const dbProducts = (prodRes.data ?? []) as DbProductRow[];

  if (dbLocations.length === 0 || dbProducts.length === 0) {
    return null;
  }

  const storesMap: Record<string, Store> = {};
  for (const row of dbStores) {
    storesMap[row.id] = mapStoreRow(row);
  }

  const defaultRow = dbLocations.find((l) => l.is_default);

  return {
    locations: dbLocations.map(mapLocationRow),
    stores: storesMap,
    products: dbProducts.map(mapProductRow),
    defaultLocationId: defaultRow?.id ?? dbLocations[0]?.id ?? null,
  };
}

export interface UploadPhotoResult {
  publicUrl: string | null;
  storagePath: string | null;
  uploadedToStorage: boolean;
  errorMessage?: string;
}

const PHOTO_ORDERS_BUCKET = 'photo-orders';

/**
 * Uploads a captured/selected Parchi or Prescription image to the
 * Supabase Storage `photo-orders` bucket and returns its public URL.
 */
export async function uploadPhotoOrderImage(
  file: File | Blob,
  fileName: string,
  villageId: string
): Promise<UploadPhotoResult> {
  if (!supabase) {
    return { publicUrl: null, storagePath: null, uploadedToStorage: false };
  }

  const sanitizedName = fileName
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-')
    .replace(/-+/g, '-');
  const uniquePrefix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const storagePath = `${villageId}/${uniquePrefix}-${sanitizedName || 'parchi.jpg'}`;
  const contentType = file.type || 'image/jpeg';

  const { error: uploadError } = await supabase.storage
    .from(PHOTO_ORDERS_BUCKET)
    .upload(storagePath, file, {
      contentType,
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    console.warn('Supabase Storage upload failed:', uploadError.message);
    return {
      publicUrl: null,
      storagePath: null,
      uploadedToStorage: false,
      errorMessage: uploadError.message,
    };
  }

  const { data } = supabase.storage.from(PHOTO_ORDERS_BUCKET).getPublicUrl(storagePath);

  return {
    publicUrl: data.publicUrl,
    storagePath,
    uploadedToStorage: true,
  };
}

export interface SaveOrderResult {
  savedToSupabase: boolean;
  errorMessage?: string;
}

/**
 * Persists a newly placed order to Supabase `orders` and `order_items` tables.
 */
export async function saveOrderToSupabase(order: Order): Promise<SaveOrderResult> {
  if (!supabase) {
    return { savedToSupabase: false };
  }

  const resolvedPhotoUrl =
    order.photoOrder?.publicImageUrl ??
    (order.photoOrder?.imageDataUrl.startsWith('http') ? order.photoOrder.imageDataUrl : null);

  const orderRow = {
    id: order.id,
    order_type: order.type,
    location_id: order.villageId,
    village_name_en: order.villageName.en,
    village_name_hi: order.villageName.hi,
    customer_name: order.customerName,
    customer_phone: order.customerPhone,
    landmark: order.landmark,
    payment_mode: order.paymentMode,
    payment_status: order.paymentStatus,
    upi_ref: order.upiRef ?? null,
    stage: order.stage,
    stage_timestamps: order.stageTimestamps,
    subtotal: order.subtotal,
    delivery_fee: order.deliveryFee,
    total: order.total,
    eta_range: order.etaRange,
    rider: order.rider,
    photo_url: resolvedPhotoUrl,
    photo_order: order.photoOrder
      ? {
          orderKind: order.photoOrder.orderKind,
          fileName: order.photoOrder.fileName,
          note: order.photoOrder.note,
          storeId: order.photoOrder.storeId,
          storeName: order.photoOrder.storeName,
          storePhone: order.photoOrder.storePhone,
          publicImageUrl: resolvedPhotoUrl,
          storagePath: order.photoOrder.storagePath ?? null,
        }
      : null,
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
      return { savedToSupabase: false, errorMessage: itemsError.message };
    }
  }

  return { savedToSupabase: true };
}

interface DbOrderItemRow {
  product_id: string;
  product_name_en: string;
  product_name_hi: string;
  unit_en: string;
  unit_hi: string;
  unit_price: number;
  quantity: number;
  category: CategoryId;
  store_id: string;
  store_name_en: string;
  store_name_hi: string;
  store_phone: string;
}

interface DbOrderRow {
  id: string;
  created_at: string;
  order_type: 'cart' | 'photo';
  location_id: string;
  village_name_en: string;
  village_name_hi: string;
  customer_name: string;
  customer_phone: string;
  landmark: string;
  payment_mode: 'cod' | 'upi';
  payment_status?: PaymentStatus | null;
  upi_ref?: string | null;
  stage: OrderStage;
  stage_timestamps: Partial<Record<OrderStage, string>> | null;
  subtotal: number;
  delivery_fee: number;
  total: number;
  eta_range: string;
  rider: Order['rider'];
  photo_url: string | null;
  photo_order: {
    orderKind: 'kirana_parchi' | 'rx_prescription';
    fileName: string;
    note: string;
    storeId: string;
    storeName: { en: string; hi: string };
    storePhone: string;
    publicImageUrl?: string | null;
    storagePath?: string | null;
  } | null;
  order_items?: DbOrderItemRow[];
}

export function mapDbOrderRow(row: DbOrderRow): Order {
  const formattedTime = new Date(row.created_at).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const photoUrl = row.photo_url || row.photo_order?.publicImageUrl || undefined;

  return {
    id: row.id,
    createdAt: formattedTime,
    type: row.order_type,
    villageId: row.location_id,
    villageName: { en: row.village_name_en, hi: row.village_name_hi },
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    landmark: row.landmark,
    paymentMode: row.payment_mode,
    paymentStatus:
      row.payment_status ?? (row.payment_mode === 'cod' ? 'cod_pending' : 'pending'),
    upiRef: row.upi_ref ?? undefined,
    stage: row.stage,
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
    etaRange: row.eta_range,
    rider: row.rider,
    photoOrder: row.photo_order
      ? {
          orderKind: row.photo_order.orderKind,
          imageDataUrl: photoUrl ?? '',
          publicImageUrl: photoUrl,
          storagePath: row.photo_order.storagePath ?? undefined,
          fileName: row.photo_order.fileName,
          note: row.photo_order.note,
          storeId: row.photo_order.storeId,
          storeName: row.photo_order.storeName,
          storePhone: row.photo_order.storePhone,
        }
      : undefined,
  };
}

/**
 * Fetches recent orders (with line items) from Supabase for Admin / Live Sync.
 */
export async function fetchOrdersFromSupabase(): Promise<Order[] | null> {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    console.warn('Supabase orders fetch failed:', error.message);
    return null;
  }

  return ((data ?? []) as DbOrderRow[]).map(mapDbOrderRow);
}

/**
 * Updates order status and/or photo order bill amount in Supabase `orders` table.
 */
export async function updateOrderInSupabase(
  orderId: string,
  patch: {
    stage?: OrderStage;
    stage_timestamps?: Partial<Record<OrderStage, string>>;
    subtotal?: number;
    total?: number;
    payment_status?: PaymentStatus;
    upi_ref?: string | null;
  }
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };

  const { error } = await supabase.from('orders').update(patch).eq('id', orderId);
  if (error) {
    console.warn('Supabase order update failed:', error.message);
    return { ok: false, errorMessage: error.message };
  }
  return { ok: true };
}

/**
 * Inserts or updates a product in Supabase `products` table.
 */
export async function upsertProductInSupabase(
  product: Product
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };

  const row = {
    id: product.id,
    category: product.category,
    name_en: product.name.en,
    name_hi: product.name.hi,
    unit_en: product.unit.en,
    unit_hi: product.unit.hi,
    price: product.price,
    mrp: product.mrp,
    emoji: product.emoji,
    bg_tint: product.bgTint,
    tag_en: product.tag?.en ?? null,
    tag_hi: product.tag?.hi ?? null,
    is_urgent: Boolean(product.isUrgent),
    rx_required: Boolean(product.rxRequired),
    is_bestseller: Boolean(product.isBestseller),
    in_stock: product.inStock !== false,
    search_keywords: product.searchKeywords,
  };

  const { error } = await supabase.from('products').upsert(row, { onConflict: 'id' });
  if (error) {
    console.warn('Supabase product upsert failed:', error.message);
    return { ok: false, errorMessage: error.message };
  }
  return { ok: true };
}

/**
 * Toggles a product's `in_stock` status in Supabase `products` table.
 */
export async function toggleProductStockInSupabase(
  productId: string,
  inStock: boolean
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };

  const { error } = await supabase
    .from('products')
    .update({ in_stock: inStock })
    .eq('id', productId);

  if (error) {
    console.warn('Supabase stock toggle failed:', error.message);
    return { ok: false, errorMessage: error.message };
  }
  return { ok: true };
}

/**
 * Deletes a product from Supabase `products` table.
 */
export async function deleteProductInSupabase(
  productId: string
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!supabase) return { ok: false };

  const { error } = await supabase.from('products').delete().eq('id', productId);
  if (error) {
    console.warn('Supabase product delete failed:', error.message);
    return { ok: false, errorMessage: error.message };
  }
  return { ok: true };
}
