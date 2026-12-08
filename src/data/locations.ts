import { CategoryId, Store, Village } from '../types';

/**
 * ============================================================================
 * CENTRALIZED SERVICE AREAS & PARTNER STORE CONFIGURATION
 * ============================================================================
 * Update default location, real store names, owner names, ETAs, and WhatsApp
 * numbers right here. Every screen, dropdown, checkout, and WhatsApp dispatch
 * across the entire app reads directly from this single file.
 */

/** Default selected location ID (change to any id from LOCATIONS below) */
export const DEFAULT_LOCATION_ID = 'awala-kot';

/** Fallback central dispatch WhatsApp number (91 + 10-digit mobile number) */
export const DEFAULT_DISPATCH_WHATSAPP = '917037313650';

/**
 * Local Partner Stores mapped to the 13 service areas.
 * Replace placeholder `phone` & `whatsapp` values with real store numbers.
 */
export const STORES: Record<string, Store> = {
  // ================= KIRANA & DAILY NEEDS =================
  'store-kirana-awala-kot': {
    id: 'store-kirana-awala-kot',
    category: 'kirana',
    name: { en: 'Awala Kot Super Kirana Store', hi: 'अवला कोट सुपर किराना स्टोर' },
    ownerName: 'Rajesh Joshi',
    address: { en: 'Main Market, Awala Kot', hi: 'मेन मार्केट, अवला कोट' },
    phone: '7037313650',
    whatsapp: '917037313650',
    rating: 4.8,
    reviewsCount: 246,
    etaMins: '15–20 mins',
    distanceByVillage: {
      'awala-kot': '0.4 km',
      dohniya: '1.6 km',
      nauda: '2.0 km',
    },
    isOpen: true,
    verified: true,
    badge: { en: 'Primary Hub', hi: 'मुख्य हब' },
  },
  'store-kirana-bajuniya-haldu': {
    id: 'store-kirana-bajuniya-haldu',
    category: 'kirana',
    name: { en: 'Bajuniya Haldu Kirana & Provision', hi: 'बजुनिया हल्दू किराना एंड प्रोविज़न' },
    ownerName: 'Mahesh Bisht',
    address: { en: 'Bajuniya Haldu Chauraha', hi: 'बजुनिया हल्दू चौराहा' },
    phone: '7037313650',
    whatsapp: '917037313650',
    rating: 4.7,
    reviewsCount: 184,
    etaMins: '15–25 mins',
    distanceByVillage: {
      'bajuniya-haldu': '0.5 km',
      chandpur: '1.5 km',
      patliya: '2.1 km',
    },
    isOpen: true,
    verified: true,
    badge: { en: 'Fresh Daily', hi: 'रोज़ ताज़ा' },
  },
  'store-kirana-pandey-gaon': {
    id: 'store-kirana-pandey-gaon',
    category: 'kirana',
    name: { en: 'Pandey Gaon Mart & Ration Kendra', hi: 'पाण्डे गाँव मार्ट एंड राशन केंद्र' },
    ownerName: 'Harish Pandey',
    address: { en: 'Main Road, Pandey Gaon', hi: 'मेन रोड, पाण्डे गाँव' },
    phone: '7037313650',
    whatsapp: '917037313650',
    rating: 4.8,
    reviewsCount: 210,
    etaMins: '15–22 mins',
    distanceByVillage: {
      'pandey-gaon': '0.4 km',
      'naya-pandey-gaon': '0.9 km',
      nathujala: '1.9 km',
      sonjala: '2.2 km',
    },
    isOpen: true,
    verified: true,
    badge: { en: 'Village Hub', hi: 'गाँव हब' },
  },
  'store-kirana-ginatigaon': {
    id: 'store-kirana-ginatigaon',
    category: 'kirana',
    name: { en: 'Ginatigaon–Taliya General & Kirana', hi: 'गिनतीगाँव–तालिया जनरल एंड किराना' },
    ownerName: 'Suresh Tiwari',
    address: { en: 'Ginatigaon Link Road', hi: 'गिनतीगाँव लिंक रोड' },
    phone: '7037313650',
    whatsapp: '917037313650',
    rating: 4.6,
    reviewsCount: 138,
    etaMins: '18–28 mins',
    distanceByVillage: {
      ginatigaon: '0.6 km',
      syat: '1.7 km',
      taliya: '1.8 km',
    },
    isOpen: true,
    verified: true,
    badge: { en: 'Local Mart', hi: 'लोकल मार्ट' },
  },

  // ================= MEDICINES & HEALTHCARE =================
  'store-med-awala-kot': {
    id: 'store-med-awala-kot',
    category: 'medicines',
    name: { en: 'Awala Kot Jan Aushadhi & Medical Hall', hi: 'अवला कोट जन औषधि एंड मेडिकल हॉल' },
    ownerName: 'Dr. Anil Bhatt (Pharmacist)',
    address: { en: 'Awala Kot Main Chowk', hi: 'अवला कोट मेन चौक' },
    phone: '7037313650',
    whatsapp: '917037313650',
    rating: 4.9,
    reviewsCount: 315,
    etaMins: '12–18 mins',
    distanceByVillage: {
      'awala-kot': '0.5 km',
      dohniya: '1.7 km',
      nauda: '2.1 km',
      sonjala: '2.4 km',
    },
    isOpen: true,
    verified: true,
    badge: { en: '24x7 Urgent', hi: '24x7 इमरजेंसी' },
  },
  'store-med-bajuniya-haldu': {
    id: 'store-med-bajuniya-haldu',
    category: 'medicines',
    name: { en: 'Himalaya Seva Medical Store', hi: 'हिमालय सेवा मेडिकल स्टोर' },
    ownerName: 'Vikram Rawat',
    address: { en: 'Near Bus Stop, Bajuniya Haldu', hi: 'बस स्टॉप के पास, बजुनिया हल्दू' },
    phone: '7037313650',
    whatsapp: '917037313650',
    rating: 4.8,
    reviewsCount: 192,
    etaMins: '15–20 mins',
    distanceByVillage: {
      'bajuniya-haldu': '0.6 km',
      chandpur: '1.6 km',
      patliya: '2.0 km',
    },
    isOpen: true,
    verified: true,
    badge: { en: 'Fast Rx', hi: 'तेज़ दवाई' },
  },
  'store-med-pandey-gaon': {
    id: 'store-med-pandey-gaon',
    category: 'medicines',
    name: { en: 'Arogya Medical & Pharmacy', hi: 'आरोग्य मेडिकल एंड फार्मेसी' },
    ownerName: 'Pradeep Pandey',
    address: { en: 'Pandey Gaon Bazaar', hi: 'पाण्डे गाँव बाज़ार' },
    phone: '7037313650',
    whatsapp: '917037313650',
    rating: 4.8,
    reviewsCount: 164,
    etaMins: '15–22 mins',
    distanceByVillage: {
      'pandey-gaon': '0.5 km',
      'naya-pandey-gaon': '1.0 km',
      nathujala: '1.8 km',
      ginatigaon: '2.1 km',
      syat: '2.4 km',
      taliya: '2.3 km',
    },
    isOpen: true,
    verified: true,
    badge: { en: 'Genuine Meds', hi: 'असली दवाइयाँ' },
  },

  // ================= FOOD & RESTAURANTS =================
  'store-food-awala-kot': {
    id: 'store-food-awala-kot',
    category: 'food',
    name: { en: 'Devbhoomi Rasoi & Sweets', hi: 'देवभूमि रसोई एंड स्वीट्स' },
    ownerName: 'Ramesh Pant',
    address: { en: 'Main Road, Awala Kot', hi: 'मेन रोड, अवला कोट' },
    phone: '7037313650',
    whatsapp: '917037313650',
    rating: 4.7,
    reviewsCount: 380,
    etaMins: '20–30 mins',
    distanceByVillage: {
      'awala-kot': '0.6 km',
      dohniya: '1.9 km',
      nauda: '2.2 km',
      sonjala: '2.5 km',
    },
    isOpen: true,
    verified: true,
    badge: { en: 'Pure Veg', hi: 'शुद्ध शाकाहारी' },
  },
  'store-food-bajuniya-haldu': {
    id: 'store-food-bajuniya-haldu',
    category: 'food',
    name: { en: 'Bajuniya Family Dhaba & Chaat', hi: 'बजुनिया फैमिली ढाबा एंड चाट' },
    ownerName: 'Dinesh Mehra',
    address: { en: 'Bajuniya Haldu Highway Mod', hi: 'बजुनिया हल्दू हाईवे मोड़' },
    phone: '7037313650',
    whatsapp: '917037313650',
    rating: 4.6,
    reviewsCount: 229,
    etaMins: '20–30 mins',
    distanceByVillage: {
      'bajuniya-haldu': '0.8 km',
      chandpur: '1.8 km',
      patliya: '2.2 km',
    },
    isOpen: true,
    verified: true,
    badge: { en: 'Hot & Fresh', hi: 'गरमा-गरम' },
  },
  'store-food-pandey-gaon': {
    id: 'store-food-pandey-gaon',
    category: 'food',
    name: { en: 'Apna Gaon Bhojnalaya & Snacks', hi: 'अपना गाँव भोजनालय एंड स्नैक्स' },
    ownerName: 'Mohan Upreti',
    address: { en: 'Pandey Gaon Main Chowk', hi: 'पाण्डे गाँव मेन चौक' },
    phone: '7037313650',
    whatsapp: '917037313650',
    rating: 4.6,
    reviewsCount: 194,
    etaMins: '22–32 mins',
    distanceByVillage: {
      'pandey-gaon': '0.7 km',
      'naya-pandey-gaon': '1.2 km',
      nathujala: '2.0 km',
      ginatigaon: '2.3 km',
      syat: '2.6 km',
      taliya: '2.5 km',
    },
    isOpen: true,
    verified: true,
    badge: { en: 'Local Fav', hi: 'गाँव की पसंद' },
  },

  // ================= CLOTHES & FASHION =================
  'store-fashion-awala-kot': {
    id: 'store-fashion-awala-kot',
    category: 'fashion',
    name: { en: 'Vastra Lok Garments & Sarees', hi: 'वस्त्र लोक गारमेंट्स एंड साड़ीज़' },
    ownerName: 'Nitin Agarwal',
    address: { en: 'Kapda Bazaar, Awala Kot', hi: 'कपड़ा बाज़ार, अवला कोट' },
    phone: '7037313650',
    whatsapp: '917037313650',
    rating: 4.6,
    reviewsCount: 176,
    etaMins: '25–35 mins',
    distanceByVillage: {
      'awala-kot': '0.7 km',
      dohniya: '2.0 km',
      nauda: '2.4 km',
      sonjala: '2.7 km',
      'bajuniya-haldu': '2.5 km',
      chandpur: '2.8 km',
      patliya: '3.0 km',
    },
    isOpen: true,
    verified: true,
    badge: { en: 'Easy Exchange', hi: 'आसान एक्सचेंज' },
  },
  'store-fashion-pandey-gaon': {
    id: 'store-fashion-pandey-gaon',
    category: 'fashion',
    name: { en: 'New Fashion Point & Readymade', hi: 'न्यू फैशन पॉइंट एंड रेडीमेड' },
    ownerName: 'Kamal Negi',
    address: { en: 'Main Market, Pandey Gaon', hi: 'मेन मार्केट, पाण्डे गाँव' },
    phone: '7037313650',
    whatsapp: '917037313650',
    rating: 4.5,
    reviewsCount: 142,
    etaMins: '25–38 mins',
    distanceByVillage: {
      'pandey-gaon': '0.8 km',
      'naya-pandey-gaon': '1.3 km',
      nathujala: '2.2 km',
      ginatigaon: '2.5 km',
      syat: '2.9 km',
      taliya: '2.8 km',
    },
    isOpen: true,
    verified: true,
    badge: { en: 'Budget Wear', hi: 'सस्ते दाम' },
  },
};

