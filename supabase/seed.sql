-- ============================================================================
-- ASHO HYPERLOCAL DELIVERY — INITIAL SEED DATA (13 SERVICE AREAS + CATALOG)
-- ============================================================================
-- Run AFTER supabase/schema.sql in Supabase Dashboard -> SQL Editor.
-- Safe to re-run (uses ON CONFLICT DO UPDATE).
-- ============================================================================

-- 1. SEED PARTNER STORES (Replace placeholder phone/whatsapp with real numbers)
INSERT INTO public.stores (
  id, category, name_en, name_hi, owner_name, address_en, address_hi,
  phone, whatsapp, rating, reviews_count, eta_mins, distance_by_village,
  is_open, verified, badge_en, badge_hi
) VALUES
  ('store-kirana-awala-kot', 'kirana', 'Awala Kot Super Kirana Store', 'अवला कोट सुपर किराना स्टोर', 'Rajesh Joshi', 'Main Market, Awala Kot', 'मेन मार्केट, अवला कोट', '7037313650', '917037313650', 4.8, 246, '15–20 mins', '{"awala-kot":"0.4 km","dohniya":"1.6 km","nauda":"2.0 km"}'::jsonb, true, true, 'Primary Hub', 'मुख्य हब'),
  ('store-kirana-bajuniya-haldu', 'kirana', 'Bajuniya Haldu Kirana & Provision', 'बजुनिया हल्दू किराना एंड प्रोविज़न', 'Mahesh Bisht', 'Bajuniya Haldu Chauraha', 'बजुनिया हल्दू चौराहा', '7037313650', '917037313650', 4.7, 184, '15–25 mins', '{"bajuniya-haldu":"0.5 km","chandpur":"1.5 km","patliya":"2.1 km"}'::jsonb, true, true, 'Fresh Daily', 'रोज़ ताज़ा'),
  ('store-kirana-pandey-gaon', 'kirana', 'Pandey Gaon Mart & Ration Kendra', 'पाण्डे गाँव मार्ट एंड राशन केंद्र', 'Harish Pandey', 'Main Road, Pandey Gaon', 'मेन रोड, पाण्डे गाँव', '7037313650', '917037313650', 4.8, 210, '15–22 mins', '{"pandey-gaon":"0.4 km","naya-pandey-gaon":"0.9 km","nathujala":"1.9 km","sonjala":"2.2 km"}'::jsonb, true, true, 'Village Hub', 'गाँव हब'),
  ('store-kirana-ginatigaon', 'kirana', 'Ginatigaon–Taliya General & Kirana', 'गिनतीगाँव–तालिया जनरल एंड किराना', 'Suresh Tiwari', 'Ginatigaon Link Road', 'गिनतीगाँव लिंक रोड', '7037313650', '917037313650', 4.6, 138, '18–28 mins', '{"ginatigaon":"0.6 km","syat":"1.7 km","taliya":"1.8 km"}'::jsonb, true, true, 'Local Mart', 'लोकल मार्ट'),

  ('store-med-awala-kot', 'medicines', 'Awala Kot Jan Aushadhi & Medical Hall', 'अवला कोट जन औषधि एंड मेडिकल हॉल', 'Dr. Anil Bhatt (Pharmacist)', 'Awala Kot Main Chowk', 'अवला कोट मेन चौक', '7037313650', '917037313650', 4.9, 315, '12–18 mins', '{"awala-kot":"0.5 km","dohniya":"1.7 km","nauda":"2.1 km","sonjala":"2.4 km"}'::jsonb, true, true, '24x7 Urgent', '24x7 इमरजेंसी'),
  ('store-med-bajuniya-haldu', 'medicines', 'Himalaya Seva Medical Store', 'हिमालय सेवा मेडिकल स्टोर', 'Vikram Rawat', 'Near Bus Stop, Bajuniya Haldu', 'बस स्टॉप के पास, बजुनिया हल्दू', '7037313650', '917037313650', 4.8, 192, '15–20 mins', '{"bajuniya-haldu":"0.6 km","chandpur":"1.6 km","patliya":"2.0 km"}'::jsonb, true, true, 'Fast Rx', 'तेज़ दवाई'),
  ('store-med-pandey-gaon', 'medicines', 'Arogya Medical & Pharmacy', 'आरोग्य मेडिकल एंड फार्मेसी', 'Pradeep Pandey', 'Pandey Gaon Bazaar', 'पाण्डे गाँव बाज़ार', '7037313650', '917037313650', 4.8, 164, '15–22 mins', '{"pandey-gaon":"0.5 km","naya-pandey-gaon":"1.0 km","nathujala":"1.8 km","ginatigaon":"2.1 km","syat":"2.4 km","taliya":"2.3 km"}'::jsonb, true, true, 'Genuine Meds', 'असली दवाइयाँ'),

  ('store-food-awala-kot', 'food', 'Devbhoomi Rasoi & Sweets', 'देवभूमि रसोई एंड स्वीट्स', 'Ramesh Pant', 'Main Road, Awala Kot', 'मेन रोड, अवला कोट', '7037313650', '917037313650', 4.7, 380, '20–30 mins', '{"awala-kot":"0.6 km","dohniya":"1.9 km","nauda":"2.2 km","sonjala":"2.5 km"}'::jsonb, true, true, 'Pure Veg', 'शुद्ध शाकाहारी'),
  ('store-food-bajuniya-haldu', 'food', 'Bajuniya Family Dhaba & Chaat', 'बजुनिया फैमिली ढाबा एंड चाट', 'Dinesh Mehra', 'Bajuniya Haldu Highway Mod', 'बजुनिया हल्दू हाईवे मोड़', '7037313650', '917037313650', 4.6, 229, '20–30 mins', '{"bajuniya-haldu":"0.8 km","chandpur":"1.8 km","patliya":"2.2 km"}'::jsonb, true, true, 'Hot & Fresh', 'गरमा-गरम'),
  ('store-food-pandey-gaon', 'food', 'Apna Gaon Bhojnalaya & Snacks', 'अपना गाँव भोजनालय एंड स्नैक्स', 'Mohan Upreti', 'Pandey Gaon Main Chowk', 'पाण्डे गाँव मेन चौक', '7037313650', '917037313650', 4.6, 194, '22–32 mins', '{"pandey-gaon":"0.7 km","naya-pandey-gaon":"1.2 km","nathujala":"2.0 km","ginatigaon":"2.3 km","syat":"2.6 km","taliya":"2.5 km"}'::jsonb, true, true, 'Local Fav', 'गाँव की पसंद'),

  ('store-fashion-awala-kot', 'fashion', 'Vastra Lok Garments & Sarees', 'वस्त्र लोक गारमेंट्स एंड साड़ीज़', 'Nitin Agarwal', 'Kapda Bazaar, Awala Kot', 'कपड़ा बाज़ार, अवला कोट', '7037313650', '917037313650', 4.6, 176, '25–35 mins', '{"awala-kot":"0.7 km","dohniya":"2.0 km","nauda":"2.4 km","sonjala":"2.7 km","bajuniya-haldu":"2.5 km","chandpur":"2.8 km","patliya":"3.0 km"}'::jsonb, true, true, 'Easy Exchange', 'आसान एक्सचेंज'),
  ('store-fashion-pandey-gaon', 'fashion', 'New Fashion Point & Readymade', 'न्यू फैशन पॉइंट एंड रेडीमेड', 'Kamal Negi', 'Main Market, Pandey Gaon', 'मेन मार्केट, पाण्डे गाँव', '7037313650', '917037313650', 4.5, 142, '25–38 mins', '{"pandey-gaon":"0.8 km","naya-pandey-gaon":"1.3 km","nathujala":"2.2 km","ginatigaon":"2.5 km","syat":"2.9 km","taliya":"2.8 km"}'::jsonb, true, true, 'Budget Wear', 'सस्ते दाम')
