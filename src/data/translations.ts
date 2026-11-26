import { Language } from '../types';

export const UI_TEXT = {
  brandName: { en: 'Asho', hi: 'अशो' },
  brandTagline: {
    en: 'Town & Village 20-Min Delivery',
    hi: 'कस्बे व गाँव की 20-मिनट डिलीवरी',
  },
  deliveringTo: { en: 'Delivering to', hi: 'डिलीवरी स्थान' },
  selectVillageTitle: {
    en: 'Select Your Village / Area',
    hi: 'अपना गाँव / इलाका चुनें',
  },
  selectVillageSubtitle: {
    en: 'We automatically connect you to the nearest local shops for ultra-fast delivery.',
    hi: 'तेज़ डिलीवरी के लिए हम आपको आपके सबसे नज़दीकी लोकल दुकानों से जोड़ते हैं।',
  },
  searchPlaceholder: {
    en: 'Search atta, dolo, samosa, kurta...',
    hi: 'आटा, डोलो, समोसा, कुर्ता खोजें...',
  },
  photoBannerBadge: {
    en: 'FASTEST WAY TO ORDER',
    hi: 'ऑर्डर का सबसे आसान तरीका',
  },
  photoBannerTitle: {
    en: 'Order via Photo (Parchi / Prescription)',
    hi: 'फोटो से ऑर्डर करें (किराना पर्ची / दवाई पर्चा)',
  },
  photoBannerDesc: {
    en: 'Click a photo of your handwritten list or doctor prescription. Nearest mapped store packs & delivers!',
    hi: 'हाथ से लिखी पर्ची या डॉक्टर के पर्चे की फोटो भेजें — नज़दीकी दुकान तुरंत पैक करके भेजेगी!',
  },
  photoBannerCta: {
    en: 'Upload Photo Now',
    hi: 'फोटो अपलोड करें',
  },
  shopByCategory: { en: 'Shop by Category', hi: 'कैटेगरी चुनें' },
  mappedStoresTitle: {
    en: 'Mapped Nearest Stores for Your Village',
    hi: 'आपके गाँव की नज़दीकी पार्टनर दुकानें',
  },
  bestsellersTitle: {
    en: 'Daily Essentials & Bestsellers',
    hi: 'रोज़मर्रा व सबसे ज़्यादा बिकने वाले सामान',
  },
  viewAll: { en: 'See All', hi: 'सभी देखें' },
  add: { en: 'ADD', hi: 'जोड़ें' },
  fulfilledBy: { en: 'Fulfilled by', hi: 'सप्लाई दुकान' },
  away: { en: 'away', hi: 'दूर' },
  openNow: { en: 'Open', hi: 'खुली है' },
  verified: { en: 'Verified Local', hi: 'भरोसेमंद दुकान' },
  rxNote: {
    en: 'Need prescription medicines urgently? Upload doctor slip directly!',
    hi: 'क्या तुरंत पर्चे वाली दवाई चाहिए? डॉक्टर का पर्चा सीधे अपलोड करें!',
  },
  uploadRxBtn: { en: 'Upload Prescription', hi: 'पर्चा अपलोड करें' },
  // Bottom Nav
  navHome: { en: 'Home', hi: 'होम' },
  navCategories: { en: 'Categories', hi: 'कैटेगरी' },
  navPhoto: { en: 'Photo Order', hi: 'पर्ची ऑर्डर' },
  navCart: { en: 'Cart', hi: 'कार्ट' },
  navAccount: { en: 'Account', hi: 'अकाउंट' },
  // Cart & Checkout
  yourCart: { en: 'Your Cart & Checkout', hi: 'आपका कार्ट व चेकआउट' },
  emptyCartTitle: { en: 'Your cart is empty', hi: 'आपका कार्ट खाली है' },
  emptyCartDesc: {
    en: 'Add groceries, urgent medicines, hot food, or clothes from your village stores.',
    hi: 'अपने गाँव की नज़दीकी दुकानों से किराना, दवाई, खाना या कपड़े जोड़ें।',
  },
  startShopping: { en: 'Explore Stores', hi: 'सामान देखें' },
  billDetails: { en: 'Bill Summary', hi: 'बिल का विवरण' },
  itemsSubtotal: { en: 'Items Subtotal', hi: 'सामान का कुल दाम' },
  deliveryCharge: { en: 'Delivery Charge', hi: 'डिलीवरी शुल्क' },
  free: { en: 'FREE', hi: 'फ्री' },
  freeDeliveryHint: {
    en: 'Add ₹{amount} more for FREE delivery',
    hi: '₹{amount} का और सामान जोड़ें — डिलीवरी फ्री!',
  },
  grandTotal: { en: 'Grand Total', hi: 'कुल देय राशि' },
  deliveryDetails: { en: 'Delivery Details', hi: 'डिलीवरी का पता व जानकारी' },
  fullName: { en: 'Your Name', hi: 'आपका नाम' },
  phoneLabel: { en: 'Mobile Number (10 digits)', hi: 'मोबाइल नंबर (10 अंक)' },
  villageLabel: { en: 'Village / Area', hi: 'गाँव / इलाका' },
  landmarkLabel: {
    en: 'House / Gali / Landmark',
    hi: 'मकान / गली / नज़दीकी पहचान (मंदिर, चौराहा आदि)',
  },
  paymentMode: { en: 'Payment Mode', hi: 'भुगतान का तरीका' },
  codTitle: { en: 'Cash on Delivery (COD)', hi: 'कैश ऑन डिलीवरी (नकद)' },
  codDesc: { en: 'Pay cash when rider arrives', hi: 'सामान मिलने पर नकद दें' },
  upiTitle: { en: 'UPI (PhonePe / GPay / Paytm)', hi: 'यूपीआई (PhonePe / GPay)' },
  upiDesc: { en: 'Scan QR or pay via UPI on delivery', hi: 'डिलीवरी पर QR स्कैन करें या UPI भेजें' },
  placeOrderBtn: { en: 'Place Order Now', hi: 'ऑर्डर कन्फर्म करें' },
  whatsappDispatchBtn: {
    en: 'Send WhatsApp Order Summary',
    hi: 'WhatsApp पर ऑर्डर भेजें',
  },
  // Tracker
  liveOrderTracker: { en: 'Live Order Tracker', hi: 'लाइव ऑर्डर स्टेटस' },
  stagePlaced: { en: 'Order Placed', hi: 'ऑर्डर प्राप्त हुआ' },
  stagePacked: { en: 'Packed at Local Store', hi: 'लोकल दुकान पर पैक हुआ' },
  stageOut: { en: 'Out for Delivery', hi: 'डिलीवरी के लिए निकला' },
  stageDelivered: { en: 'Delivered', hi: 'सफलतापूर्वक डिलीवर' },
  assignedRider: { en: 'Assigned Local Rider', hi: 'नियुक्त डिलीवरी पार्टनर' },
  simulateNextStage: { en: 'Simulate Next Stage →', hi: 'अगला स्टेटस देखें (डेमो) →' },
  // Partner onboarding
  partnerSectionTitle: { en: 'Grow With Asho (Partner Onboarding)', hi: 'अशो से जुड़ें (पार्टनर बनें)' },
  registerShopTab: { en: 'Register Your Shop', hi: 'अपनी दुकान जोड़ें' },
  joinDeliveryTab: { en: 'Join as Delivery Boy', hi: 'डिलीवरी पार्टनर बनें' },
  submitApplication: { en: 'Submit Registration', hi: 'रजिस्ट्रेशन भेजें' },
} as const;

export function t(key: keyof typeof UI_TEXT, lang: Language): string {
  return UI_TEXT[key][lang];
}
