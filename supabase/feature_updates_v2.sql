-- ============================================================================
-- ASHO — FEATURE UPDATES V2 MIGRATION
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor AFTER `security_hardening.sql`.
-- Safe & idempotent (`IF NOT EXISTS` / `CREATE OR REPLACE`).
--
-- Implements:
--   1. Admin-controlled global & per-user Free Delivery (`app_settings`, `user_profiles`, `customers`)
--   2. Haversine distance-based Delivery Fee (₹10/km) with cafe & village coordinates
--   3. Admin-controlled COD (`cod_enabled` default `false` on `user_profiles` & `customers` + `users` if present)
--   4. Cafe Owner & Delivery Partner Registration queue (`partner_registrations` with `status = 'pending'`)
--      + Admin Approval/Rejection RPC (`review_partner_registration`)
--   5. Contact phone number update to `7037313650` across stores, riders, and locations
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. APP SETTINGS TABLE (Admin Global Free Delivery & Delivery Rate Controls)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  free_delivery_enabled BOOLEAN NOT NULL DEFAULT false,
  delivery_rate_per_km INTEGER NOT NULL DEFAULT 10 CHECK (delivery_rate_per_km >= 0),
  min_delivery_fee INTEGER NOT NULL DEFAULT 10 CHECK (min_delivery_fee >= 0),
  cafe_latitude DOUBLE PRECISION NOT NULL DEFAULT 29.3942263,
  cafe_longitude DOUBLE PRECISION NOT NULL DEFAULT 79.2919727,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (
  id, free_delivery_enabled, delivery_rate_per_km, min_delivery_fee, cafe_latitude, cafe_longitude
)
VALUES ('default', false, 10, 10, 29.3942263, 79.2919727)
ON CONFLICT (id) DO UPDATE SET
  cafe_latitude = EXCLUDED.cafe_latitude,
  cafe_longitude = EXCLUDED.cafe_longitude,
  updated_at = now();

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read app_settings" ON public.app_settings;
CREATE POLICY "Public read app_settings"
  ON public.app_settings FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins update app_settings" ON public.app_settings;
CREATE POLICY "Admins update app_settings"
  ON public.app_settings FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 2. ADMIN-CONTROLLED COD (`cod_enabled` default FALSE) & PER-USER FREE DELIVERY
