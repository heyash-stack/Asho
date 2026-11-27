import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { User } from '@supabase/supabase-js';
import {
  AppTab,
  CartItem,
  CategoryId,
  DeliveryPartnerApplication,
  Language,
  Order,
  OrderStage,
  PaymentMode,
  PaymentStatus,
  Product,
  SecurityState,
  ShopRegistration,
  Store,
  TwoStepChallenge,
  TwoStepPurpose,
  Village,
} from '../types';
import {
  DEFAULT_LOCATION_ID as FALLBACK_DEFAULT_LOCATION_ID,
  LOCATIONS as FALLBACK_LOCATIONS,
  STORES as FALLBACK_STORES,
} from '../data/locations';
import { PRODUCTS as FALLBACK_PRODUCTS } from '../data/catalog';
import { supabase } from '../lib/supabase';
import {
  deleteProductInSupabase,
  fetchCatalogFromSupabase,
  fetchOrdersFromSupabase,
  saveOrderToSupabase,
  toggleProductStockInSupabase,
  updateOrderInSupabase,
  upsertProductInSupabase,
} from '../lib/supabaseService';

interface CheckoutPayload {
  customerName: string;
  customerPhone: string;
  villageId: string;
  landmark: string;
  paymentMode: PaymentMode;
  paymentStatus?: PaymentStatus;
  upiRef?: string;
}

interface PhotoOrderPayload extends CheckoutPayload {
  orderKind: 'kirana_parchi' | 'rx_prescription';
  imageDataUrl: string;
  publicImageUrl?: string;
  storagePath?: string;
  fileName: string;
  note: string;
}

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;

  // Dynamic Catalog & Locations (Supabase-backed with local fallback)
  locations: Village[];
  stores: Record<string, Store>;
  products: Product[];
  defaultLocationId: string;
  isLoadingCatalog: boolean;
  catalogSource: 'supabase' | 'local';
  getLocationById: (villageId: string) => Village;
  getMappedStoreFor: (villageId: string, category: CategoryId) => Store;
  getMappedStoresList: (villageId: string) => Store[];
  getDistanceForStore: (store: Store, villageId: string) => string;

  selectedVillageId: string;
  hasChosenVillage: boolean;
  currentVillage: Village;
  selectVillage: (villageId: string) => void;
  isVillageModalOpen: boolean;
  setVillageModalOpen: (open: boolean) => void;

  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  selectedCategory: CategoryId | 'all';
  setSelectedCategory: (cat: CategoryId | 'all') => void;
  openCategory: (cat: CategoryId | 'all') => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;

  cart: CartItem[];
  addToCart: (productId: string) => void;
  decrementCart: (productId: string) => void;
  getItemQty: (productId: string) => number;
  clearCart: () => void;
  cartCount: number;
  cartSubtotal: number;
  deliveryFee: number;
  grandTotal: number;
  amountForFreeDelivery: number;

  orders: Order[];
  isSubmittingOrder: boolean;
  activeTrackerOrderId: string | null;
  setActiveTrackerOrderId: (id: string | null) => void;
  placeCartOrder: (payload: CheckoutPayload) => Promise<Order>;
  placePhotoOrder: (payload: PhotoOrderPayload) => Promise<Order>;
  advanceOrderStage: (orderId: string) => void;
  updateOrderStage: (orderId: string, stage: OrderStage) => Promise<void>;
  updateOrderPaymentStatus: (
    orderId: string,
    paymentStatus: PaymentStatus,
    upiRef?: string
  ) => Promise<void>;
  setPhotoOrderBill: (orderId: string, billAmount: number) => Promise<void>;
  refreshOrdersFromSupabase: () => Promise<void>;

  // Admin Product Management (Supabase-backed)
  saveProduct: (product: Product) => Promise<{ ok: boolean; errorMessage?: string }>;
  deleteProduct: (productId: string) => Promise<{ ok: boolean; errorMessage?: string }>;
  toggleProductStock: (productId: string) => Promise<{ ok: boolean; errorMessage?: string }>;

  shopRegistrations: ShopRegistration[];
  deliveryApplications: DeliveryPartnerApplication[];
  registerShop: (data: Omit<ShopRegistration, 'id' | 'submittedAt'>) => ShopRegistration;
  applyDeliveryPartner: (
    data: Omit<DeliveryPartnerApplication, 'id' | 'submittedAt'>
  ) => DeliveryPartnerApplication;

  toast: string | null;
  showToast: (msg: string) => void;

  savedCustomer: { name: string; phone: string; landmark: string };

  // 2-Step Verification & Supabase Auth User State
  authUser: User | null;
  isAuthLoading: boolean;
  signOutAuth: () => Promise<void>;
  security: SecurityState;
  activeChallenge: TwoStepChallenge | null;
  isPhoneVerified: (phone: string) => boolean;
  needsOtpForOrder: (phone: string) => boolean;
  requestTwoStepVerification: (challenge: TwoStepChallenge) => void;
  closeTwoStepChallenge: () => void;
  completeTwoStepVerification: (verifiedIdentifier: string) => void;
  toggleTwoStepEnabled: () => void;
  toggleRequireOtpEveryOrder: () => void;
  updateSecurityPin: (pin: string | null) => void;
  clearVerifiedSession: () => Promise<void>;
  openAccountVerification: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_KEYS = {
  lang: 'asho_lang_v1',
  village: 'asho_village_v1',
  cart: 'asho_cart_v1',
  orders: 'asho_orders_v1',
  shops: 'asho_shops_v1',
  riders: 'asho_riders_v1',
  customer: 'asho_customer_v1',
  security: 'asho_security_v1',
};

