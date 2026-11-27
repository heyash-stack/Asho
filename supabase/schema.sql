-- ============================================================================
-- ASHO HYPERLOCAL DELIVERY — SUPABASE DATABASE SCHEMA & RLS POLICIES
-- ============================================================================
-- Run this script in Supabase Dashboard -> SQL Editor.
-- Tables created:
--   1. stores       (Local partner shops per category)
--   2. locations    (13 service areas & village-wise store routing map)
--   3. products     (Multi-category Indian product catalog)
--   4. orders       (Customer cart & photo orders)
--   5. order_items  (Line items linked to orders & mapped stores)
-- ============================================================================

-- Enable UUID helper if needed
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. STORES TABLE (Local Partner Stores)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stores (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('kirana', 'medicines', 'food', 'fashion')),
  name_en TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  address_en TEXT NOT NULL,
  address_hi TEXT NOT NULL,
  phone TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  rating NUMERIC(2, 1) NOT NULL DEFAULT 4.7,
  reviews_count INTEGER NOT NULL DEFAULT 0,
  eta_mins TEXT NOT NULL DEFAULT '15–25 mins',
  distance_by_village JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_open BOOLEAN NOT NULL DEFAULT true,
  verified BOOLEAN NOT NULL DEFAULT true,
  badge_en TEXT,
  badge_hi TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. LOCATIONS TABLE (13 Service Areas & Village-Wise Store Routing)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.locations (
  id TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  area_tag_en TEXT NOT NULL,
  area_tag_hi TEXT NOT NULL,
  pincode TEXT NOT NULL,
  eta_range TEXT NOT NULL,
  delivery_fee INTEGER NOT NULL DEFAULT 15 CHECK (delivery_fee >= 0),
  free_delivery_above INTEGER NOT NULL DEFAULT 199 CHECK (free_delivery_above >= 0),
  hub_name_en TEXT NOT NULL,
  hub_name_hi TEXT NOT NULL,
  -- Maps each category ('kirana', 'medicines', 'food', 'fashion') to a store ID
  mapped_stores JSONB NOT NULL,
  -- Default local delivery rider: { name, phone, vehicle: { en, hi } }
  default_rider JSONB NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. PRODUCTS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('kirana', 'medicines', 'food', 'fashion')),
  name_en TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  unit_en TEXT NOT NULL,
  unit_hi TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  mrp INTEGER NOT NULL CHECK (mrp >= 0),
  emoji TEXT NOT NULL DEFAULT '🛒',
  bg_tint TEXT NOT NULL DEFAULT 'bg-slate-50',
  tag_en TEXT,
  tag_hi TEXT,
  is_urgent BOOLEAN NOT NULL DEFAULT false,
  rx_required BOOLEAN NOT NULL DEFAULT false,
  is_bestseller BOOLEAN NOT NULL DEFAULT false,
  in_stock BOOLEAN NOT NULL DEFAULT true,
  search_keywords TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. ORDERS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id TEXT PRIMARY KEY,
  order_type TEXT NOT NULL DEFAULT 'cart' CHECK (order_type IN ('cart', 'photo')),
  location_id TEXT NOT NULL REFERENCES public.locations(id),
  village_name_en TEXT NOT NULL,
  village_name_hi TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL CHECK (char_length(customer_phone) >= 10),
  landmark TEXT NOT NULL,
  payment_mode TEXT NOT NULL DEFAULT 'cod' CHECK (payment_mode IN ('cod', 'upi')),
  payment_status TEXT NOT NULL DEFAULT 'cod_pending' CHECK (payment_status IN ('cod_pending', 'pending', 'upi_initiated', 'paid')),
  upi_ref TEXT,
  stage TEXT NOT NULL DEFAULT 'placed' CHECK (stage IN ('placed', 'packed', 'out_for_delivery', 'delivered', 'cancelled')),
  stage_timestamps JSONB NOT NULL DEFAULT '{}'::jsonb,
  subtotal INTEGER NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  total INTEGER NOT NULL DEFAULT 0 CHECK (total >= 0),
  eta_range TEXT NOT NULL,
  rider JSONB NOT NULL DEFAULT '{}'::jsonb,
  photo_url TEXT,
  photo_order JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 5. ORDER_ITEMS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES public.products(id),
  store_id TEXT NOT NULL REFERENCES public.stores(id),
  product_name_en TEXT NOT NULL,
  product_name_hi TEXT NOT NULL,
  unit_en TEXT NOT NULL,
  unit_hi TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('kirana', 'medicines', 'food', 'fashion')),
  store_name_en TEXT NOT NULL,
  store_name_hi TEXT NOT NULL,
  store_phone TEXT NOT NULL,
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total INTEGER GENERATED ALWAYS AS (unit_price * quantity) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Helpful Indexes for fast village & order queries
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category);
CREATE INDEX IF NOT EXISTS idx_products_bestseller ON public.products(is_bestseller) WHERE is_bestseller = true;
CREATE INDEX IF NOT EXISTS idx_orders_location_id ON public.orders(location_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer_phone ON public.orders(customer_phone);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_store_id ON public.order_items(store_id);

-- Auto-update updated_at on orders
CREATE OR REPLACE FUNCTION public.set_orders_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_orders_updated_at();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- --- STORES: Public read-only catalog; only service_role/admins mutate ---
DROP POLICY IF EXISTS "Public read open stores" ON public.stores;
CREATE POLICY "Public read open stores"
  ON public.stores
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- --- LOCATIONS: Public read active service areas ---
DROP POLICY IF EXISTS "Public read active locations" ON public.locations;
CREATE POLICY "Public read active locations"
  ON public.locations
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

-- --- PRODUCTS: Public read in-stock catalog; authenticated admins full CRUD ---
DROP POLICY IF EXISTS "Public read products" ON public.products;
CREATE POLICY "Public read products"
  ON public.products
  FOR SELECT
  TO anon, authenticated
  USING (in_stock = true OR auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Admin insert products" ON public.products;
CREATE POLICY "Admin insert products"
  ON public.products
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admin update products" ON public.products;
CREATE POLICY "Admin update products"
  ON public.products
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admin delete products" ON public.products;
CREATE POLICY "Admin delete products"
  ON public.products
  FOR DELETE
  TO authenticated
  USING (true);

-- --- ORDERS: Allow placing orders from storefront checkout ---
DROP POLICY IF EXISTS "Customers can insert orders" ON public.orders;
CREATE POLICY "Customers can insert orders"
  ON public.orders
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(customer_name)) > 0
    AND char_length(regexp_replace(customer_phone, '[^0-9]', '', 'g')) = 10
    AND char_length(trim(landmark)) > 0
    AND subtotal >= 0
    AND delivery_fee >= 0
    AND total >= 0
    AND stage = 'placed'
  );