-- ----------------------------------------------------------------------------
-- Add to `public.user_profiles` (app's primary auth users profile table)
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS free_delivery_enabled BOOLEAN NOT NULL DEFAULT false;

-- Add to `public.customers` (phone-keyed customer ledger)
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS free_delivery_enabled BOOLEAN NOT NULL DEFAULT false;

-- Also add to `public.users` if a separate public.users table exists
DO $$
BEGIN
  IF to_regclass('public.users') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.users ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT false';
    EXECUTE 'ALTER TABLE public.users ADD COLUMN IF NOT EXISTS free_delivery_enabled BOOLEAN NOT NULL DEFAULT false';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. COORDINATES & DISTANCE TRACKING FOR HAVERSINE ₹10/KM FEE
-- ----------------------------------------------------------------------------
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION NOT NULL DEFAULT 29.3942263;
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION NOT NULL DEFAULT 79.2919727;

ALTER TABLE public.locations
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE public.locations
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE public.locations
  ADD COLUMN IF NOT EXISTS distance_km NUMERIC(6, 2) NOT NULL DEFAULT 1.50;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS distance_km NUMERIC(6, 2);
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS customer_lat DOUBLE PRECISION;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS customer_lng DOUBLE PRECISION;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS free_delivery_applied BOOLEAN NOT NULL DEFAULT false;

-- Seed exact fixed Cafe coordinates (ChahaChillum Cafe, Awala Kot)
UPDATE public.stores
SET latitude = 29.3942263, longitude = 79.2919727
WHERE id = 'cafe-asho-main' OR category = 'cafe';

-- Seed village coordinates & Haversine distances anchored to ChahaChillum Cafe (29.3942263, 79.2919727)
UPDATE public.locations SET latitude = 29.4032, longitude = 79.2920, distance_km = 1.00 WHERE id = 'awala-kot';
UPDATE public.locations SET latitude = 29.4074, longitude = 79.2995, distance_km = 1.64 WHERE id = 'dohniya';
UPDATE public.locations SET latitude = 29.3845, longitude = 79.3035, distance_km = 1.56 WHERE id = 'pandey-gaon';
UPDATE public.locations SET latitude = 29.3814, longitude = 79.3080, distance_km = 2.11 WHERE id = 'naya-pandey-gaon';
UPDATE public.locations SET latitude = 29.4114, longitude = 79.3000, distance_km = 2.07 WHERE id = 'nauda';
UPDATE public.locations SET latitude = 29.3769, longitude = 79.2760, distance_km = 2.47 WHERE id = 'bajuniya-haldu';
UPDATE public.locations SET latitude = 29.3724, longitude = 79.2685, distance_km = 3.33 WHERE id = 'chandpur';
UPDATE public.locations SET latitude = 29.3709, longitude = 79.3110, distance_km = 3.18 WHERE id = 'nathujala';
UPDATE public.locations SET latitude = 29.3669, longitude = 79.3050, distance_km = 3.29 WHERE id = 'ginatigaon';
UPDATE public.locations SET latitude = 29.4209, longitude = 79.3155, distance_km = 3.74 WHERE id = 'sonjala';
UPDATE public.locations SET latitude = 29.3644, longitude = 79.2650, distance_km = 4.22 WHERE id = 'patliya';
UPDATE public.locations SET latitude = 29.3579, longitude = 79.3040, distance_km = 4.20 WHERE id = 'taliya';
UPDATE public.locations SET latitude = 29.3529, longitude = 79.3075, distance_km = 4.83 WHERE id = 'syat';

-- ----------------------------------------------------------------------------
-- 4. UPDATE CONTACT MOBILE NUMBER TO 7037313650 ACROSS SEEDED RECORDS
-- ----------------------------------------------------------------------------
UPDATE public.stores
SET phone = '7037313650', whatsapp = '917037313650'
WHERE phone LIKE '900000%' OR id = 'cafe-asho-main';

-- Update default rider phone cleanly (avoid unique violation if 7037313650 already exists)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.delivery_partners WHERE phone = '7037313650') THEN
    UPDATE public.delivery_partners
    SET phone = '7037313650'
    WHERE id = (
      SELECT id FROM public.delivery_partners
      WHERE phone LIKE '900000%'
      ORDER BY created_at ASC
      LIMIT 1
    );
  END IF;
END $$;

UPDATE public.locations
SET default_rider = jsonb_set(default_rider, '{phone}', '"7037313650"')
WHERE default_rider ? 'phone' AND (default_rider ->> 'phone') LIKE '900000%';

-- ----------------------------------------------------------------------------
-- 5. HAVERSINE DISTANCE FUNCTION (Kilometers)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.haversine_km(
  lat1 DOUBLE PRECISION,
  lng1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lng2 DOUBLE PRECISION
)
RETURNS NUMERIC
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  r CONSTANT DOUBLE PRECISION := 6371.0;
  dlat DOUBLE PRECISION;
  dlng DOUBLE PRECISION;
  a DOUBLE PRECISION;
  c DOUBLE PRECISION;
