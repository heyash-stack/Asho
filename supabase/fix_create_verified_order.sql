-- ============================================================================
-- ASHO — FIX `public.create_verified_order` RPC & SCHEMA CACHE
-- ============================================================================
-- Run this entire script once in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent:
--   1. Ensures all tables & columns referenced by `create_verified_order` exist
--      (including `orders.store_id`, `order_items.store_id`, `menu_items.is_available`,
--       `profiles.wallet_balance`, `app_settings`, etc.)
--   2. Drops ALL old overloaded versions of `public.create_verified_order`
--   3. Creates the single canonical `public.create_verified_order` matching the
--      exact parameter names & types sent by `src/lib/supabaseService.ts`
--      (works for both the 14-arg primary call and 10-arg fallback call)
--   4. Grants EXECUTE to `anon` and `authenticated`
--   5. Reloads the PostgREST schema cache (`NOTIFY pgrst, 'reload schema'`)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ENSURE ALL REQUIRED TABLES & COLUMNS EXIST
-- ----------------------------------------------------------------------------

-- 1a. `public.orders`
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS order_type TEXT NOT NULL DEFAULT 'cart';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS location_id TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS store_id TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS village_name_en TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS village_name_hi TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_name TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_phone TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS landmark TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_mode TEXT DEFAULT 'upi';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'pending';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS upi_ref TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_proof_url TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS stage TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS stage_timestamps JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS subtotal INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_fee INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS distance_km NUMERIC(6, 2);
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_lat DOUBLE PRECISION;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_lng DOUBLE PRECISION;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS free_delivery_applied BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS promo_code TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS discount_amount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS wallet_used NUMERIC(10, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS scheduled_for TIMESTAMPTZ;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS total INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS eta_range TEXT;

-- Relax any legacy CHECK constraints on `orders` that block new statuses/payment states
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_stage_check;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_mode_check;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'placed', 'accepted', 'preparing', 'packed', 'picked_up', 'out_for_delivery', 'delivered', 'cancelled')) NOT VALID;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_mode_check
  CHECK (payment_mode IN ('cod', 'upi', 'whatsapp')) NOT VALID;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_status_check
  CHECK (payment_status IN ('pending', 'cod_pending', 'upi_initiated', 'paid', 'failed')) NOT VALID;

CREATE INDEX IF NOT EXISTS idx_orders_store_id ON public.orders(store_id);
CREATE INDEX IF NOT EXISTS idx_orders_scheduled_for ON public.orders(scheduled_for) WHERE scheduled_for IS NOT NULL;

-- 1b. `public.order_items`
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS order_id TEXT;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS product_id TEXT;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS store_id TEXT;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS product_name_en TEXT;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS product_name_hi TEXT;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS unit_en TEXT;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS unit_hi TEXT;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS store_name_en TEXT;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS store_name_hi TEXT;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS store_phone TEXT;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS unit_price INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 1;

-- Drop legacy FK/check so items from `public.menu_items` can always be inserted
ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_product_id_fkey;
ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_category_check;