ON CONFLICT (id) DO UPDATE SET
  name_en = EXCLUDED.name_en,
  name_hi = EXCLUDED.name_hi,
  phone = EXCLUDED.phone,
  whatsapp = EXCLUDED.whatsapp,
  eta_mins = EXCLUDED.eta_mins,
  distance_by_village = EXCLUDED.distance_by_village;

-- 2. SEED ALL 13 SERVICE AREAS (Awala Kot set as default)
INSERT INTO public.locations (
  id, name_en, name_hi, area_tag_en, area_tag_hi, pincode, eta_range,
  delivery_fee, free_delivery_above, hub_name_en, hub_name_hi,
  mapped_stores, default_rider, is_default, is_active, sort_order
) VALUES
  ('awala-kot', 'Awala Kot', 'अवला कोट', 'Primary Service Hub • Main Market', 'मुख्य सेवा केंद्र • मेन मार्केट', '263140', '15–20 mins', 10, 199, 'Awala Kot Hub', 'अवला कोट हब', '{"kirana":"store-kirana-awala-kot","medicines":"store-med-awala-kot","food":"store-food-awala-kot","fashion":"store-fashion-awala-kot"}'::jsonb, '{"name":"Rohit Bisht","phone":"7037313650","vehicle":{"en":"Hero Splendor Bike","hi":"बाइक (हीरो स्प्लेंडर)"}}'::jsonb, true, true, 1),
  ('bajuniya-haldu', 'Bajuniya Haldu', 'बजुनिया हल्दू', 'Bajuniya Haldu Chauraha & Road', 'बजुनिया हल्दू चौराहा व रोड', '263140', '15–25 mins', 15, 199, 'Bajuniya Haldu Hub', 'बजुनिया हल्दू हब', '{"kirana":"store-kirana-bajuniya-haldu","medicines":"store-med-bajuniya-haldu","food":"store-food-bajuniya-haldu","fashion":"store-fashion-awala-kot"}'::jsonb, '{"name":"Deepak Mehra","phone":"7037313650","vehicle":{"en":"Honda Shine Bike","hi":"बाइक (होंडा शाइन)"}}'::jsonb, false, true, 2),
  ('chandpur', 'Chandpur', 'चाँदपुर', 'Chandpur Village & Link Road', 'चाँदपुर गाँव व लिंक रोड', '263140', '18–28 mins', 15, 199, 'Bajuniya–Chandpur Hub', 'बजुनिया–चाँदपुर हब', '{"kirana":"store-kirana-bajuniya-haldu","medicines":"store-med-bajuniya-haldu","food":"store-food-bajuniya-haldu","fashion":"store-fashion-awala-kot"}'::jsonb, '{"name":"Sandeep Rawat","phone":"7037313650","vehicle":{"en":"Bajaj Platina Bike","hi":"बाइक (बजाज प्लैटिना)"}}'::jsonb, false, true, 3),
  ('dohniya', 'Dohniya', 'दोहनिया', 'Dohniya Service Zone', 'दोहनिया सेवा क्षेत्र', '263140', '18–25 mins', 15, 199, 'Awala Kot Hub', 'अवला कोट हब', '{"kirana":"store-kirana-awala-kot","medicines":"store-med-awala-kot","food":"store-food-awala-kot","fashion":"store-fashion-awala-kot"}'::jsonb, '{"name":"Rohit Bisht","phone":"7037313650","vehicle":{"en":"Hero Splendor Bike","hi":"बाइक (हीरो स्प्लेंडर)"}}'::jsonb, false, true, 4),
  ('ginatigaon', 'Ginatigaon', 'गिनतीगाँव', 'Ginatigaon Main Area', 'गिनतीगाँव मुख्य क्षेत्र', '263140', '18–28 mins', 15, 249, 'Ginatigaon Hub', 'गिनतीगाँव हब', '{"kirana":"store-kirana-ginatigaon","medicines":"store-med-pandey-gaon","food":"store-food-pandey-gaon","fashion":"store-fashion-pandey-gaon"}'::jsonb, '{"name":"Aman Joshi","phone":"7037313650","vehicle":{"en":"TVS Sport Bike","hi":"बाइक (टीवीएस स्पोर्ट)"}}'::jsonb, false, true, 5),
  ('nathujala', 'Nathujala', 'नथूजाला', 'Nathujala Service Zone', 'नथूजाला सेवा क्षेत्र', '263140', '20–30 mins', 15, 249, 'Pandey Gaon Hub', 'पाण्डे गाँव हब', '{"kirana":"store-kirana-pandey-gaon","medicines":"store-med-pandey-gaon","food":"store-food-pandey-gaon","fashion":"store-fashion-pandey-gaon"}'::jsonb, '{"name":"Vikas Pandey","phone":"7037313650","vehicle":{"en":"Hero HF Deluxe Bike","hi":"बाइक (एचएफ डीलक्स)"}}'::jsonb, false, true, 6),
  ('nauda', 'Nauda', 'नौड़ा', 'Nauda Village & Approach Road', 'नौड़ा गाँव व मुख्य मार्ग', '263140', '20–30 mins', 15, 249, 'Awala Kot Hub', 'अवला कोट हब', '{"kirana":"store-kirana-awala-kot","medicines":"store-med-awala-kot","food":"store-food-awala-kot","fashion":"store-fashion-awala-kot"}'::jsonb, '{"name":"Ravi Tiwari","phone":"7037313650","vehicle":{"en":"Activa Scooter","hi":"स्कूटर (एक्टिवा)"}}'::jsonb, false, true, 7),
  ('naya-pandey-gaon', 'Naya Pandey Gaon', 'नया पाण्डे गाँव', 'Naya Pandey Gaon Residential Belt', 'नया पाण्डे गाँव आवासीय क्षेत्र', '263140', '15–25 mins', 15, 199, 'Pandey Gaon Hub', 'पाण्डे गाँव हब', '{"kirana":"store-kirana-pandey-gaon","medicines":"store-med-pandey-gaon","food":"store-food-pandey-gaon","fashion":"store-fashion-pandey-gaon"}'::jsonb, '{"name":"Vikas Pandey","phone":"7037313650","vehicle":{"en":"Hero HF Deluxe Bike","hi":"बाइक (एचएफ डीलक्स)"}}'::jsonb, false, true, 8),
  ('pandey-gaon', 'Pandey Gaon', 'पाण्डे गाँव', 'Pandey Gaon Main Bazaar', 'पाण्डे गाँव मेन बाज़ार', '263140', '15–22 mins', 10, 199, 'Pandey Gaon Hub', 'पाण्डे गाँव हब', '{"kirana":"store-kirana-pandey-gaon","medicines":"store-med-pandey-gaon","food":"store-food-pandey-gaon","fashion":"store-fashion-pandey-gaon"}'::jsonb, '{"name":"Vikas Pandey","phone":"7037313650","vehicle":{"en":"Hero HF Deluxe Bike","hi":"बाइक (एचएफ डीलक्स)"}}'::jsonb, false, true, 9),
  ('patliya', 'Patliya', 'पाटलिया', 'Patliya Village Service Area', 'पाटलिया गाँव सेवा क्षेत्र', '263140', '20–30 mins', 15, 249, 'Bajuniya–Patliya Hub', 'बजुनिया–पाटलिया हब', '{"kirana":"store-kirana-bajuniya-haldu","medicines":"store-med-bajuniya-haldu","food":"store-food-bajuniya-haldu","fashion":"store-fashion-awala-kot"}'::jsonb, '{"name":"Sandeep Rawat","phone":"7037313650","vehicle":{"en":"Bajaj Platina Bike","hi":"बाइक (बजाज प्लैटिना)"}}'::jsonb, false, true, 10),
  ('sonjala', 'Sonjala', 'सोंजाला', 'Sonjala Village Area', 'सोंजाला गाँव क्षेत्र', '263140', '20–30 mins', 20, 249, 'Pandey Gaon–Awala Hub', 'पाण्डे गाँव–अवला हब', '{"kirana":"store-kirana-pandey-gaon","medicines":"store-med-awala-kot","food":"store-food-awala-kot","fashion":"store-fashion-awala-kot"}'::jsonb, '{"name":"Ravi Tiwari","phone":"7037313650","vehicle":{"en":"Activa Scooter","hi":"स्कूटर (एक्टिवा)"}}'::jsonb, false, true, 11),
  ('syat', 'Syat', 'स्यात', 'Syat Service Zone', 'स्यात सेवा क्षेत्र', '263140', '22–32 mins', 20, 249, 'Ginatigaon–Syat Hub', 'गिनतीगाँव–स्यात हब', '{"kirana":"store-kirana-ginatigaon","medicines":"store-med-pandey-gaon","food":"store-food-pandey-gaon","fashion":"store-fashion-pandey-gaon"}'::jsonb, '{"name":"Aman Joshi","phone":"7037313650","vehicle":{"en":"TVS Sport Bike","hi":"बाइक (टीवीएस स्पोर्ट)"}}'::jsonb, false, true, 12),
  ('taliya', 'Taliya', 'तालिया', 'Taliya Village Service Area', 'तालिया गाँव सेवा क्षेत्र', '263140', '22–32 mins', 20, 249, 'Ginatigaon–Taliya Hub', 'गिनतीगाँव–तालिया हब', '{"kirana":"store-kirana-ginatigaon","medicines":"store-med-pandey-gaon","food":"store-food-pandey-gaon","fashion":"store-fashion-pandey-gaon"}'::jsonb, '{"name":"Aman Joshi","phone":"7037313650","vehicle":{"en":"TVS Sport Bike","hi":"बाइक (टीवीएस स्पोर्ट)"}}'::jsonb, false, true, 13)