BEGIN
  IF lat1 IS NULL OR lng1 IS NULL OR lat2 IS NULL OR lng2 IS NULL THEN
    RETURN 1.50;
  END IF;
  dlat := radians(lat2 - lat1);
  dlng := radians(lng2 - lng1);
  a := sin(dlat / 2) * sin(dlat / 2)
       + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlng / 2) * sin(dlng / 2);
  c := 2 * atan2(sqrt(a), sqrt(GREATEST(0, 1 - a)));
  RETURN ROUND((r * c)::NUMERIC, 2);
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. UPGRADED SERVER-VERIFIED ORDER RPC (Haversine ₹10/km + Admin Free Delivery + Admin COD)
-- ----------------------------------------------------------------------------
-- Drop old 8-arg signature if present so callers resolve cleanly
DROP FUNCTION IF EXISTS public.create_verified_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB);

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
  p_customer_lng DOUBLE PRECISION DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_store RECORD;
  v_loc RECORD;
  v_settings RECORD;
  v_prod RECORD;
  v_item JSONB;
  v_qty INTEGER;
  v_clean_phone TEXT;
  v_clean_name TEXT;
  v_clean_landmark TEXT;
  v_clean_upi_ref TEXT;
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
  v_gps_distance NUMERIC(6, 2);
  v_distance_km NUMERIC(6, 2) := 1.00;
  v_subtotal INTEGER := 0;
  v_delivery_fee INTEGER := 0;
  v_free_applied BOOLEAN := false;
  v_total INTEGER := 0;
  v_payment_status TEXT;
  v_order_id TEXT;
  v_now_str TEXT;
  v_item_count INTEGER := 0;
