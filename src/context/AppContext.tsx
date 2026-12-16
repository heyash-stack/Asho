import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { User } from '@supabase/supabase-js';
import {
  AppSettings,
  AppTab,
  CartItem,
  Coordinates,
  CustomOrder,
  CustomOrderStatus,
  CustomerProfile,
  CustomerRating,
  DeliveryPartner,
  Language,
  Order,
  OrderStatus,
  PartnerRegistration,
  PartnerRegistrationType,
  PaymentMode,
  PaymentStatus,
  Product,
  PromoCode,
  PromoDiscountType,
  PromoValidationResult,
  SecurityState,
  Store,
  TwoStepChallenge,
  TwoStepPurpose,
  UserAddress,
  UserProfile,
  Village,
} from '../types';
import {
  DEFAULT_LOCATION_ID as FALLBACK_DEFAULT_LOCATION_ID,
  LOCATIONS as FALLBACK_LOCATIONS,
} from '../data/locations';
import {
  DEFAULT_CAFE_STORE_ID,
  DEFAULT_CAFE_STORES,
} from '../data/cafeCatalog';
import { supabase } from '../lib/supabase';
import {
  adminUpdateUserControlsInSupabase,
  checkCustomerDefaulterInSupabase,
  createCustomOrderInSupabase,
  createPromoCodeInSupabase,
  createVerifiedOrderInSupabase,
  DbCustomOrderRow,
  DbOrderRow,
  deleteDeliveryPartnerInSupabase,
  deleteProductInSupabase,
  deletePromoCodeInSupabase,
  deleteUserAddressInSupabase,
  deliveryPartnerUpdateOrderInSupabase,
  fetchCafeMvpData,
  fetchCustomOrdersFromSupabase,
  fetchMyUserProfile,
  fetchOrderByIdFromSupabase,
  fetchOrdersFromSupabase,
  fetchPromoCodesFromSupabase,
  fetchUserAddressesFromSupabase,
  isChahaChillumCafe,
  mapDbCustomOrderRow,
  mapDbOrderRow,
  normalizeOrderStatus,
  removeCafeInSupabase,
  reviewPartnerRegistrationInSupabase,
  saveUserAddressInSupabase,
  setCustomerDefaulterInSupabase,
  setDefaultUserAddressInSupabase,
  submitCustomerRatingInSupabase,
  submitDeliveryBoyRatingInSupabase,
  submitPartnerRegistrationInSupabase,
  toggleProductStockInSupabase,
  togglePromoCodeActiveInSupabase,
  toggleStoreOpenInSupabase,
  updateAppSettingsInSupabase,
  updateCustomOrderInSupabase,
  updateOrderInSupabase,
  upsertDeliveryPartnerInSupabase,
  upsertProductInSupabase,
  upsertStoreInSupabase,
  validatePromoCodeInSupabase,
} from '../lib/supabaseService';
import {
  CAFE_FIXED_COORDS,
  calculateDistanceDeliveryFee,
  DELIVERY_RATE_PER_KM,
  MIN_DELIVERY_FEE,
  resolveDeliveryDistanceKm,
} from '../utils/distance';
import {
  sanitizePhone,
  sanitizeRating,
  sanitizeText,
  sanitizeUpiRef,
} from '../utils/sanitize';

interface CheckoutPayload {
  customerName: string;
  customerPhone: string;
  villageId: string;
  landmark: string;
  paymentMode: PaymentMode;
  paymentStatus?: PaymentStatus;
  upiRef?: string;
  paymentProofUrl?: string;
  customerLat?: number | null;
  customerLng?: number | null;
  distanceKm?: number | null;
  freeDeliveryApplied?: boolean;
  promoCode?: string | null;
  useWallet?: boolean;
  scheduledFor?: string | null;
}

export interface DeliveryQuote {
  distanceKm: number;
  distanceSource: 'gps' | 'village';
  deliveryFee: number;
  freeDeliveryApplied: boolean;
}

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;

  // Dynamic Supabase-backed Data
  locations: Village[];
  stores: Store[];
  activeCafeStore: Store;
  selectedCafeStoreId: string;
  selectCafeStore: (storeId: string) => void;
  products: Product[];
  deliveryPartners: DeliveryPartner[];
  customers: CustomerProfile[];
  userProfiles: UserProfile[];
  partnerRegistrations: PartnerRegistration[];
  customerRatings: CustomerRating[];
  appSettings: AppSettings;
  defaultLocationId: string;
  isLoadingCatalog: boolean;
  catalogSource: 'supabase' | 'local';
  getLocationById: (villageId: string) => Village;
  getCustomerByPhone: (phone: string) => CustomerProfile | undefined;
  checkCustomerDefaulter: (phone: string) => Promise<CustomerProfile | null>;

  // Selected Village & Distance-Based Delivery Quote
  selectedVillageId: string;
  hasChosenVillage: boolean;
  currentVillage: Village;
  selectVillage: (villageId: string) => void;
  customerGpsCoords: Coordinates | null;
  setCustomerGpsCoords: (coords: Coordinates | null) => void;
  isDeliveryLocationDetermined: boolean;
  deliveryDistanceKm: number | null;
  computeDeliveryQuote: (
    villageId: string | null,
    gpsCoords?: Coordinates | null,
    userFreeDeliveryOverride?: boolean
  ) => DeliveryQuote | null;
  isVillageModalOpen: boolean;
  setVillageModalOpen: (open: boolean) => void;

  // Navigation & Search
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;

  // Cart
  cart: CartItem[];
  addToCart: (productId: string) => void;
  decrementCart: (productId: string) => void;
  getItemQty: (productId: string) => number;
  clearCart: () => void;
  reorderFromOrder: (order: Order) => Promise<boolean>;
  cartCount: number;
  cartSubtotal: number;
  deliveryFee: number | null;
  grandTotal: number;

  // Orders & Realtime New Order Queue (for /shop & /admin alerts)
  orders: Order[];
  latestIncomingOrder: Order | null;
  dismissIncomingOrder: () => void;
  isSubmittingOrder: boolean;
  activeTrackerOrderId: string | null;
  setActiveTrackerOrderId: (id: string | null) => void;
  placeCartOrder: (payload: CheckoutPayload) => Promise<Order>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  deliveryPartnerUpdateStatus: (
    orderId: string,
    status: 'picked_up' | 'delivered' | 'cancelled'
  ) => Promise<void>;
  assignOrderDeliveryPartner: (orderId: string, partnerId: string | null) => Promise<void>;
  assignOrderStore: (orderId: string, storeId: string) => Promise<void>;
  updateOrderPaymentStatus: (
    orderId: string,
    paymentStatus: PaymentStatus,
    upiRef?: string
  ) => Promise<void>;
  refreshOrdersFromSupabase: () => Promise<void>;

  // Ratings & Defaulters
  rateDeliveryBoy: (orderId: string, rating: number, feedback?: string) => Promise<void>;
  submitDeliveryCustomerRating: (params: {
    orderId: string;
    deliveryPartnerId: string;
    rating: number;
    reason: string;
    nextStatus: 'delivered' | 'cancelled';
  }) => Promise<void>;
  toggleCustomerDefaulter: (
    phone: string,
    name: string,
    isDefaulter: boolean,
    reason?: string
  ) => Promise<void>;

  // Admin Settings, Per-User COD/Free Delivery & Partner Registrations
  activeCafeCoords: Coordinates;
  toggleGlobalFreeDelivery: (enabled: boolean) => Promise<void>;
  updateCafeLocation: (lat: number, lng: number) => Promise<{ ok: boolean; errorMessage?: string }>;
  updateUserPrivileges: (params: {
    userId?: string | null;
    phone?: string | null;
    name?: string | null;
    codEnabled?: boolean;
    freeDeliveryEnabled?: boolean;
    isDefaulter?: boolean;
    defaulterReason?: string | null;
  }) => Promise<void>;
  submitPartnerRegistration: (params: {
    partnerType: PartnerRegistrationType;
    fullName: string;
    phone: string;
    email?: string;
    cafeName?: string;
    cafeAddress?: string;
    vehicleType?: string;
    vehicleNumber?: string;
    notes?: string;
  }) => Promise<{ ok: boolean; data?: PartnerRegistration; errorMessage?: string }>;
  reviewPartnerRegistration: (
    registrationId: string,
    decision: 'approved' | 'rejected',
    adminNote?: string
  ) => Promise<void>;
  refreshAdminData: () => Promise<void>;

  // Store & Menu Management (/shop & /admin)
  toggleStoreOpen: (storeId: string) => Promise<void>;
  saveStore: (store: Store) => Promise<void>;
  removeCafe: (storeId: string) => Promise<{ ok: boolean; errorMessage?: string }>;
  saveProduct: (product: Product) => Promise<{ ok: boolean; errorMessage?: string }>;
  deleteProduct: (productId: string) => Promise<{ ok: boolean }>;
  toggleProductStock: (productId: string) => Promise<{ ok: boolean }>;

  // Delivery Partner Management (/admin)
  saveDeliveryPartner: (
    partner: Omit<DeliveryPartner, 'id'> & { id?: string }
  ) => Promise<{ ok: boolean; errorMessage?: string }>;
  deleteDeliveryPartner: (partnerId: string) => Promise<{ ok: boolean }>;

  toast: string | null;
  showToast: (msg: string) => void;
  savedCustomer: { name: string; phone: string; landmark: string };
  updateSavedCustomerProfile: (patch: {
    name?: string;
    phone?: string;
    landmark?: string;
  }) => void;

  // Saved Landmark Addresses (`public.user_addresses`)
  userAddresses: UserAddress[];
  isLoadingAddresses: boolean;
  saveUserAddress: (params: {
    villageName: string;
    landmark: string;
    instructions?: string;
    lat?: number | null;
    lng?: number | null;
    isDefault?: boolean;
  }) => Promise<{ ok: boolean; data?: UserAddress; errorMessage?: string }>;
  setDefaultUserAddress: (addressId: string) => Promise<{ ok: boolean; errorMessage?: string }>;
  deleteUserAddress: (addressId: string) => Promise<{ ok: boolean; errorMessage?: string }>;

  // "Kuch Bhi Mangwao" Custom Orders (`public.custom_orders`)
  customOrders: CustomOrder[];
  submitCustomOrder: (params: {
    customerName?: string;
    customerPhone?: string;
    pickupLocation: string;
    itemDescription: string;
    imageUrl?: string | null;
    deliveryAddress: string;
  }) => Promise<{ ok: boolean; data?: CustomOrder; errorMessage?: string }>;
  updateCustomOrder: (
    id: string,
    patch: {
      estimatedFee?: number | null;
      deliveryPartnerId?: string | null;
      status?: CustomOrderStatus;
    }
  ) => Promise<{ ok: boolean; errorMessage?: string }>;
  refreshCustomOrdersFromSupabase: () => Promise<void>;

  // Promo Codes (`public.promo_codes`)
  promoCodes: PromoCode[];
  createPromoCode: (params: {
    code: string;
    discountType: PromoDiscountType;
    discountValue: number;
    minOrderValue: number;
    maxUses: number | null;
    isActive: boolean;
    firstOrderOnly: boolean;
  }) => Promise<{ ok: boolean; data?: PromoCode; errorMessage?: string }>;
  togglePromoCode: (code: string) => Promise<{ ok: boolean; errorMessage?: string }>;
  deletePromoCode: (code: string) => Promise<{ ok: boolean; errorMessage?: string }>;
  validatePromoCode: (params: {
    code: string;
    subtotal: number;
    deliveryFee: number;
    customerPhone?: string;
  }) => Promise<PromoValidationResult>;
  refreshPromoCodesFromSupabase: () => Promise<void>;

  // 2-Step Verification & Supabase Auth + DB RBAC
  authUser: User | null;
  isAuthLoading: boolean;
  userProfile: UserProfile | null;
  isRoleLoading: boolean;
  refreshUserProfile: () => Promise<void>;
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
  cart: 'asho_cafe_cart_v2',
  customerInfo: 'asho_customer_v1',
  security: 'asho_security_v1',
};