-- 1c. `public.stores`
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS name_en TEXT;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS name_hi TEXT;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '7037313650';
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION DEFAULT 29.3942263;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION DEFAULT 79.2919727;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS is_open BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- 1d. `public.locations`
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS name_en TEXT;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS name_hi TEXT;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS eta_range TEXT DEFAULT '20-25 mins';
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS distance_km NUMERIC(6, 2) DEFAULT 1.50;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- 1e. `public.customers`
CREATE TABLE IF NOT EXISTS public.customers (
  phone TEXT PRIMARY KEY,
  name TEXT,
  avg_rating NUMERIC(3, 2) NOT NULL DEFAULT 5.0,
  total_ratings INTEGER NOT NULL DEFAULT 0,
  is_defaulter BOOLEAN NOT NULL DEFAULT false,
  defaulter_reason TEXT,
  cod_enabled BOOLEAN NOT NULL DEFAULT false,
  free_delivery_enabled BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS is_defaulter BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS free_delivery_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 1f. `public.profiles`
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS store_id TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS free_delivery_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS wallet_balance NUMERIC(10, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 1g. `public.menu_items` (if present)
DO $$
BEGIN
  IF to_regclass('public.menu_items') IS NOT NULL THEN
    ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT true;
    ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS in_stock BOOLEAN NOT NULL DEFAULT true;
  END IF;
END $$;

-- 1h. `public.app_settings`
CREATE TABLE IF NOT EXISTS public.app_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  free_delivery_enabled BOOLEAN NOT NULL DEFAULT false,
  delivery_rate_per_km INTEGER NOT NULL DEFAULT 10,
  min_delivery_fee INTEGER NOT NULL DEFAULT 10,
  cafe_latitude DOUBLE PRECISION NOT NULL DEFAULT 29.3942263,
  cafe_longitude DOUBLE PRECISION NOT NULL DEFAULT 79.2919727,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS free_delivery_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS delivery_rate_per_km INTEGER NOT NULL DEFAULT 10;
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS min_delivery_fee INTEGER NOT NULL DEFAULT 10;
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS cafe_latitude DOUBLE PRECISION NOT NULL DEFAULT 29.3942263;
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS cafe_longitude DOUBLE PRECISION NOT NULL DEFAULT 79.2919727;

INSERT INTO public.app_settings (
  id, free_delivery_enabled, delivery_rate_per_km, min_delivery_fee, cafe_latitude, cafe_longitude
)
VALUES ('default', false, 10, 10, 29.3942263, 79.2919727)
ON CONFLICT (id) DO NOTHING;

-- 1i. Haversine distance helper (`public.haversine_km`)
CREATE OR REPLACE FUNCTION public.haversine_km(
  lat1 DOUBLE PRECISION,
  lon1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lon2 DOUBLE PRECISION
)
RETURNS NUMERIC(6, 2)
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  r CONSTANT DOUBLE PRECISION := 6371.0;
  dlat DOUBLE PRECISION;
  dlon DOUBLE PRECISION;
  a DOUBLE PRECISION;
  c DOUBLE PRECISION;
BEGIN
  IF lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN
    RETURN 1.50;
  END IF;
  dlat := radians(lat2 - lat1);
  dlon := radians(lon2 - lon1);
  a := sin(dlat / 2.0) * sin(dlat / 2.0)
     + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon / 2.0) * sin(dlon / 2.0);
  c := 2.0 * atan2(sqrt(LEAST(1.0, GREATEST(0.0, a))), sqrt(LEAST(1.0, GREATEST(0.0, 1.0 - a))));
  RETURN ROUND((r * c)::NUMERIC, 2);
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. DROP ALL OLD / OVERLOADED VERSIONS OF `public.create_verified_order`
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT oid::regprocedure AS sig
    FROM pg_proc
    WHERE proname = 'create_verified_order'
      AND pronamespace = 'public'::regnamespace
  LOOP
    EXECUTE 'DROP FUNCTION IF EXISTS ' || r.sig || ' CASCADE';
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 3. CREATE CANONICAL `public.create_verified_order`
--    Matches exact parameter names & types sent by `src/lib/supabaseService.ts`
--    (Optional params default cleanly so 10-arg through 14-arg calls all match)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_verified_order(
  p_location_id TEXT,
  p_store_id TEXT,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_landmark TEXT,
  p_payment_mode TEXT,
  p_upi_ref TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb,
  p_customer_lat DOUBLE PRECISION DEFAULT NULL,
  p_customer_lng DOUBLE PRECISION DEFAULT NULL,
  p_payment_proof_url TEXT DEFAULT NULL,
  p_promo_code TEXT DEFAULT NULL,
  p_use_wallet BOOLEAN DEFAULT false,
  p_scheduled_for TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_store RECORD;
  v_resolved_store_id TEXT;
  v_loc RECORD;
  v_settings RECORD;
  v_prod RECORD;
  v_item JSONB;
  v_qty INTEGER;
  v_clean_phone TEXT;
  v_clean_name TEXT;
  v_clean_landmark TEXT;
  v_clean_upi_ref TEXT;
  v_clean_proof_url TEXT;
  v_is_defaulter BOOLEAN := false;
  v_user_cod_enabled BOOLEAN := false;
  v_cust_cod_enabled BOOLEAN := false;
  v_user_free_delivery BOOLEAN := false;
  v_cust_free_delivery BOOLEAN := false;
  v_global_free_delivery BOOLEAN := false;
  v_rate_per_km INTEGER := 10;
  v_min_fee INTEGER := 10;
  v_cafe_lat DOUBLE PRECISION := 29.3942263;
  v_cafe_lng DOUBLE PRECISION := 79.2919727;
  v_target_lat DOUBLE PRECISION;
  v_target_lng DOUBLE PRECISION;
  v_distance_km NUMERIC(6, 2) := 1.00;
  v_subtotal INTEGER := 0;
  v_delivery_fee INTEGER := 0;
  v_free_applied BOOLEAN := false;
  v_promo_check JSONB;
  v_applied_promo_code TEXT := NULL;
  v_discount_amount INTEGER := 0;
  v_payable_before_wallet NUMERIC(10, 2) := 0;
  v_wallet_bal NUMERIC(10, 2) := 0;
  v_wallet_used NUMERIC(10, 2) := 0;
  v_remaining_wallet NUMERIC(10, 2) := 0;
  v_total INTEGER := 0;
  v_payment_status TEXT;
  v_order_id TEXT;
  v_now_str TEXT;
  v_item_count INTEGER := 0;
  v_prod_found BOOLEAN := false;
  v_sched_ist TIME;
BEGIN
  v_clean_name := left(trim(regexp_replace(coalesce(p_customer_name, ''), '<[^>]*>', '', 'g')), 80);
  v_clean_phone := right(regexp_replace(coalesce(p_customer_phone, ''), '[^0-9]', '', 'g'), 10);
  v_clean_landmark := left(trim(regexp_replace(coalesce(p_landmark, ''), '<[^>]*>', '', 'g')), 160);
  v_clean_upi_ref := NULLIF(left(trim(regexp_replace(coalesce(p_upi_ref, ''), '[^a-zA-Z0-9_-]', '', 'g')), 40), '');
  v_clean_proof_url := CASE
    WHEN p_payment_proof_url IS NOT NULL AND p_payment_proof_url LIKE 'https://%'
      THEN left(trim(p_payment_proof_url), 500)
    ELSE NULL
  END;

  IF char_length(v_clean_name) < 2 THEN
    RAISE EXCEPTION 'Please enter your full name';
  END IF;
  IF char_length(v_clean_phone) <> 10 THEN
    RAISE EXCEPTION 'Valid 10-digit mobile number is required';
  END IF;
  IF char_length(v_clean_landmark) < 3 THEN
    RAISE EXCEPTION 'Full delivery address / landmark is required';
  END IF;
  IF p_payment_mode NOT IN ('cod', 'upi') THEN
    RAISE EXCEPTION 'Invalid payment mode';
  END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item';
  END IF;

  -- Validate optional scheduled delivery time (08:00 - 21:00 IST, up to 14 days ahead)
  IF p_scheduled_for IS NOT NULL THEN
    IF p_scheduled_for < now() + interval '10 minutes' THEN
      RAISE EXCEPTION 'Scheduled delivery time must be at least 15 minutes from now';
    END IF;
    IF p_scheduled_for > now() + interval '14 days' THEN
      RAISE EXCEPTION 'Orders can be scheduled up to 14 days in advance';
    END IF;
    v_sched_ist := (p_scheduled_for AT TIME ZONE 'Asia/Kolkata')::TIME;
    IF v_sched_ist < TIME '08:00:00' OR v_sched_ist > TIME '21:00:00' THEN
      RAISE EXCEPTION 'Scheduled time must be within cafe operating hours (8:00 AM – 9:00 PM)';
    END IF;
  END IF;

  -- Resolve store directly in `public.stores`, or via `public.cafes.store_id` if a cafe UUID was passed
  v_resolved_store_id := p_store_id;
  SELECT * INTO v_store FROM public.stores WHERE id = v_resolved_store_id;

  IF NOT FOUND AND to_regclass('public.cafes') IS NOT NULL THEN
    SELECT c.store_id INTO v_resolved_store_id
    FROM public.cafes c
    WHERE c.id::text = p_store_id OR c.store_id = p_store_id
    LIMIT 1;

    IF v_resolved_store_id IS NOT NULL THEN
      SELECT * INTO v_store FROM public.stores WHERE id = v_resolved_store_id;
    END IF;
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found';
  END IF;
  IF NOT coalesce(v_store.is_open, true) AND p_scheduled_for IS NULL THEN
    RAISE EXCEPTION 'Store is currently closed for immediate orders';
  END IF;

  SELECT * INTO v_loc FROM public.locations WHERE id = p_location_id AND coalesce(is_active, true) = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Please select a valid delivery village/area';
  END IF;

  SELECT * INTO v_settings FROM public.app_settings WHERE id = 'default';
  IF FOUND THEN
    v_global_free_delivery := coalesce(v_settings.free_delivery_enabled, false);
    v_rate_per_km := coalesce(v_settings.delivery_rate_per_km, 10);
    v_min_fee := coalesce(v_settings.min_delivery_fee, 10);
    v_cafe_lat := coalesce(v_store.latitude, v_settings.cafe_latitude, 29.3942263);
    v_cafe_lng := coalesce(v_store.longitude, v_settings.cafe_longitude, 79.2919727);
  ELSE
    v_cafe_lat := coalesce(v_store.latitude, 29.3942263);
    v_cafe_lng := coalesce(v_store.longitude, 79.2919727);
  END IF;

  SELECT is_defaulter, cod_enabled, free_delivery_enabled
  INTO v_is_defaulter, v_cust_cod_enabled, v_cust_free_delivery
  FROM public.customers
  WHERE phone = v_clean_phone;

  IF auth.uid() IS NOT NULL THEN
    SELECT cod_enabled, free_delivery_enabled, coalesce(wallet_balance, 0)
    INTO v_user_cod_enabled, v_user_free_delivery, v_wallet_bal
    FROM public.profiles
    WHERE id = auth.uid()
    FOR UPDATE;
  END IF;

  IF p_payment_mode = 'cod' THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Cash on Delivery (COD) requires an admin-approved signed-in account; please pay via UPI';
    END IF;
    IF coalesce(v_is_defaulter, false) THEN
      RAISE EXCEPTION 'COD disabled for this number due to past order issues; please pay via UPI';
    END IF;
    IF NOT (coalesce(v_user_cod_enabled, false) OR coalesce(v_cust_cod_enabled, false)) THEN
      RAISE EXCEPTION 'Cash on Delivery (COD) is not enabled for your account; please pay via UPI';
    END IF;
  END IF;

  -- Verify items & calculate subtotal strictly from database prices
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item ->> 'quantity')::INTEGER;
    IF v_qty IS NULL OR v_qty < 1 OR v_qty > 50 THEN
      RAISE EXCEPTION 'Invalid item quantity (must be 1..50)';
    END IF;

    v_prod_found := false;

    IF to_regclass('public.menu_items') IS NOT NULL THEN
      SELECT id, name_en, name_hi, unit_en, unit_hi, category, price
      INTO v_prod
      FROM public.menu_items
      WHERE id = (v_item ->> 'product_id')
        AND coalesce(is_available, true) = true
        AND coalesce(in_stock, true) = true;
      v_prod_found := FOUND;
    END IF;

    IF NOT v_prod_found AND to_regclass('public.products') IS NOT NULL THEN
      SELECT id, name_en, name_hi, unit_en, unit_hi, category, price
      INTO v_prod
      FROM public.products
      WHERE id = (v_item ->> 'product_id')
        AND coalesce(in_stock, true) = true;
      v_prod_found := FOUND;
    END IF;

    IF NOT v_prod_found THEN
      RAISE EXCEPTION 'Menu item % is currently Out of Stock', (v_item ->> 'product_id');
    END IF;

    v_subtotal := v_subtotal + (v_prod.price * v_qty);
    v_item_count := v_item_count + 1;
  END LOOP;

  IF v_item_count = 0 OR v_subtotal <= 0 THEN
    RAISE EXCEPTION 'No valid items in order';
  END IF;

  -- Calculate distance (km) and delivery fee (₹10/km unless Admin free delivery is enabled)
  IF p_customer_lat IS NOT NULL AND p_customer_lng IS NOT NULL
     AND p_customer_lat BETWEEN -90 AND 90
     AND p_customer_lng BETWEEN -180 AND 180 THEN
    v_target_lat := p_customer_lat;
    v_target_lng := p_customer_lng;
    v_distance_km := public.haversine_km(v_cafe_lat, v_cafe_lng, v_target_lat, v_target_lng);
  ELSE
    v_target_lat := v_loc.latitude;
    v_target_lng := v_loc.longitude;
    v_distance_km := CASE
      WHEN v_target_lat IS NOT NULL AND v_target_lng IS NOT NULL
        THEN public.haversine_km(v_cafe_lat, v_cafe_lng, v_target_lat, v_target_lng)
      ELSE coalesce(v_loc.distance_km, 1.50)
    END;
  END IF;

  IF v_global_free_delivery OR coalesce(v_user_free_delivery, false) OR coalesce(v_cust_free_delivery, false) THEN
    v_delivery_fee := 0;
    v_free_applied := true;
  ELSE
    v_delivery_fee := GREATEST(v_min_fee, ROUND(v_distance_km * v_rate_per_km)::INTEGER);
    v_free_applied := false;
  END IF;

  -- Optional Promo Code validation & redemption (safe if `promo_codes` migration wasn't run yet)
  IF p_promo_code IS NOT NULL AND length(trim(p_promo_code)) > 0 THEN
    IF to_regclass('public.promo_codes') IS NOT NULL
       AND to_regprocedure('public.validate_promo_code(text,integer,integer,text)') IS NOT NULL THEN
      v_promo_check := public.validate_promo_code(p_promo_code, v_subtotal, v_delivery_fee, v_clean_phone);
      IF coalesce((v_promo_check ->> 'valid')::BOOLEAN, false) IS NOT TRUE THEN
        RAISE EXCEPTION '%', coalesce(v_promo_check ->> 'message', 'Invalid promo code');
      END IF;

      v_applied_promo_code := v_promo_check ->> 'code';
      v_discount_amount := GREATEST(0, coalesce((v_promo_check ->> 'discount_amount')::INTEGER, 0));

      UPDATE public.promo_codes
      SET current_uses = current_uses + 1, updated_at = now()
      WHERE code = v_applied_promo_code
        AND (max_uses IS NULL OR current_uses < max_uses);

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Promo code % has reached its usage limit', v_applied_promo_code;
      END IF;
    ELSE
      RAISE EXCEPTION 'Promo codes are not configured yet';
    END IF;
  END IF;

  -- Optional Wallet Balance redemption
  v_payable_before_wallet := GREATEST(0, v_subtotal + v_delivery_fee - v_discount_amount);
  v_remaining_wallet := coalesce(v_wallet_bal, 0);

  IF coalesce(p_use_wallet, false) AND auth.uid() IS NOT NULL AND v_wallet_bal > 0 AND v_payable_before_wallet > 0 THEN
    v_wallet_used := FLOOR(LEAST(v_wallet_bal, v_payable_before_wallet));
    IF v_wallet_used > 0 THEN
      UPDATE public.profiles
      SET wallet_balance = wallet_balance - v_wallet_used,
          updated_at = now()
      WHERE id = auth.uid()
      RETURNING wallet_balance INTO v_remaining_wallet;
    END IF;
  END IF;

  v_total := GREATEST(0, ROUND(v_payable_before_wallet - v_wallet_used)::INTEGER);

  v_payment_status := CASE
    WHEN v_total = 0 THEN 'paid'
    WHEN p_payment_mode = 'cod' THEN 'cod_pending'
    WHEN v_clean_upi_ref IS NOT NULL OR v_clean_proof_url IS NOT NULL THEN 'upi_initiated'
    ELSE 'pending'
  END;

  v_order_id := 'ASHO-' || floor(1000 + random() * 9000)::INT::TEXT || '-' || substr(md5(random()::text), 1, 3);
  v_now_str := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM');

  INSERT INTO public.customers (phone, name, updated_at)
  VALUES (v_clean_phone, v_clean_name, now())
  ON CONFLICT (phone) DO UPDATE SET
    name = EXCLUDED.name,
    updated_at = now();

  INSERT INTO public.orders (
    id, user_id, order_type, location_id, store_id,
    village_name_en, village_name_hi,
    customer_name, customer_phone, landmark,
    payment_mode, payment_status, upi_ref, payment_proof_url,
    status, stage, stage_timestamps,
    subtotal, delivery_fee, distance_km, customer_lat, customer_lng, free_delivery_applied,
    promo_code, discount_amount, wallet_used, scheduled_for,
    total, eta_range
  ) VALUES (
    v_order_id, auth.uid(), 'cart', v_loc.id, v_store.id,
    coalesce(v_loc.name_en, 'Awala Kot'), coalesce(v_loc.name_hi, v_loc.name_en, 'अवला कोट'),
    v_clean_name, v_clean_phone, v_clean_landmark,
    p_payment_mode, v_payment_status, v_clean_upi_ref, v_clean_proof_url,
    'pending', 'pending', jsonb_build_object('pending', v_now_str),
    v_subtotal, v_delivery_fee, v_distance_km, v_target_lat, v_target_lng, v_free_applied,
    v_applied_promo_code, v_discount_amount, v_wallet_used, p_scheduled_for,
    v_total, coalesce(v_loc.eta_range, '20-25 mins')
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item ->> 'quantity')::INTEGER;
    v_prod_found := false;

    IF to_regclass('public.menu_items') IS NOT NULL THEN
      SELECT id, name_en, name_hi, unit_en, unit_hi, category, price
      INTO v_prod
      FROM public.menu_items
      WHERE id = (v_item ->> 'product_id');
      v_prod_found := FOUND;
    END IF;

    IF NOT v_prod_found AND to_regclass('public.products') IS NOT NULL THEN
      SELECT id, name_en, name_hi, unit_en, unit_hi, category, price
      INTO v_prod
      FROM public.products
      WHERE id = (v_item ->> 'product_id');
      v_prod_found := FOUND;
    END IF;

    INSERT INTO public.order_items (
      order_id, product_id, store_id,
      product_name_en, product_name_hi,
      unit_en, unit_hi, category,
      store_name_en, store_name_hi, store_phone,
      unit_price, quantity
    ) VALUES (
      v_order_id,
      v_prod.id,
      v_store.id,
      coalesce(v_prod.name_en, 'Cafe Item'),
      coalesce(v_prod.name_hi, v_prod.name_en, 'कैफ़े आइटम'),
      coalesce(v_prod.unit_en, '1 serving'),
      coalesce(v_prod.unit_hi, v_prod.unit_en, '1 सर्विंग'),
      coalesce(v_prod.category, 'cafe'),
      coalesce(v_store.name_en, 'ChahaChillum Cafe'),
      coalesce(v_store.name_hi, v_store.name_en, 'चाहाचिलम कैफ़े'),
      coalesce(v_store.phone, '7037313650'),
      v_prod.price,
      v_qty
    );
  END LOOP;

  RETURN jsonb_build_object(
    'id', v_order_id,
    'subtotal', v_subtotal,
    'delivery_fee', v_delivery_fee,
    'distance_km', v_distance_km,
    'customer_lat', v_target_lat,
    'customer_lng', v_target_lng,
    'free_delivery_applied', v_free_applied,
    'promo_code', v_applied_promo_code,
    'discount_amount', v_discount_amount,
    'wallet_used', v_wallet_used,
    'remaining_wallet_balance', v_remaining_wallet,
    'scheduled_for', p_scheduled_for,
    'payment_proof_url', v_clean_proof_url,
    'total', v_total,
    'payment_status', v_payment_status,
    'status', 'pending'
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. GRANT EXECUTE & RELOAD POSTGREST SCHEMA CACHE
-- ----------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.create_verified_order(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB,
  DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, BOOLEAN, TIMESTAMPTZ
) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