/**
 * All 13 Active Service Areas & Village-Wise Store Routing Map.
 * Update delivery fees, ETAs, riders, or mapped store IDs here anytime.
 */
export const LOCATIONS: Village[] = [
  {
    id: 'awala-kot',
    name: { en: 'Awala Kot', hi: 'अवला कोट' },
    areaTag: { en: 'Primary Service Hub • Main Market', hi: 'मुख्य सेवा केंद्र • मेन मार्केट' },
    pincode: '263140',
    etaRange: '15–20 mins',
    deliveryFee: 10,
    freeDeliveryAbove: 0,
    latitude: 29.4032,
    longitude: 79.292,
    distanceKm: 1.0,
    hubName: { en: 'Awala Kot Hub', hi: 'अवला कोट हब' },
    mappedStores: {
      kirana: 'store-kirana-awala-kot',
      medicines: 'store-med-awala-kot',
      food: 'store-food-awala-kot',
      fashion: 'store-fashion-awala-kot',
    },
    defaultRider: {
      name: 'Rohit Bisht',
      phone: '7037313650',
      vehicle: { en: 'Hero Splendor Bike', hi: 'बाइक (हीरो स्प्लेंडर)' },
    },
  },
  {
    id: 'bajuniya-haldu',
    name: { en: 'Bajuniya Haldu', hi: 'बजुनिया हल्दू' },
    areaTag: { en: 'Bajuniya Haldu Chauraha & Road', hi: 'बजुनिया हल्दू चौराहा व रोड' },
    pincode: '263140',
    etaRange: '15–25 mins',
    deliveryFee: 25,
    freeDeliveryAbove: 0,
    latitude: 29.3769,
    longitude: 79.276,
    distanceKm: 2.47,
    hubName: { en: 'Bajuniya Haldu Hub', hi: 'बजुनिया हल्दू हब' },
    mappedStores: {
      kirana: 'store-kirana-bajuniya-haldu',
      medicines: 'store-med-bajuniya-haldu',
      food: 'store-food-bajuniya-haldu',
      fashion: 'store-fashion-awala-kot',
    },
    defaultRider: {
      name: 'Deepak Mehra',
      phone: '7037313650',
      vehicle: { en: 'Honda Shine Bike', hi: 'बाइक (होंडा शाइन)' },
    },
  },
  {
    id: 'chandpur',
    name: { en: 'Chandpur', hi: 'चाँदपुर' },
    areaTag: { en: 'Chandpur Village & Link Road', hi: 'चाँदपुर गाँव व लिंक रोड' },
    pincode: '263140',
    etaRange: '18–28 mins',
    deliveryFee: 33,
    freeDeliveryAbove: 0,
    latitude: 29.3724,
    longitude: 79.2685,
    distanceKm: 3.33,
    hubName: { en: 'Bajuniya–Chandpur Hub', hi: 'बजुनिया–चाँदपुर हब' },
    mappedStores: {
      kirana: 'store-kirana-bajuniya-haldu',
      medicines: 'store-med-bajuniya-haldu',
      food: 'store-food-bajuniya-haldu',
      fashion: 'store-fashion-awala-kot',
    },
    defaultRider: {
      name: 'Sandeep Rawat',
      phone: '7037313650',
      vehicle: { en: 'Bajaj Platina Bike', hi: 'बाइक (बजाज प्लैटिना)' },
    },
  },
  {
    id: 'dohniya',
    name: { en: 'Dohniya', hi: 'दोहनिया' },
    areaTag: { en: 'Dohniya Service Zone', hi: 'दोहनिया सेवा क्षेत्र' },
    pincode: '263140',
    etaRange: '18–25 mins',
    deliveryFee: 16,
    freeDeliveryAbove: 0,
    latitude: 29.4074,
    longitude: 79.2995,
    distanceKm: 1.64,
    hubName: { en: 'Awala Kot Hub', hi: 'अवला कोट हब' },
    mappedStores: {
      kirana: 'store-kirana-awala-kot',
      medicines: 'store-med-awala-kot',
      food: 'store-food-awala-kot',
      fashion: 'store-fashion-awala-kot',
    },
    defaultRider: {
      name: 'Rohit Bisht',
      phone: '7037313650',
      vehicle: { en: 'Hero Splendor Bike', hi: 'बाइक (हीरो स्प्लेंडर)' },
    },
  },
  {
    id: 'ginatigaon',
    name: { en: 'Ginatigaon', hi: 'गिनतीगाँव' },
    areaTag: { en: 'Ginatigaon Main Area', hi: 'गिनतीगाँव मुख्य क्षेत्र' },
    pincode: '263140',
    etaRange: '18–28 mins',
    deliveryFee: 33,
    freeDeliveryAbove: 0,
    latitude: 29.3669,
    longitude: 79.305,
    distanceKm: 3.29,
    hubName: { en: 'Ginatigaon Hub', hi: 'गिनतीगाँव हब' },
    mappedStores: {
      kirana: 'store-kirana-ginatigaon',
      medicines: 'store-med-pandey-gaon',
      food: 'store-food-pandey-gaon',
      fashion: 'store-fashion-pandey-gaon',
    },
    defaultRider: {
      name: 'Aman Joshi',
      phone: '7037313650',
      vehicle: { en: 'TVS Sport Bike', hi: 'बाइक (टीवीएस स्पोर्ट)' },
    },
  },
  {
    id: 'nathujala',
    name: { en: 'Nathujala', hi: 'नथूजाला' },
    areaTag: { en: 'Nathujala Service Zone', hi: 'नथूजाला सेवा क्षेत्र' },
    pincode: '263140',
    etaRange: '20–30 mins',
    deliveryFee: 32,
    freeDeliveryAbove: 0,
    latitude: 29.3709,
    longitude: 79.311,
    distanceKm: 3.18,
    hubName: { en: 'Pandey Gaon Hub', hi: 'पाण्डे गाँव हब' },
    mappedStores: {
      kirana: 'store-kirana-pandey-gaon',
      medicines: 'store-med-pandey-gaon',
      food: 'store-food-pandey-gaon',
      fashion: 'store-fashion-pandey-gaon',
    },
    defaultRider: {
      name: 'Vikas Pandey',
      phone: '7037313650',
      vehicle: { en: 'Hero HF Deluxe Bike', hi: 'बाइक (एचएफ डीलक्स)' },
    },
  },
  {
    id: 'nauda',
    name: { en: 'Nauda', hi: 'नौड़ा' },
    areaTag: { en: 'Nauda Village & Approach Road', hi: 'नौड़ा गाँव व मुख्य मार्ग' },
    pincode: '263140',
    etaRange: '20–30 mins',
    deliveryFee: 21,
    freeDeliveryAbove: 0,
    latitude: 29.4114,
    longitude: 79.3,
    distanceKm: 2.07,
    hubName: { en: 'Awala Kot Hub', hi: 'अवला कोट हब' },
    mappedStores: {
      kirana: 'store-kirana-awala-kot',
      medicines: 'store-med-awala-kot',
      food: 'store-food-awala-kot',
      fashion: 'store-fashion-awala-kot',
    },
    defaultRider: {
      name: 'Ravi Tiwari',
      phone: '7037313650',
      vehicle: { en: 'Activa Scooter', hi: 'स्कूटर (एक्टिवा)' },
    },
  },
  {
    id: 'naya-pandey-gaon',
    name: { en: 'Naya Pandey Gaon', hi: 'नया पाण्डे गाँव' },
    areaTag: { en: 'Naya Pandey Gaon Residential Belt', hi: 'नया पाण्डे गाँव आवासीय क्षेत्र' },
    pincode: '263140',
    etaRange: '15–25 mins',
    deliveryFee: 21,
    freeDeliveryAbove: 0,
    latitude: 29.3814,
    longitude: 79.308,
    distanceKm: 2.11,
    hubName: { en: 'Pandey Gaon Hub', hi: 'पाण्डे गाँव हब' },
    mappedStores: {
      kirana: 'store-kirana-pandey-gaon',
      medicines: 'store-med-pandey-gaon',
      food: 'store-food-pandey-gaon',
      fashion: 'store-fashion-pandey-gaon',
    },
    defaultRider: {
      name: 'Vikas Pandey',
      phone: '7037313650',
      vehicle: { en: 'Hero HF Deluxe Bike', hi: 'बाइक (एचएफ डीलक्स)' },
    },
  },
  {
    id: 'pandey-gaon',
    name: { en: 'Pandey Gaon', hi: 'पाण्डे गाँव' },
    areaTag: { en: 'Pandey Gaon Main Bazaar', hi: 'पाण्डे गाँव मेन बाज़ार' },
    pincode: '263140',
    etaRange: '15–22 mins',
    deliveryFee: 16,
    freeDeliveryAbove: 0,
    latitude: 29.3845,
    longitude: 79.3035,
    distanceKm: 1.56,
    hubName: { en: 'Pandey Gaon Hub', hi: 'पाण्डे गाँव हब' },
    mappedStores: {
      kirana: 'store-kirana-pandey-gaon',
      medicines: 'store-med-pandey-gaon',
      food: 'store-food-pandey-gaon',
      fashion: 'store-fashion-pandey-gaon',
    },
    defaultRider: {
      name: 'Vikas Pandey',
      phone: '7037313650',
      vehicle: { en: 'Hero HF Deluxe Bike', hi: 'बाइक (एचएफ डीलक्स)' },
    },
  },
  {
    id: 'patliya',
    name: { en: 'Patliya', hi: 'पाटलिया' },
    areaTag: { en: 'Patliya Village Service Area', hi: 'पाटलिया गाँव सेवा क्षेत्र' },
    pincode: '263140',
    etaRange: '20–30 mins',
    deliveryFee: 42,
    freeDeliveryAbove: 0,
    latitude: 29.3644,
    longitude: 79.265,
    distanceKm: 4.22,
    hubName: { en: 'Bajuniya–Patliya Hub', hi: 'बजुनिया–पाटलिया हब' },
    mappedStores: {
      kirana: 'store-kirana-bajuniya-haldu',
      medicines: 'store-med-bajuniya-haldu',
      food: 'store-food-bajuniya-haldu',
      fashion: 'store-fashion-awala-kot',
    },
    defaultRider: {
      name: 'Sandeep Rawat',
      phone: '7037313650',
      vehicle: { en: 'Bajaj Platina Bike', hi: 'बाइक (बजाज प्लैटिना)' },
    },
  },
  {
    id: 'sonjala',
    name: { en: 'Sonjala', hi: 'सोंजाला' },
    areaTag: { en: 'Sonjala Village Area', hi: 'सोंजाला गाँव क्षेत्र' },
    pincode: '263140',
    etaRange: '20–30 mins',
    deliveryFee: 37,
    freeDeliveryAbove: 0,
    latitude: 29.4209,
    longitude: 79.3155,
    distanceKm: 3.74,
    hubName: { en: 'Pandey Gaon–Awala Hub', hi: 'पाण्डे गाँव–अवला हब' },
    mappedStores: {
      kirana: 'store-kirana-pandey-gaon',
      medicines: 'store-med-awala-kot',
      food: 'store-food-awala-kot',
      fashion: 'store-fashion-awala-kot',
    },
    defaultRider: {
      name: 'Ravi Tiwari',
      phone: '7037313650',
      vehicle: { en: 'Activa Scooter', hi: 'स्कूटर (एक्टिवा)' },
    },
  },
  {
    id: 'syat',
    name: { en: 'Syat', hi: 'स्यात' },
    areaTag: { en: 'Syat Service Zone', hi: 'स्यात सेवा क्षेत्र' },
    pincode: '263140',
    etaRange: '22–32 mins',
    deliveryFee: 48,
    freeDeliveryAbove: 0,
    latitude: 29.3529,
    longitude: 79.3075,
    distanceKm: 4.83,
    hubName: { en: 'Ginatigaon–Syat Hub', hi: 'गिनतीगाँव–स्यात हब' },
    mappedStores: {
      kirana: 'store-kirana-ginatigaon',
      medicines: 'store-med-pandey-gaon',
      food: 'store-food-pandey-gaon',
      fashion: 'store-fashion-pandey-gaon',
    },
    defaultRider: {
      name: 'Aman Joshi',
      phone: '7037313650',
      vehicle: { en: 'TVS Sport Bike', hi: 'बाइक (टीवीएस स्पोर्ट)' },
    },
  },
  {
    id: 'taliya',
    name: { en: 'Taliya', hi: 'तालिया' },
    areaTag: { en: 'Taliya Village Service Area', hi: 'तालिया गाँव सेवा क्षेत्र' },
    pincode: '263140',
    etaRange: '22–32 mins',
    deliveryFee: 42,
    freeDeliveryAbove: 0,
    latitude: 29.3579,
    longitude: 79.304,
    distanceKm: 4.2,
    hubName: { en: 'Ginatigaon–Taliya Hub', hi: 'गिनतीगाँव–तालिया हब' },
    mappedStores: {
      kirana: 'store-kirana-ginatigaon',
      medicines: 'store-med-pandey-gaon',
      food: 'store-food-pandey-gaon',
      fashion: 'store-fashion-pandey-gaon',
    },
    defaultRider: {
      name: 'Aman Joshi',
      phone: '7037313650',
      vehicle: { en: 'TVS Sport Bike', hi: 'बाइक (टीवीएस स्पोर्ट)' },
    },
  },
];

/** Alias for convenience across components */
export const VILLAGES = LOCATIONS;

export function isValidLocationId(villageId: string | null | undefined): villageId is string {
  if (!villageId) return false;
  return LOCATIONS.some((v) => v.id === villageId);
}

export function getDefaultVillage(): Village {
  return LOCATIONS.find((v) => v.id === DEFAULT_LOCATION_ID) ?? LOCATIONS[0];
}

export function getVillageById(villageId: string): Village {
  return LOCATIONS.find((v) => v.id === villageId) ?? getDefaultVillage();
}

export function getMappedStore(villageId: string, category: CategoryId): Store {
  const village = getVillageById(villageId);
  const storeId = village.mappedStores[category];
  return STORES[storeId];
}

export function getMappedStoresForVillage(villageId: string): Store[] {
  const village = getVillageById(villageId);
  const order: CategoryId[] = ['kirana', 'medicines', 'food', 'fashion'];
  return order.map((cat) => STORES[village.mappedStores[cat]]);
}

export function getStoreDistance(store: Store, villageId: string): string {
  return store.distanceByVillage[villageId] ?? '1.8 km';
}