const DEFAULT_APP_SETTINGS: AppSettings = {
  freeDeliveryEnabled: false,
  deliveryRatePerKm: DELIVERY_RATE_PER_KM,
  minDeliveryFee: MIN_DELIVERY_FEE,
  cafeLat: CAFE_FIXED_COORDS.lat,
  cafeLng: CAFE_FIXED_COORDS.lng,
};

const DEFAULT_SECURITY: SecurityState = {
  twoStepEnabled: false,
  requireOtpEveryOrder: false,
  verifiedPhone: null,
  verifiedAt: null,
  securityPin: null,
};

const TAB_TO_PATH: Record<AppTab, string> = {
  home: '/',
  menu: '/menu',
  cart: '/cart',
  account: '/account',
};

function pathToTab(pathname: string): AppTab {
  if (pathname.startsWith('/menu')) return 'menu';
  if (pathname.startsWith('/cart')) return 'cart';
  if (pathname.startsWith('/account')) return 'account';
  return 'home';
}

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

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const routerLocation = useLocation();
  const navigate = useNavigate();

  const [locations, setLocations] = useState<Village[]>(FALLBACK_LOCATIONS);
  // Strict live Supabase state — zero local dummy storage fallbacks for DB tables
  const [stores, setStores] = useState<Store[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [deliveryPartners, setDeliveryPartners] = useState<DeliveryPartner[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [userProfiles, setUserProfiles] = useState<UserProfile[]>([]);
  const [userAddresses, setUserAddresses] = useState<UserAddress[]>([]);
  const [isLoadingAddresses, setIsLoadingAddresses] = useState<boolean>(false);
  const [customOrders, setCustomOrders] = useState<CustomOrder[]>([]);
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [partnerRegistrations, setPartnerRegistrations] = useState<PartnerRegistration[]>([]);
  const [customerRatings, setCustomerRatings] = useState<CustomerRating[]>([]);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [customerGpsCoords, setCustomerGpsCoords] = useState<Coordinates | null>(null);
  const [defaultLocationId, setDefaultLocationId] = useState<string>(FALLBACK_DEFAULT_LOCATION_ID);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(true);
  const [catalogSource, setCatalogSource] = useState<'supabase' | 'local'>(
    supabase ? 'supabase' : 'local'
  );

  const [lang, setLangState] = useState<Language>(() => safeRead<Language>(STORAGE_KEYS.lang, 'en'));
  const [storedVillage, setStoredVillage] = useState<string | null>(() => {
    const saved = safeRead<string | null>(STORAGE_KEYS.village, null);
    return saved && FALLBACK_LOCATIONS.some((v) => v.id === saved) ? saved : null;
  });
  const [isVillageModalOpen, setVillageModalOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [cart, setCart] = useState<CartItem[]>(() => safeRead<CartItem[]>(STORAGE_KEYS.cart, []));
  // Strict live Supabase orders — never seed or persist dummy local orders
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedCafeStoreId, setSelectedCafeStoreId] = useState<string>(DEFAULT_CAFE_STORE_ID);
  const [latestIncomingOrder, setLatestIncomingOrder] = useState<Order | null>(null);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState<boolean>(false);
  const [activeTrackerOrderId, setActiveTrackerOrderId] = useState<string | null>(null);

  const [savedCustomer, setSavedCustomer] = useState<{
    name: string;
    phone: string;
    landmark: string;
  }>(() => safeRead(STORAGE_KEYS.customerInfo, { name: '', phone: '', landmark: '' }));

  const [security, setSecurity] = useState<SecurityState>(() => ({
    ...DEFAULT_SECURITY,
    ...safeRead<Partial<SecurityState>>(STORAGE_KEYS.security, {}),
    twoStepEnabled: false,
    requireOtpEveryOrder: false,
    securityPin: null,
  }));
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(Boolean(supabase));
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isRoleLoading, setIsRoleLoading] = useState<boolean>(Boolean(supabase));
  const [activeChallenge, setActiveChallenge] = useState<TwoStepChallenge | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const storesRef = useRef(stores);
  useEffect(() => {
    storesRef.current = stores;
  }, [stores]);

  const hasUserSelectedCafeRef = useRef(false);

  const storeLookup = useMemo(() => {
    const map: Record<string, Store> = {};
    stores.forEach((s) => {
      map[s.id] = s;
      if (s.cafeId) map[s.cafeId] = s;
    });
    return map;
  }, [stores]);

  const activeCafeStore = useMemo(
    () =>
      stores.find((s) => s.id === selectedCafeStoreId || s.cafeId === selectedCafeStoreId) ??
      stores.find(isChahaChillumCafe) ??
      stores.find((s) => s.category === 'cafe') ??
      stores[0] ??
      DEFAULT_CAFE_STORES[0],
    [stores, selectedCafeStoreId]
  );

  const selectCafeStore = useCallback((storeId: string) => {
    hasUserSelectedCafeRef.current = true;
    setSelectedCafeStoreId(storeId);
  }, []);

  const updateSavedCustomerProfile = useCallback(
    (patch: { name?: string; phone?: string; landmark?: string }) => {
      setSavedCustomer((prev) => ({
        name: patch.name !== undefined ? sanitizeText(patch.name, 80) : prev.name,
        phone: patch.phone !== undefined ? sanitizePhone(patch.phone) : prev.phone,
        landmark: patch.landmark !== undefined ? sanitizeText(patch.landmark, 160) : prev.landmark,
      }));
    },
    []
  );

  // Persist ONLY lightweight UI state (language, selected village, cart, checkout draft)
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.lang, JSON.stringify(lang));
  }, [lang]);
  useEffect(() => {
    if (storedVillage) localStorage.setItem(STORAGE_KEYS.village, JSON.stringify(storedVillage));
  }, [storedVillage]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart));
  }, [cart]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.customerInfo, JSON.stringify(savedCustomer));
  }, [savedCustomer]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.security, JSON.stringify(security));
  }, [security]);

  // Sync Supabase Auth session & load/create authoritative profile row from `public.profiles`
  useEffect(() => {
    if (!supabase) {
      setIsAuthLoading(false);
      setIsRoleLoading(false);
      return;
    }

    let cancelled = false;

    const syncUser = async (user: User | null) => {
      if (cancelled) return;
      setAuthUser(user);

      if (user) {
        const rawPhone =
          user.phone ||
          (typeof user.user_metadata?.phone === 'string' ? user.user_metadata.phone : '');
        const clean10 = sanitizePhone(rawPhone);
        const metaName =
          typeof user.user_metadata?.full_name === 'string'
            ? sanitizeText(user.user_metadata.full_name, 80)
            : '';
        if (clean10.length === 10) {
          setSecurity((prev) => ({
            ...prev,
            verifiedPhone: clean10,
            verifiedAt: prev.verifiedAt ?? nowTimeString(),
          }));
        }
        if (clean10.length === 10 || metaName) {
          setSavedCustomer((prev) => ({
            ...prev,
            name: prev.name || metaName,
            phone: prev.phone || (clean10.length === 10 ? clean10 : ''),
          }));
        }

        setIsRoleLoading(true);
        try {
          const profile = await fetchMyUserProfile(user);
          if (!cancelled) {
            setUserProfile(profile);
            if (profile?.fullName || profile?.phone) {
              setSavedCustomer((prev) => ({
                ...prev,
                name: prev.name || profile.fullName || '',
                phone: prev.phone || (profile.phone ? sanitizePhone(profile.phone) : ''),
              }));
            }
          }
        } finally {
          if (!cancelled) setIsRoleLoading(false);
        }
      } else {
        setUserProfile(null);
        setIsRoleLoading(false);
      }
    };

    void supabase.auth.getSession().then(async ({ data }) => {
      await syncUser(data.session?.user ?? null);
      if (!cancelled) setIsAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void syncUser(session?.user ?? null);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const hydrateFromSupabase = useCallback(async (isCancelled?: () => boolean) => {
    setIsLoadingCatalog(true);
    try {
      const data = await fetchCafeMvpData();
      if (isCancelled?.() || !data) return;
      let usedSupabase = false;

      if (data.locations && data.locations.length > 0) {
        setLocations(data.locations);
        if (data.defaultLocationId) setDefaultLocationId(data.defaultLocationId);
        usedSupabase = true;
      }
      if (data.stores !== null) {
        const cafeOnly = data.stores.filter((s) => s.category === 'cafe');
        const nextStores = cafeOnly.length > 0 ? cafeOnly : data.stores;
        setStores(nextStores);
        // Keep `ChahaChillum Cafe` selected by default on initial load
        if (!hasUserSelectedCafeRef.current && nextStores.length > 0) {
          const defaultCafe = nextStores.find(isChahaChillumCafe) ?? nextStores[0];
          setSelectedCafeStoreId(defaultCafe.id);
        }
        usedSupabase = true;
      }
      if (data.products !== null) {
        setProducts(data.products);
        usedSupabase = true;
      }
      if (data.deliveryPartners !== null) {
        setDeliveryPartners(data.deliveryPartners);
      }
      if (data.customers !== null) {
        setCustomers(data.customers);
      }
      if (data.customerRatings !== null) {
        setCustomerRatings(data.customerRatings);
      }
      if (data.orders !== null) {
        setOrders(data.orders);
      }
      if (data.appSettings) {
        setAppSettings(data.appSettings);
      }
      if (data.userProfiles !== null) {
        setUserProfiles(data.userProfiles);
      }
      if (data.partnerRegistrations !== null) {
        setPartnerRegistrations(data.partnerRegistrations);
      }
      if (usedSupabase || supabase) setCatalogSource('supabase');
    } finally {
      if (!isCancelled?.()) setIsLoadingCatalog(false);
    }
  }, []);

  // Load Cafe MVP data from Supabase on mount & whenever authenticated identity/role changes
  useEffect(() => {
    let cancelled = false;
    void hydrateFromSupabase(() => cancelled);
    void fetchCustomOrdersFromSupabase().then((list) => {
      if (!cancelled) setCustomOrders(list);
    });
    void fetchPromoCodesFromSupabase().then((list) => {
      if (!cancelled) setPromoCodes(list);
    });
    return () => {
      cancelled = true;
    };
  }, [authUser?.id, userProfile?.role, hydrateFromSupabase]);

  // Load saved landmark addresses from `public.user_addresses` for the signed-in user
  useEffect(() => {
    if (!supabase || !authUser?.id) {
      setUserAddresses([]);
      setIsLoadingAddresses(false);
      return;
    }

    let cancelled = false;
    setIsLoadingAddresses(true);
    void fetchUserAddressesFromSupabase(authUser.id).then((list) => {
      if (cancelled) return;
      setUserAddresses(list);
      setIsLoadingAddresses(false);
    });

    return () => {
      cancelled = true;
    };
  }, [authUser?.id]);

  const refreshAdminData = useCallback(async () => {
    await Promise.all([
      hydrateFromSupabase(),
      fetchCustomOrdersFromSupabase().then((list) => setCustomOrders(list)),
      fetchPromoCodesFromSupabase().then((list) => setPromoCodes(list)),
    ]);
  }, [hydrateFromSupabase]);

  const refreshCustomOrdersFromSupabase = useCallback(async () => {
    const list = await fetchCustomOrdersFromSupabase();
    setCustomOrders(list);
  }, []);

  const refreshPromoCodesFromSupabase = useCallback(async () => {
    const list = await fetchPromoCodesFromSupabase();
    setPromoCodes(list);
  }, []);

  const refreshUserProfile = useCallback(async () => {
    if (!authUser) return;
    const fresh = await fetchMyUserProfile(authUser);
    if (fresh) setUserProfile(fresh);
  }, [authUser]);

  const refreshOrdersFromSupabase = useCallback(async () => {
    const remote = await fetchOrdersFromSupabase(storeLookup);
    if (!remote) return;
    setOrders(remote);
  }, [storeLookup]);

  // Supabase Realtime Subscription on `orders` (INSERT + UPDATE), bound to current auth session
  useEffect(() => {
    if (!supabase) return;

    const channel = supabase
      .channel(`asho-cafe-orders-realtime-${authUser?.id ?? 'anon'}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'orders' },
        async (payload) => {
          const inserted = payload.new as DbOrderRow;
          if (!inserted?.id) return;

          const lookup: Record<string, Store> = {};
          storesRef.current.forEach((s) => {
            lookup[s.id] = s;
          });

          // Fetch full order with order_items (wait briefly so order_items insert commits)
          await new Promise((r) => setTimeout(r, 350));
          const fullOrder =
            (await fetchOrderByIdFromSupabase(inserted.id, lookup)) ??
            mapDbOrderRow(inserted, lookup);

          setOrders((prev) => {
            if (prev.some((o) => o.id === fullOrder.id)) {
              return prev.map((o) => (o.id === fullOrder.id ? fullOrder : o));
            }
            return [fullOrder, ...prev];
          });

          if (fullOrder.status === 'pending') {
            setLatestIncomingOrder(fullOrder);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders' },
        async (payload) => {
          const updated = payload.new as DbOrderRow;
          if (!updated?.id) return;
          const nextStatus = normalizeOrderStatus(updated.status || updated.stage);

          let existed = false;
          setOrders((prev) => {
            if (!prev.some((o) => o.id === updated.id)) return prev;
            existed = true;
            return prev.map((o) =>
              o.id === updated.id
                ? {
                    ...o,
                    status: nextStatus,
                    stageTimestamps: updated.stage_timestamps ?? o.stageTimestamps,
                    storeId: updated.store_id ?? o.storeId,
                    deliveryPartnerId:
                      updated.delivery_partner_id !== undefined
                        ? updated.delivery_partner_id
                        : o.deliveryPartnerId,
                    rider:
                      updated.rider && updated.rider.name
                        ? {
                            id: updated.delivery_partner_id ?? updated.rider.id,
                            name: updated.rider.name,
                            phone: updated.rider.phone ?? '',
                          }
                        : o.rider,
                    paymentStatus: updated.payment_status ?? o.paymentStatus,
                    upiRef: updated.upi_ref ?? o.upiRef,
                    paymentProofUrl: updated.payment_proof_url ?? o.paymentProofUrl,
                    customerLat:
                      updated.customer_lat !== undefined ? updated.customer_lat : o.customerLat,
                    customerLng:
                      updated.customer_lng !== undefined ? updated.customer_lng : o.customerLng,
                    deliveryBoyRating:
                      updated.delivery_boy_rating !== undefined
                        ? updated.delivery_boy_rating
                        : o.deliveryBoyRating,
                    deliveryBoyFeedback:
                      updated.delivery_boy_feedback !== undefined
                        ? updated.delivery_boy_feedback
                        : o.deliveryBoyFeedback,
                  }
                : o
            );
          });

          // Clear incoming modal automatically if order status is no longer `pending`
          if (nextStatus !== 'pending') {
            setLatestIncomingOrder((prev) => (prev?.id === updated.id ? null : prev));
          }

          // If an order just became visible to this role (e.g., Cafe accepted an order -> now visible to Delivery Boys)
          if (!existed) {
            const lookup: Record<string, Store> = {};
            storesRef.current.forEach((s) => {
              lookup[s.id] = s;
            });
            const fullOrder = await fetchOrderByIdFromSupabase(updated.id, lookup);
            if (fullOrder) {
              setOrders((prev) =>
                prev.some((o) => o.id === fullOrder.id)
                  ? prev.map((o) => (o.id === fullOrder.id ? fullOrder : o))
                  : [fullOrder, ...prev]
              );
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'custom_orders' },
        (payload) => {
          const row = payload.new as DbCustomOrderRow;
          if (!row?.id) return;
          const mapped = mapDbCustomOrderRow(row);
          setCustomOrders((prev) =>
            prev.some((c) => c.id === mapped.id)
              ? prev.map((c) => (c.id === mapped.id ? mapped : c))
              : [mapped, ...prev]
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'custom_orders' },
        (payload) => {
          const row = payload.new as DbCustomOrderRow;
          if (!row?.id) return;
          const mapped = mapDbCustomOrderRow(row);
          setCustomOrders((prev) =>
            prev.some((c) => c.id === mapped.id)
              ? prev.map((c) => (c.id === mapped.id ? mapped : c))
              : [mapped, ...prev]
          );
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [authUser?.id]);

  const showToast = useCallback((msg: string) => setToast(msg), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(timer);
  }, [toast]);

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

  const getLocationById = useCallback(
    (villageId: string): Village =>
      locations.find((v) => v.id === villageId) ??
      locations.find((v) => v.id === defaultLocationId) ??
      locations[0] ??
      FALLBACK_LOCATIONS[0],
    [locations, defaultLocationId]
  );

  const selectedVillageId = storedVillage ?? defaultLocationId;
  const hasChosenVillage = storedVillage !== null;
  const currentVillage = useMemo(
    () => getLocationById(selectedVillageId),
    [getLocationById, selectedVillageId]
  );

  const selectVillage = (villageId: string) => {
    setStoredVillage(villageId);
    setVillageModalOpen(false);
    const v = getLocationById(villageId);
    showToast(
      lang === 'hi'
        ? `${v.name.hi} चुना गया (${v.etaRange})`
        : `Delivering to ${v.name.en} (${v.etaRange})`
    );
  };

  const getCustomerByPhone = useCallback(
    (phone: string) => {
      const clean = phone.replace(/\D/g, '').slice(-10);
      return customers.find((c) => c.phone === clean);
    },
    [customers]
  );

  const checkCustomerDefaulter = useCallback(
    async (phone: string): Promise<CustomerProfile | null> => {
      const clean = phone.replace(/\D/g, '').slice(-10);
      if (clean.length !== 10) return null;

      const remote = await checkCustomerDefaulterInSupabase(clean);
      if (remote) {
        setCustomers((prev) => {
          const exists = prev.some((c) => c.phone === remote.phone);
          return exists
            ? prev.map((c) => (c.phone === remote.phone ? remote : c))
            : [remote, ...prev];
        });
        return remote;
      }
      return customers.find((c) => c.phone === clean) ?? null;
    },
    [customers]
  );

  // Cart helpers
  const addToCart = (productId: string) => {
    if (!activeCafeStore.isOpen) {
      showToast(
        lang === 'hi'
          ? 'कैफ़े अभी बंद है — खुलने पर ऑर्डर करें।'
          : 'Cafe is currently closed. Please check back soon.'
      );
      return;
    }
    const targetProduct = products.find((p) => p.id === productId);
    if (targetProduct && targetProduct.inStock === false) {
      showToast(
        lang === 'hi'
          ? `${targetProduct.name.hi} अभी स्टॉक में नहीं है।`
          : `${targetProduct.name.en} is currently Out of Stock.`
      );
      return;
    }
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

  const reorderFromOrder = async (order: Order): Promise<boolean> => {
    const targetStore = storeLookup[order.storeId] ?? activeCafeStore;
    if (targetStore && !targetStore.isOpen) {
      showToast(
        lang === 'hi'
          ? `${targetStore.name.hi} अभी बंद है — खुलने पर दोबारा ऑर्डर करें।`
          : `${targetStore.name.en} is currently closed. Please try again when open.`
      );
      return false;
    }

    if (!order.items || order.items.length === 0) {
      showToast(lang === 'hi' ? 'इस ऑर्डर में कोई आइटम नहीं मिला।' : 'No items found in this order.');
      return false;
    }

    // Check live stock (`is_available` & `in_stock`) directly against Supabase `menu_items` (fallback to `products`)
    let liveStockMap: Map<string, boolean> | null = null;
    if (supabase) {
      const ids = Array.from(new Set(order.items.map((it) => it.productId)));
      let { data, error } = await supabase
        .from('menu_items')
        .select('id, is_available, in_stock')
        .in('id', ids);
      if (error && error.message.toLowerCase().includes('is_available')) {
        const retry = await supabase
          .from('menu_items')
          .select('id, in_stock')
          .in('id', ids);
        data = retry.data as typeof data;
        error = retry.error;
      }
      if ((error || !data || data.length === 0) && ids.length > 0) {
        const legacy = await supabase
          .from('products')
          .select('id, in_stock')
          .in('id', ids);
        if (!legacy.error && legacy.data && legacy.data.length > 0) {
          data = legacy.data as typeof data;
          error = null;
        }
      }
      if (!error && data) {
        liveStockMap = new Map(
          (data as { id: string; is_available?: boolean | null; in_stock?: boolean | null }[]).map(
            (row) => [row.id, row.is_available !== false && row.in_stock !== false]
          )
        );
      }
    }

    const availableToAdd: CartItem[] = [];
    const unavailableNames: string[] = [];

    for (const item of order.items) {
      const catalogProduct = products.find((p) => p.id === item.productId);
      const isAvailable = liveStockMap
        ? Boolean(catalogProduct && liveStockMap.get(item.productId) === true)
        : Boolean(catalogProduct && catalogProduct.inStock !== false);

      if (isAvailable) {
        const qty = Math.min(50, Math.max(1, Math.round(item.quantity)));
        const existingIdx = availableToAdd.findIndex((c) => c.productId === item.productId);
        if (existingIdx >= 0) {
          availableToAdd[existingIdx] = {
            ...availableToAdd[existingIdx],
            quantity: Math.min(50, availableToAdd[existingIdx].quantity + qty),
          };
        } else {
          availableToAdd.push({ productId: item.productId, quantity: qty });
        }
      } else {
        unavailableNames.push(item.name[lang] || item.name.en);
      }
    }

    if (availableToAdd.length === 0) {
      showToast(
        lang === 'hi'
          ? 'इस ऑर्डर के आइटम अभी मेन्यू में उपलब्ध नहीं हैं।'
          : 'None of the items from this order are currently available on the cafe menu.'
      );
      return false;
    }

    if (storeLookup[order.storeId]) {
      selectCafeStore(storeLookup[order.storeId].id);
    }

    setCart((prev) => {
      const next = [...prev];
      for (const item of availableToAdd) {
        const idx = next.findIndex((c) => c.productId === item.productId);
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            quantity: Math.min(50, next[idx].quantity + item.quantity),
          };
        } else {
          next.push(item);
        }
      }
      return next;
    });

    const totalAddedQty = availableToAdd.reduce((sum, i) => sum + i.quantity, 0);
    if (unavailableNames.length > 0) {
      showToast(
        lang === 'hi'
          ? `${totalAddedQty} आइटम कार्ट में जोड़े गए। उपलब्ध नहीं: ${unavailableNames.join(', ')}`
          : `Added ${totalAddedQty} item(s) to cart. Unavailable: ${unavailableNames.join(', ')}`
      );
    } else {
      showToast(
        lang === 'hi'
          ? `${totalAddedQty} आइटम कार्ट में जोड़े गए!`
          : `Added ${totalAddedQty} item(s) to cart!`
      );
    }

    navigate('/cart');
    return true;
  };

  const { cartCount, cartSubtotal } = useMemo(() => {
    let count = 0;
    let subtotal = 0;
    for (const item of cart) {
      const prod = products.find((p) => p.id === item.productId);
      if (prod) {
        count += item.quantity;
        subtotal += prod.price * item.quantity;
      }
    }
    return { cartCount: count, cartSubtotal: subtotal };
  }, [cart, products]);

  const isDeliveryLocationDetermined = hasChosenVillage || customerGpsCoords !== null;

  const activeCafeCoords = useMemo<Coordinates>(() => {
    const hasCustomCafeCoords =
      !isChahaChillumCafe(activeCafeStore) &&
      activeCafeStore.latitude !== undefined &&
      activeCafeStore.longitude !== undefined &&
      Number.isFinite(activeCafeStore.latitude) &&
      Number.isFinite(activeCafeStore.longitude);

    if (hasCustomCafeCoords) {
      return {
        lat: activeCafeStore.latitude!,
        lng: activeCafeStore.longitude!,
      };
    }

    return {
      lat:
        Number.isFinite(appSettings.cafeLat) && appSettings.cafeLat !== 0
          ? appSettings.cafeLat
          : activeCafeStore.latitude ?? CAFE_FIXED_COORDS.lat,
      lng:
        Number.isFinite(appSettings.cafeLng) && appSettings.cafeLng !== 0
          ? appSettings.cafeLng
          : activeCafeStore.longitude ?? CAFE_FIXED_COORDS.lng,
    };
  }, [
    appSettings.cafeLat,
    appSettings.cafeLng,
    activeCafeStore,
  ]);

  const computeDeliveryQuote = useCallback(
    (
      villageId: string | null,
      gpsCoords?: Coordinates | null,
      userFreeDeliveryOverride?: boolean
    ): DeliveryQuote | null => {
      const targetVillage = villageId ? locations.find((v) => v.id === villageId) ?? null : null;
      const resolved = resolveDeliveryDistanceKm({
        cafeCoords: activeCafeCoords,
        village: targetVillage,
        customerGps: gpsCoords ?? null,
      });
      if (!resolved) return null;

      const freeApplied =
        appSettings.freeDeliveryEnabled ||
        Boolean(userProfile?.freeDeliveryEnabled) ||
        Boolean(userFreeDeliveryOverride);

      const fee = calculateDistanceDeliveryFee({
        distanceKm: resolved.distanceKm,
        freeDeliveryEnabled: freeApplied,
        ratePerKm: appSettings.deliveryRatePerKm,
        minFee: appSettings.minDeliveryFee,
      });

      return {
        distanceKm: resolved.distanceKm,
        distanceSource: resolved.source,
        deliveryFee: fee,
        freeDeliveryApplied: freeApplied,
      };
    },
    [
      locations,
      activeCafeCoords,
      appSettings,
      userProfile?.freeDeliveryEnabled,
    ]
  );

  const activeDeliveryQuote = useMemo(() => {
    if (!isDeliveryLocationDetermined || cartSubtotal === 0) return null;
    return computeDeliveryQuote(hasChosenVillage ? selectedVillageId : null, customerGpsCoords);
  }, [
    isDeliveryLocationDetermined,
    cartSubtotal,
    computeDeliveryQuote,
    hasChosenVillage,
    selectedVillageId,
    customerGpsCoords,
  ]);

  const deliveryDistanceKm = activeDeliveryQuote?.distanceKm ?? null;
  const deliveryFee = cartSubtotal === 0 ? 0 : activeDeliveryQuote ? activeDeliveryQuote.deliveryFee : null;
  const grandTotal = cartSubtotal + (deliveryFee ?? 0);

  // Place Cafe Order — Strictly persists directly to Supabase `orders` table (ZERO local dummy fallback)
  const placeCartOrder = async (payload: CheckoutPayload): Promise<Order> => {
    setIsSubmittingOrder(true);
    try {
      if (!supabase) {
        const msg = 'Supabase database is not connected. Configure VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY to place orders.';
        showToast(msg);
        throw new Error(msg);
      }

      const safeName = sanitizeText(payload.customerName, 80);
      const safePhone = sanitizePhone(payload.customerPhone);
      const safeLandmark = sanitizeText(payload.landmark, 160);
      const safeUpiRef = payload.upiRef ? sanitizeUpiRef(payload.upiRef) : undefined;

      const village = getLocationById(payload.villageId);
      if (payload.villageId !== selectedVillageId) setStoredVillage(payload.villageId);

      setSavedCustomer({
        name: safeName,
        phone: safePhone,
        landmark: safeLandmark,
      });

      const items = cart
        .map((ci) => {
          const prod = products.find((p) => p.id === ci.productId);
          if (!prod) return null;
          const st = storeLookup[prod.storeId] ?? activeCafeStore;
          return {
            productId: prod.id,
            name: prod.name,
            unit: prod.unit,
            price: prod.price,
            quantity: Math.min(50, Math.max(1, Math.round(ci.quantity))),
            category: prod.category,
            storeId: st.id,
            storeName: st.name,
            storePhone: st.phone,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (items.length === 0) {
        throw new Error('Your cart is empty.');
      }

      const cafeStore = storeLookup[items[0].storeId] ?? activeCafeStore;
      const liveGps =
        payload.customerLat != null && payload.customerLng != null
          ? { lat: payload.customerLat, lng: payload.customerLng }
          : customerGpsCoords;

      const rpcRes = await createVerifiedOrderInSupabase({
        locationId: village.id,
        storeId: cafeStore.id,
        customerName: safeName,
        customerPhone: safePhone,
        landmark: safeLandmark,
        paymentMode: payload.paymentMode,
        upiRef: safeUpiRef,
        paymentProofUrl: payload.paymentProofUrl,
        promoCode: payload.promoCode ?? null,
        useWallet: Boolean(payload.useWallet),
        scheduledFor: payload.scheduledFor ?? null,
        items: items.map((it) => ({ productId: it.productId, quantity: it.quantity })),
        customerLat: liveGps?.lat ?? null,
        customerLng: liveGps?.lng ?? null,
      });

      if (!rpcRes.savedToSupabase || !rpcRes.serverOrder) {
        const errMsg =
          rpcRes.errorMessage ||
          (lang === 'hi'
            ? 'ऑर्डर सबमिट नहीं हो सका। कृपया पुनः प्रयास करें।'
            : 'Could not save order to Supabase. Please check your details and retry.');
        showToast(errMsg);
        throw new Error(errMsg);
      }

      const nowTs = nowTimeString();
      const newOrder: Order = {
        id: rpcRes.serverOrder.id,
        createdAt: nowTs,
        createdAtIso: new Date().toISOString(),
        storeId: cafeStore.id,
        storeName: cafeStore.name,
        storePhone: cafeStore.phone,
        deliveryPartnerId: null,
        villageId: village.id,
        villageName: village.name,
        customerName: safeName,
        customerPhone: safePhone,
        landmark: safeLandmark,
        paymentMode: payload.paymentMode,
        paymentStatus: rpcRes.serverOrder.paymentStatus,
        upiRef: safeUpiRef || undefined,
        paymentProofUrl: rpcRes.serverOrder.paymentProofUrl,
        status: rpcRes.serverOrder.status,
        stageTimestamps: { pending: nowTs },
        items,
        subtotal: rpcRes.serverOrder.subtotal,
        deliveryFee: rpcRes.serverOrder.deliveryFee,
        distanceKm: rpcRes.serverOrder.distanceKm ?? payload.distanceKm ?? null,
        customerLat: rpcRes.serverOrder.customerLat ?? liveGps?.lat ?? null,
        customerLng: rpcRes.serverOrder.customerLng ?? liveGps?.lng ?? null,
        freeDeliveryApplied: Boolean(rpcRes.serverOrder.freeDeliveryApplied),
        promoCode: rpcRes.serverOrder.promoCode ?? null,
        discountAmount: rpcRes.serverOrder.discountAmount ?? 0,
        walletUsed: rpcRes.serverOrder.walletUsed ?? 0,
        scheduledFor: rpcRes.serverOrder.scheduledFor ?? payload.scheduledFor ?? null,
        total: rpcRes.serverOrder.total,
        etaRange: village.etaRange,
        rider: null,
        deliveryBoyRating: null,
        deliveryBoyFeedback: null,
      };

      setOrders((prev) => [newOrder, ...prev.filter((o) => o.id !== newOrder.id)]);
      if (rpcRes.serverOrder.remainingWalletBalance !== undefined) {
        setUserProfile((prev) =>
          prev ? { ...prev, walletBalance: rpcRes.serverOrder!.remainingWalletBalance! } : prev
        );
      } else if (payload.useWallet && authUser) {
        void fetchMyUserProfile(authUser).then((fresh) => {
          if (fresh) setUserProfile(fresh);
        });
      }
      setCart([]);
      setActiveTrackerOrderId(newOrder.id);

      showToast(
        lang === 'hi'
          ? `ऑर्डर ${newOrder.id} कैफ़े को भेज दिया गया!`
          : `Order ${newOrder.id} sent live to ${cafeStore.name.en}!`
      );

      return newOrder;
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const deliveryPartnerUpdateStatus = async (
    orderId: string,
    nextStatus: 'picked_up' | 'delivered' | 'cancelled'
  ) => {
    const res = await deliveryPartnerUpdateOrderInSupabase(orderId, nextStatus);
    if (!res.ok) {
      showToast(res.errorMessage || 'Could not update delivery status.');
      return;
    }

    const ts = nowTimeString();
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: nextStatus,
              deliveryPartnerId: res.deliveryPartnerId ?? o.deliveryPartnerId,
              stageTimestamps: { ...o.stageTimestamps, [nextStatus]: ts },
            }
          : o
      )
    );
    showToast(
      nextStatus === 'picked_up'
        ? `Order ${orderId} marked Picked Up!`
        : nextStatus === 'delivered'
        ? `Order ${orderId} marked Delivered!`
        : `Order ${orderId} marked Cancelled.`
    );
  };

  const updateOrderStatus = async (orderId: string, nextStatus: OrderStatus) => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return;
    }
    const target = orders.find((o) => o.id === orderId);
    const ts = nowTimeString();
    const nextTimestamps: Partial<Record<OrderStatus, string>> = {
      ...(target?.stageTimestamps ?? {}),
      [nextStatus]: ts,
    };

    const res = await updateOrderInSupabase(orderId, {
      status: nextStatus,
      stage_timestamps: nextTimestamps,
    });
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to update order status in Supabase.');
      return;
    }

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, status: nextStatus, stageTimestamps: nextTimestamps } : o
      )
    );

    if (latestIncomingOrder?.id === orderId) {
      setLatestIncomingOrder(null);
    }

    showToast(`Order ${orderId} → ${nextStatus.replace(/_/g, ' ').toUpperCase()}`);
  };

  const assignOrderDeliveryPartner = async (orderId: string, partnerId: string | null) => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return;
    }
    const partner = partnerId ? deliveryPartners.find((p) => p.id === partnerId) : null;
    const riderObj = partner ? { id: partner.id, name: partner.name, phone: partner.phone } : null;

    const res = await updateOrderInSupabase(orderId, {
      delivery_partner_id: partnerId,
      rider: riderObj ?? {},
    });
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to assign delivery partner.');
      return;
    }

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, deliveryPartnerId: partnerId, rider: riderObj } : o
      )
    );

    showToast(
      partner ? `Assigned ${partner.name} to ${orderId}` : `Unassigned rider from ${orderId}`
    );
  };

  const assignOrderStore = async (orderId: string, storeId: string) => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return;
    }
    const st = storeLookup[storeId];
    if (!st) return;

    const res = await updateOrderInSupabase(orderId, { store_id: st.id });
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to route order to store.');
      return;
    }

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? { ...o, storeId: st.id, storeName: st.name, storePhone: st.phone }
          : o
      )
    );

    showToast(`Order ${orderId} routed to ${st.name.en}`);
  };

  const updateOrderPaymentStatus = async (
    orderId: string,
    paymentStatus: PaymentStatus,
    upiRef?: string
  ) => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return;
    }
    const res = await updateOrderInSupabase(orderId, {
      payment_status: paymentStatus,
      ...(upiRef !== undefined ? { upi_ref: upiRef || null } : {}),
    });
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to update payment status.');
      return;
    }

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? { ...o, paymentStatus, upiRef: upiRef !== undefined ? upiRef : o.upiRef }
          : o
      )
    );

    showToast(`Payment status updated (${paymentStatus.replace('_', ' ')})`);
  };

  // Customer rates Delivery Boy (1-5 stars + optional feedback, verified via DB RPC)
  const rateDeliveryBoy = async (orderId: string, rating: number, feedback?: string) => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return;
    }
    const target = orders.find((o) => o.id === orderId);
    const dpId = target?.deliveryPartnerId ?? target?.rider?.id ?? null;
    const safeRating = sanitizeRating(rating);
    const safeFeedback = feedback ? sanitizeText(feedback, 240) : '';

    const res = await submitDeliveryBoyRatingInSupabase({
      orderId,
      rating: safeRating,
      feedback: safeFeedback || undefined,
    });

    if (!res.ok) {
      showToast(res.errorMessage || 'Unable to submit delivery rating.');
      return;
    }

    if (dpId && res.avgRating !== undefined && res.totalRatings !== undefined) {
      setDeliveryPartners((prev) =>
        prev.map((dp) =>
          dp.id === dpId
            ? { ...dp, avgRating: res.avgRating!, totalRatings: res.totalRatings! }
            : dp
        )
      );
    }

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? { ...o, deliveryBoyRating: safeRating, deliveryBoyFeedback: safeFeedback || null }
          : o
      )
    );

    showToast(
      lang === 'hi' ? 'आपकी रेटिंग के लिए धन्यवाद! ⭐' : 'Thanks for rating your delivery partner! ⭐'
    );
  };

  // Delivery Boy rates Customer + Server-Verified Atomic Auto-Defaulter Rule
  const submitDeliveryCustomerRating = async (params: {
    orderId: string;
    deliveryPartnerId: string;
    rating: number;
    reason: string;
    nextStatus: 'delivered' | 'cancelled';
  }) => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return;
    }
    const order = orders.find((o) => o.id === params.orderId);
    if (!order) return;

    const safeRating = sanitizeRating(params.rating);
    const safeReason = sanitizeText(params.reason, 200);
    if (!safeReason) {
      showToast('Please provide a reason for the customer rating.');
      return;
    }

    const cleanPhone = sanitizePhone(order.customerPhone);
    const ts = nowTimeString();
    const nextTimestamps: Partial<Record<OrderStatus, string>> = {
      ...order.stageTimestamps,
      [params.nextStatus]: ts,
    };

    const res = await submitCustomerRatingInSupabase({
      orderId: params.orderId,
      rating: safeRating,
      reason: safeReason,
      nextStatus: params.nextStatus,
    });

    if (!res.ok) {
      showToast(res.errorMessage || 'Could not save customer rating.');
      return;
    }

    const serverAvg = res.avgRating;
    const serverDefaulter = res.isDefaulter;

    setOrders((prev) =>
      prev.map((o) =>
        o.id === params.orderId
          ? { ...o, status: params.nextStatus, stageTimestamps: nextTimestamps }
          : o
      )
    );

    const localRating: CustomerRating = {
      id: `cr-${Date.now()}`,
      orderId: params.orderId,
      customerPhone: cleanPhone,
      deliveryPartnerId: params.deliveryPartnerId,
      rating: safeRating,
      reason: safeReason,
      createdAt: new Date().toISOString(),
    };

    const nextRatingsForCustomer = [
      ...customerRatings.filter((r) => r.customerPhone === cleanPhone),
      localRating,
    ];
    const calcTotal = nextRatingsForCustomer.length;
    const calcAvg =
      serverAvg ??
      Number((nextRatingsForCustomer.reduce((s, r) => s + r.rating, 0) / calcTotal).toFixed(2));
    const existingCust = customers.find((c) => c.phone === cleanPhone);
    const autoFlag =
      serverDefaulter ?? (safeRating <= 2 || calcAvg < 2.5 || Boolean(existingCust?.isDefaulter));
    const autoReason =
      safeRating <= 2 || calcAvg < 2.5
        ? safeReason
        : existingCust?.defaulterReason ?? null;

    setCustomerRatings((prev) => [localRating, ...prev]);
    setCustomers((prev) => {
      const updatedProfile: CustomerProfile = {
        phone: cleanPhone,
        name: order.customerName,
        avgRating: calcAvg,
        totalRatings: calcTotal,
        isDefaulter: autoFlag,
        defaulterReason: autoReason,
        codEnabled: autoFlag ? false : Boolean(existingCust?.codEnabled),
        freeDeliveryEnabled: Boolean(existingCust?.freeDeliveryEnabled),
        updatedAt: new Date().toISOString(),
      };
      const exists = prev.some((c) => c.phone === cleanPhone);
      return exists
        ? prev.map((c) => (c.phone === cleanPhone ? updatedProfile : c))
        : [updatedProfile, ...prev];
    });

    showToast(
      autoFlag
        ? `Order ${params.nextStatus}. Customer flagged as DEFAULTER (COD blocked).`
        : `Order marked ${params.nextStatus} & customer rated ${safeRating}★`
    );
  };

  const toggleCustomerDefaulter = async (
    phone: string,
    name: string,
    isDefaulter: boolean,
    reason?: string
  ) => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return;
    }
    const clean = phone.replace(/\D/g, '').slice(-10);
    const res = await setCustomerDefaulterInSupabase(clean, name, isDefaulter, reason);
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to update customer status.');
      return;
    }

    setCustomers((prev) => {
      const exists = prev.some((c) => c.phone === clean);
      if (exists) {
        return prev.map((c) =>
          c.phone === clean
            ? {
                ...c,
                isDefaulter,
                defaulterReason: isDefaulter ? reason?.trim() || 'Flagged by Admin' : null,
              }
            : c
        );
      }
      return [
        {
          phone: clean,
          name,
          avgRating: isDefaulter ? 1.5 : 5.0,
          totalRatings: 0,
          isDefaulter,
          defaulterReason: isDefaulter ? reason?.trim() || 'Flagged by Admin' : null,
          codEnabled: false,
          freeDeliveryEnabled: false,
        },
        ...prev,
      ];
    });

    showToast(
      isDefaulter
        ? `Customer ${clean} flagged as DEFAULTER (COD disabled).`
        : `Customer ${clean} unflagged.`
    );
  };

  // Admin: Global Free Delivery Toggle
  const toggleGlobalFreeDelivery = async (enabled: boolean) => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return;
    }
    const res = await updateAppSettingsInSupabase({ freeDeliveryEnabled: enabled });
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to update free delivery setting.');
      return;
    }
    setAppSettings((prev) => ({ ...prev, freeDeliveryEnabled: enabled }));
    showToast(
      enabled
        ? 'Global Free Delivery ENABLED by Admin.'
        : 'Global Free Delivery DISABLED (₹10/km distance fee active).'
    );
  };

  // Admin: Update Cafe Coordinates (Origin for ₹10/km Haversine Fee & Maps Pin)
  const updateCafeLocation = async (
    lat: number,
    lng: number
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    if (!supabase) {
      return { ok: false, errorMessage: 'Supabase is not connected.' };
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      return { ok: false, errorMessage: 'Enter valid Latitude (-90..90) and Longitude (-180..180).' };
    }

    const res = await updateAppSettingsInSupabase(
      { cafeLat: lat, cafeLng: lng },
      activeCafeStore.id
    );
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to save cafe coordinates.');
      return res;
    }

    setAppSettings((prev) => ({ ...prev, cafeLat: lat, cafeLng: lng }));
    setStores((prev) =>
      prev.map((s) =>
        s.id === activeCafeStore.id ? { ...s, latitude: lat, longitude: lng } : s
      )
    );

    showToast(`Cafe coordinates updated (${lat.toFixed(6)}, ${lng.toFixed(6)})`);
    return { ok: true };
  };

  // Admin: Per-User / Customer COD & Free Delivery Toggle
  const updateUserPrivileges = async (params: {
    userId?: string | null;
    phone?: string | null;
    name?: string | null;
    codEnabled?: boolean;
    freeDeliveryEnabled?: boolean;
    isDefaulter?: boolean;
    defaulterReason?: string | null;
  }) => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return;
    }
    const cleanPhone = params.phone ? sanitizePhone(params.phone) : '';
    const res = await adminUpdateUserControlsInSupabase(params);
    if (!res.ok) {
      showToast(res.errorMessage || 'Unable to update user privileges.');
      return;
    }

    if (params.userId) {
      setUserProfiles((prev) =>
        prev.map((u) =>
          u.id === params.userId
            ? {
                ...u,
                codEnabled: params.codEnabled ?? u.codEnabled,
                freeDeliveryEnabled: params.freeDeliveryEnabled ?? u.freeDeliveryEnabled,
              }
            : u
        )
      );
      if (userProfile?.id === params.userId) {
        setUserProfile((prev) =>
          prev
            ? {
                ...prev,
                codEnabled: params.codEnabled ?? prev.codEnabled,
                freeDeliveryEnabled: params.freeDeliveryEnabled ?? prev.freeDeliveryEnabled,
              }
            : prev
        );
      }
    }

    if (cleanPhone.length === 10) {
      setUserProfiles((prev) =>
        prev.map((u) =>
          u.phone && sanitizePhone(u.phone) === cleanPhone
            ? {
                ...u,
                codEnabled: params.codEnabled ?? u.codEnabled,
                freeDeliveryEnabled: params.freeDeliveryEnabled ?? u.freeDeliveryEnabled,
              }
            : u
        )
      );
      setCustomers((prev) => {
        const exists = prev.some((c) => c.phone === cleanPhone);
        if (exists) {
          return prev.map((c) =>
            c.phone === cleanPhone
              ? {
                  ...c,
                  codEnabled: params.codEnabled ?? c.codEnabled,
                  freeDeliveryEnabled: params.freeDeliveryEnabled ?? c.freeDeliveryEnabled,
                  isDefaulter: params.isDefaulter ?? c.isDefaulter,
                  defaulterReason:
                    params.isDefaulter === undefined
                      ? c.defaulterReason
                      : params.isDefaulter
                      ? params.defaulterReason || 'Flagged by Admin'
                      : null,
                }
              : c
          );
        }
        return [
          {
            phone: cleanPhone,
            name: params.name || 'Customer',
            avgRating: 5.0,
            totalRatings: 0,
            isDefaulter: Boolean(params.isDefaulter),
            defaulterReason: params.isDefaulter
              ? params.defaulterReason || 'Flagged by Admin'
              : null,
            codEnabled: Boolean(params.codEnabled),
            freeDeliveryEnabled: Boolean(params.freeDeliveryEnabled),
          },
          ...prev,
        ];
      });
    }

    showToast('User permissions updated.');
  };

  // Register as Cafe Owner or Delivery Partner — writes strictly to live Supabase `partner_registrations`
  const submitPartnerRegistration = async (params: {
    partnerType: PartnerRegistrationType;
    fullName: string;
    phone: string;
    email?: string;
    cafeName?: string;
    cafeAddress?: string;
    vehicleType?: string;
    vehicleNumber?: string;
    notes?: string;
  }): Promise<{ ok: boolean; data?: PartnerRegistration; errorMessage?: string }> => {
    if (!supabase) {
      const msg = 'Supabase database is not connected. Cannot submit partner registration.';
      showToast(msg);
      return { ok: false, errorMessage: msg };
    }

    const res = await submitPartnerRegistrationInSupabase({
      userId: authUser?.id ?? null,
      ...params,
    });
    if (!res.ok) {
      showToast(res.errorMessage || 'Registration could not be submitted.');
      return res;
    }
    if (res.data) {
      setPartnerRegistrations((prev) => [res.data!, ...prev]);
    }
    showToast('Registration submitted! Pending Admin approval.');
    return res;
  };

  // Admin: Approve or Reject a Pending Partner Registration directly in Supabase
  const reviewPartnerRegistration = async (
    registrationId: string,
    decision: 'approved' | 'rejected',
    adminNote?: string
  ) => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return;
    }

    const res = await reviewPartnerRegistrationInSupabase({
      registrationId,
      decision,
      adminNote,
    });
    if (!res.ok) {
      showToast(res.errorMessage || 'Could not update registration.');
      return;
    }
    await hydrateFromSupabase();

    showToast(
      decision === 'approved'
        ? 'Partner approved! Store/Rider access activated.'
        : 'Registration rejected.'
    );
  };

  // Store & Menu mutations — strictly live Supabase (`stores` & `menu_items`)
  const toggleStoreOpen = async (storeId: string) => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return;
    }
    const target = stores.find((s) => s.id === storeId || s.cafeId === storeId);
    const nextOpen = target ? !target.isOpen : true;
    const res = await toggleStoreOpenInSupabase(target?.id ?? storeId, nextOpen, target?.cafeId);
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to update store open status.');
      return;
    }
    setStores((prev) =>
      prev.map((s) =>
        s.id === storeId || s.cafeId === storeId ? { ...s, isOpen: nextOpen } : s
      )
    );
    showToast(nextOpen ? 'Store is now OPEN 🟢' : 'Store is now CLOSED 🔴');
  };

  const saveStore = async (store: Store) => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return;
    }
    const res = await upsertStoreInSupabase(store);
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to save store.');
      return;
    }
    setStores((prev) => {
      const exists = prev.some((s) => s.id === store.id);
      return exists ? prev.map((s) => (s.id === store.id ? store : s)) : [...prev, store];
    });
    showToast(`${store.name.en} saved!`);
  };

  const removeCafe = async (
    storeId: string
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    if (!supabase) {
      const msg = 'Supabase is not connected.';
      showToast(msg);
      return { ok: false, errorMessage: msg };
    }
    const target = stores.find((s) => s.id === storeId || s.cafeId === storeId);
    if (!target) {
      return { ok: false, errorMessage: 'Cafe not found.' };
    }

    const res = await removeCafeInSupabase(target);
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to remove cafe.');
      return res;
    }

    setStores((prev) => {
      const remaining = prev.filter(
        (s) => s.id !== target.id && (!target.cafeId || s.cafeId !== target.cafeId)
      );
      if (selectedCafeStoreId === target.id || selectedCafeStoreId === target.cafeId) {
        const nextDefault = remaining.find(isChahaChillumCafe) ?? remaining[0];
        if (nextDefault) setSelectedCafeStoreId(nextDefault.id);
      }
      return remaining;
    });

    showToast(`${target.name.en} removed from active cafes.`);
    return { ok: true };
  };

  const saveProduct = async (
    product: Product
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    if (!supabase) {
      const msg = 'Supabase is not connected.';
      showToast(msg);
      return { ok: false, errorMessage: msg };
    }
    const normalized: Product = {
      ...product,
      storeId: product.storeId || activeCafeStore.id,
      inStock: product.inStock !== false,
    };

    const res = await upsertProductInSupabase(normalized);
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to save menu item in Supabase.');
      return res;
    }

    setProducts((prev) => {
      const exists = prev.some((p) => p.id === normalized.id);
      return exists
        ? prev.map((p) => (p.id === normalized.id ? normalized : p))
        : [normalized, ...prev];
    });
    showToast(`${normalized.name.en} saved!`);
    return res;
  };

  const deleteProduct = async (productId: string): Promise<{ ok: boolean }> => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return { ok: false };
    }
    const res = await deleteProductInSupabase(productId);
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to delete menu item.');
      return { ok: false };
    }
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    setCart((prev) => prev.filter((c) => c.productId !== productId));
    showToast('Menu item deleted.');
    return { ok: true };
  };

  const toggleProductStock = async (productId: string): Promise<{ ok: boolean }> => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return { ok: false };
    }
    const existing = products.find((p) => p.id === productId);
    const nextInStock = existing ? !existing.inStock : true;
    const res = await toggleProductStockInSupabase(productId, nextInStock);
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to update item availability.');
      return { ok: false };
    }
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, inStock: nextInStock } : p))
    );
    if (!nextInStock) {
      setCart((prev) => prev.filter((c) => c.productId !== productId));
    }
    showToast(nextInStock ? 'Marked In Stock' : 'Marked Out of Stock');
    return { ok: true };
  };

  // Delivery Partner mutations (/admin) — strictly live Supabase `delivery_partners`
  const saveDeliveryPartner = async (
    partner: Omit<DeliveryPartner, 'id'> & { id?: string }
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    if (!supabase) {
      const msg = 'Supabase is not connected.';
      showToast(msg);
      return { ok: false, errorMessage: msg };
    }
    const res = await upsertDeliveryPartnerInSupabase(partner);
    if (!res.ok || !res.data) {
      showToast(res.errorMessage || 'Unable to save delivery partner.');
      return { ok: false, errorMessage: res.errorMessage };
    }
    const saved = res.data;

    setDeliveryPartners((prev) => {
      const exists = prev.some((p) => p.id === saved.id || p.phone === saved.phone);
      return exists
        ? prev.map((p) => (p.id === saved.id || p.phone === saved.phone ? saved : p))
        : [saved, ...prev];
    });

    showToast(`Delivery partner ${saved.name} saved!`);
    return { ok: true };
  };

  const deleteDeliveryPartner = async (partnerId: string): Promise<{ ok: boolean }> => {
    if (!supabase) {
      showToast('Supabase is not connected.');
      return { ok: false };
    }
    const res = await deleteDeliveryPartnerInSupabase(partnerId);
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to remove delivery partner.');
      return { ok: false };
    }
    setDeliveryPartners((prev) => prev.filter((p) => p.id !== partnerId));
    showToast('Delivery partner removed.');
    return { ok: true };
  };

  // Saved Landmark Addresses (`public.user_addresses`)
  const saveUserAddress = async (params: {
    villageName: string;
    landmark: string;
    instructions?: string;
    lat?: number | null;
    lng?: number | null;
    isDefault?: boolean;
  }): Promise<{ ok: boolean; data?: UserAddress; errorMessage?: string }> => {
    if (!supabase) {
      const msg = 'Supabase is not connected.';
      showToast(msg);
      return { ok: false, errorMessage: msg };
    }
    if (!authUser?.id) {
      const msg = 'Please sign in to save delivery addresses.';
      showToast(msg);
      return { ok: false, errorMessage: msg };
    }

    const shouldBeDefault = params.isDefault ?? userAddresses.length === 0;
    const res = await saveUserAddressInSupabase({
      userId: authUser.id,
      villageName: params.villageName,
      landmark: params.landmark,
      instructions: params.instructions,
      lat: params.lat,
      lng: params.lng,
      isDefault: shouldBeDefault,
    });

    if (!res.ok || !res.data) {
      showToast(res.errorMessage || 'Could not save address.');
      return { ok: false, errorMessage: res.errorMessage };
    }

    const saved = res.data;
    setUserAddresses((prev) => {
      const updated = saved.isDefault
        ? prev.map((a) => ({ ...a, isDefault: false }))
        : prev;
      return saved.isDefault ? [saved, ...updated] : [saved, ...updated].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
    });
    showToast(lang === 'hi' ? 'पता सुरक्षित हो गया!' : 'Address saved!');
    return { ok: true, data: saved };
  };

  const setDefaultUserAddress = async (
    addressId: string
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    if (!supabase || !authUser?.id) {
      return { ok: false, errorMessage: 'Please sign in first.' };
    }
    const res = await setDefaultUserAddressInSupabase(authUser.id, addressId);
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to set default address.');
      return res;
    }
    setUserAddresses((prev) =>
      prev
        .map((a) => ({ ...a, isDefault: a.id === addressId }))
        .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
    );
    showToast(lang === 'hi' ? 'डिफ़ॉल्ट पता अपडेट हुआ' : 'Default address updated');
    return { ok: true };
  };

  const deleteUserAddress = async (
    addressId: string
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    if (!supabase || !authUser?.id) {
      return { ok: false, errorMessage: 'Please sign in first.' };
    }
    const res = await deleteUserAddressInSupabase(addressId);
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to delete address.');
      return res;
    }
    setUserAddresses((prev) => prev.filter((a) => a.id !== addressId));
    showToast(lang === 'hi' ? 'पता हटाया गया' : 'Saved address deleted');
    return { ok: true };
  };

  // "Kuch Bhi Mangwao" Custom Orders (`public.custom_orders`)
  const submitCustomOrder = async (params: {
    customerName?: string;
    customerPhone?: string;
    pickupLocation: string;
    itemDescription: string;
    imageUrl?: string | null;
    deliveryAddress: string;
  }): Promise<{ ok: boolean; data?: CustomOrder; errorMessage?: string }> => {
    if (!supabase) {
      const msg = 'Supabase is not connected.';
      showToast(msg);
      return { ok: false, errorMessage: msg };
    }

    const res = await createCustomOrderInSupabase({
      userId: authUser?.id ?? null,
      ...params,
    });

    if (!res.ok) {
      showToast(res.errorMessage || 'Could not submit custom request.');
      return res;
    }

    if (res.data) {
      setCustomOrders((prev) => [res.data!, ...prev.filter((c) => c.id !== res.data!.id)]);
    }
    showToast(
      lang === 'hi'
        ? 'आपकी "कुछ भी मँगवाओ" रिक्वेस्ट भेज दी गई है!'
        : 'Custom delivery request submitted! Admin will confirm fee & rider shortly.'
    );
    return res;
  };

  const updateCustomOrder = async (
    id: string,
    patch: {
      estimatedFee?: number | null;
      deliveryPartnerId?: string | null;
      status?: CustomOrderStatus;
    }
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    if (!supabase) {
      const msg = 'Supabase is not connected.';
      showToast(msg);
      return { ok: false, errorMessage: msg };
    }

    const res = await updateCustomOrderInSupabase(id, patch);
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to update custom request.');
      return res;
    }

    setCustomOrders((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              ...(patch.estimatedFee !== undefined ? { estimatedFee: patch.estimatedFee } : {}),
              ...(patch.deliveryPartnerId !== undefined
                ? { deliveryPartnerId: patch.deliveryPartnerId }
                : {}),
              ...(patch.status !== undefined ? { status: patch.status } : {}),
            }
          : c
      )
    );
    showToast('Custom request updated.');
    return { ok: true };
  };

  // Promo Codes (`public.promo_codes`)
  const createPromoCode = async (params: {
    code: string;
    discountType: PromoDiscountType;
    discountValue: number;
    minOrderValue: number;
    maxUses: number | null;
    isActive: boolean;
    firstOrderOnly: boolean;
  }): Promise<{ ok: boolean; data?: PromoCode; errorMessage?: string }> => {
    const res = await createPromoCodeInSupabase(params);
    if (!res.ok || !res.data) {
      showToast(res.errorMessage || 'Could not save promo code.');
      return res;
    }
    const saved = res.data;
    setPromoCodes((prev) => {
      const exists = prev.some((p) => p.code === saved.code);
      return exists ? prev.map((p) => (p.code === saved.code ? saved : p)) : [saved, ...prev];
    });
    showToast(`Promo code ${saved.code} saved!`);
    return res;
  };

  const togglePromoCode = async (
    code: string
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    const existing = promoCodes.find((p) => p.code === code);
    const nextActive = existing ? !existing.isActive : true;
    const res = await togglePromoCodeActiveInSupabase(code, nextActive);
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to toggle promo code.');
      return res;
    }
    setPromoCodes((prev) =>
      prev.map((p) => (p.code === code ? { ...p, isActive: nextActive } : p))
    );
    showToast(nextActive ? `Promo ${code} ACTIVATED` : `Promo ${code} DEACTIVATED`);
    return { ok: true };
  };

  const deletePromoCode = async (
    code: string
  ): Promise<{ ok: boolean; errorMessage?: string }> => {
    const res = await deletePromoCodeInSupabase(code);
    if (!res.ok) {
      showToast(res.errorMessage || 'Failed to delete promo code.');
      return res;
    }
    setPromoCodes((prev) => prev.filter((p) => p.code !== code));
    showToast(`Promo ${code} deleted.`);
    return { ok: true };
  };

  const validatePromoCode = useCallback(
    async (params: {
      code: string;
      subtotal: number;
      deliveryFee: number;
      customerPhone?: string;
    }): Promise<PromoValidationResult> => {
      return validatePromoCodeInSupabase(params);
    },
    []
  );

  // 2-Step Auth helpers
  const isPhoneVerified = (phone: string) => {
    const clean = phone.replace(/\D/g, '');
    if (clean.length === 10 && security.verifiedPhone === clean) return true;
    return Boolean(authUser && clean.length === 10);
  };

  // 2-Step Verification is disabled — checkout places orders directly without OTP/PIN gate
  const needsOtpForOrder = (_phone: string) => false;

  const requestTwoStepVerification = (challenge: TwoStepChallenge) => {
    setActiveChallenge(challenge);
  };

  const closeTwoStepChallenge = () => setActiveChallenge(null);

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
      setSavedCustomer((prev) => ({ ...prev, phone: prev.phone || cleanPhone }));
    }
    setActiveChallenge(null);
    showToast(`Verified: ${isPhone ? `+91 ${cleanPhone}` : verifiedIdentifier}`);
    if (callback) callback(verifiedIdentifier);
  };

  const signOutAuth = async () => {
    if (supabase) await supabase.auth.signOut();
    setAuthUser(null);
    setUserProfile(null);
    setIsRoleLoading(false);
    setCustomers([]);
    setCustomerRatings([]);
    setUserProfiles([]);
    setUserAddresses([]);
    setCustomOrders([]);
    setPartnerRegistrations([]);
    setOrders([]);
    setSecurity((prev) => ({ ...prev, verifiedPhone: null, verifiedAt: null }));
    showToast('Signed out.');
  };

  const clearVerifiedSession = async () => {
    await signOutAuth();
  };

  const toggleTwoStepEnabled = () => {
    setSecurity((prev) => ({ ...prev, twoStepEnabled: !prev.twoStepEnabled }));
  };

  const toggleRequireOtpEveryOrder = () => {
    setSecurity((prev) => ({ ...prev, requireOtpEveryOrder: !prev.requireOtpEveryOrder }));
  };

  const updateSecurityPin = (pin: string | null) => {
    setSecurity((prev) => ({ ...prev, securityPin: pin }));
    showToast(pin ? '4-digit Security PIN saved!' : 'Security PIN removed.');
  };

  const openAccountVerification = () => {
    const purpose: TwoStepPurpose = 'account';
    requestTwoStepVerification({
      phone: security.verifiedPhone || savedCustomer.phone || '',
      purpose,
      allowEditPhone: true,
      onSuccess: () => { },
    });
  };

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang: (next) => setLangState(next),
        toggleLang: () => setLangState((prev) => (prev === 'en' ? 'hi' : 'en')),
        locations,
        stores,
        activeCafeStore,
        selectedCafeStoreId,
        selectCafeStore,
        products,
        deliveryPartners,
        customers,
        userProfiles,
        partnerRegistrations,
        customerRatings,
        appSettings,
        defaultLocationId,
        isLoadingCatalog,
        catalogSource,
        getLocationById,
        getCustomerByPhone,
        checkCustomerDefaulter,
        selectedVillageId,
        hasChosenVillage,
        currentVillage,
        selectVillage,
        customerGpsCoords,
        setCustomerGpsCoords,
        isDeliveryLocationDetermined,
        deliveryDistanceKm,
        computeDeliveryQuote,
        isVillageModalOpen,
        setVillageModalOpen,
        activeTab,
        setActiveTab,
        searchQuery,
        setSearchQuery,
        cart,
        addToCart,
        decrementCart,
        getItemQty,
        clearCart,
        reorderFromOrder,
        cartCount,
        cartSubtotal,
        deliveryFee,
        grandTotal,
        orders,
        latestIncomingOrder,
        dismissIncomingOrder: () => setLatestIncomingOrder(null),
        isSubmittingOrder,
        activeTrackerOrderId,
        setActiveTrackerOrderId,
        placeCartOrder,
        updateOrderStatus,
        deliveryPartnerUpdateStatus,
        assignOrderDeliveryPartner,
        assignOrderStore,
        updateOrderPaymentStatus,
        refreshOrdersFromSupabase,
        rateDeliveryBoy,
        submitDeliveryCustomerRating,
        toggleCustomerDefaulter,
        activeCafeCoords,
        toggleGlobalFreeDelivery,
        updateCafeLocation,
        updateUserPrivileges,
        submitPartnerRegistration,
        reviewPartnerRegistration,
        refreshAdminData,
        toggleStoreOpen,
        saveStore,
        removeCafe,
        saveProduct,
        deleteProduct,
        toggleProductStock,
        saveDeliveryPartner,
        deleteDeliveryPartner,
        toast,
        showToast,
        savedCustomer,
        updateSavedCustomerProfile,
        userAddresses,
        isLoadingAddresses,
        saveUserAddress,
        setDefaultUserAddress,
        deleteUserAddress,
        customOrders,
        submitCustomOrder,
        updateCustomOrder,
        refreshCustomOrdersFromSupabase,
        promoCodes,
        createPromoCode,
        togglePromoCode,
        deletePromoCode,
        validatePromoCode,
        refreshPromoCodesFromSupabase,
        authUser,
        isAuthLoading,
        userProfile,
        isRoleLoading,
        refreshUserProfile,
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
