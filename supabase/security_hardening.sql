-- ============================================================================
-- ASHO — PRODUCTION SECURITY HARDENING MIGRATION
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor AFTER `asho_cafe_mvp.sql`.
-- Implements:
--   1. Database-backed RBAC (`public.user_profiles`) — zero client-side role trust
--   2. Strict Row Level Security (RLS) across ALL tables
--   3. Server-verified order & price calculation RPC (`create_verified_order`)
--   4. Atomic rating & auto-defaulter RPCs (`rate_delivery_partner`, `submit_customer_rating_and_status`)
--   5. Restricted Storage bucket (`menu-images`: owners/admins only, jpg/png/webp, max 2 MB)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. USER PROFILES TABLE (Authoritative Role-Based Access Control)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'customer'
    CHECK (role IN ('customer', 'shop_owner', 'delivery_partner', 'admin')),
  store_id TEXT REFERENCES public.stores(id) ON DELETE SET NULL,
  delivery_partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Link orders to authenticated Supabase users when signed in
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_user_profiles_role ON public.user_profiles(role);
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders(user_id);

-- Auto-create a 'customer' profile when any new user registers via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone TEXT;
BEGIN
  v_phone := right(regexp_replace(coalesce(NEW.phone, NEW.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g'), 10);
  INSERT INTO public.user_profiles (id, email, phone, role)
  VALUES (
    NEW.id,
    NEW.email,
    CASE WHEN char_length(v_phone) = 10 THEN v_phone ELSE NULL END,
    'customer'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = coalesce(EXCLUDED.email, public.user_profiles.email),
    phone = coalesce(EXCLUDED.phone, public.user_profiles.phone),
    updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- Backfill any existing auth.users into user_profiles as 'customer' if missing
INSERT INTO public.user_profiles (id, email, phone, role)
SELECT
  u.id,
  u.email,
  NULLIF(right(regexp_replace(coalesce(u.phone, u.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g'), 10), ''),
  'customer'
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. SECURITY DEFINER ROLE HELPER FUNCTIONS (Used inside RLS Policies)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT role FROM public.user_profiles WHERE id = auth.uid()),
    'anon'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_my_role() = 'admin';
$$;

CREATE OR REPLACE FUNCTION public.my_store_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT store_id
  FROM public.user_profiles
  WHERE id = auth.uid() AND role = 'shop_owner';
$$;

CREATE OR REPLACE FUNCTION public.my_delivery_partner_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT delivery_partner_id
  FROM public.user_profiles
  WHERE id = auth.uid() AND role = 'delivery_partner';
$$;

CREATE OR REPLACE FUNCTION public.my_phone()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT phone FROM public.user_profiles WHERE id = auth.uid()),
    NULLIF(right(regexp_replace(coalesce(auth.jwt() ->> 'phone', ''), '[^0-9]', '', 'g'), 10), '')
  );
$$;

-- ----------------------------------------------------------------------------
-- 3. STRICT ROW LEVEL SECURITY (RLS) ON EVERY TABLE
-- ----------------------------------------------------------------------------
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- Drop all permissive MVP policies before installing strict ones
DROP POLICY IF EXISTS "MVP stores read" ON public.stores;
DROP POLICY IF EXISTS "MVP stores write" ON public.stores;
DROP POLICY IF EXISTS "Public read open stores" ON public.stores;
DROP POLICY IF EXISTS "MVP products all" ON public.products;
DROP POLICY IF EXISTS "Public read products" ON public.products;
DROP POLICY IF EXISTS "Admin insert products" ON public.products;
DROP POLICY IF EXISTS "Admin update products" ON public.products;
DROP POLICY IF EXISTS "Admin delete products" ON public.products;
DROP POLICY IF EXISTS "MVP delivery_partners all" ON public.delivery_partners;
DROP POLICY IF EXISTS "MVP customers all" ON public.customers;
DROP POLICY IF EXISTS "MVP customer_ratings all" ON public.customer_ratings;
DROP POLICY IF EXISTS "MVP orders select" ON public.orders;
DROP POLICY IF EXISTS "MVP orders insert" ON public.orders;
DROP POLICY IF EXISTS "MVP orders update" ON public.orders;
DROP POLICY IF EXISTS "Read own orders" ON public.orders;
DROP POLICY IF EXISTS "Customers can insert orders" ON public.orders;
DROP POLICY IF EXISTS "Admin update order stage" ON public.orders;
DROP POLICY IF EXISTS "MVP order_items all" ON public.order_items;
DROP POLICY IF EXISTS "Read own order items" ON public.order_items;
DROP POLICY IF EXISTS "Customers can insert order items" ON public.order_items;

-- === USER_PROFILES ===
DROP POLICY IF EXISTS "Users read own profile" ON public.user_profiles;
CREATE POLICY "Users read own profile"
  ON public.user_profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage all profiles" ON public.user_profiles;
CREATE POLICY "Admins manage all profiles"
  ON public.user_profiles FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- === LOCATIONS ===
DROP POLICY IF EXISTS "Public read active locations" ON public.locations;
CREATE POLICY "Public read active locations"
  ON public.locations FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage locations" ON public.locations;
CREATE POLICY "Admins manage locations"
  ON public.locations FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- === STORES ===
-- Remove plaintext passcodes so they can never leak through table reads
UPDATE public.stores SET passcode = NULL WHERE passcode IS NOT NULL;

DROP POLICY IF EXISTS "Public read stores" ON public.stores;
CREATE POLICY "Public read stores"
  ON public.stores FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Shop owners update own store" ON public.stores;
CREATE POLICY "Shop owners update own store"
  ON public.stores FOR UPDATE
  TO authenticated
  USING (id = public.my_store_id() OR public.is_admin())
  WITH CHECK (id = public.my_store_id() OR public.is_admin());

DROP POLICY IF EXISTS "Admins insert or delete stores" ON public.stores;
CREATE POLICY "Admins insert or delete stores"
  ON public.stores FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins delete stores" ON public.stores;
CREATE POLICY "Admins delete stores"
  ON public.stores FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- === PRODUCTS (MENU ITEMS) ===
DROP POLICY IF EXISTS "Public read in-stock menu items" ON public.products;
CREATE POLICY "Public read in-stock menu items"
  ON public.products FOR SELECT
  TO anon, authenticated
  USING (
    in_stock = true
    OR store_id = public.my_store_id()
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Owners manage own store menu items" ON public.products;
CREATE POLICY "Owners manage own store menu items"
  ON public.products FOR INSERT
  TO authenticated
  WITH CHECK (store_id = public.my_store_id() OR public.is_admin());

DROP POLICY IF EXISTS "Owners update own store menu items" ON public.products;
CREATE POLICY "Owners update own store menu items"
  ON public.products FOR UPDATE
  TO authenticated
  USING (store_id = public.my_store_id() OR public.is_admin())
  WITH CHECK (store_id = public.my_store_id() OR public.is_admin());

DROP POLICY IF EXISTS "Owners delete own store menu items" ON public.products;
CREATE POLICY "Owners delete own store menu items"
  ON public.products FOR DELETE
  TO authenticated
  USING (store_id = public.my_store_id() OR public.is_admin());

-- === DELIVERY PARTNERS ===
-- Clear plaintext passcodes in favor of Supabase Auth RBAC
UPDATE public.delivery_partners SET passcode = '***AUTH_MANAGED***' WHERE passcode <> '***AUTH_MANAGED***';

DROP POLICY IF EXISTS "Staff and self read delivery partners" ON public.delivery_partners;
CREATE POLICY "Staff and self read delivery partners"
  ON public.delivery_partners FOR SELECT
  TO authenticated
  USING (
    id = public.my_delivery_partner_id()
    OR public.get_my_role() IN ('shop_owner', 'admin')
  );

DROP POLICY IF EXISTS "Admins manage delivery partners" ON public.delivery_partners;
CREATE POLICY "Admins manage delivery partners"
  ON public.delivery_partners FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- === CUSTOMERS ===
DROP POLICY IF EXISTS "Staff read customers" ON public.customers;
CREATE POLICY "Staff read customers"
  ON public.customers FOR SELECT
  TO authenticated
  USING (
    phone = public.my_phone()
    OR public.get_my_role() IN ('shop_owner', 'delivery_partner', 'admin')
  );

DROP POLICY IF EXISTS "Admins manage customers" ON public.customers;
CREATE POLICY "Admins manage customers"
  ON public.customers FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- === ORDERS ===
-- Customers read ONLY their own orders; owners read their cafe's orders;
-- delivery partners read ONLY orders assigned to them; admins read all.
DROP POLICY IF EXISTS "Role-scoped orders select" ON public.orders;
CREATE POLICY "Role-scoped orders select"
  ON public.orders FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR user_id = auth.uid()
    OR (public.my_phone() IS NOT NULL AND customer_phone = public.my_phone())
    OR (public.get_my_role() = 'shop_owner' AND store_id = public.my_store_id())
    OR (public.get_my_role() = 'delivery_partner' AND delivery_partner_id = public.my_delivery_partner_id())
  );

-- Direct client INSERT into `orders` is intentionally blocked except for admins;
-- customers MUST place orders through `public.create_verified_order(...)` RPC so prices are server-calculated.
DROP POLICY IF EXISTS "Admins direct insert orders" ON public.orders;
CREATE POLICY "Admins direct insert orders"
  ON public.orders FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Role-scoped orders update" ON public.orders;
CREATE POLICY "Role-scoped orders update"
  ON public.orders FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR (public.get_my_role() = 'shop_owner' AND store_id = public.my_store_id())
    OR (public.get_my_role() = 'delivery_partner' AND delivery_partner_id = public.my_delivery_partner_id())
  )
  WITH CHECK (
    public.is_admin()
    OR (public.get_my_role() = 'shop_owner' AND store_id = public.my_store_id())
    OR (public.get_my_role() = 'delivery_partner' AND delivery_partner_id = public.my_delivery_partner_id())
  );

DROP POLICY IF EXISTS "Admins delete orders" ON public.orders;
CREATE POLICY "Admins delete orders"
  ON public.orders FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- === ORDER ITEMS ===
DROP POLICY IF EXISTS "Role-scoped order_items select" ON public.order_items;
CREATE POLICY "Role-scoped order_items select"
  ON public.order_items FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (
          o.user_id = auth.uid()
          OR (public.my_phone() IS NOT NULL AND o.customer_phone = public.my_phone())
          OR (public.get_my_role() = 'shop_owner' AND o.store_id = public.my_store_id())
          OR (public.get_my_role() = 'delivery_partner' AND o.delivery_partner_id = public.my_delivery_partner_id())
        )
    )
  );

DROP POLICY IF EXISTS "Admins manage order_items" ON public.order_items;
CREATE POLICY "Admins manage order_items"
  ON public.order_items FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- === CUSTOMER RATINGS ===
DROP POLICY IF EXISTS "Delivery partner insert ratings for assigned orders" ON public.customer_ratings;
CREATE POLICY "Delivery partner insert ratings for assigned orders"
  ON public.customer_ratings FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (
      public.get_my_role() = 'delivery_partner'
      AND delivery_partner_id = public.my_delivery_partner_id()
      AND EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = order_id AND o.delivery_partner_id = public.my_delivery_partner_id()
      )
    )
  );