BEGIN
  -- 1. Validate & sanitize inputs
  v_clean_name := left(trim(regexp_replace(coalesce(p_customer_name, ''), '<[^>]*>', '', 'g')), 80);
  v_clean_phone := right(regexp_replace(coalesce(p_customer_phone, ''), '[^0-9]', '', 'g'), 10);
  v_clean_landmark := left(trim(regexp_replace(coalesce(p_landmark, ''), '<[^>]*>', '', 'g')), 160);
  v_clean_upi_ref := NULLIF(left(trim(regexp_replace(coalesce(p_upi_ref, ''), '[^a-zA-Z0-9_-]', '', 'g')), 40), '');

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

  -- 2. Verify store exists & is open
  SELECT * INTO v_store FROM public.stores WHERE id = p_store_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found';
  END IF;
  IF NOT v_store.is_open THEN
    RAISE EXCEPTION 'Store is currently closed for orders';
  END IF;

  -- 3. Verify active delivery village
  SELECT * INTO v_loc FROM public.locations WHERE id = p_location_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Please select a valid delivery village/area';
  END IF;

  -- 4. Load admin app_settings
  SELECT * INTO v_settings FROM public.app_settings WHERE id = 'default';
  IF FOUND THEN
    v_global_free_delivery := coalesce(v_settings.free_delivery_enabled, false);
    v_rate_per_km := coalesce(v_settings.delivery_rate_per_km, 10);
    v_min_fee := coalesce(v_settings.min_delivery_fee, 10);
    v_cafe_lat := coalesce(v_settings.cafe_latitude, v_store.latitude, 29.3942263);
    v_cafe_lng := coalesce(v_settings.cafe_longitude, v_store.longitude, 79.2919727);
  ELSE
    v_cafe_lat := coalesce(v_store.latitude, 29.3942263);
    v_cafe_lng := coalesce(v_store.longitude, 79.2919727);
  END IF;

  -- 5. Check customer & user COD / Free Delivery / Defaulter privileges
  SELECT is_defaulter, cod_enabled, free_delivery_enabled
  INTO v_is_defaulter, v_cust_cod_enabled, v_cust_free_delivery
  FROM public.customers
  WHERE phone = v_clean_phone;

  IF auth.uid() IS NOT NULL THEN
    SELECT cod_enabled, free_delivery_enabled
    INTO v_user_cod_enabled, v_user_free_delivery
    FROM public.user_profiles
    WHERE id = auth.uid();
  END IF;

  -- Strict Admin-Controlled COD Enforcement (disabled by default for all users)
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

  -- 6. Recalculate subtotal strictly from DB `products` prices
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

  -- 7. Compute Haversine Distance (GPS if valid & within 50 km of cafe, else village coords)
  IF p_customer_lat IS NOT NULL AND p_customer_lng IS NOT NULL
     AND p_customer_lat BETWEEN -90 AND 90
     AND p_customer_lng BETWEEN -180 AND 180 THEN
    v_gps_distance := public.haversine_km(v_cafe_lat, v_cafe_lng, p_customer_lat, p_customer_lng);
    IF v_gps_distance <= 50 THEN
      v_distance_km := v_gps_distance;
      v_target_lat := p_customer_lat;
      v_target_lng := p_customer_lng;
    ELSE
      v_target_lat := v_loc.latitude;
      v_target_lng := v_loc.longitude;
      v_distance_km := CASE
        WHEN v_target_lat IS NOT NULL AND v_target_lng IS NOT NULL
          THEN public.haversine_km(v_cafe_lat, v_cafe_lng, v_target_lat, v_target_lng)
        ELSE coalesce(v_loc.distance_km, 1.50)
      END;
    END IF;
  ELSE
    v_target_lat := v_loc.latitude;
    v_target_lng := v_loc.longitude;
    v_distance_km := CASE
      WHEN v_target_lat IS NOT NULL AND v_target_lng IS NOT NULL
        THEN public.haversine_km(v_cafe_lat, v_cafe_lng, v_target_lat, v_target_lng)
      ELSE coalesce(v_loc.distance_km, 1.50)
    END;
  END IF;

  -- 8. Compute authoritative delivery fee (₹10/km, or ₹0 ONLY if Admin enabled Free Delivery)
  IF v_global_free_delivery OR coalesce(v_user_free_delivery, false) OR coalesce(v_cust_free_delivery, false) THEN
    v_delivery_fee := 0;
    v_free_applied := true;
  ELSE
    v_delivery_fee := GREATEST(v_min_fee, ROUND(v_distance_km * v_rate_per_km)::INTEGER);
    v_free_applied := false;
  END IF;

  v_total := v_subtotal + v_delivery_fee;

  v_payment_status := CASE
    WHEN p_payment_mode = 'cod' THEN 'cod_pending'
    WHEN v_clean_upi_ref IS NOT NULL THEN 'upi_initiated'
    ELSE 'pending'
  END;

  v_order_id := 'ASHO-' || floor(1000 + random() * 9000)::INT::TEXT || '-' || substr(md5(random()::text), 1, 3);
  v_now_str := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM');

  -- 9. Upsert customer profile (preserving existing defaulter, cod_enabled, free_delivery_enabled)
  INSERT INTO public.customers (phone, name, updated_at)
  VALUES (v_clean_phone, v_clean_name, now())
  ON CONFLICT (phone) DO UPDATE SET
    name = EXCLUDED.name,
    updated_at = now();

  -- 10. Insert verified order
  INSERT INTO public.orders (
    id, user_id, order_type, location_id, store_id,
    village_name_en, village_name_hi,
    customer_name, customer_phone, landmark,
    payment_mode, payment_status, upi_ref,
    status, stage, stage_timestamps,
    subtotal, delivery_fee, distance_km, customer_lat, customer_lng, free_delivery_applied,
    total, eta_range
  ) VALUES (
    v_order_id, auth.uid(), 'cart', v_loc.id, v_store.id,
    v_loc.name_en, v_loc.name_hi,
    v_clean_name, v_clean_phone, v_clean_landmark,
    p_payment_mode, v_payment_status, v_clean_upi_ref,
    'pending', 'pending', jsonb_build_object('pending', v_now_str),
    v_subtotal, v_delivery_fee, v_distance_km, v_target_lat, v_target_lng, v_free_applied,
    v_total, v_loc.eta_range
  );

  -- 11. Insert verified order_items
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
    'distance_km', v_distance_km,
    'free_delivery_applied', v_free_applied,
    'total', v_total,
    'payment_status', v_payment_status,
    'status', 'pending'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_verified_order(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, DOUBLE PRECISION, DOUBLE PRECISION
) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. UPGRADED COD & FREE DELIVERY ELIGIBILITY RPC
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
    FROM public.user_profiles
    WHERE id = auth.uid();

    IF FOUND THEN
      v_cod_enabled := v_cod_enabled OR coalesce(v_user.cod_enabled, false);
      v_free_delivery := v_free_delivery OR coalesce(v_user.free_delivery_enabled, false);
    END IF;
  ELSE
    -- COD is only available to signed-in users explicitly enabled by Admin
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