-- Allow authenticated admins/shopkeepers to read & update orders (stage + photo order bill)
-- NOTE: In production, restrict to your specific admin email/role claim in JWT.
DROP POLICY IF EXISTS "Read own orders" ON public.orders;
CREATE POLICY "Read own orders"
  ON public.orders
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin update order stage" ON public.orders;
CREATE POLICY "Admin update order stage"
  ON public.orders
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Enable Supabase Realtime on orders so OrderTrackerModal updates live across devices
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

-- --- ORDER_ITEMS: Allow inserting line items for newly placed orders ---
DROP POLICY IF EXISTS "Customers can insert order items" ON public.order_items;
CREATE POLICY "Customers can insert order items"
  ON public.order_items
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    quantity > 0
    AND unit_price >= 0
    AND EXISTS (
      SELECT 1 FROM public.orders o WHERE o.id = order_id
    )
  );

DROP POLICY IF EXISTS "Read own order items" ON public.order_items;
CREATE POLICY "Read own order items"
  ON public.order_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.orders o
      WHERE o.id = order_id
        AND (
          auth.jwt() ->> 'phone' = ('+91' || o.customer_phone)
          OR auth.jwt() ->> 'role' = 'admin'
        )
    )
  );

-- ============================================================================
-- SUPABASE STORAGE BUCKET & RLS POLICIES FOR PHOTO ORDERS (photo-orders)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'photo-orders',
  'photo-orders',
  true,
  5242880, -- 5 MB max per parchi/prescription image
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 5242880;

DROP POLICY IF EXISTS "Public read photo-orders images" ON storage.objects;
CREATE POLICY "Public read photo-orders images"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'photo-orders');

DROP POLICY IF EXISTS "Allow uploading photo-orders images" ON storage.objects;
CREATE POLICY "Allow uploading photo-orders images"
  ON storage.objects
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'photo-orders');

