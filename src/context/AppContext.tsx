import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  AppTab,
  CartItem,
  CategoryId,
  DeliveryPartnerApplication,
  Language,
  Order,
  OrderStage,
  PaymentMode,
  SecurityState,
  ShopRegistration,
  TwoStepChallenge,
  TwoStepPurpose,
  Village,
} from '../types';
import {
  DEFAULT_LOCATION_ID,
  getMappedStore,
  getVillageById,
  isValidLocationId,
} from '../data/locations';
import { PRODUCTS } from '../data/catalog';

interface CheckoutPayload {
  customerName: string;
  customerPhone: string;
  villageId: string;
  landmark: string;
  paymentMode: PaymentMode;
}

interface PhotoOrderPayload extends CheckoutPayload {
  orderKind: 'kirana_parchi' | 'rx_prescription';
  imageDataUrl: string;
  fileName: string;
  note: string;
}

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;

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
  activeTrackerOrderId: string | null;
  setActiveTrackerOrderId: (id: string | null) => void;
  placeCartOrder: (payload: CheckoutPayload) => Order;
  placePhotoOrder: (payload: PhotoOrderPayload) => Order;
  advanceOrderStage: (orderId: string) => void;

  shopRegistrations: ShopRegistration[];
  deliveryApplications: DeliveryPartnerApplication[];
  registerShop: (data: Omit<ShopRegistration, 'id' | 'submittedAt'>) => ShopRegistration;
  applyDeliveryPartner: (
    data: Omit<DeliveryPartnerApplication, 'id' | 'submittedAt'>
  ) => DeliveryPartnerApplication;

  toast: string | null;
  showToast: (msg: string) => void;

  savedCustomer: { name: string; phone: string; landmark: string };

  // 2-Step Verification & Security
  security: SecurityState;
  activeChallenge: TwoStepChallenge | null;
  isPhoneVerified: (phone: string) => boolean;
  needsOtpForOrder: (phone: string) => boolean;
  requestTwoStepVerification: (challenge: TwoStepChallenge) => void;
  closeTwoStepChallenge: () => void;
  completeTwoStepVerification: (verifiedPhone: string) => void;
  toggleTwoStepEnabled: () => void;
  toggleRequireOtpEveryOrder: () => void;
  updateSecurityPin: (pin: string | null) => void;
  clearVerifiedSession: () => void;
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

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => safeRead<Language>(STORAGE_KEYS.lang, 'en'));
  const [storedVillage, setStoredVillage] = useState<string | null>(() => {
    const saved = safeRead<string | null>(STORAGE_KEYS.village, null);
    return isValidLocationId(saved) ? saved : null;
  });
  const [isVillageModalOpen, setVillageModalOpen] = useState<boolean>(() => !storedVillage);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [cart, setCart] = useState<CartItem[]>(() => safeRead<CartItem[]>(STORAGE_KEYS.cart, []));
  const [orders, setOrders] = useState<Order[]>(() => safeRead<Order[]>(STORAGE_KEYS.orders, []));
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
  const [activeChallenge, setActiveChallenge] = useState<TwoStepChallenge | null>(null);

  const [toast, setToast] = useState<string | null>(null);

  const selectedVillageId = storedVillage ?? DEFAULT_LOCATION_ID;
  const hasChosenVillage = storedVillage !== null;
  const currentVillage = useMemo(() => getVillageById(selectedVillageId), [selectedVillageId]);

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
    const v = getVillageById(villageId);
    showToast(
      lang === 'hi'
        ? `${v.name.hi} की नज़दीकी दुकानें जुड़ गईं (${v.etaRange})`
        : `Mapped nearest stores for ${v.name.en} (${v.etaRange})`
    );
  };

  const openCategory = (cat: CategoryId | 'all') => {
    setSelectedCategory(cat);
    setActiveTab('categories');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
      const product = PRODUCTS.find((p) => p.id === item.productId);
      if (product) {
        count += item.quantity;
        subtotal += product.price * item.quantity;
      }
    }
    return { cartCount: count, cartSubtotal: subtotal };
  }, [cart]);

  const deliveryFee =
    cartSubtotal === 0
      ? 0
      : cartSubtotal >= currentVillage.freeDeliveryAbove
      ? 0
      : currentVillage.deliveryFee;

  const grandTotal = cartSubtotal + deliveryFee;
  const amountForFreeDelivery = Math.max(0, currentVillage.freeDeliveryAbove - cartSubtotal);

  const placeCartOrder = (payload: CheckoutPayload): Order => {
    const village = getVillageById(payload.villageId);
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
        const prod = PRODUCTS.find((p) => p.id === ci.productId);
        if (!prod) return null;
        const mappedStore = getMappedStore(village.id, prod.category);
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
      stage: 'placed',
      stageTimestamps: { placed: nowTimeString() },
      items,
      subtotal,
      deliveryFee: fee,
      total: subtotal + fee,
      etaRange: village.etaRange,
      rider: village.defaultRider,
    };

    setOrders((prev) => [newOrder, ...prev]);
    setCart([]);
    setActiveTrackerOrderId(newOrder.id);
    showToast(
      lang === 'hi'
        ? `ऑर्डर ${newOrder.id} कन्फर्म हो गया!`
        : `Order ${newOrder.id} placed successfully!`
    );
    return newOrder;
  };

  const placePhotoOrder = (payload: PhotoOrderPayload): Order => {
    const village = getVillageById(payload.villageId);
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
    const mappedStore = getMappedStore(village.id, category);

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
      stage: 'placed',
      stageTimestamps: { placed: nowTimeString() },
      items: [],
      subtotal: 0,
      deliveryFee: village.deliveryFee,
      total: 0,
      etaRange: payload.orderKind === 'rx_prescription' ? '15–20 mins (Urgent)' : village.etaRange,
      rider: village.defaultRider,
      photoOrder: {
        orderKind: payload.orderKind,
        imageDataUrl: payload.imageDataUrl,
        fileName: payload.fileName,
        note: payload.note,
        storeId: mappedStore.id,
        storeName: mappedStore.name,
        storePhone: mappedStore.phone,
      },
    };

    setOrders((prev) => [newOrder, ...prev]);
    setActiveTrackerOrderId(newOrder.id);
    showToast(
      lang === 'hi'
        ? `पर्ची ऑर्डर ${newOrder.id} नज़दीकी दुकान पर भेज दिया गया!`
        : `Photo order ${newOrder.id} routed to ${mappedStore.name.en}!`
    );
    return newOrder;
  };

  const advanceOrderStage = (orderId: string) => {
    const flow: OrderStage[] = ['placed', 'packed', 'out_for_delivery', 'delivered'];
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const currentIndex = flow.indexOf(order.stage);
        if (currentIndex < 0 || currentIndex >= flow.length - 1) return order;
        const nextStage = flow[currentIndex + 1];
        return {
          ...order,
          stage: nextStage,
          stageTimestamps: {
            ...order.stageTimestamps,
            [nextStage]: nowTimeString(),
          },
        };
      })
    );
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
    return clean.length === 10 && security.verifiedPhone === clean;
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

  const completeTwoStepVerification = (verifiedPhone: string) => {
    const callback = activeChallenge?.onSuccess;
    setSecurity((prev) => ({
      ...prev,
      verifiedPhone,
      verifiedAt: nowTimeString(),
    }));
    setSavedCustomer((prev) => ({
      ...prev,
      phone: prev.phone || verifiedPhone,
    }));
    setActiveChallenge(null);
    showToast(
      lang === 'hi'
        ? `+91 ${verifiedPhone} का 2-स्टेप वेरिफिकेशन पूरा हुआ!`
        : `2-Step Verification complete for +91 ${verifiedPhone}!`
    );
    if (callback) callback(verifiedPhone);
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

  const clearVerifiedSession = () => {
    setSecurity((prev) => ({
      ...prev,
      verifiedPhone: null,
      verifiedAt: null,
    }));
    showToast(
      lang === 'hi'
        ? 'वेरिफाइड सेशन लॉक हो गया। अगले ऑर्डर पर OTP लगेगा।'
        : 'Verified session cleared. Next order will require OTP.'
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
        activeTrackerOrderId,
        setActiveTrackerOrderId,
        placeCartOrder,
        placePhotoOrder,
        advanceOrderStage,
        shopRegistrations,
        deliveryApplications,
        registerShop,
        applyDeliveryPartner,
        toast,
        showToast,
        savedCustomer,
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