GRANT EXECUTE ON FUNCTION public.check_cod_eligibility(TEXT) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 8. ADMIN RPC: UPDATE USER / CUSTOMER COD, FREE DELIVERY & DEFAULTER CONTROLS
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
    UPDATE public.user_profiles
    SET
      cod_enabled = coalesce(p_cod_enabled, cod_enabled),
      free_delivery_enabled = coalesce(p_free_delivery_enabled, free_delivery_enabled),
      updated_at = now()
    WHERE id = p_user_id;

    SELECT phone INTO v_resolved_phone FROM public.user_profiles WHERE id = p_user_id;
    v_clean_phone := coalesce(v_clean_phone, v_resolved_phone);
  END IF;

  IF v_clean_phone IS NOT NULL AND char_length(v_clean_phone) = 10 THEN
    -- Also sync any matching user_profiles row by phone
    UPDATE public.user_profiles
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

GRANT EXECUTE ON FUNCTION public.admin_update_user_controls(UUID, TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, TEXT)
  TO authenticated;

-- ----------------------------------------------------------------------------
-- 9. PARTNER REGISTRATIONS TABLE (Cafe Owners & Delivery Partners -> Pending Approval)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.partner_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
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
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_partner_registrations_status
  ON public.partner_registrations(status, created_at DESC);

ALTER TABLE public.partner_registrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can submit pending partner registration" ON public.partner_registrations;
CREATE POLICY "Anyone can submit pending partner registration"
  ON public.partner_registrations FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'pending'
    AND (user_id IS NULL OR user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Users read own partner registrations" ON public.partner_registrations;
CREATE POLICY "Users read own partner registrations"
  ON public.partner_registrations FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR (phone = public.my_phone() AND public.my_phone() IS NOT NULL)
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Admins manage all partner registrations" ON public.partner_registrations;
CREATE POLICY "Admins manage all partner registrations"
  ON public.partner_registrations FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Admin Approval / Rejection RPC (Creates Store or Rider & Grants Dashboard Role on Approve)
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
      v_new_store_id := 'cafe-' || left(regexp_replace(lower(coalesce(v_reg.cafe_name, v_reg.full_name)), '[^a-z0-9]+', '-', 'g'), 20)
                        || '-' || floor(100 + random() * 900)::INT::TEXT;

      INSERT INTO public.stores (
        id, category, name_en, name_hi, owner_name, owner_email,
        address_en, address_hi, phone, whatsapp,
        latitude, longitude, is_open, verified
      ) VALUES (
        v_new_store_id,
        'cafe',
        coalesce(NULLIF(trim(v_reg.cafe_name), ''), v_reg.full_name || ' Cafe'),
        coalesce(NULLIF(trim(v_reg.cafe_name), ''), v_reg.full_name || ' Cafe'),
        v_reg.full_name,
        v_reg.email,
        coalesce(NULLIF(trim(v_reg.cafe_address), ''), 'Awala Kot Service Area'),
        coalesce(NULLIF(trim(v_reg.cafe_address), ''), 'Awala Kot Service Area'),
        v_clean_phone,
        '91' || v_clean_phone,
        29.3942263,
        79.2919727,
        true,
        true
      );

      -- Grant shop_owner role in user_profiles if the applicant has an account
      UPDATE public.user_profiles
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

      -- Grant delivery_partner role in user_profiles if the applicant has an account
      UPDATE public.user_profiles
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

GRANT EXECUTE ON FUNCTION public.review_partner_registration(UUID, TEXT, TEXT) TO authenticated;