const DEFAULT_SECURITY: SecurityState = {
  twoStepEnabled: true,
  requireOtpEveryOrder: false,
  verifiedPhone: null,
  verifiedAt: null,
  securityPin: null,
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function nowTimeString(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function generateId(prefix: string): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
}

const TAB_TO_PATH: Record<AppTab, string> = {
  home: '/',
  categories: '/categories',
  photo: '/photo-order',
  cart: '/cart',
  account: '/account',
};

function pathToTab(pathname: string): AppTab {
  if (pathname.startsWith('/categories')) return 'categories';
  if (pathname.startsWith('/photo-order')) return 'photo';
  if (pathname.startsWith('/cart')) return 'cart';
  if (pathname.startsWith('/account') || pathname.startsWith('/admin')) return 'account';
  return 'home';
}

const VALID_CATEGORIES: CategoryId[] = ['kirana', 'medicines', 'food', 'fashion'];

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const routerLocation = useLocation();
  const navigate = useNavigate();

  // Dynamic Supabase-fetched data (initialized with local fallback for instant first paint)
  const [locations, setLocations] = useState<Village[]>(FALLBACK_LOCATIONS);
  const [stores, setStores] = useState<Record<string, Store>>(FALLBACK_STORES);
  const [products, setProducts] = useState<Product[]>(FALLBACK_PRODUCTS);
  const [defaultLocationId, setDefaultLocationId] = useState<string>(FALLBACK_DEFAULT_LOCATION_ID);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(true);
  const [catalogSource, setCatalogSource] = useState<'supabase' | 'local'>('local');

  const [lang, setLangState] = useState<Language>(() => safeRead<Language>(STORAGE_KEYS.lang, 'en'));
  const [storedVillage, setStoredVillage] = useState<string | null>(() => {
    const saved = safeRead<string | null>(STORAGE_KEYS.village, null);
    return saved && FALLBACK_LOCATIONS.some((v) => v.id === saved) ? saved : null;
  });
  const [isVillageModalOpen, setVillageModalOpen] = useState<boolean>(() => !storedVillage);

  const activeTab: AppTab = useMemo(
    () => pathToTab(routerLocation.pathname),
    [routerLocation.pathname]
  );

  const setActiveTab = useCallback(
    (tab: AppTab) => {
      navigate(TAB_TO_PATH[tab]);
    },
    [navigate]
  );

  const [selectedCategory, setSelectedCategoryState] = useState<CategoryId | 'all'>(() => {
    const params = new URLSearchParams(routerLocation.search);
    const catParam = params.get('cat') as CategoryId | null;
    return catParam && VALID_CATEGORIES.includes(catParam) ? catParam : 'all';
  });

  // Sync selectedCategory when user navigates via URL or browser back/forward on /categories
  useEffect(() => {
    if (!routerLocation.pathname.startsWith('/categories')) return;
    const params = new URLSearchParams(routerLocation.search);
    const catParam = params.get('cat') as CategoryId | null;
    if (catParam && VALID_CATEGORIES.includes(catParam)) {
      setSelectedCategoryState(catParam);
    } else {
      setSelectedCategoryState('all');
    }
  }, [routerLocation.pathname, routerLocation.search]);

  const setSelectedCategory = useCallback(
    (cat: CategoryId | 'all') => {
      setSelectedCategoryState(cat);
      if (routerLocation.pathname.startsWith('/categories')) {
        navigate(cat === 'all' ? '/categories' : `/categories?cat=${cat}`, { replace: true });
      }
    },
    [navigate, routerLocation.pathname]
  );

  const [searchQuery, setSearchQuery] = useState<string>('');

  const [cart, setCart] = useState<CartItem[]>(() => safeRead<CartItem[]>(STORAGE_KEYS.cart, []));
  const [orders, setOrders] = useState<Order[]>(() => safeRead<Order[]>(STORAGE_KEYS.orders, []));
  const [isSubmittingOrder, setIsSubmittingOrder] = useState<boolean>(false);
  const [activeTrackerOrderId, setActiveTrackerOrderId] = useState<string | null>(null);

  const [shopRegistrations, setShopRegistrations] = useState<ShopRegistration[]>(() =>
    safeRead<ShopRegistration[]>(STORAGE_KEYS.shops, [])
  );
  const [deliveryApplications, setDeliveryApplications] = useState<DeliveryPartnerApplication[]>(
    () => safeRead<DeliveryPartnerApplication[]>(STORAGE_KEYS.riders, [])
  );
  const [savedCustomer, setSavedCustomer] = useState<{
    name: string;
    phone: string;
    landmark: string;
  }>(() => safeRead(STORAGE_KEYS.customer, { name: '', phone: '', landmark: '' }));

  const [security, setSecurity] = useState<SecurityState>(() => ({
    ...DEFAULT_SECURITY,
    ...safeRead<Partial<SecurityState>>(STORAGE_KEYS.security, {}),
  }));
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(Boolean(supabase));
  const [activeChallenge, setActiveChallenge] = useState<TwoStepChallenge | null>(null);

  const [toast, setToast] = useState<string | null>(null);

  // Sync Supabase Auth logged-in user session
  useEffect(() => {
    if (!supabase) {
      setIsAuthLoading(false);
      return;
    }

    const syncUser = (user: User | null) => {
      setAuthUser(user);
      if (user) {
        const rawPhone =
          user.phone ||
          (typeof user.user_metadata?.phone === 'string' ? user.user_metadata.phone : '');
        const clean10 = rawPhone.replace(/\D/g, '').slice(-10);
        if (clean10.length === 10) {
          setSecurity((prev) => ({
            ...prev,
            verifiedPhone: clean10,
            verifiedAt: prev.verifiedAt ?? nowTimeString(),
          }));
          setSavedCustomer((prev) => ({
            ...prev,
            phone: prev.phone || clean10,
          }));
        }
      }
    };

    void supabase.auth.getSession().then(({ data }) => {
      syncUser(data.session?.user ?? null);
      setIsAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      syncUser(session?.user ?? null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // Fetch products, locations, and mapped stores from Supabase on mount
  useEffect(() => {
    let cancelled = false;

    const loadSupabaseCatalog = async () => {
      setIsLoadingCatalog(true);
      try {
        const result = await fetchCatalogFromSupabase();
        if (cancelled) return;
        if (result) {
          setLocations(result.locations);
          if (Object.keys(result.stores).length > 0) {
            setStores(result.stores);
          }
          setProducts(result.products);
          if (result.defaultLocationId) {
            setDefaultLocationId(result.defaultLocationId);
          }
          setCatalogSource('supabase');

          // Ensure stored village exists in fetched Supabase locations
          setStoredVillage((prev) =>
            prev && result.locations.some((loc) => loc.id === prev) ? prev : prev ? null : null
          );
        }
      } finally {
        if (!cancelled) setIsLoadingCatalog(false);
      }
    };

    void loadSupabaseCatalog();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshOrdersFromSupabase = useCallback(async () => {
    const remoteOrders = await fetchOrdersFromSupabase();
    if (!remoteOrders) return;
    setOrders((prev) => {
      const merged = new Map<string, Order>();
      for (const ro of remoteOrders) {
        const localMatch = prev.find((lo) => lo.id === ro.id);
        merged.set(ro.id, {
          ...ro,
          photoOrder: ro.photoOrder
            ? {
                ...ro.photoOrder,
                imageDataUrl:
                  ro.photoOrder.publicImageUrl ||
                  ro.photoOrder.imageDataUrl ||
                  localMatch?.photoOrder?.imageDataUrl ||
                  '',
              }
            : localMatch?.photoOrder,
        });
      }
      // Keep any local-only orders not yet synced to Supabase
      for (const lo of prev) {
        if (!merged.has(lo.id)) {
          merged.set(lo.id, lo);
        }
      }
      return Array.from(merged.values());
    });
  }, []);

  // Subscribe to Supabase Realtime updates on `orders` so OrderTrackerModal updates live
  useEffect(() => {
    if (!supabase) return;

    void refreshOrdersFromSupabase();

    const channel = supabase
      .channel('asho-orders-live')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders' },
        (payload) => {
          const updated = payload.new as {
            id?: string;
            stage?: OrderStage;
            stage_timestamps?: Partial<Record<OrderStage, string>>;
            subtotal?: number;
            total?: number;
            payment_status?: PaymentStatus;
            upi_ref?: string | null;
          };
          if (!updated?.id) return;
          setOrders((prev) =>
            prev.map((o) =>
              o.id === updated.id
                ? {
                    ...o,
                    stage: updated.stage ?? o.stage,
                    stageTimestamps: updated.stage_timestamps ?? o.stageTimestamps,
                    subtotal: typeof updated.subtotal === 'number' ? updated.subtotal : o.subtotal,
                    total: typeof updated.total === 'number' ? updated.total : o.total,
                    paymentStatus: updated.payment_status ?? o.paymentStatus,
                    upiRef: updated.upi_ref ?? o.upiRef,
                  }
                : o
            )
          );
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [refreshOrdersFromSupabase]);

  const getLocationById = useCallback(
    (villageId: string): Village => {
      return (
        locations.find((v) => v.id === villageId) ??
        locations.find((v) => v.id === defaultLocationId) ??
        locations[0] ??
        FALLBACK_LOCATIONS[0]
      );
    },
    [locations, defaultLocationId]
  );

  const getMappedStoreFor = useCallback(
    (villageId: string, category: CategoryId): Store => {
      const village = getLocationById(villageId);
      const storeId = village.mappedStores[category];
      return stores[storeId] ?? FALLBACK_STORES[storeId] ?? Object.values(stores)[0];
    },
    [getLocationById, stores]
  );

  const getMappedStoresList = useCallback(
    (villageId: string): Store[] => {
      const order: CategoryId[] = ['kirana', 'medicines', 'food', 'fashion'];
      return order.map((cat) => getMappedStoreFor(villageId, cat)).filter(Boolean);
    },
    [getMappedStoreFor]
  );

  const getDistanceForStore = useCallback((store: Store, villageId: string): string => {
    return store.distanceByVillage[villageId] ?? '1.8 km';
  }, []);

  const selectedVillageId = storedVillage ?? defaultLocationId;
  const hasChosenVillage = storedVillage !== null;
  const currentVillage = useMemo(
    () => getLocationById(selectedVillageId),
    [getLocationById, selectedVillageId]
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.lang, JSON.stringify(lang));
  }, [lang]);

  useEffect(() => {
    if (storedVillage) {
      localStorage.setItem(STORAGE_KEYS.village, JSON.stringify(storedVillage));
    }
  }, [storedVillage]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(orders));
  }, [orders]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.shops, JSON.stringify(shopRegistrations));
  }, [shopRegistrations]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.riders, JSON.stringify(deliveryApplications));
  }, [deliveryApplications]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.customer, JSON.stringify(savedCustomer));
  }, [savedCustomer]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.security, JSON.stringify(security));
  }, [security]);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const setLang = (next: Language) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'en' ? 'hi' : 'en'));

  const selectVillage = (villageId: string) => {
    setStoredVillage(villageId);
    setVillageModalOpen(false);
    const v = getLocationById(villageId);
    showToast(
      lang === 'hi'
        ? `${v.name.hi} की नज़दीकी दुकानें जुड़ गईं (${v.etaRange})`
        : `Mapped nearest stores for ${v.name.en} (${v.etaRange})`
    );
  };

  const openCategory = useCallback(
    (cat: CategoryId | 'all') => {
      setSelectedCategoryState(cat);
      navigate(cat === 'all' ? '/categories' : `/categories?cat=${cat}`);
    },
    [navigate]
  );

  const addToCart = (productId: string) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.productId === productId);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { productId, quantity: 1 }];
    });
  };

  const decrementCart = (productId: string) => {
    setCart((prev) =>
      prev
        .map((c) => (c.productId === productId ? { ...c, quantity: c.quantity - 1 } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const getItemQty = (productId: string) =>
    cart.find((c) => c.productId === productId)?.quantity ?? 0;

  const clearCart = () => setCart([]);

  const { cartCount, cartSubtotal } = useMemo(() => {
    let count = 0;
    let subtotal = 0;
    for (const item of cart) {
      const product = products.find((p) => p.id === item.productId);
      if (product) {
        count += item.quantity;
        subtotal += product.price * item.quantity;
      }
    }
    return { cartCount: count, cartSubtotal: subtotal };
  }, [cart, products]);

  const deliveryFee =
    cartSubtotal === 0
      ? 0
      : cartSubtotal >= currentVillage.freeDeliveryAbove
      ? 0
      : currentVillage.deliveryFee;

  const grandTotal = cartSubtotal + deliveryFee;
  const amountForFreeDelivery = Math.max(0, currentVillage.freeDeliveryAbove - cartSubtotal);

  const placeCartOrder = async (payload: CheckoutPayload): Promise<Order> => {
    setIsSubmittingOrder(true);
    try {
      const village = getLocationById(payload.villageId);
      if (payload.villageId !== selectedVillageId) {
        setStoredVillage(payload.villageId);
      }
      setSavedCustomer({
        name: payload.customerName,
        phone: payload.customerPhone,
        landmark: payload.landmark,
      });

      const items = cart
        .map((ci) => {
          const prod = products.find((p) => p.id === ci.productId);
          if (!prod) return null;
          const mappedStore = getMappedStoreFor(village.id, prod.category);
          return {
            productId: prod.id,
            name: prod.name,
            unit: prod.unit,
            price: prod.price,
            quantity: ci.quantity,
            category: prod.category,
            storeId: mappedStore.id,
            storeName: mappedStore.name,
            storePhone: mappedStore.phone,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const subtotal = items.reduce((acc, it) => acc + it.price * it.quantity, 0);
      const fee = subtotal >= village.freeDeliveryAbove ? 0 : village.deliveryFee;

      const newOrder: Order = {
        id: generateId('ASHO'),
        createdAt: nowTimeString(),
        type: 'cart',
        villageId: village.id,
        villageName: village.name,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        landmark: payload.landmark,
        paymentMode: payload.paymentMode,
        paymentStatus:
          payload.paymentStatus ?? (payload.paymentMode === 'cod' ? 'cod_pending' : 'pending'),
        upiRef: payload.upiRef?.trim() || undefined,
        stage: 'placed',
        stageTimestamps: { placed: nowTimeString() },
        items,
        subtotal,
        deliveryFee: fee,
        total: subtotal + fee,
        etaRange: village.etaRange,
        rider: village.defaultRider,
      };

      // Persist to Supabase `orders` and `order_items` tables when configured
      const dbResult = await saveOrderToSupabase(newOrder);

      setOrders((prev) => [newOrder, ...prev]);
      setCart([]);
      setActiveTrackerOrderId(newOrder.id);

      showToast(
        dbResult.savedToSupabase
          ? lang === 'hi'
            ? `ऑर्डर ${newOrder.id} क्लाउड में सेव और कन्फर्म हो गया!`
            : `Order ${newOrder.id} saved & confirmed!`
          : lang === 'hi'
          ? `ऑर्डर ${newOrder.id} कन्फर्म हो गया!`
          : `Order ${newOrder.id} placed successfully!`
      );
      return newOrder;
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const placePhotoOrder = async (payload: PhotoOrderPayload): Promise<Order> => {
    setIsSubmittingOrder(true);
    try {
      const village = getLocationById(payload.villageId);
      if (payload.villageId !== selectedVillageId) {
        setStoredVillage(payload.villageId);
      }
      setSavedCustomer({
        name: payload.customerName,
        phone: payload.customerPhone,
        landmark: payload.landmark,
      });

      const category: CategoryId =
        payload.orderKind === 'rx_prescription' ? 'medicines' : 'kirana';
      const mappedStore = getMappedStoreFor(village.id, category);

      const newOrder: Order = {
        id: generateId('PHOTO'),
        createdAt: nowTimeString(),
        type: 'photo',
        villageId: village.id,
        villageName: village.name,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        landmark: payload.landmark,
        paymentMode: payload.paymentMode,
        paymentStatus:
          payload.paymentStatus ?? (payload.paymentMode === 'cod' ? 'cod_pending' : 'pending'),
        upiRef: payload.upiRef?.trim() || undefined,
        stage: 'placed',
        stageTimestamps: { placed: nowTimeString() },
        items: [],
        subtotal: 0,
        deliveryFee: village.deliveryFee,
        total: 0,
        etaRange:
          payload.orderKind === 'rx_prescription' ? '15–20 mins (Urgent)' : village.etaRange,
        rider: village.defaultRider,
        photoOrder: {
          orderKind: payload.orderKind,
          imageDataUrl: payload.publicImageUrl ?? payload.imageDataUrl,
          publicImageUrl: payload.publicImageUrl,
          storagePath: payload.storagePath,
          fileName: payload.fileName,
          note: payload.note,
          storeId: mappedStore.id,
          storeName: mappedStore.name,
          storePhone: mappedStore.phone,
        },
      };

      const dbResult = await saveOrderToSupabase(newOrder);

      setOrders((prev) => [newOrder, ...prev]);
      setActiveTrackerOrderId(newOrder.id);
      showToast(
        dbResult.savedToSupabase
          ? lang === 'hi'
            ? `पर्ची ऑर्डर ${newOrder.id} क्लाउड में सेव होकर दुकान पर भेजा गया!`
            : `Photo order ${newOrder.id} saved & routed to ${mappedStore.name.en}!`
          : lang === 'hi'
          ? `पर्ची ऑर्डर ${newOrder.id} नज़दीकी दुकान पर भेज दिया गया!`
          : `Photo order ${newOrder.id} routed to ${mappedStore.name.en}!`
      );
      return newOrder;
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const updateOrderStage = async (orderId: string, nextStage: OrderStage) => {
    const target = orders.find((o) => o.id === orderId);
    const ts = nowTimeString();
    const nextTimestamps: Partial<Record<OrderStage, string>> = {
      ...(target?.stageTimestamps ?? {}),
      [nextStage]: ts,
    };

    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId
          ? {
              ...order,
              stage: nextStage,
              stageTimestamps: {
                ...order.stageTimestamps,
                [nextStage]: ts,
              },
            }
          : order
      )
    );

    const res = await updateOrderInSupabase(orderId, {
      stage: nextStage,
      stage_timestamps: nextTimestamps,
    });

    showToast(
      res.ok
        ? lang === 'hi'
          ? `ऑर्डर ${orderId} स्टेटस अपडेट व सिंक हुआ!`
          : `Order ${orderId} updated & synced live!`
        : lang === 'hi'
        ? `ऑर्डर ${orderId} स्टेटस अपडेट हुआ!`
        : `Order ${orderId} status updated!`
    );
  };

  const updateOrderPaymentStatus = async (
    orderId: string,
    paymentStatus: PaymentStatus,
    upiRef?: string
  ) => {
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId
          ? {
              ...order,
              paymentStatus,
              upiRef: upiRef !== undefined ? upiRef : order.upiRef,
            }
          : order
      )
    );

    await updateOrderInSupabase(orderId, {
      payment_status: paymentStatus,
      ...(upiRef !== undefined ? { upi_ref: upiRef || null } : {}),
    });

    showToast(
      paymentStatus === 'paid'
        ? lang === 'hi'
          ? `ऑर्डर ${orderId} का भुगतान PAID मार्क हुआ ✓`
          : `Order ${orderId} marked PAID ✓`
        : lang === 'hi'
        ? `पेमेंट स्टेटस अपडेट हुआ।`
        : `Payment status updated.`
    );
  };

  const advanceOrderStage = (orderId: string) => {
    const flow: OrderStage[] = ['placed', 'packed', 'out_for_delivery', 'delivered'];
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;
    const currentIndex = flow.indexOf(target.stage);
    if (currentIndex < 0 || currentIndex >= flow.length - 1) return;
    const nextStage = flow[currentIndex + 1];
    void updateOrderStage(orderId, nextStage);
  };

  const setPhotoOrderBill = async (orderId: string, billAmount: number) => {
    const cleanBill = Math.max(0, Math.round(billAmount));
    const target = orders.find((o) => o.id === orderId);
    const fee = target?.deliveryFee ?? 0;
    const nextTotal = cleanBill + fee;

    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId
          ? {
              ...order,
              subtotal: cleanBill,
              total: cleanBill + order.deliveryFee,
            }
          : order
      )
    );

    const res = await updateOrderInSupabase(orderId, {
      subtotal: cleanBill,
      total: nextTotal,
    });

    showToast(
      res.ok
        ? lang === 'hi'
          ? `फोटो ऑर्डर बिल ₹${nextTotal} सेव व सिंक हो गया!`
          : `Final bill ₹${nextTotal} saved & synced!`
        : lang === 'hi'
        ? `फोटो ऑर्डर बिल ₹${nextTotal} अपडेट हो गया!`
        : `Final bill ₹${nextTotal} updated!`
    );
  };

  const saveProduct = async (
    product: Product
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    const normalized: Product = {
      ...product,
      inStock: product.inStock !== false,
    };

    setProducts((prev) => {
      const exists = prev.some((p) => p.id === normalized.id);
      return exists
        ? prev.map((p) => (p.id === normalized.id ? normalized : p))
        : [normalized, ...prev];
    });

    const res = await upsertProductInSupabase(normalized);
    showToast(
      res.ok
        ? lang === 'hi'
          ? `${normalized.name.hi} Supabase में सेव हो गया!`
          : `${normalized.name.en} saved to Supabase!`
        : res.errorMessage
        ? `Saved locally (${res.errorMessage})`
        : lang === 'hi'
        ? `${normalized.name.hi} सेव हो गया!`
        : `${normalized.name.en} saved!`
    );
    return res;
  };

  const deleteProduct = async (
    productId: string
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    setCart((prev) => prev.filter((c) => c.productId !== productId));

    const res = await deleteProductInSupabase(productId);
    showToast(
      res.ok
        ? lang === 'hi'
          ? 'प्रोडक्ट Supabase से हटा दिया गया।'
          : 'Product deleted from Supabase.'
        : lang === 'hi'
        ? 'प्रोडक्ट हटा दिया गया।'
        : 'Product deleted.'
    );
    return res;
  };

  const toggleProductStock = async (
    productId: string
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    const existing = products.find((p) => p.id === productId);
    const nextInStock = existing ? existing.inStock === false : true;

    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, inStock: nextInStock } : p))
    );

    const res = await toggleProductStockInSupabase(productId, nextInStock);
    showToast(
      nextInStock
        ? lang === 'hi'
          ? 'प्रोडक्ट स्टॉक में उपलब्ध है।'
          : 'Marked In Stock.'
        : lang === 'hi'
        ? 'प्रोडक्ट आउट-ऑफ-स्टॉक किया गया।'
        : 'Marked Out of Stock.'
    );
    return res;
  };

  const registerShop = (
    data: Omit<ShopRegistration, 'id' | 'submittedAt'>
  ): ShopRegistration => {
    const entry: ShopRegistration = {
      ...data,
      id: generateId('SHOP'),
      submittedAt: nowTimeString(),
    };
    setShopRegistrations((prev) => [entry, ...prev]);
    showToast(
      lang === 'hi'
        ? `दुकान रजिस्टर हो गई! आईडी: ${entry.id}`
        : `Shop registered! Ref ID: ${entry.id}`
    );
    return entry;
  };

  const applyDeliveryPartner = (
    data: Omit<DeliveryPartnerApplication, 'id' | 'submittedAt'>
  ): DeliveryPartnerApplication => {
    const entry: DeliveryPartnerApplication = {
      ...data,
      id: generateId('RIDER'),
      submittedAt: nowTimeString(),
    };
    setDeliveryApplications((prev) => [entry, ...prev]);
    showToast(
      lang === 'hi'
        ? `डिलीवरी पार्टनर आवेदन प्राप्त हुआ! आईडी: ${entry.id}`
        : `Delivery partner application submitted! Ref: ${entry.id}`
    );
    return entry;
  };

  const isPhoneVerified = (phone: string) => {
    const clean = phone.replace(/\D/g, '');
    if (clean.length === 10 && security.verifiedPhone === clean) return true;
    return Boolean(authUser && clean.length === 10);
  };

  const needsOtpForOrder = (phone: string) => {
    if (!security.twoStepEnabled) return false;
    if (security.requireOtpEveryOrder) return true;
    return !isPhoneVerified(phone);
  };

  const requestTwoStepVerification = (challenge: TwoStepChallenge) => {
    setActiveChallenge(challenge);
  };

  const closeTwoStepChallenge = () => {
    setActiveChallenge(null);
  };

  const completeTwoStepVerification = (verifiedIdentifier: string) => {
    const callback = activeChallenge?.onSuccess;
    const cleanPhone = verifiedIdentifier.replace(/\D/g, '');
    const isPhone = cleanPhone.length === 10;

    setSecurity((prev) => ({
      ...prev,
      verifiedPhone: isPhone ? cleanPhone : prev.verifiedPhone,
      verifiedAt: nowTimeString(),
    }));
    if (isPhone) {
      setSavedCustomer((prev) => ({
        ...prev,
        phone: prev.phone || cleanPhone,
      }));
    }
    setActiveChallenge(null);
    showToast(
      lang === 'hi'
        ? `${isPhone ? `+91 ${cleanPhone}` : verifiedIdentifier} का वेरिफिकेशन पूरा हुआ!`
        : `Verification complete for ${isPhone ? `+91 ${cleanPhone}` : verifiedIdentifier}!`
    );
    if (callback) callback(verifiedIdentifier);
  };

  const signOutAuth = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setAuthUser(null);
    setSecurity((prev) => ({
      ...prev,
      verifiedPhone: null,
      verifiedAt: null,
    }));
    showToast(
      lang === 'hi'
        ? 'साइन आउट हो गया। अगले ऑर्डर पर 2-स्टेप वेरिफिकेशन लगेगा।'
        : 'Signed out cleanly. Next order will require verification.'
    );
  };

  const clearVerifiedSession = async () => {
    await signOutAuth();
  };

  const toggleTwoStepEnabled = () => {
    setSecurity((prev) => {
      const next = !prev.twoStepEnabled;
      showToast(
        next
          ? lang === 'hi'
            ? '2-स्टेप सुरक्षा चालू हो गई!'
            : '2-Step Verification enabled!'
          : lang === 'hi'
          ? '2-स्टेप सुरक्षा बंद की गई।'
          : '2-Step Verification paused.'
      );
      return { ...prev, twoStepEnabled: next };
    });
  };

  const toggleRequireOtpEveryOrder = () => {
    setSecurity((prev) => ({
      ...prev,
      requireOtpEveryOrder: !prev.requireOtpEveryOrder,
    }));
  };

  const updateSecurityPin = (pin: string | null) => {
    setSecurity((prev) => ({ ...prev, securityPin: pin }));
    showToast(
      pin
        ? lang === 'hi'
          ? '4-अंक सिक्योरिटी PIN सेव हो गया!'
          : '4-digit Security PIN saved!'
        : lang === 'hi'
        ? 'सिक्योरिटी PIN हटा दिया गया।'
        : 'Security PIN removed.'
    );
  };

  const openAccountVerification = () => {
    const purpose: TwoStepPurpose = 'account';
    requestTwoStepVerification({
      phone: security.verifiedPhone || savedCustomer.phone || '',
      purpose,
      allowEditPhone: true,
      onSuccess: () => {},
    });
  };

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        locations,
        stores,
        products,
        defaultLocationId,
        isLoadingCatalog,
        catalogSource,
        getLocationById,
        getMappedStoreFor,
        getMappedStoresList,
        getDistanceForStore,
        selectedVillageId,
        hasChosenVillage,
        currentVillage,
        selectVillage,
        isVillageModalOpen,
        setVillageModalOpen,
        activeTab,
        setActiveTab,
        selectedCategory,
        setSelectedCategory,
        openCategory,
        searchQuery,
        setSearchQuery,
        cart,
        addToCart,
        decrementCart,
        getItemQty,
        clearCart,
        cartCount,
        cartSubtotal,
        deliveryFee,
        grandTotal,
        amountForFreeDelivery,
        orders,
        isSubmittingOrder,
        activeTrackerOrderId,
        setActiveTrackerOrderId,
        placeCartOrder,
        placePhotoOrder,
        advanceOrderStage,
        updateOrderStage,
        updateOrderPaymentStatus,
        setPhotoOrderBill,
        refreshOrdersFromSupabase,
        saveProduct,
        deleteProduct,
        toggleProductStock,
        shopRegistrations,
        deliveryApplications,
        registerShop,
        applyDeliveryPartner,
        toast,
        showToast,
        savedCustomer,
        authUser,
        isAuthLoading,
        signOutAuth,
        security,
        activeChallenge,
        isPhoneVerified,
        needsOtpForOrder,
        requestTwoStepVerification,
        closeTwoStepChallenge,
        completeTwoStepVerification,
        toggleTwoStepEnabled,
        toggleRequireOtpEveryOrder,
        updateSecurityPin,
        clearVerifiedSession,
        openAccountVerification,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
