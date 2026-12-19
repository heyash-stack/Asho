-- ============================================================================
-- ASHO — REVERSE GEOCODED `address_name` COLUMN & `create_verified_order` UPDATE
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent:
--   1. Adds `address_name TEXT` to `public.orders` (if it does not exist)
--   2. Relaxes `orders.location_id` FK/NOT NULL so Live GPS orders work cleanly
--   3. Updates `public.create_verified_order` to accept `p_address_name TEXT DEFAULT NULL`,
--      save it into `orders.address_name` (and `village_name_en`/`village_name_hi`),
--      keep `customer_lat` & `customer_lng` for ₹10/km Haversine calculation,
--      and return `address_name` alongside `delivery_otp`
--   4. Grants EXECUTE to `anon` and `authenticated` and reloads PostgREST schema cache
-- ============================================================================

-- 1. Ensure `address_name` and `delivery_otp` columns exist on `public.orders`
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS address_name TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_otp VARCHAR(4);
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS location_id TEXT DEFAULT 'live_gps';
ALTER TABLE public.orders ALTER COLUMN location_id DROP NOT NULL;
ALTER TABLE public.orders ALTER COLUMN location_id SET DEFAULT 'live_gps';

-- Drop any legacy FK constraint on `orders.location_id` referencing `locations`
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass
      AND contype = 'f'
      AND pg_get_constraintdef(oid) ILIKE '%(location_id)%'
  LOOP
    EXECUTE 'ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS ' || quote_ident(r.conname);
  END LOOP;
END $$;

-- 2. Drop all old overloaded versions of `public.create_verified_order`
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

-- 3. Create updated `public.create_verified_order` with `p_address_name`
CREATE OR REPLACE FUNCTION public.create_verified_order(
  p_store_id TEXT,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_landmark TEXT,
  p_payment_mode TEXT,
  p_location_id TEXT DEFAULT 'live_gps',
  p_upi_ref TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb,
  p_customer_lat DOUBLE PRECISION DEFAULT NULL,
  p_customer_lng DOUBLE PRECISION DEFAULT NULL,
  p_payment_proof_url TEXT DEFAULT NULL,
  p_promo_code TEXT DEFAULT NULL,
  p_use_wallet BOOLEAN DEFAULT false,
  p_scheduled_for TIMESTAMPTZ DEFAULT NULL,
  p_address_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_store RECORD;
  v_resolved_store_id TEXT;
  v_settings RECORD;
  v_prod RECORD;
  v_item JSONB;
  v_qty INTEGER;
  v_clean_phone TEXT;
  v_clean_name TEXT;
  v_clean_landmark TEXT;
  v_clean_address_name TEXT;
  v_clean_upi_ref TEXT;
  v_clean_proof_url TEXT;
  v_location_id TEXT;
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
  v_delivery_otp VARCHAR(4);
  v_now_str TEXT;
  v_item_count INTEGER := 0;
  v_prod_found BOOLEAN := false;
  v_sched_ist TIME;
BEGIN
  v_clean_name := left(trim(regexp_replace(coalesce(p_customer_name, ''), '<[^>]*>', '', 'g')), 80);
  v_clean_phone := right(regexp_replace(coalesce(p_customer_phone, ''), '[^0-9]', '', 'g'), 10);
  v_clean_landmark := left(trim(regexp_replace(coalesce(p_landmark, ''), '<[^>]*>', '', 'g')), 160);
  v_clean_address_name := NULLIF(
    left(trim(regexp_replace(coalesce(p_address_name, ''), '<[^>]*>', '', 'g')), 220),
    ''
  );
  v_clean_upi_ref := NULLIF(left(trim(regexp_replace(coalesce(p_upi_ref, ''), '[^a-zA-Z0-9_-]', '', 'g')), 40), '');
  v_clean_proof_url := CASE
    WHEN p_payment_proof_url IS NOT NULL AND p_payment_proof_url LIKE 'https://%'
      THEN left(trim(p_payment_proof_url), 500)
    ELSE NULL
  END;
  v_location_id := coalesce(NULLIF(trim(coalesce(p_location_id, '')), ''), 'live_gps');

  IF char_length(v_clean_name) < 2 THEN
    RAISE EXCEPTION 'Please enter your full name';
  END IF;
  IF char_length(v_clean_phone) <> 10 THEN
    RAISE EXCEPTION 'Valid 10-digit mobile number is required';
  END IF;
  IF char_length(v_clean_landmark) < 3 THEN
    RAISE EXCEPTION 'Landmark / House details are required';
  END IF;
  IF p_payment_mode NOT IN ('cod', 'upi') THEN
    RAISE EXCEPTION 'Invalid payment mode';
  END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item';
  END IF;

  IF p_customer_lat IS NULL OR p_customer_lng IS NULL
     OR p_customer_lat NOT BETWEEN -90 AND 90
     OR p_customer_lng NOT BETWEEN -180 AND 180 THEN
    RAISE EXCEPTION 'Please detect your Live GPS location before placing an order';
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

  -- Direct Haversine distance (km) using internal lat/lng coordinates
  v_distance_km := public.haversine_km(v_cafe_lat, v_cafe_lng, p_customer_lat, p_customer_lng);

  IF v_global_free_delivery OR coalesce(v_user_free_delivery, false) OR coalesce(v_cust_free_delivery, false) THEN
    v_delivery_fee := 0;
    v_free_applied := true;
  ELSE
    v_delivery_fee := GREATEST(v_min_fee, ROUND(v_distance_km * v_rate_per_km)::INTEGER);
    v_free_applied := false;
  END IF;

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
  v_delivery_otp := floor(1000 + random() * 9000)::INT::TEXT;
  v_now_str := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM');

  INSERT INTO public.customers (phone, name, updated_at)
  VALUES (v_clean_phone, v_clean_name, now())
  ON CONFLICT (phone) DO UPDATE SET
    name = EXCLUDED.name,
    updated_at = now();

  INSERT INTO public.orders (
    id, user_id, order_type, location_id, store_id,
    address_name, village_name_en, village_name_hi,
    customer_name, customer_phone, landmark,
    payment_mode, payment_status, upi_ref, payment_proof_url,
    status, stage, stage_timestamps,
    subtotal, delivery_fee, distance_km, customer_lat, customer_lng, free_delivery_applied,
    promo_code, discount_amount, wallet_used, scheduled_for,
    delivery_otp, total, eta_range
  ) VALUES (
    v_order_id, auth.uid(), 'cart', v_location_id, v_store.id,
    v_clean_address_name,
    coalesce(v_clean_address_name, 'Detected Live Location'),
    coalesce(v_clean_address_name, 'लाइव लोकेशन'),
    v_clean_name, v_clean_phone, v_clean_landmark,
    p_payment_mode, v_payment_status, v_clean_upi_ref, v_clean_proof_url,
    'pending', 'pending', jsonb_build_object('pending', v_now_str),
    v_subtotal, v_delivery_fee, v_distance_km, p_customer_lat, p_customer_lng, v_free_applied,
    v_applied_promo_code, v_discount_amount, v_wallet_used, p_scheduled_for,
    v_delivery_otp, v_total, coalesce(v_store.eta_mins, '20-25 mins')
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
    'delivery_otp', v_delivery_otp,
    'address_name', v_clean_address_name,
    'subtotal', v_subtotal,
    'delivery_fee', v_delivery_fee,
    'distance_km', v_distance_km,
    'customer_lat', p_customer_lat,
    'customer_lng', p_customer_lng,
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

GRANT EXECUTE ON FUNCTION public.create_verified_order(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB,
  DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, BOOLEAN, TIMESTAMPTZ, TEXT
) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