DROP POLICY IF EXISTS "Admin and author read customer ratings" ON public.customer_ratings;
CREATE POLICY "Admin and author read customer ratings"
  ON public.customer_ratings FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR delivery_partner_id = public.my_delivery_partner_id()
  );

-- ----------------------------------------------------------------------------
-- 4. SERVER-SIDE ORDER & PRICE INTEGRITY RPC (Never Trusts Frontend Prices!)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_verified_order(
  p_location_id TEXT,
  p_store_id TEXT,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_landmark TEXT,
  p_payment_mode TEXT,
  p_upi_ref TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_store RECORD;
  v_loc RECORD;
  v_prod RECORD;
  v_item JSONB;
  v_qty INTEGER;
  v_clean_phone TEXT;
  v_clean_name TEXT;
  v_clean_landmark TEXT;
  v_clean_upi_ref TEXT;
  v_is_defaulter BOOLEAN := false;
  v_subtotal INTEGER := 0;
  v_delivery_fee INTEGER := 0;
  v_total INTEGER := 0;
  v_payment_status TEXT;
  v_order_id TEXT;
  v_now_str TEXT;
  v_item_count INTEGER := 0;
BEGIN
  -- 1. Validate and sanitize inputs
  v_clean_name := left(trim(regexp_replace(coalesce(p_customer_name, ''), '<[^>]*>', '', 'g')), 80);
  v_clean_phone := right(regexp_replace(coalesce(p_customer_phone, ''), '[^0-9]', '', 'g'), 10);
  v_clean_landmark := left(trim(regexp_replace(coalesce(p_landmark, ''), '<[^>]*>', '', 'g')), 160);
  v_clean_upi_ref := NULLIF(left(trim(regexp_replace(coalesce(p_upi_ref, ''), '[^a-zA-Z0-9_-]', '', 'g')), 40), '');

  IF char_length(v_clean_name) < 2 THEN
    RAISE EXCEPTION 'Invalid customer name';
  END IF;
  IF char_length(v_clean_phone) <> 10 THEN
    RAISE EXCEPTION 'Valid 10-digit mobile number required';
  END IF;
  IF char_length(v_clean_landmark) < 3 THEN
    RAISE EXCEPTION 'Valid delivery landmark/address required';
  END IF;
  IF p_payment_mode NOT IN ('cod', 'upi') THEN
    RAISE EXCEPTION 'Invalid payment mode';
  END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item';
  END IF;

  -- 2. Verify store exists & is open
  SELECT * INTO v_store FROM public.stores WHERE id = p_store_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found';
  END IF;
  IF NOT v_store.is_open THEN
    RAISE EXCEPTION 'Store is currently closed for orders';
  END IF;

  -- 3. Verify active location & fetch authoritative delivery fee rules
  SELECT * INTO v_loc FROM public.locations WHERE id = p_location_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected delivery area is unavailable';
  END IF;

  -- 4. Server-side Defaulter Check (blocks COD tampering)
  SELECT is_defaulter INTO v_is_defaulter FROM public.customers WHERE phone = v_clean_phone;
  IF coalesce(v_is_defaulter, false) AND p_payment_mode = 'cod' THEN
    RAISE EXCEPTION 'COD disabled for this number due to past order issues; please pay via UPI';
  END IF;

  -- 5. Recalculate subtotal strictly from DB `products` prices (never trusting client prices!)
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item ->> 'quantity')::INTEGER;
    IF v_qty IS NULL OR v_qty < 1 OR v_qty > 50 THEN
      RAISE EXCEPTION 'Invalid item quantity (must be 1..50)';
    END IF;

    SELECT * INTO v_prod
    FROM public.products
    WHERE id = (v_item ->> 'product_id')
      AND in_stock = true;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product % is unavailable or out of stock', (v_item ->> 'product_id');
    END IF;

    v_subtotal := v_subtotal + (v_prod.price * v_qty);
    v_item_count := v_item_count + 1;
  END LOOP;

  IF v_item_count = 0 OR v_subtotal <= 0 THEN
    RAISE EXCEPTION 'No valid items in order';
  END IF;

  -- 6. Compute authoritative delivery fee and grand total
  IF v_subtotal >= v_loc.free_delivery_above THEN
    v_delivery_fee := 0;
  ELSE
    v_delivery_fee := v_loc.delivery_fee;
  END IF;
  v_total := v_subtotal + v_delivery_fee;

  -- Never allow clients to forge 'paid' status directly — admin/gateway verifies payment
  v_payment_status := CASE
    WHEN p_payment_mode = 'cod' THEN 'cod_pending'
    WHEN v_clean_upi_ref IS NOT NULL THEN 'upi_initiated'
    ELSE 'pending'
  END;

  v_order_id := 'ASHO-' || floor(1000 + random() * 9000)::INT::TEXT || '-' || substr(md5(random()::text), 1, 3);
  v_now_str := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM');

  -- 7. Upsert customer profile (preserving existing defaulter status)
  INSERT INTO public.customers (phone, name, updated_at)
  VALUES (v_clean_phone, v_clean_name, now())
  ON CONFLICT (phone) DO UPDATE SET
    name = EXCLUDED.name,
    updated_at = now();

  -- 8. Insert verified order
  INSERT INTO public.orders (
    id, user_id, order_type, location_id, store_id,
    village_name_en, village_name_hi,
    customer_name, customer_phone, landmark,
    payment_mode, payment_status, upi_ref,
    status, stage, stage_timestamps,
    subtotal, delivery_fee, total, eta_range
  ) VALUES (
    v_order_id, auth.uid(), 'cart', v_loc.id, v_store.id,
    v_loc.name_en, v_loc.name_hi,
    v_clean_name, v_clean_phone, v_clean_landmark,
    p_payment_mode, v_payment_status, v_clean_upi_ref,
    'pending', 'pending', jsonb_build_object('pending', v_now_str),
    v_subtotal, v_delivery_fee, v_total, v_loc.eta_range
  );

  -- 9. Insert verified order_items using authoritative DB product prices
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item ->> 'quantity')::INTEGER;
    SELECT * INTO v_prod FROM public.products WHERE id = (v_item ->> 'product_id');

    INSERT INTO public.order_items (
      order_id, product_id, store_id,
      product_name_en, product_name_hi,
      unit_en, unit_hi, category,
      store_name_en, store_name_hi, store_phone,
      unit_price, quantity
    ) VALUES (
      v_order_id, v_prod.id, v_store.id,
      v_prod.name_en, v_prod.name_hi,
      v_prod.unit_en, v_prod.unit_hi, v_prod.category,
      v_store.name_en, v_store.name_hi, v_store.phone,
      v_prod.price, v_qty
    );
  END LOOP;

  RETURN jsonb_build_object(
    'id', v_order_id,
    'subtotal', v_subtotal,
    'delivery_fee', v_delivery_fee,
    'total', v_total,
    'payment_status', v_payment_status,
    'status', 'pending'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_verified_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB)
  TO anon, authenticated;

