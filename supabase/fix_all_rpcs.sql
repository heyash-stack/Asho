-- ============================================================================
-- ASHO — UNIFIED FIX FOR ALL 10 SUPABASE RPCs & POSTGREST SCHEMA CACHE
-- ============================================================================
-- Run this entire script once in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent:
--   1. Ensures all tables & columns referenced by every RPC exist beforehand
--      (orders, order_items, stores, cafes, locations, customers, customer_ratings,
--       delivery_partners, profiles, menu_items, app_settings, promo_codes,
--       partner_registrations)
--   2. Recreates role & distance helper functions (`get_my_role`, `is_admin`,
--      `my_store_id`, `my_delivery_partner_id`, `my_phone`, `haversine_km`)
--   3. Drops ALL old / mismatched overloads of all 10 app RPCs dynamically
--   4. Creates all 10 RPCs matching exact frontend parameter names & types in
--      `src/lib/supabaseService.ts`:
--        1. public.submit_customer_rating_and_status
--        2. public.delivery_partner_update_order
--        3. public.rate_delivery_partner
--        4. public.create_verified_order
--        5. public.check_cod_eligibility
--        6. public.validate_promo_code
--        7. public.validate_referral_code
--        8. public.admin_remove_cafe
--        9. public.admin_update_user_controls
--       10. public.review_partner_registration
--   5. Grants EXECUTE on all 10 RPCs to `anon` and `authenticated`
--   6. Runs `NOTIFY pgrst, 'reload schema';`
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. ENSURE ALL REQUIRED TABLES & COLUMNS EXIST
-- ----------------------------------------------------------------------------

-- 1a. `public.orders`
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS order_type TEXT NOT NULL DEFAULT 'cart';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS location_id TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS store_id TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_partner_id UUID;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS rider JSONB;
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
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_boy_rating INTEGER;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_boy_feedback TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_rating INTEGER;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cancel_reason TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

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
CREATE INDEX IF NOT EXISTS idx_orders_delivery_partner_id ON public.orders(delivery_partner_id);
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

ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_product_id_fkey;
ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_category_check;

-- 1c. `public.stores` & `public.cafes`
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'cafe';
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS name_en TEXT;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS name_hi TEXT;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS owner_name TEXT;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS owner_email TEXT;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS address_en TEXT;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS address_hi TEXT;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '7037313650';
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS whatsapp TEXT DEFAULT '917037313650';
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION DEFAULT 29.3942263;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION DEFAULT 79.2919727;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS is_open BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.cafes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  store_id TEXT,
  name TEXT NOT NULL,
  name_en TEXT,
  name_hi TEXT,
  area TEXT DEFAULT 'Awala Kot',
  address TEXT DEFAULT 'Main Market, Awala Kot',
  owner_name TEXT DEFAULT 'Cafe Partner',
  owner_email TEXT,
  phone TEXT DEFAULT '7037313650',
  whatsapp TEXT DEFAULT '917037313650',
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.8,
  eta_mins TEXT DEFAULT '20 mins',
  latitude DOUBLE PRECISION DEFAULT 29.3942263,
  longitude DOUBLE PRECISION DEFAULT 79.2919727,
  is_open BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS store_id TEXT;
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS is_open BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- 1d. `public.locations`
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS name_en TEXT;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS name_hi TEXT;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS eta_range TEXT DEFAULT '20-25 mins';
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS distance_km NUMERIC(6, 2) DEFAULT 1.50;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- 1e. `public.delivery_partners`
CREATE TABLE IF NOT EXISTS public.delivery_partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT UNIQUE NOT NULL,
  passcode TEXT NOT NULL DEFAULT '***AUTH_MANAGED***',
  avg_rating NUMERIC(3, 2) NOT NULL DEFAULT 5.0,
  total_ratings INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.delivery_partners ADD COLUMN IF NOT EXISTS passcode TEXT NOT NULL DEFAULT '***AUTH_MANAGED***';
