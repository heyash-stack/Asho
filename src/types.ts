export type Language = 'en' | 'hi';

export type CategoryId = 'kirana' | 'medicines' | 'food' | 'fashion';

export type AppTab = 'home' | 'categories' | 'photo' | 'cart' | 'account';

export type OrderStage = 'placed' | 'packed' | 'out_for_delivery' | 'delivered';

export type PaymentMode = 'cod' | 'upi';

export type PaymentStatus = 'cod_pending' | 'pending' | 'upi_initiated' | 'paid';

export interface BilingualText {
  en: string;
  hi: string;
}

export interface Village {
  id: string;
  name: BilingualText;
  areaTag: BilingualText;
  pincode: string;
  etaRange: string;
  deliveryFee: number;
  freeDeliveryAbove: number;
  hubName: BilingualText;
  mappedStores: Record<CategoryId, string>; // Maps each category to the nearest partner Store ID
  defaultRider: {
    name: string;
    phone: string;
    vehicle: BilingualText;
  };
}

export interface Store {
  id: string;
  category: CategoryId;
  name: BilingualText;
  ownerName: string;
  address: BilingualText;
  phone: string;
  whatsapp: string;
  rating: number;
  reviewsCount: number;
  etaMins: string;
  distanceByVillage: Record<string, string>; // e.g., { "town-center": "0.4 km" }
  isOpen: boolean;
  verified: boolean;
  badge?: BilingualText;
}

export interface Product {
  id: string;
  category: CategoryId;
  name: BilingualText;
  unit: BilingualText;
  price: number;
  mrp: number;
  emoji: string;
  bgTint: string;
  tag?: BilingualText;
  isUrgent?: boolean;
  rxRequired?: boolean;
  isBestseller?: boolean;
  inStock?: boolean;
  searchKeywords: string[];
}

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface OrderItemSnapshot {
  productId: string;
  name: BilingualText;
  unit: BilingualText;
  price: number;
  quantity: number;
  category: CategoryId;
  storeId: string;
  storeName: BilingualText;
  storePhone: string;
}

export interface Order {
  id: string;
  createdAt: string;
  type: 'cart' | 'photo';
  villageId: string;
  villageName: BilingualText;
  customerName: string;
  customerPhone: string;
  landmark: string;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  upiRef?: string;
  stage: OrderStage;
  stageTimestamps: Partial<Record<OrderStage, string>>;
  items: OrderItemSnapshot[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  etaRange: string;
  rider: {
    name: string;
    phone: string;
    vehicle: BilingualText;
  };
  // Photo order specific fields
  photoOrder?: {
    orderKind: 'kirana_parchi' | 'rx_prescription';
    imageDataUrl: string;
    publicImageUrl?: string;
    storagePath?: string;
    fileName: string;
    note: string;
    storeId: string;
    storeName: BilingualText;
    storePhone: string;
  };
}

export interface ShopRegistration {
  id: string;
  submittedAt: string;
  shopName: string;
  ownerName: string;
  phone: string;
  villageId: string;
  category: CategoryId;
  landmark: string;
}

export interface DeliveryPartnerApplication {
  id: string;
  submittedAt: string;
  fullName: string;
  phone: string;
  villageId: string;
  vehicle: 'bike' | 'scooter' | 'cycle' | 'erickshaw';
  shift: 'full_time' | 'part_time';
}

export type TwoStepPurpose = 'account' | 'order' | 'photo_order' | 'partner';

export interface SecurityState {
  twoStepEnabled: boolean;
  requireOtpEveryOrder: boolean;
  verifiedPhone: string | null;
  verifiedAt: string | null;
  securityPin: string | null; // Optional 4-digit 2nd-factor PIN
}

export interface TwoStepChallenge {
  phone: string;
  purpose: TwoStepPurpose;
  allowEditPhone?: boolean;
  onSuccess: (verifiedIdentifier: string) => void;
}