ON CONFLICT (id) DO UPDATE SET
  name_en = EXCLUDED.name_en,
  name_hi = EXCLUDED.name_hi,
  eta_range = EXCLUDED.eta_range,
  delivery_fee = EXCLUDED.delivery_fee,
  mapped_stores = EXCLUDED.mapped_stores,
  is_default = EXCLUDED.is_default;

-- 3. SEED MULTI-CATEGORY PRODUCTS
INSERT INTO public.products (
  id, category, name_en, name_hi, unit_en, unit_hi, price, mrp, emoji, bg_tint,
  tag_en, tag_hi, is_urgent, rx_required, is_bestseller, in_stock, search_keywords
) VALUES
  -- Kirana
  ('k-atta-5kg', 'kirana', 'Aashirvaad Shudh Chakki Atta', 'आशीर्वाद शुद्ध चक्की आटा', '5 kg Pack', '5 किलो पैक', 235, 265, '🌾', 'bg-amber-50', 'Bestseller', 'सबसे ज़्यादा बिका', false, false, true, true, ARRAY['atta','flour','aashirvaad','wheat','आटा','गेहूं']),
  ('k-mustard-oil', 'kirana', 'Fortune Kachi Ghani Mustard Oil', 'फॉर्च्यून कच्ची घानी सरसों तेल', '1 Litre Pouch', '1 लीटर पाउच', 148, 175, '🫗', 'bg-yellow-50', NULL, NULL, false, false, true, true, ARRAY['oil','mustard','sarson','tel','fortune','तेल','सरसों']),
  ('k-amul-milk', 'kirana', 'Amul Taaza Toned Fresh Milk', 'अमूल ताज़ा टोंड दूध', '500 ml Pack', '500 मिली पैक', 27, 28, '🥛', 'bg-sky-50', 'Morning Fresh', 'ताज़ा दूध', false, false, true, true, ARRAY['milk','doodh','amul','dairy','दूध','अमूल']),
  ('k-toor-dal', 'kirana', 'Desi Arhar / Toor Dal (Unpolished)', 'देसी अरहर / तूर दाल', '1 kg Pack', '1 किलो पैक', 162, 185, '🫘', 'bg-orange-50', NULL, NULL, false, false, false, true, ARRAY['dal','toor','arhar','lentil','दाल','अरहर']),
  ('k-tata-salt', 'kirana', 'Tata Iodized Salt', 'टाटा आयोडीन नमक', '1 kg Pack', '1 किलो पैक', 28, 30, '🧂', 'bg-slate-100', NULL, NULL, false, false, false, true, ARRAY['salt','namak','tata','नमक','टाटा']),
  ('k-sugar', 'kirana', 'Refined Sulphurless Sugar (Cheeni)', 'दानेदार सफ़ेद चीनी', '1 kg Pack', '1 किलो पैक', 46, 52, '🍚', 'bg-stone-100', NULL, NULL, false, false, false, true, ARRAY['sugar','cheeni','shakkar','चीनी','शक्कर']),
  ('k-potato-onion', 'kirana', 'Fresh Farm Aloo + Pyaaz Combo', 'ताज़ा आलू + प्याज़ कॉम्बो', '1 kg + 1 kg', '1 किलो + 1 किलो', 68, 82, '🧅', 'bg-lime-50', 'Mandi Rate', 'मंडी भाव', false, false, true, true, ARRAY['aloo','pyaaz','potato','onion','sabzi','आलू','प्याज़','सब्ज़ी']),
  ('k-parle-g', 'kirana', 'Parle-G Original Gluco Biscuits', 'पारले-जी ग्लूको बिस्कुट (फैमिली पैक)', '800 g Family Pack', '800 ग्राम पैक', 85, 95, '🍪', 'bg-amber-50', NULL, NULL, false, false, false, true, ARRAY['biscuit','parle','snacks','chai','बिस्कुट','पारले']),
  ('k-surf-excel', 'kirana', 'Surf Excel Easy Wash Detergent', 'सर्फ़ एक्सेल ईज़ी वॉश पाउडर', '1 kg Pack', '1 किलो पैक', 132, 150, '🧼', 'bg-blue-50', NULL, NULL, false, false, false, true, ARRAY['surf','detergent','washing','kapde','सर्फ़','साबुन']),
  ('k-tea', 'kirana', 'Tata Tea Agni Strong Leaf', 'टाटा टी अग्नि कड़क चाय पत्ती', '250 g Pack', '250 ग्राम पैक', 62, 70, '🫖', 'bg-red-50', NULL, NULL, false, false, false, true, ARRAY['tea','chai','patti','tata','चाय','पत्ती']),

  -- Medicines
  ('m-dolo-650', 'medicines', 'Dolo 650 Paracetamol Tablets', 'डोलो 650 पैरासिटामोल टैबलेट', '15 Tablets Strip', '15 गोली का पत्ता', 33, 35, '💊', 'bg-rose-50', '15-Min Urgent', '15 मिनट में', true, false, true, true, ARRAY['dolo','fever','paracetamol','bukhar','दवाई','बुखार','डोलो']),
  ('m-ors', 'medicines', 'Electral WHO ORS Powder (Pack of 3)', 'इलेक्ट्रल ORS पाउडर (3 पैकेट)', '3 × 21.8 g Sachets', '3 × 21.8 ग्राम पैकेट', 63, 69, '🧃', 'bg-emerald-50', NULL, NULL, true, false, false, true, ARRAY['ors','electral','hydration','loose motion','ओआरएस']),
  ('m-dettol', 'medicines', 'Dettol Antiseptic Liquid', 'डेटॉल एंटीसेप्टिक लिक्विड', '125 ml Bottle', '125 मिली बोतल', 76, 82, '🧴', 'bg-teal-50', NULL, NULL, true, false, false, true, ARRAY['dettol','antiseptic','first aid','wound','डेटॉल']),
  ('m-volini', 'medicines', 'Volini Pain Relief Gel', 'वोलिनी दर्द निवारक जेल', '30 g Tube', '30 ग्राम ट्यूब', 138, 150, '🩹', 'bg-sky-50', NULL, NULL, false, false, true, true, ARRAY['volini','pain','sprain','dard','वोलिनी','दर्द']),
  ('m-digene', 'medicines', 'Digene Acidity & Gas Relief Tablets', 'डाइजीन गैस व एसिडिटी टैबलेट', '15 Mint Tablets', '15 मिंट गोली', 25, 28, '🩺', 'bg-pink-50', NULL, NULL, false, false, false, true, ARRAY['digene','gas','acidity','pet','गैस','एसिडिटी']),
  ('m-firstaid', 'medicines', 'Band-Aid + Cotton + Betadine Kit', 'बैंड-एड + कॉटन + बीटाडीन किट', 'Complete Home Kit', 'फर्स्ट-एड किट', 115, 135, '🧰', 'bg-red-50', NULL, NULL, true, false, false, true, ARRAY['bandaid','cotton','first aid','patti','पट्टी','कॉटन']),
  ('m-bp-sugar-rx', 'medicines', 'Monthly BP / Sugar Refill (As per Rx)', 'बीपी / शुगर मासिक दवाई (पर्चे अनुसार)', 'Verified by Pharmacist', 'फार्मासिस्ट द्वारा जाँची', 199, 240, '📋', 'bg-purple-50', 'Rx Required', 'पर्चा ज़रूरी', false, true, false, true, ARRAY['bp','sugar','diabetes','prescription','rx','शुगर','बीपी']),
  ('m-vicks', 'medicines', 'Vicks VapoRub Cold & Cough Balm', 'विक्स वेपोरब सर्दी-जुकाम बाम', '25 ml Jar', '25 मिली डिब्बी', 92, 99, '🌿', 'bg-cyan-50', NULL, NULL, false, false, false, true, ARRAY['vicks','cold','cough','sardi','जुकाम','विक्स']),

  -- Food
  ('f-veg-thali', 'food', 'Special Shahi Veg Thali', 'स्पेशल शाही वेज थाली', 'Paneer, Dal, 4 Roti, Rice, Raita', 'पनीर, दाल, 4 रोटी, चावल, रायता', 130, 160, '🍽️', 'bg-orange-50', 'Most Ordered', 'सुपरहिट थाली', false, false, true, true, ARRAY['thali','lunch','dinner','roti','paneer','थाली','खाना']),
  ('f-paneer-naan', 'food', 'Paneer Butter Masala + 3 Butter Naan', 'पनीर बटर मसाला + 3 बटर नान', 'Full Combo Meal', 'फुल कॉम्बो मील', 185, 220, '🍛', 'bg-amber-50', NULL, NULL, false, false, true, true, ARRAY['paneer','naan','butter','dinner','पनीर','नान']),
  ('f-chole-bhature', 'food', 'Punjabi Chole Bhature (Hot Plate)', 'पंजाबी छोले भटूरे (गरम प्लेट)', '2 Bhature + Chole + Pickle', '2 भटूरे + छोले + अचार', 75, 90, '🫓', 'bg-yellow-50', NULL, NULL, false, false, false, true, ARRAY['chole','bhature','breakfast','nashta','छोले','भटूरे']),
  ('f-samosa-pack', 'food', 'Crispy Aloo Samosa + Chutney', 'गरमा-गरम आलू समोसा + चटनी', '4 Pieces Pack', '4 पीस पैक', 52, 60, '🥟', 'bg-orange-50', 'Tea Time', 'शाम का नाश्ता', false, false, false, true, ARRAY['samosa','snacks','nashta','chutney','समोसा','नाश्ता']),
  ('f-chowmein', 'food', 'Desi Street Style Veg Chowmein', 'देसी वेज चाउमीन (फुल प्लेट)', 'Full Plate', 'फुल प्लेट', 85, 100, '🍜', 'bg-red-50', NULL, NULL, false, false, false, true, ARRAY['chowmein','noodles','chinese','चाउमीन','नूडल्स']),
  ('f-gulab-jamun', 'food', 'Desi Ghee Gulab Jamun (Warm)', 'देसी घी के गरम गुलाब जामुन', '4 Pieces Box', '4 पीस बॉक्स', 80, 96, '🍮', 'bg-amber-50', NULL, NULL, false, false, false, true, ARRAY['sweet','mithai','gulab jamun','dessert','मिठाई','गुलाब जामुन']),

  -- Fashion
  ('c-mens-kurta', 'fashion', 'Men''s Pure Cotton Festive Kurta', 'पुरुषों का प्योर कॉटन कुर्ता', 'Sizes M / L / XL (Specify in Note)', 'साइज़ M / L / XL उपलब्ध', 499, 699, '👘', 'bg-indigo-50', 'Festive Pick', 'त्योहार स्पेशल', false, false, true, true, ARRAY['kurta','men','cotton','clothes','कुर्ता','कपड़े']),
  ('c-womens-kurti', 'fashion', 'Women''s Jaipuri Printed Cotton Kurti', 'महिलाओं की जयपुरी प्रिंटेड कॉटन कुर्ती', 'Sizes M / L / XL', 'साइज़ M / L / XL', 449, 599, '👗', 'bg-pink-50', NULL, NULL, false, false, true, true, ARRAY['kurti','women','ladies','cotton','कुर्ती','कपड़े']),
  ('c-polo-tshirt', 'fashion', 'Men''s Daily Wear Cotton Polo T-Shirt', 'मेन्स डेली वियर कॉटन टी-शर्ट', 'Navy / Maroon / Grey', 'नेवी / मैरून / ग्रे', 299, 399, '👕', 'bg-sky-50', NULL, NULL, false, false, false, true, ARRAY['tshirt','shirt','polo','men','टी-शर्ट']),
  ('c-kids-set', 'fashion', 'Kids Soft Cotton T-Shirt & Shorts Set', 'बच्चों का कॉटन टी-शर्ट व निक्कर सेट', 'Age 3–8 Years', 'उम्र 3 से 8 साल', 329, 450, '🩳', 'bg-amber-50', NULL, NULL, false, false, false, true, ARRAY['kids','children','bachon','dress','बच्चों के कपड़े']),
  ('c-dupatta', 'fashion', 'Bandhani Printed Cotton Dupatta', 'बांधनी प्रिंटेड कॉटन दुपट्टा / चुन्नी', '2.25 Metre Full Length', '2.25 मीटर फुल साइज़', 165, 220, '🧣', 'bg-rose-50', NULL, NULL, false, false, false, true, ARRAY['dupatta','chunni','scarf','women','दुपट्टा','चुन्नी']),
  ('c-track-lower', 'fashion', 'Men''s Stretch Comfort Track Lower', 'मेन्स कम्फर्ट ट्रैक लोअर (पायजामा)', 'With Zip Pockets (M/L/XL)', 'ज़िप पॉकेट के साथ (M/L/XL)', 279, 380, '👖', 'bg-slate-100', NULL, NULL, false, false, false, true, ARRAY['lower','track','pant','pajama','लोअर','पैंट'])
ON CONFLICT (id) DO UPDATE SET
  price = EXCLUDED.price,
  mrp = EXCLUDED.mrp,
  name_en = EXCLUDED.name_en,
  name_hi = EXCLUDED.name_hi,
  in_stock = EXCLUDED.in_stock;