ALTER TABLE public.delivery_partners ADD COLUMN IF NOT EXISTS avg_rating NUMERIC(3, 2) NOT NULL DEFAULT 5.0;
ALTER TABLE public.delivery_partners ADD COLUMN IF NOT EXISTS total_ratings INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.delivery_partners ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- 1f. `public.customers` & `public.customer_ratings`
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
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS avg_rating NUMERIC(3, 2) NOT NULL DEFAULT 5.0;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS total_ratings INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS is_defaulter BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS defaulter_reason TEXT;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS free_delivery_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS public.customer_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_phone TEXT NOT NULL,
  delivery_partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1g. `public.profiles`
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS store_id TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS delivery_partner_id UUID;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS free_delivery_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referral_code TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referred_by TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS wallet_balance NUMERIC(10, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 1h. `public.menu_items` (if present)
DO $$
BEGIN
  IF to_regclass('public.menu_items') IS NOT NULL THEN
    ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT true;
    ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS in_stock BOOLEAN NOT NULL DEFAULT true;
  END IF;
END $$;

-- 1i. `public.app_settings`
CREATE TABLE IF NOT EXISTS public.app_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  free_delivery_enabled BOOLEAN NOT NULL DEFAULT false,
  delivery_rate_per_km INTEGER NOT NULL DEFAULT 10,
  min_delivery_fee INTEGER NOT NULL DEFAULT 10,
  cafe_latitude DOUBLE PRECISION NOT NULL DEFAULT 29.3942263,
  cafe_longitude DOUBLE PRECISION NOT NULL DEFAULT 79.2919727,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (
  id, free_delivery_enabled, delivery_rate_per_km, min_delivery_fee, cafe_latitude, cafe_longitude
)
VALUES ('default', false, 10, 10, 29.3942263, 79.2919727)
ON CONFLICT (id) DO NOTHING;

-- 1j. `public.promo_codes`
CREATE TABLE IF NOT EXISTS public.promo_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('flat', 'percentage', 'free_delivery')),
  discount_value INTEGER NOT NULL DEFAULT 0,
  min_order_value INTEGER NOT NULL DEFAULT 0,
  max_uses INTEGER,
  current_uses INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  first_order_only BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1k. `public.partner_registrations`
CREATE TABLE IF NOT EXISTS public.partner_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  partner_type TEXT NOT NULL CHECK (partner_type IN ('shop_owner', 'delivery_partner')),
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  cafe_name TEXT,
  cafe_address TEXT,
  vehicle_type TEXT,
  vehicle_number TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note TEXT,
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. ROLE & HAVERSINE HELPER FUNCTIONS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com' THEN 'admin'
    ELSE coalesce((SELECT role FROM public.profiles WHERE id = auth.uid()), 'anon')
  END;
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
  FROM public.profiles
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
  FROM public.profiles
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
    (SELECT phone FROM public.profiles WHERE id = auth.uid()),
    NULLIF(right(regexp_replace(coalesce(auth.jwt() ->> 'phone', ''), '[^0-9]', '', 'g'), 10), '')
  );
$$;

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
-- 3. DROP ALL OLD / OVERLOADED VERSIONS OF ALL 10 APP RPCs
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT oid::regprocedure AS sig
    FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace
      AND proname IN (
        'submit_customer_rating_and_status',
        'delivery_partner_update_order',
        'rate_delivery_partner',
        'create_verified_order',
        'check_cod_eligibility',
        'validate_promo_code',
        'validate_referral_code',
        'admin_remove_cafe',
        'admin_update_user_controls',
        'review_partner_registration'
      )
  LOOP
    EXECUTE 'DROP FUNCTION IF EXISTS ' || r.sig || ' CASCADE';
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 4. RPC #1: `public.submit_customer_rating_and_status`
--    Called from `DeliveryPanelScreen.tsx` -> `supabaseService.ts`
--    Params: (p_order_id, p_rating, p_reason, p_next_status)
-- ----------------------------------------------------------------------------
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
  v_total INTEGER;
  v_is_defaulter BOOLEAN;
  v_now_str TEXT;
