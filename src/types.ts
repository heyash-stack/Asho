export type Language = 'en' | 'hi';

export type UserRole = 'customer' | 'shop_owner' | 'delivery_partner' | 'admin';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface UserAddress {
  id: string;
  userId: string;
  villageName: string;
  landmark: string;
  instructions?: string | null;
  lat?: number | null;
  lng?: number | null;
  isDefault: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserProfile {
  id: string;
  email?: string | null;
  phone?: string | null;
  fullName?: string | null;
  role: UserRole;
  storeId?: string | null;
  deliveryPartnerId?: string | null;
  codEnabled: boolean;
  freeDeliveryEnabled: boolean;
  referralCode?: string | null;
  referredBy?: string | null;
  walletBalance: number;
  createdAt?: string;
}

export interface AppSettings {
  freeDeliveryEnabled: boolean;
  deliveryRatePerKm: number;
  minDeliveryFee: number;
  cafeLat: number;
  cafeLng: number;
}

export type PartnerRegistrationType = 'shop_owner' | 'delivery_partner';
export type PartnerRegistrationStatus = 'pending' | 'approved' | 'rejected';

export interface PartnerRegistration {
  id: string;
  userId?: string | null;
  partnerType: PartnerRegistrationType;
  fullName: string;
  phone: string;
  email?: string | null;
  cafeName?: string | null;
  cafeAddress?: string | null;
  vehicleType?: string | null;
  vehicleNumber?: string | null;
  notes?: string | null;
  status: PartnerRegistrationStatus;
  adminNote?: string | null;
  createdAt: string;
  reviewedAt?: string | null;
}

export type CategoryId = 'kirana' | 'medicines' | 'food' | 'fashion';

export type CafeMenuCategory = 'Beverages' | 'Snacks' | 'Fast Food' | 'Cold Drinks' | 'Combos';

export type AppTab = 'home' | 'menu' | 'cart' | 'account';

export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'picked_up'
  | 'delivered'
  | 'cancelled';

export type CustomOrderStatus =
  | 'pending'
  | 'confirmed'
  | 'assigned'
  | 'picked_up'
  | 'delivered'
  | 'cancelled';

export interface CustomOrder {
  id: string;
  userId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  pickupLocation: string;
  itemDescription: string;
  imageUrl?: string | null;
  deliveryAddress: string;
  estimatedFee?: number | null;
  deliveryPartnerId?: string | null;
  status: CustomOrderStatus;
  createdAt: string;
}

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
  latitude?: number;
  longitude?: number;
  distanceKm?: number;
  hubName: BilingualText;
  mappedStores: Record<CategoryId, string>;
  defaultRider: {
    name: string;
    phone: string;
    vehicle: BilingualText;
  };
}

export interface Store {
  id: string;
  cafeId?: string;
  category: string;
  name: BilingualText;
  area?: string;
  ownerName: string;
  ownerEmail?: string;
  address: BilingualText;
  phone: string;
  whatsapp: string;
  rating: number;
  reviewsCount: number;
  etaMins: string;
  distanceByVillage: Record<string, string>;
  latitude?: number;
  longitude?: number;
  isOpen: boolean;
  verified: boolean;
  badge?: BilingualText;
}

export interface Product {
  id: string;
  storeId: string;
  category: string; // e.g., 'Beverages', 'Snacks', 'Fast Food', 'Cold Drinks'
  name: BilingualText;
  unit: BilingualText;
  price: number;
  mrp: number;
  emoji: string;
  imageUrl?: string;
  bgTint: string;
  tag?: BilingualText;
  isBestseller?: boolean;
  inStock: boolean;
  searchKeywords: string[];
}

export interface DeliveryPartner {
  id: string;
  name: string;
  phone: string;
  avgRating: number;
  totalRatings: number;
  isActive: boolean;
  createdAt?: string;
}

export interface CustomerProfile {
  phone: string;
  name: string;
  avgRating: number;
  totalRatings: number;
  isDefaulter: boolean;
  defaulterReason?: string | null;
  codEnabled: boolean;
  freeDeliveryEnabled: boolean;
  updatedAt?: string;
}

export interface CustomerRating {
  id: string;
  orderId: string;
  customerPhone: string;
  deliveryPartnerId: string;
  rating: number;
  reason: string;
  createdAt: string;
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
  category: string;
  storeId: string;
  storeName: BilingualText;
  storePhone: string;
}

export type PromoDiscountType = 'flat' | 'percentage' | 'free_delivery';

export interface PromoCode {
  code: string;
  discountType: PromoDiscountType;
  discountValue: number;
  minOrderValue: number;
  maxUses: number | null;
  currentUses: number;
  isActive: boolean;
  firstOrderOnly: boolean;
  createdAt?: string;
}

export interface PromoValidationResult {
  valid: boolean;
  code?: string;
  discountType?: PromoDiscountType;
  discountValue?: number;
  discountAmount: number;
  minOrderValue?: number;
  firstOrderOnly?: boolean;
  message: string;
}

export interface Order {
  id: string;
  createdAt: string;
  createdAtIso?: string;
  storeId: string;
  storeName: BilingualText;
  storePhone: string;
  deliveryPartnerId?: string | null;
  villageId: string;
  villageName: BilingualText;
  customerName: string;
  customerPhone: string;
  landmark: string;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  upiRef?: string;
  paymentProofUrl?: string;
  status: OrderStatus;
  stageTimestamps: Partial<Record<OrderStatus, string>>;
  items: OrderItemSnapshot[];
  subtotal: number;
  deliveryFee: number;
  distanceKm?: number | null;
  customerLat?: number | null;
  customerLng?: number | null;
  freeDeliveryApplied?: boolean;
  promoCode?: string | null;
  discountAmount?: number;
  walletUsed?: number;
  scheduledFor?: string | null;
  total: number;
  etaRange: string;
  rider?: {
    id?: string;
    name: string;
    phone: string;
  } | null;
  deliveryBoyRating?: number | null;
  deliveryBoyFeedback?: string | null;
}

export type TwoStepPurpose = 'account' | 'order';

export interface SecurityState {
  twoStepEnabled: boolean;
  requireOtpEveryOrder: boolean;
  verifiedPhone: string | null;
  verifiedAt: string | null;
  securityPin: string | null;
}

export interface TwoStepChallenge {
  phone: string;
  purpose: TwoStepPurpose;
  allowEditPhone?: boolean;
  onSuccess: (verifiedIdentifier: string) => void;
}
