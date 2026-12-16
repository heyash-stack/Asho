-- ============================================================================
-- ASHO — PROMO CODES (`public.promo_codes`) + SERVER-VERIFIED DISCOUNT RPCs
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent (`CREATE TABLE IF NOT EXISTS` / `CREATE OR REPLACE`).
--
-- Columns:
--   code, discount_type, discount_value, min_order_value, max_uses,
--   is_active, first_order_only (+ current_uses, created_at, updated_at)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.promo_codes (
  code TEXT PRIMARY KEY,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('flat', 'percentage', 'free_delivery')),
  discount_value INTEGER NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  min_order_value INTEGER NOT NULL DEFAULT 0 CHECK (min_order_value >= 0),
  max_uses INTEGER CHECK (max_uses IS NULL OR max_uses > 0),
  current_uses INTEGER NOT NULL DEFAULT 0 CHECK (current_uses >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  first_order_only BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Store applied promo code & verified discount amount on `public.orders`
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS promo_code TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS discount_amount INTEGER NOT NULL DEFAULT 0;

-- Normalize promo code to UPPER(TRIM(code)) on INSERT/UPDATE
CREATE OR REPLACE FUNCTION public.normalize_promo_code_row()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.code := upper(regexp_replace(trim(coalesce(NEW.code, '')), '[^A-Za-z0-9_-]', '', 'g'));
  NEW.updated_at := now();
  IF char_length(NEW.code) < 2 THEN
    RAISE EXCEPTION 'Promo code must be at least 2 alphanumeric characters';
  END IF;
  IF NEW.discount_type = 'percentage' AND NEW.discount_value > 100 THEN
    RAISE EXCEPTION 'Percentage discount cannot exceed 100%%';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_promo_code ON public.promo_codes;
CREATE TRIGGER trg_normalize_promo_code
  BEFORE INSERT OR UPDATE ON public.promo_codes
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_promo_code_row();

-- Starter promo code for immediate testing (Admin can toggle or delete anytime)
INSERT INTO public.promo_codes (
  code, discount_type, discount_value, min_order_value, max_uses, is_active, first_order_only
) VALUES (
  'WELCOME20', 'flat', 20, 99, 100, true, true
)
ON CONFLICT (code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active promo codes and admin reads all" ON public.promo_codes;
CREATE POLICY "Public read active promo codes and admin reads all"
  ON public.promo_codes FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admins manage promo codes" ON public.promo_codes;
CREATE POLICY "Admins manage promo codes"
  ON public.promo_codes FOR ALL
  TO authenticated
  USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- ----------------------------------------------------------------------------
-- SERVER-SIDE PROMO CODE VALIDATION RPC (Used at Checkout & Inside Order RPC)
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
-- UPDATE `create_verified_order` TO VALIDATE & DEDUCT PROMO DISCOUNT ON SERVER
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
  p_promo_code TEXT DEFAULT NULL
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
  v_total INTEGER := 0;
  v_payment_status TEXT;
  v_order_id TEXT;
  v_now_str TEXT;
  v_item_count INTEGER := 0;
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

  SELECT * INTO v_store FROM public.stores WHERE id = p_store_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found';
  END IF;
  IF NOT v_store.is_open THEN
    RAISE EXCEPTION 'Store is currently closed for orders';
  END IF;

  SELECT * INTO v_loc FROM public.locations WHERE id = p_location_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Please select a valid delivery village/area';
  END IF;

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

  SELECT is_defaulter, cod_enabled, free_delivery_enabled
  INTO v_is_defaulter, v_cust_cod_enabled, v_cust_free_delivery
  FROM public.customers
  WHERE phone = v_clean_phone;

  IF auth.uid() IS NOT NULL THEN
    SELECT cod_enabled, free_delivery_enabled
    INTO v_user_cod_enabled, v_user_free_delivery
    FROM public.profiles
    WHERE id = auth.uid();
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

    SELECT id, name_en, name_hi, unit_en, unit_hi, category, price
    INTO v_prod
    FROM public.menu_items
    WHERE id = (v_item ->> 'product_id')
      AND coalesce(is_available, true) = true
      AND coalesce(in_stock, true) = true;

    IF NOT FOUND AND to_regclass('public.products') IS NOT NULL THEN
      SELECT id, name_en, name_hi, unit_en, unit_hi, category, price
      INTO v_prod
      FROM public.products
      WHERE id = (v_item ->> 'product_id')
        AND coalesce(in_stock, true) = true;
    END IF;

    IF NOT FOUND THEN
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

  -- Server-verified Promo Code validation & atomic redemption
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

  v_total := GREATEST(0, v_subtotal + v_delivery_fee - v_discount_amount);

  v_payment_status := CASE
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
    promo_code, discount_amount,
    total, eta_range
  ) VALUES (
    v_order_id, auth.uid(), 'cart', v_loc.id, v_store.id,
    v_loc.name_en, v_loc.name_hi,
    v_clean_name, v_clean_phone, v_clean_landmark,
    p_payment_mode, v_payment_status, v_clean_upi_ref, v_clean_proof_url,
    'pending', 'pending', jsonb_build_object('pending', v_now_str),
    v_subtotal, v_delivery_fee, v_distance_km, v_target_lat, v_target_lng, v_free_applied,
    v_applied_promo_code, v_discount_amount,
    v_total, v_loc.eta_range
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item ->> 'quantity')::INTEGER;
    SELECT id, name_en, name_hi, unit_en, unit_hi, category, price
    INTO v_prod
    FROM public.menu_items
    WHERE id = (v_item ->> 'product_id');

    IF NOT FOUND AND to_regclass('public.products') IS NOT NULL THEN
      SELECT id, name_en, name_hi, unit_en, unit_hi, category, price
      INTO v_prod
      FROM public.products
      WHERE id = (v_item ->> 'product_id');
    END IF;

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
    'customer_lat', v_target_lat,
    'customer_lng', v_target_lng,
    'free_delivery_applied', v_free_applied,
    'promo_code', v_applied_promo_code,
    'discount_amount', v_discount_amount,
    'payment_proof_url', v_clean_proof_url,
    'total', v_total,
    'payment_status', v_payment_status,
    'status', 'pending'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.validate_promo_code(TEXT, INTEGER, INTEGER, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_verified_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT) TO anon, authenticated;