BEGIN
  IF public.get_my_role() NOT IN ('delivery_partner', 'admin') THEN
    RAISE EXCEPTION 'Only delivery partners or admins can complete deliveries';
  END IF;
  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'Rating must be between 1 and 5';
  END IF;
  IF p_next_status NOT IN ('delivered', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid completion status';
  END IF;

  v_clean_reason := left(trim(regexp_replace(coalesce(p_reason, ''), '<[^>]*>', '', 'g')), 200);
  IF char_length(v_clean_reason) < 2 THEN
    RAISE EXCEPTION 'A reason is required for customer rating';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  v_dp_id := coalesce(public.my_delivery_partner_id(), v_order.delivery_partner_id);

  IF public.get_my_role() = 'delivery_partner'
     AND v_order.delivery_partner_id IS NOT NULL
     AND v_order.delivery_partner_id IS DISTINCT FROM v_dp_id THEN
    RAISE EXCEPTION 'Not authorized to update this order';
  END IF;

  v_now_str := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM');

  UPDATE public.orders
  SET
    status = p_next_status,
    stage = p_next_status,
    delivery_partner_id = coalesce(delivery_partner_id, v_dp_id),
    customer_rating = p_rating,
    cancel_reason = CASE WHEN p_next_status = 'cancelled' THEN v_clean_reason ELSE cancel_reason END,
    delivered_at = CASE WHEN p_next_status = 'delivered' THEN now() ELSE delivered_at END,
    payment_status = CASE
      WHEN p_next_status = 'delivered' AND payment_mode = 'cod' THEN 'paid'
      ELSE payment_status
    END,
    stage_timestamps = coalesce(stage_timestamps, '{}'::jsonb) || jsonb_build_object(p_next_status, v_now_str),
    updated_at = now()
  WHERE id = p_order_id;

  IF v_dp_id IS NOT NULL THEN
    INSERT INTO public.customer_ratings (order_id, customer_phone, delivery_partner_id, rating, reason)
    VALUES (p_order_id, v_order.customer_phone, v_dp_id, p_rating, v_clean_reason);
  END IF;

  SELECT ROUND(AVG(rating)::NUMERIC, 2), COUNT(*)::INTEGER
  INTO v_avg, v_total
  FROM public.customer_ratings
  WHERE customer_phone = v_order.customer_phone;

  v_avg := coalesce(v_avg, p_rating::NUMERIC);
  v_total := coalesce(v_total, 1);
  v_is_defaulter := (p_rating <= 2) OR (v_avg < 2.5);

  INSERT INTO public.customers (phone, name, avg_rating, total_ratings, is_defaulter, defaulter_reason, updated_at)
  VALUES (
    v_order.customer_phone,
    coalesce(v_order.customer_name, 'Customer'),
    v_avg,
    v_total,
    v_is_defaulter,
    CASE WHEN v_is_defaulter THEN v_clean_reason ELSE NULL END,
    now()
  )
  ON CONFLICT (phone) DO UPDATE SET
    name = coalesce(EXCLUDED.name, public.customers.name),
    avg_rating = EXCLUDED.avg_rating,
    total_ratings = EXCLUDED.total_ratings,
    is_defaulter = public.customers.is_defaulter OR EXCLUDED.is_defaulter,
    defaulter_reason = CASE
      WHEN EXCLUDED.is_defaulter THEN EXCLUDED.defaulter_reason
      ELSE public.customers.defaulter_reason
    END,
    cod_enabled = CASE
      WHEN EXCLUDED.is_defaulter THEN false
      ELSE public.customers.cod_enabled
    END,
    updated_at = now();

  IF v_is_defaulter AND v_order.customer_phone IS NOT NULL THEN
    UPDATE public.profiles
    SET cod_enabled = false, updated_at = now()
    WHERE phone = v_order.customer_phone
       OR (v_order.user_id IS NOT NULL AND id = v_order.user_id);
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'avg_rating', v_avg,
    'is_defaulter', v_is_defaulter
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. RPC #2: `public.delivery_partner_update_order`
--    Params: (p_order_id, p_next_status)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delivery_partner_update_order(
  p_order_id TEXT,
  p_next_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_dp RECORD;
  v_role TEXT;
  v_my_dp_id UUID;
  v_now_str TEXT;
  v_next_ts JSONB;
BEGIN
  v_role := public.get_my_role();
  IF v_role NOT IN ('delivery_partner', 'admin') THEN
    RAISE EXCEPTION 'Only delivery partners or admins can update delivery status';
  END IF;

  IF p_next_status NOT IN ('picked_up', 'out_for_delivery', 'delivered', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid delivery status transition';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  v_my_dp_id := public.my_delivery_partner_id();
  IF v_my_dp_id IS NOT NULL THEN
    SELECT * INTO v_dp FROM public.delivery_partners WHERE id = v_my_dp_id;
  END IF;

  IF v_role = 'delivery_partner'
     AND v_order.delivery_partner_id IS NOT NULL
     AND v_order.delivery_partner_id IS DISTINCT FROM v_my_dp_id THEN
    RAISE EXCEPTION 'Order is assigned to another delivery partner';
  END IF;

  v_now_str := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM');
  v_next_ts := coalesce(v_order.stage_timestamps, '{}'::jsonb) || jsonb_build_object(p_next_status, v_now_str);

  UPDATE public.orders
  SET
    status = p_next_status,
    stage = p_next_status,
    stage_timestamps = v_next_ts,
    delivery_partner_id = coalesce(delivery_partner_id, v_my_dp_id),
    delivered_at = CASE WHEN p_next_status = 'delivered' THEN now() ELSE delivered_at END,
    rider = CASE
      WHEN v_dp.id IS NOT NULL THEN jsonb_build_object('id', v_dp.id, 'name', v_dp.name, 'phone', v_dp.phone)
      ELSE rider
    END,
    updated_at = now()
  WHERE id = p_order_id;

  RETURN jsonb_build_object(
    'ok', true,
    'status', p_next_status,
    'delivery_partner_id', coalesce(v_order.delivery_partner_id, v_my_dp_id)
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. RPC #3: `public.rate_delivery_partner`
--    Params: (p_order_id, p_rating, p_feedback)
-- ----------------------------------------------------------------------------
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
  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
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
      delivery_boy_feedback = v_clean_fb,
      updated_at = now()
  WHERE id = p_order_id;

  IF v_order.delivery_partner_id IS NOT NULL THEN
    SELECT round(avg(delivery_boy_rating)::numeric, 2), count(delivery_boy_rating)::INTEGER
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

-- ----------------------------------------------------------------------------
-- 7. RPC #4: `public.check_cod_eligibility`
--    Params: (p_phone)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_cod_eligibility(p_phone TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean TEXT;
  v_cust RECORD;
  v_user RECORD;
  v_is_defaulter BOOLEAN := false;
  v_cod_enabled BOOLEAN := false;
  v_free_delivery BOOLEAN := false;
  v_reason TEXT := NULL;
BEGIN
  v_clean := right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 10);

  IF char_length(v_clean) = 10 THEN
    SELECT is_defaulter, defaulter_reason, cod_enabled, free_delivery_enabled
    INTO v_cust
    FROM public.customers
    WHERE phone = v_clean;

    IF FOUND THEN
      v_is_defaulter := coalesce(v_cust.is_defaulter, false);
      v_reason := CASE WHEN v_is_defaulter THEN v_cust.defaulter_reason ELSE NULL END;
      v_cod_enabled := coalesce(v_cust.cod_enabled, false);
      v_free_delivery := coalesce(v_cust.free_delivery_enabled, false);
    END IF;
  END IF;

  IF auth.uid() IS NOT NULL THEN
    SELECT cod_enabled, free_delivery_enabled
    INTO v_user
    FROM public.profiles
    WHERE id = auth.uid();

    IF FOUND THEN
      v_cod_enabled := v_cod_enabled OR coalesce(v_user.cod_enabled, false);
      v_free_delivery := v_free_delivery OR coalesce(v_user.free_delivery_enabled, false);
    END IF;
  ELSE
    v_cod_enabled := false;
  END IF;

  IF v_is_defaulter THEN
    v_cod_enabled := false;
  END IF;

  RETURN jsonb_build_object(
    'is_defaulter', v_is_defaulter,
    'cod_enabled', v_cod_enabled,
    'free_delivery_enabled', v_free_delivery,
    'reason', v_reason
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. RPC #5: `public.validate_promo_code`
--    Params: (p_code, p_subtotal, p_delivery_fee, p_customer_phone)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_promo_code(
  p_code TEXT,
  p_subtotal INTEGER,
  p_delivery_fee INTEGER DEFAULT 0,
  p_customer_phone TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_code TEXT;
  v_clean_phone TEXT;
  v_promo RECORD;
  v_prior_orders INTEGER := 0;
  v_discount INTEGER := 0;
BEGIN
  v_clean_code := upper(regexp_replace(trim(coalesce(p_code, '')), '[^A-Za-z0-9_-]', '', 'g'));
  v_clean_phone := NULLIF(right(regexp_replace(coalesce(p_customer_phone, ''), '[^0-9]', '', 'g'), 10), '');

  IF char_length(v_clean_code) < 2 THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Please enter a valid promo code.');
  END IF;

  SELECT * INTO v_promo
  FROM public.promo_codes
  WHERE code = v_clean_code;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Promo code not found.');
  END IF;

  IF NOT v_promo.is_active THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This promo code is currently inactive.');
  END IF;

  IF v_promo.max_uses IS NOT NULL AND v_promo.current_uses >= v_promo.max_uses THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This promo code has reached its usage limit.');
  END IF;

  IF coalesce(p_subtotal, 0) < v_promo.min_order_value THEN
    RETURN jsonb_build_object(
      'valid', false,
      'message', format('Minimum order of ₹%s required for %s.', v_promo.min_order_value, v_promo.code)
    );
  END IF;

  IF v_promo.first_order_only THEN
    SELECT count(*) INTO v_prior_orders
    FROM public.orders
    WHERE status <> 'cancelled'
      AND (
        (auth.uid() IS NOT NULL AND user_id = auth.uid())
        OR (v_clean_phone IS NOT NULL AND customer_phone = v_clean_phone)
      );

    IF v_prior_orders > 0 THEN
      RETURN jsonb_build_object(
        'valid', false,
        'message', format('%s is valid on your first order only.', v_promo.code)
      );
    END IF;
  END IF;

  IF v_promo.discount_type = 'flat' THEN
    v_discount := LEAST(v_promo.discount_value, GREATEST(0, coalesce(p_subtotal, 0)));
  ELSIF v_promo.discount_type = 'percentage' THEN
    v_discount := LEAST(
      GREATEST(0, coalesce(p_subtotal, 0)),
      ROUND((GREATEST(0, coalesce(p_subtotal, 0)) * v_promo.discount_value) / 100.0)::INTEGER
    );
  ELSIF v_promo.discount_type = 'free_delivery' THEN
    v_discount := GREATEST(0, coalesce(p_delivery_fee, 0));
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'code', v_promo.code,
    'discount_type', v_promo.discount_type,
    'discount_value', v_promo.discount_value,
    'discount_amount', v_discount,
    'min_order_value', v_promo.min_order_value,
    'first_order_only', v_promo.first_order_only,
    'message', format('%s applied! You save ₹%s.', v_promo.code, v_discount)
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. RPC #6: `public.validate_referral_code`
--    Params: (p_code)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_referral_code(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean TEXT;
  v_referrer RECORD;
BEGIN
  v_clean := upper(regexp_replace(trim(coalesce(p_code, '')), '[^A-Za-z0-9_-]', '', 'g'));
  IF char_length(v_clean) < 4 THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Enter a valid referral code (e.g. ASHO-A1B2C3).');
  END IF;

  SELECT id, full_name, referral_code
  INTO v_referrer
  FROM public.profiles
  WHERE referral_code = v_clean
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Referral code not found.');
  END IF;

  IF auth.uid() IS NOT NULL AND v_referrer.id = auth.uid() THEN
    RETURN jsonb_build_object('valid', false, 'message', 'You cannot use your own referral code.');
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'code', v_referrer.referral_code,
    'referrer_name', coalesce(NULLIF(trim(v_referrer.full_name), ''), 'an Asho friend'),
    'message', 'Valid referral code! Both you & your friend earn ₹20 wallet credit on your first delivered order.'
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. RPC #7: `public.create_verified_order`
--     Params: all 14 frontend args (8 optional defaults -> matches 10..14 args)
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

  IF p_promo_code IS NOT NULL AND length(trim(p_promo_code)) > 0 THEN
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
  END IF;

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
-- 11. RPC #8: `public.admin_remove_cafe`
--     Params: (p_cafe_id, p_store_id)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_remove_cafe(
  p_cafe_id TEXT,
  p_store_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_store TEXT := coalesce(NULLIF(trim(p_store_id), ''), trim(p_cafe_id));
  v_has_orders BOOLEAN := false;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required to remove a cafe';
  END IF;

  DELETE FROM public.cafes
  WHERE id::text = p_cafe_id
     OR (v_target_store IS NOT NULL AND store_id = v_target_store);

  SELECT EXISTS(
    SELECT 1 FROM public.orders WHERE store_id = v_target_store
  ) INTO v_has_orders;

  IF v_has_orders THEN
    UPDATE public.stores
    SET is_active = false, is_open = false
    WHERE id = v_target_store;
  ELSE
    DELETE FROM public.stores WHERE id = v_target_store;
  END IF;

  UPDATE public.profiles
  SET store_id = NULL, updated_at = now()
  WHERE store_id = v_target_store OR store_id = p_cafe_id;

  RETURN jsonb_build_object(
    'ok', true,
    'removed_id', p_cafe_id,
    'deactivated_store_due_to_order_history', v_has_orders
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 12. RPC #9: `public.admin_update_user_controls`
--     Params: (p_user_id, p_phone, p_name, p_cod_enabled,
--              p_free_delivery_enabled, p_is_defaulter, p_defaulter_reason)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_user_controls(
  p_user_id UUID DEFAULT NULL,
  p_phone TEXT DEFAULT NULL,
  p_name TEXT DEFAULT NULL,
  p_cod_enabled BOOLEAN DEFAULT NULL,
  p_free_delivery_enabled BOOLEAN DEFAULT NULL,
  p_is_defaulter BOOLEAN DEFAULT NULL,
  p_defaulter_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT;
  v_resolved_phone TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  v_clean_phone := NULLIF(right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 10), '');

  IF p_user_id IS NOT NULL THEN
    UPDATE public.profiles
    SET
      cod_enabled = coalesce(p_cod_enabled, cod_enabled),
      free_delivery_enabled = coalesce(p_free_delivery_enabled, free_delivery_enabled),
      updated_at = now()
    WHERE id = p_user_id;

    SELECT phone INTO v_resolved_phone FROM public.profiles WHERE id = p_user_id;
    v_clean_phone := coalesce(v_clean_phone, v_resolved_phone);
  END IF;

  IF v_clean_phone IS NOT NULL AND char_length(v_clean_phone) = 10 THEN
    UPDATE public.profiles
    SET
      cod_enabled = coalesce(p_cod_enabled, cod_enabled),
      free_delivery_enabled = coalesce(p_free_delivery_enabled, free_delivery_enabled),
      updated_at = now()
    WHERE phone = v_clean_phone;

    INSERT INTO public.customers (
      phone, name, cod_enabled, free_delivery_enabled, is_defaulter, defaulter_reason, updated_at
    ) VALUES (
      v_clean_phone,
      coalesce(NULLIF(trim(p_name), ''), 'Customer'),
      coalesce(p_cod_enabled, false),
      coalesce(p_free_delivery_enabled, false),
      coalesce(p_is_defaulter, false),
      CASE WHEN coalesce(p_is_defaulter, false) THEN coalesce(NULLIF(trim(p_defaulter_reason), ''), 'Flagged by Admin') ELSE NULL END,
      now()
    )
    ON CONFLICT (phone) DO UPDATE SET
      name = coalesce(NULLIF(trim(p_name), ''), public.customers.name),
      cod_enabled = coalesce(p_cod_enabled, public.customers.cod_enabled),
      free_delivery_enabled = coalesce(p_free_delivery_enabled, public.customers.free_delivery_enabled),
      is_defaulter = coalesce(p_is_defaulter, public.customers.is_defaulter),
      defaulter_reason = CASE
        WHEN p_is_defaulter IS NULL THEN public.customers.defaulter_reason
        WHEN p_is_defaulter = true THEN coalesce(NULLIF(trim(p_defaulter_reason), ''), 'Flagged by Admin')
        ELSE NULL
      END,
      updated_at = now();
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ----------------------------------------------------------------------------
-- 13. RPC #10: `public.review_partner_registration`
--     Params: (p_registration_id, p_decision, p_admin_note)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.review_partner_registration(
  p_registration_id UUID,
  p_decision TEXT,
  p_admin_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reg RECORD;
  v_clean_phone TEXT;
  v_clean_note TEXT;
  v_new_store_id TEXT;
  v_new_dp_id UUID;
  v_cafe_name TEXT;
  v_cafe_addr TEXT;
  v_id_type TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required to review registrations';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected';
  END IF;

  SELECT * INTO v_reg FROM public.partner_registrations WHERE id = p_registration_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registration record not found';
  END IF;

  v_clean_phone := right(regexp_replace(coalesce(v_reg.phone, ''), '[^0-9]', '', 'g'), 10);
  v_clean_note := NULLIF(left(trim(regexp_replace(coalesce(p_admin_note, ''), '<[^>]*>', '', 'g')), 240), '');

  IF p_decision = 'approved' THEN
    IF v_reg.partner_type = 'shop_owner' THEN
      v_cafe_name := coalesce(NULLIF(trim(v_reg.cafe_name), ''), v_reg.full_name || ' Cafe');
      v_cafe_addr := coalesce(NULLIF(trim(v_reg.cafe_address), ''), 'Awala Kot Service Area');
      v_new_store_id := 'cafe-' || left(regexp_replace(lower(v_cafe_name), '[^a-z0-9]+', '-', 'g'), 20)
                        || '-' || floor(100 + random() * 900)::INT::TEXT;

      INSERT INTO public.stores (
        id, category, name_en, name_hi, owner_name, owner_email,
        address_en, address_hi, phone, whatsapp,
        latitude, longitude, is_open, is_active, verified
      ) VALUES (
        v_new_store_id, 'cafe', v_cafe_name, v_cafe_name,
        v_reg.full_name, v_reg.email, v_cafe_addr, v_cafe_addr,
        v_clean_phone, '91' || v_clean_phone,
        29.3942263, 79.2919727, true, true, true
      );

      SELECT data_type INTO v_id_type
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'cafes' AND column_name = 'id';

      IF v_id_type = 'uuid' THEN
        INSERT INTO public.cafes (
          store_id, name, name_en, name_hi, area, address,
          owner_name, owner_email, phone, whatsapp,
          rating, eta_mins, latitude, longitude, is_open, is_active
        ) VALUES (
          v_new_store_id, v_cafe_name, v_cafe_name, v_cafe_name,
          v_cafe_addr, v_cafe_addr, v_reg.full_name, v_reg.email,
          v_clean_phone, '91' || v_clean_phone,
          4.8, '20 mins', 29.3942263, 79.2919727, true, true
        );
      ELSE
        INSERT INTO public.cafes (
          id, store_id, name, name_en, name_hi, area, address,
          owner_name, owner_email, phone, whatsapp,
          rating, eta_mins, latitude, longitude, is_open, is_active
        ) VALUES (
          v_new_store_id, v_new_store_id, v_cafe_name, v_cafe_name, v_cafe_name,
          v_cafe_addr, v_cafe_addr, v_reg.full_name, v_reg.email,
          v_clean_phone, '91' || v_clean_phone,
          4.8, '20 mins', 29.3942263, 79.2919727, true, true
        );
      END IF;

      UPDATE public.profiles
      SET role = 'shop_owner', store_id = v_new_store_id, updated_at = now()
      WHERE (v_reg.user_id IS NOT NULL AND id = v_reg.user_id)
         OR (v_reg.email IS NOT NULL AND lower(email) = lower(v_reg.email))
         OR (char_length(v_clean_phone) = 10 AND phone = v_clean_phone);

    ELSIF v_reg.partner_type = 'delivery_partner' THEN
      INSERT INTO public.delivery_partners (name, phone, passcode, avg_rating, total_ratings, is_active)
      VALUES (v_reg.full_name, v_clean_phone, '***AUTH_MANAGED***', 5.00, 0, true)
      ON CONFLICT (phone) DO UPDATE SET
        name = EXCLUDED.name,
        is_active = true
      RETURNING id INTO v_new_dp_id;

      UPDATE public.profiles
      SET role = 'delivery_partner', delivery_partner_id = v_new_dp_id, updated_at = now()
      WHERE (v_reg.user_id IS NOT NULL AND id = v_reg.user_id)
         OR (v_reg.email IS NOT NULL AND lower(email) = lower(v_reg.email))
         OR (char_length(v_clean_phone) = 10 AND phone = v_clean_phone);
    END IF;
  END IF;

  UPDATE public.partner_registrations
  SET
    status = p_decision,
    admin_note = v_clean_note,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    updated_at = now()
  WHERE id = p_registration_id;

  RETURN jsonb_build_object(
    'ok', true,
    'status', p_decision,
    'store_id', v_new_store_id,
    'delivery_partner_id', v_new_dp_id
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 14. GRANT EXECUTE ON ALL 10 RPCs TO `anon` AND `authenticated` + RELOAD CACHE
-- ----------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.submit_customer_rating_and_status(TEXT, INTEGER, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delivery_partner_update_order(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_delivery_partner(TEXT, INTEGER, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_cod_eligibility(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_promo_code(TEXT, INTEGER, INTEGER, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_referral_code(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_verified_order(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB,
  DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, BOOLEAN, TIMESTAMPTZ
) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_remove_cafe(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_user_controls(UUID, TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_partner_registration(UUID, TEXT, TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
