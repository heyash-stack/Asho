import { Language } from '../types';

export const UI_TEXT = {
  brandName: { en: 'Asho', hi: 'अशो' },
  brandTagline: {
    en: 'Fast Local Cafe Delivery',
    hi: 'तेज़ लोकल कैफ़े डिलीवरी',
  },
  deliveringTo: { en: 'Live Delivery Location', hi: 'लाइव डिलीवरी लोकेशन' },
  detectLocationBtn: { en: 'Detect Live Location', hi: 'लाइव लोकेशन खोजें' },
  searchPlaceholder: {
    en: 'Search chai, momos, burger...',
    hi: 'चाय, मोमोज़, बर्गर खोजें...',
  },
  add: { en: 'ADD', hi: 'जोड़ें' },
  openNow: { en: 'Open', hi: 'खुला है' },
  verified: { en: 'Verified Local', hi: 'भरोसेमंद' },
  navHome: { en: 'Home', hi: 'होम' },
  navCart: { en: 'Cart', hi: 'कार्ट' },
  navAccount: { en: 'Account', hi: 'अकाउंट' },
  yourCart: { en: 'Your Cart & Checkout', hi: 'आपका कार्ट व चेकआउट' },
  emptyCartTitle: { en: 'Your cart is empty', hi: 'आपका कार्ट खाली है' },
  emptyCartDesc: {
    en: 'Add hot chai, momos, burgers, and snacks from your favorite local cafe.',
    hi: 'अपने पसंदीदा कैफ़े से गरमा-गरम चाय, मोमोज़, बर्गर और स्नैक्स जोड़ें।',
  },
  startShopping: { en: 'Explore Menu', hi: 'मेन्यू देखें' },
  billDetails: { en: 'Bill Summary', hi: 'बिल का विवरण' },
  itemsSubtotal: { en: 'Items Subtotal', hi: 'सामान का कुल दाम' },
  deliveryCharge: { en: 'Delivery Charge', hi: 'डिलीवरी शुल्क' },
  free: { en: 'FREE', hi: 'फ्री' },
  grandTotal: { en: 'Grand Total', hi: 'कुल देय राशि' },
  deliveryDetails: { en: 'Delivery Details', hi: 'डिलीवरी का पता व जानकारी' },
  fullName: { en: 'Your Name', hi: 'आपका नाम' },
  phoneLabel: { en: 'Mobile Number (10 digits)', hi: 'मोबाइल नंबर (10 अंक)' },
  landmarkLabel: {
    en: 'Landmark / House Details',
    hi: 'मकान / गली / नज़दीकी पहचान (मंदिर, चौराहा आदि)',
  },
  paymentMode: { en: 'Payment Mode', hi: 'भुगतान का तरीका' },
  codTitle: { en: 'Cash on Delivery (COD)', hi: 'कैश ऑन डिलीवरी (नकद)' },
  codDesc: { en: 'Pay cash when rider arrives', hi: 'सामान मिलने पर नकद दें' },
  upiTitle: { en: 'UPI (PhonePe / GPay / Paytm)', hi: 'यूपीआई (PhonePe / GPay)' },
  upiDesc: { en: 'Scan QR or pay via UPI app', hi: 'QR स्कैन करें या UPI ऐप से भुगतान करें' },
  placeOrderBtn: { en: 'Place Order Now', hi: 'ऑर्डर कन्फर्म करें' },
  whatsappDispatchBtn: {
    en: 'Send WhatsApp Order Summary',
    hi: 'WhatsApp पर ऑर्डर भेजें',
  },
  liveOrderTracker: { en: 'Live Order Tracker', hi: 'लाइव ऑर्डर स्टेटस' },
  assignedRider: { en: 'Assigned Delivery Partner', hi: 'नियुक्त डिलीवरी पार्टनर' },
} as const;

export function t(key: keyof typeof UI_TEXT, lang: Language): string {
  return UI_TEXT[key][lang];
}