-- Safe COD Eligibility Check RPC (only returns boolean + reason, never leaks full customer list)
CREATE OR REPLACE FUNCTION public.check_cod_eligibility(p_phone TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean TEXT;
  v_cust RECORD;
BEGIN
  v_clean := right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 10);
  IF char_length(v_clean) <> 10 THEN
    RETURN jsonb_build_object('is_defaulter', false, 'reason', NULL);
  END IF;

  SELECT is_defaulter, defaulter_reason INTO v_cust FROM public.customers WHERE phone = v_clean;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('is_defaulter', false, 'reason', NULL);
  END IF;

  RETURN jsonb_build_object(
    'is_defaulter', coalesce(v_cust.is_defaulter, false),
    'reason', CASE WHEN v_cust.is_defaulter THEN v_cust.defaulter_reason ELSE NULL END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_cod_eligibility(TEXT) TO anon, authenticated;

-- Server-Verified Customer Rating of Delivery Partner RPC (Only owner of delivered order)
CREATE OR REPLACE FUNCTION public.rate_delivery_partner(
  p_order_id TEXT,
  p_rating INTEGER,
  p_feedback TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_clean_fb TEXT;
  v_avg NUMERIC(3, 2);
  v_cnt INTEGER;
BEGIN
  IF p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'Rating must be between 1 and 5';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF v_order.status <> 'delivered' THEN
    RAISE EXCEPTION 'Can only rate delivered orders';
  END IF;
  IF v_order.delivery_boy_rating IS NOT NULL THEN
    RAISE EXCEPTION 'Order already rated';
  END IF;
  IF NOT (
    public.is_admin()
    OR (auth.uid() IS NOT NULL AND v_order.user_id = auth.uid())
    OR (public.my_phone() IS NOT NULL AND v_order.customer_phone = public.my_phone())
  ) THEN
    RAISE EXCEPTION 'Not authorized to rate this order';
  END IF;

  v_clean_fb := NULLIF(left(trim(regexp_replace(coalesce(p_feedback, ''), '<[^>]*>', '', 'g')), 240), '');

  UPDATE public.orders
  SET delivery_boy_rating = p_rating,
      delivery_boy_feedback = v_clean_fb
  WHERE id = p_order_id;

  IF v_order.delivery_partner_id IS NOT NULL THEN
    SELECT round(avg(delivery_boy_rating)::numeric, 2), count(delivery_boy_rating)
    INTO v_avg, v_cnt
    FROM public.orders
    WHERE delivery_partner_id = v_order.delivery_partner_id
      AND delivery_boy_rating IS NOT NULL;

    UPDATE public.delivery_partners
    SET avg_rating = coalesce(v_avg, 5.0),
        total_ratings = coalesce(v_cnt, 0)
    WHERE id = v_order.delivery_partner_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'avg_rating', v_avg, 'total_ratings', v_cnt);
END;
$$;

GRANT EXECUTE ON FUNCTION public.rate_delivery_partner(TEXT, INTEGER, TEXT) TO authenticated;

-- Server-Verified Delivery Partner Rating of Customer + Auto-Defaulter RPC
CREATE OR REPLACE FUNCTION public.submit_customer_rating_and_status(
  p_order_id TEXT,
  p_rating INTEGER,
  p_reason TEXT,
  p_next_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_dp_id UUID;
  v_clean_reason TEXT;
  v_avg NUMERIC(3, 2);
  v_cnt INTEGER;
  v_flag BOOLEAN;
  v_now_str TEXT;
BEGIN
  IF p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'Rating must be between 1 and 5';
  END IF;
  IF p_next_status NOT IN ('delivered', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid completion status';
  END IF;

  v_clean_reason := left(trim(regexp_replace(coalesce(p_reason, ''), '<[^>]*>', '', 'g')), 200);
  IF char_length(v_clean_reason) < 2 THEN
    RAISE EXCEPTION 'Reason is required';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  v_dp_id := coalesce(public.my_delivery_partner_id(), v_order.delivery_partner_id);
  IF NOT (
    public.is_admin()
    OR (public.get_my_role() = 'delivery_partner' AND v_order.delivery_partner_id = public.my_delivery_partner_id())
  ) THEN
    RAISE EXCEPTION 'Only the assigned delivery partner or admin can complete this order';
  END IF;

  v_now_str := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM');

  UPDATE public.orders
  SET status = p_next_status,
      stage = p_next_status,
      stage_timestamps = coalesce(stage_timestamps, '{}'::jsonb) || jsonb_build_object(p_next_status, v_now_str)
  WHERE id = p_order_id;

  IF v_dp_id IS NOT NULL THEN
    INSERT INTO public.customer_ratings (order_id, customer_phone, delivery_partner_id, rating, reason)
    VALUES (p_order_id, v_order.customer_phone, v_dp_id, p_rating, v_clean_reason);
  END IF;

  SELECT round(avg(rating)::numeric, 2), count(rating)
  INTO v_avg, v_cnt
  FROM public.customer_ratings
  WHERE customer_phone = v_order.customer_phone;

  v_avg := coalesce(v_avg, p_rating);
  v_cnt := coalesce(v_cnt, 1);
  v_flag := (p_rating <= 2) OR (v_avg < 2.5);

  INSERT INTO public.customers (phone, name, avg_rating, total_ratings, is_defaulter, defaulter_reason, updated_at)
  VALUES (
    v_order.customer_phone,
    v_order.customer_name,
    v_avg,
    v_cnt,
    v_flag,
    CASE WHEN v_flag THEN v_clean_reason ELSE NULL END,
    now()
  )
  ON CONFLICT (phone) DO UPDATE SET
    avg_rating = EXCLUDED.avg_rating,
    total_ratings = EXCLUDED.total_ratings,
    is_defaulter = public.customers.is_defaulter OR EXCLUDED.is_defaulter,
    defaulter_reason = CASE
      WHEN EXCLUDED.is_defaulter THEN EXCLUDED.defaulter_reason
      ELSE public.customers.defaulter_reason
    END,
    updated_at = now();

  RETURN jsonb_build_object('ok', true, 'avg_rating', v_avg, 'is_defaulter', v_flag);
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_customer_rating_and_status(TEXT, INTEGER, TEXT, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. STRICT SUPABASE STORAGE SECURITY (`menu-images`: 2MB max, jpg/png/webp, owners/admins only)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'menu-images',
  'menu-images',
  true,
  2097152, -- Strict 2 MB cap
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Public read menu-images" ON storage.objects;
DROP POLICY IF EXISTS "Upload menu-images" ON storage.objects;
DROP POLICY IF EXISTS "Update menu-images" ON storage.objects;
DROP POLICY IF EXISTS "Owners and admins upload menu-images" ON storage.objects;
DROP POLICY IF EXISTS "Owners and admins update menu-images" ON storage.objects;
DROP POLICY IF EXISTS "Owners and admins delete menu-images" ON storage.objects;

CREATE POLICY "Public read menu-images"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'menu-images');

CREATE POLICY "Owners and admins upload menu-images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'menu-images'
    AND (
      public.is_admin()
      OR (
        public.get_my_role() = 'shop_owner'
        AND (storage.foldername(name))[1] = public.my_store_id()
      )
    )
  );

CREATE POLICY "Owners and admins update menu-images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'menu-images'
    AND (
      public.is_admin()
      OR (
        public.get_my_role() = 'shop_owner'
        AND (storage.foldername(name))[1] = public.my_store_id()
      )
    )
  );

CREATE POLICY "Owners and admins delete menu-images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'menu-images'
    AND (
      public.is_admin()
      OR (
        public.get_my_role() = 'shop_owner'
        AND (storage.foldername(name))[1] = public.my_store_id()
      )
    )
  );

-- ============================================================================
-- HOW TO PROMOTE YOUR REAL ADMIN / CAFE OWNER / DELIVERY PARTNER IN SUPABASE:
-- ============================================================================
-- 1. Sign up each staff account normally via Supabase Auth (Email or Phone OTP).
-- 2. Run one of these in Supabase SQL Editor:
--
--   -- Make Admin:
--   UPDATE public.user_profiles SET role = 'admin' WHERE email = 'your-admin@example.com';
--
--   -- Make Cafe Owner (linked to ChahaChillum Cafe):
--   UPDATE public.user_profiles
--   SET role = 'shop_owner', store_id = 'cafe-asho-main'
--   WHERE email = 'cafe@asho.in';
--
--   -- Make Delivery Partner (linked to delivery_partners row):
--   UPDATE public.user_profiles
--   SET role = 'delivery_partner',
--       delivery_partner_id = (SELECT id FROM public.delivery_partners WHERE phone = '7037313650' LIMIT 1)
--   WHERE phone = '7037313650';
-- ============================================================================
