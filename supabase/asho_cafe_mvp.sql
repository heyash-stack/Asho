-- ============================================================================
-- ASHO CAFE-FIRST MVP — SAFE DATABASE & STORAGE MIGRATION
-- ============================================================================
-- Safe to run on an existing Asho Supabase project (preserves `locations` data).
-- Run in Supabase Dashboard -> SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. STORES TABLE — Ensure Cafe owner auth, open/closed & flexible category
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stores (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'cafe',
  name_en TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  owner_name TEXT NOT NULL DEFAULT 'Owner',
  owner_email TEXT,
  passcode TEXT,
  address_en TEXT NOT NULL DEFAULT 'Awala Kot Main Market',
  address_hi TEXT NOT NULL DEFAULT 'अवला कोट मेन मार्केट',
  phone TEXT NOT NULL DEFAULT '7037313650',
  whatsapp TEXT NOT NULL DEFAULT '917037313650',
  rating NUMERIC(2, 1) NOT NULL DEFAULT 4.8,
  reviews_count INTEGER NOT NULL DEFAULT 0,
  eta_mins TEXT NOT NULL DEFAULT '15–25 mins',
  distance_by_village JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_open BOOLEAN NOT NULL DEFAULT true,
  verified BOOLEAN NOT NULL DEFAULT true,
  badge_en TEXT,
  badge_hi TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS owner_email TEXT;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS passcode TEXT;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS is_open BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'cafe';

-- Allow 'cafe' (plus legacy/future categories) in stores.category
ALTER TABLE public.stores DROP CONSTRAINT IF EXISTS stores_category_check;
ALTER TABLE public.stores
  ADD CONSTRAINT stores_category_check
  CHECK (category IN ('cafe', 'kirana', 'grocery', 'medicines', 'pharmacy', 'food', 'fashion', 'clothing'));

-- ----------------------------------------------------------------------------
-- 2. PRODUCTS TABLE — Ensure Cafe store_id, uploaded image_url & stock status
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY,
  store_id TEXT REFERENCES public.stores(id) ON DELETE SET NULL,
  category TEXT NOT NULL DEFAULT 'Snacks',
  name_en TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  unit_en TEXT NOT NULL DEFAULT '1 Serving',
  unit_hi TEXT NOT NULL DEFAULT '1 प्लेट / कप',
  price INTEGER NOT NULL CHECK (price >= 0),
  mrp INTEGER NOT NULL CHECK (mrp >= 0),
  emoji TEXT NOT NULL DEFAULT '☕',
  image_url TEXT,
  bg_tint TEXT NOT NULL DEFAULT 'bg-amber-50',
  tag_en TEXT,
  tag_hi TEXT,
  is_urgent BOOLEAN NOT NULL DEFAULT false,
  rx_required BOOLEAN NOT NULL DEFAULT false,
  is_bestseller BOOLEAN NOT NULL DEFAULT false,
  in_stock BOOLEAN NOT NULL DEFAULT true,
  search_keywords TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES public.stores(id) ON DELETE SET NULL;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS in_stock BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_category_check;

-- ----------------------------------------------------------------------------
-- 3. DELIVERY PARTNERS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.delivery_partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  passcode TEXT NOT NULL,
  avg_rating NUMERIC(3, 2) NOT NULL DEFAULT 5.00,
  total_ratings INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. CUSTOMERS TABLE (Defaulter Protection & Ratings Summary)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
  phone TEXT PRIMARY KEY,
  name TEXT,
  avg_rating NUMERIC(3, 2) NOT NULL DEFAULT 5.00,
  total_ratings INTEGER NOT NULL DEFAULT 0,
  is_defaulter BOOLEAN NOT NULL DEFAULT false,
  defaulter_reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 5. ORDERS TABLE — Add store_id, delivery_partner_id, ratings & MVP statuses
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id TEXT PRIMARY KEY,
  order_type TEXT NOT NULL DEFAULT 'cart',
  location_id TEXT NOT NULL,
  store_id TEXT REFERENCES public.stores(id) ON DELETE SET NULL,
  delivery_partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  village_name_en TEXT NOT NULL,
  village_name_hi TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  landmark TEXT NOT NULL,
  payment_mode TEXT NOT NULL DEFAULT 'cod' CHECK (payment_mode IN ('cod', 'upi')),
  payment_status TEXT NOT NULL DEFAULT 'cod_pending' CHECK (payment_status IN ('cod_pending', 'pending', 'upi_initiated', 'paid')),
  upi_ref TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  stage TEXT NOT NULL DEFAULT 'pending',
  stage_timestamps JSONB NOT NULL DEFAULT '{}'::jsonb,
  subtotal INTEGER NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  total INTEGER NOT NULL DEFAULT 0 CHECK (total >= 0),
  eta_range TEXT NOT NULL DEFAULT '20–30 mins',
  rider JSONB NOT NULL DEFAULT '{}'::jsonb,
  delivery_boy_rating INTEGER CHECK (delivery_boy_rating BETWEEN 1 AND 5),
  delivery_boy_feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES public.stores(id) ON DELETE SET NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_boy_rating INTEGER CHECK (delivery_boy_rating BETWEEN 1 AND 5);
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_boy_feedback TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'cod_pending';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS upi_ref TEXT;

-- Migrate any legacy 'placed'/'packed' stages safely before applying new status constraint
UPDATE public.orders SET status = 'pending' WHERE status IS NULL OR status = 'placed';
UPDATE public.orders SET status = 'preparing' WHERE status = 'packed';
UPDATE public.orders SET stage = 'pending' WHERE stage = 'placed';
UPDATE public.orders SET stage = 'preparing' WHERE stage = 'packed';

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_stage_check;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'accepted', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'));

ALTER TABLE public.orders
  ADD CONSTRAINT orders_stage_check
  CHECK (stage IN ('pending', 'accepted', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'));

ALTER TABLE public.orders ALTER COLUMN stage SET DEFAULT 'pending';

-- ----------------------------------------------------------------------------
-- 6. ORDER_ITEMS TABLE (ensure compatible with cafe products)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  store_id TEXT NOT NULL,
  product_name_en TEXT NOT NULL,
  product_name_hi TEXT NOT NULL,
  unit_en TEXT NOT NULL DEFAULT '1 Serving',
  unit_hi TEXT NOT NULL DEFAULT '1 सर्विंग',
  category TEXT NOT NULL DEFAULT 'cafe',
  store_name_en TEXT NOT NULL,
  store_name_hi TEXT NOT NULL,
  store_phone TEXT NOT NULL,
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total INTEGER GENERATED ALWAYS AS (unit_price * quantity) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_category_check;

-- ----------------------------------------------------------------------------
-- 7. CUSTOMER RATINGS TABLE (Submitted by Delivery Boy)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_phone TEXT NOT NULL,
  delivery_partner_id UUID NOT NULL REFERENCES public.delivery_partners(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_products_store_id ON public.products(store_id);
CREATE INDEX IF NOT EXISTS idx_orders_store_id ON public.orders(store_id);
CREATE INDEX IF NOT EXISTS idx_orders_delivery_partner_id ON public.orders(delivery_partner_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_customer_ratings_phone ON public.customer_ratings(customer_phone);

-- ----------------------------------------------------------------------------
-- 8. ENABLE SUPABASE REALTIME ON ORDERS
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 9. SUPABASE STORAGE BUCKET: menu-images (Public read + Cafe owner upload)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'menu-images',
  'menu-images',
  true,
  5242880, -- 5 MB max per menu photo
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 5242880;

DROP POLICY IF EXISTS "Public read menu-images" ON storage.objects;
CREATE POLICY "Public read menu-images"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'menu-images');

DROP POLICY IF EXISTS "Upload menu-images" ON storage.objects;
CREATE POLICY "Upload menu-images"
  ON storage.objects
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'menu-images');

DROP POLICY IF EXISTS "Update menu-images" ON storage.objects;
CREATE POLICY "Update menu-images"
  ON storage.objects
  FOR UPDATE
  TO anon, authenticated
  USING (bucket_id = 'menu-images');

-- ----------------------------------------------------------------------------
-- 10. ROW LEVEL SECURITY (RLS) POLICIES FOR MVP PANELS
-- ----------------------------------------------------------------------------
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- Stores: readable & manageable by MVP panels
DROP POLICY IF EXISTS "Public read open stores" ON public.stores;
DROP POLICY IF EXISTS "MVP stores read" ON public.stores;
CREATE POLICY "MVP stores read" ON public.stores FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "MVP stores write" ON public.stores;
CREATE POLICY "MVP stores write" ON public.stores FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- Products: readable & manageable by Cafe Owner / Admin
DROP POLICY IF EXISTS "Public read products" ON public.products;
DROP POLICY IF EXISTS "Admin insert products" ON public.products;
DROP POLICY IF EXISTS "Admin update products" ON public.products;
DROP POLICY IF EXISTS "Admin delete products" ON public.products;
DROP POLICY IF EXISTS "MVP products all" ON public.products;
CREATE POLICY "MVP products all" ON public.products FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- Delivery Partners
DROP POLICY IF EXISTS "MVP delivery_partners all" ON public.delivery_partners;
CREATE POLICY "MVP delivery_partners all" ON public.delivery_partners FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- Customers (defaulter lookup at checkout + updates from delivery/admin)
DROP POLICY IF EXISTS "MVP customers all" ON public.customers;
CREATE POLICY "MVP customers all" ON public.customers FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- Customer Ratings
DROP POLICY IF EXISTS "MVP customer_ratings all" ON public.customer_ratings;
CREATE POLICY "MVP customer_ratings all" ON public.customer_ratings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- Orders
DROP POLICY IF EXISTS "Customers can insert orders" ON public.orders;
DROP POLICY IF EXISTS "Read own orders" ON public.orders;
DROP POLICY IF EXISTS "Admin update order stage" ON public.orders;
DROP POLICY IF EXISTS "MVP orders select" ON public.orders;
CREATE POLICY "MVP orders select" ON public.orders FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "MVP orders insert" ON public.orders;
CREATE POLICY "MVP orders insert" ON public.orders FOR INSERT TO anon, authenticated WITH CHECK (total >= 0);
DROP POLICY IF EXISTS "MVP orders update" ON public.orders;
CREATE POLICY "MVP orders update" ON public.orders FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

-- Order Items
DROP POLICY IF EXISTS "Customers can insert order items" ON public.order_items;
DROP POLICY IF EXISTS "Read own order items" ON public.order_items;
DROP POLICY IF EXISTS "MVP order_items all" ON public.order_items;
CREATE POLICY "MVP order_items all" ON public.order_items FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 11. SEED DEFAULT CAFE STORE, 6 CAFE ITEMS & 1 DELIVERY PARTNER
-- ----------------------------------------------------------------------------
INSERT INTO public.stores (
  id, category, name_en, name_hi, owner_name, owner_email, passcode,
  address_en, address_hi, phone, whatsapp, rating, reviews_count, eta_mins,
  is_open, verified, badge_en, badge_hi
) VALUES (
  'cafe-asho-main',
  'cafe',
  'ChahaChillum Cafe',
  'चाहाचिलम कैफ़े',
  'Ramesh Pant',
  'cafe@asho.in',
  '1234',
  'Main Market, Awala Kot',
  'मेन मार्केट, अवला कोट',
  '7037313650',
  '917037313650',
  4.8,
  124,
  '15–25 mins',
  true,
  true,
  'Fresh & Hot',
  'ताज़ा व गरमा-गरम'
)
ON CONFLICT (id) DO UPDATE SET
  category = 'cafe',
  owner_email = EXCLUDED.owner_email,
  passcode = EXCLUDED.passcode,
  is_open = EXCLUDED.is_open;

INSERT INTO public.products (
  id, store_id, category, name_en, name_hi, unit_en, unit_hi,
  price, mrp, emoji, image_url, bg_tint, is_bestseller, in_stock, search_keywords
) VALUES
  ('cafe-chai', 'cafe-asho-main', 'Beverages', 'Masala Chai', 'मसाला चाय', '1 Kulhad Cup', '1 कुल्हड़ कप', 20, 25, '☕', NULL, 'bg-amber-50', true, true, ARRAY['chai','tea','masala','चाय']),
  ('cafe-coffee', 'cafe-asho-main', 'Beverages', 'Hot Coffee', 'हॉट कॉफ़ी', '1 Mug (200 ml)', '1 मग (200 मिली)', 35, 45, '🧋', NULL, 'bg-orange-50', true, true, ARRAY['coffee','hot','कॉफ़ी']),
  ('cafe-momos', 'cafe-asho-main', 'Snacks', 'Veg Steamed Momos', 'वेज स्टीम्ड मोमोज़', '8 Pieces + Chutney', '8 पीस + तीखी चटनी', 60, 75, '🥟', NULL, 'bg-rose-50', true, true, ARRAY['momos','veg','snacks','मोमोज़']),
  ('cafe-burger', 'cafe-asho-main', 'Fast Food', 'Crispy Veg Burger', 'क्रिस्पी वेज बर्गर', '1 Loaded Burger', '1 बर्गर', 55, 70, '🍔', NULL, 'bg-yellow-50', true, true, ARRAY['burger','veg','fast food','बर्गर']),
  ('cafe-maggi', 'cafe-asho-main', 'Fast Food', 'Masala Maggi', 'मसाला मैगी', '1 Hot Bowl', '1 गरम बाउल', 45, 55, '🍜', NULL, 'bg-amber-50', true, true, ARRAY['maggi','noodles','मैगी']),
  ('cafe-cold-drink', 'cafe-asho-main', 'Cold Drinks', 'Chilled Cold Drink', 'ठंडा कोल्ड ड्रिंक', '300 ml Bottle', '300 मिली बोतल', 30, 35, '🥤', NULL, 'bg-sky-50', false, true, ARRAY['cold drink','coke','pepsi','soda','कोल्ड ड्रिंक'])
ON CONFLICT (id) DO UPDATE SET
  store_id = EXCLUDED.store_id,
  category = EXCLUDED.category,
  name_en = EXCLUDED.name_en,
  name_hi = EXCLUDED.name_hi,
  price = EXCLUDED.price,
  mrp = EXCLUDED.mrp,
  in_stock = EXCLUDED.in_stock;

INSERT INTO public.delivery_partners (name, phone, passcode, avg_rating, total_ratings, is_active)
VALUES ('Rohit Bisht', '7037313650', '1234', 5.00, 0, true)
ON CONFLICT (phone) DO UPDATE SET
  name = EXCLUDED.name,
  passcode = EXCLUDED.passcode,
  is_active = true;
