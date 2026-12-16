-- ============================================================================
-- ASHO — REFERRAL SYSTEM & WALLET BALANCE (`public.profiles` + `public.orders`)
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent (`ADD COLUMN IF NOT EXISTS` / `CREATE OR REPLACE`).
--
-- Implements:
--   1. `referral_code` (unique auto-generated string), `referred_by`,
--      `referral_rewarded`, and `wallet_balance` numeric(10,2) on `public.profiles`
--   2. `wallet_used` numeric(10,2) on `public.orders`
--   3. Automatic unique referral code generation + `referred_by` linking on signup
--   4. Automatic ₹20 wallet credit to BOTH referrer & referred user when the
--      referred user's FIRST order is marked `delivered`
--   5. `validate_referral_code()` RPC + wallet deduction inside `create_verified_order()`
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. ADD REFERRAL & WALLET COLUMNS TO `public.profiles` & `public.orders`
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referral_code TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referred_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referral_rewarded BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS wallet_balance NUMERIC(10, 2) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_wallet_balance_non_negative'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_wallet_balance_non_negative CHECK (wallet_balance >= 0);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_referral_code_unique
  ON public.profiles(referral_code)
  WHERE referral_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_referred_by ON public.profiles(referred_by);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS wallet_used NUMERIC(10, 2) NOT NULL DEFAULT 0;

-- ----------------------------------------------------------------------------
-- 2. UNIQUE REFERRAL CODE GENERATOR (`ASHO-XXXXXX`)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_unique_referral_code()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  v_candidate TEXT;
  v_exists BOOLEAN;
BEGIN
  LOOP
    v_candidate := 'ASHO-' || upper(substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 6));
    SELECT EXISTS(SELECT 1 FROM public.profiles WHERE referral_code = v_candidate) INTO v_exists;
    EXIT WHEN NOT v_exists;
  END LOOP;
  RETURN v_candidate;
END;
$$;

-- Backfill unique referral codes for all existing profiles
UPDATE public.profiles
SET referral_code = public.generate_unique_referral_code(),
    updated_at = now()
WHERE referral_code IS NULL OR trim(referral_code) = '';

-- Ensure every INSERT into `public.profiles` gets a unique `referral_code` automatically
CREATE OR REPLACE FUNCTION public.ensure_profile_referral_code()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.referral_code IS NULL OR trim(NEW.referral_code) = '' THEN
    NEW.referral_code := public.generate_unique_referral_code();
  ELSE
    NEW.referral_code := upper(trim(NEW.referral_code));
  END IF;

  IF NEW.referred_by = NEW.id THEN
    NEW.referred_by := NULL;
  END IF;

  IF NEW.wallet_balance IS NULL OR NEW.wallet_balance < 0 THEN
    NEW.wallet_balance := 0;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_ensure_referral_code ON public.profiles;
CREATE TRIGGER trg_profiles_ensure_referral_code
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_profile_referral_code();

-- ----------------------------------------------------------------------------
-- 3. UPDATE SIGNUP TRIGGER TO LINK `referred_by` FROM `referred_by_code` METADATA
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone TEXT;
  v_name TEXT;
  v_role TEXT;
  v_ref_code_input TEXT;
  v_referrer_id UUID := NULL;
BEGIN
  v_phone := right(regexp_replace(coalesce(NEW.phone, NEW.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g'), 10);
  v_name := NULLIF(left(trim(regexp_replace(coalesce(NEW.raw_user_meta_data ->> 'full_name', ''), '<[^>]*>', '', 'g')), 80), '');
  v_role := CASE
    WHEN lower(coalesce(NEW.email, '')) = 'ashisharya9611@gmail.com' THEN 'admin'
    ELSE 'customer'
  END;

  v_ref_code_input := upper(regexp_replace(trim(coalesce(NEW.raw_user_meta_data ->> 'referred_by_code', '')), '[^A-Za-z0-9_-]', '', 'g'));
  IF char_length(v_ref_code_input) >= 4 THEN
    SELECT id INTO v_referrer_id
    FROM public.profiles
    WHERE referral_code = v_ref_code_input
      AND id <> NEW.id
    LIMIT 1;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, phone, role, referral_code, referred_by, wallet_balance)
  VALUES (
    NEW.id,
    NEW.email,
    v_name,
    CASE WHEN char_length(v_phone) = 10 THEN v_phone ELSE NULL END,
    v_role,
    public.generate_unique_referral_code(),
    v_referrer_id,
    0
  )
  ON CONFLICT (id) DO UPDATE SET
    email = coalesce(EXCLUDED.email, public.profiles.email),
    full_name = coalesce(EXCLUDED.full_name, public.profiles.full_name),
    phone = coalesce(EXCLUDED.phone, public.profiles.phone),
    referred_by = coalesce(public.profiles.referred_by, EXCLUDED.referred_by),
    referral_code = coalesce(public.profiles.referral_code, EXCLUDED.referral_code),
    role = CASE
      WHEN lower(coalesce(EXCLUDED.email, '')) = 'ashisharya9611@gmail.com' THEN 'admin'
      ELSE public.profiles.role
    END,
    updated_at = now();

  IF to_regclass('public.user_profiles') IS NOT NULL THEN
    INSERT INTO public.user_profiles (id, email, phone, role)
    VALUES (
      NEW.id,
      NEW.email,
      CASE WHEN char_length(v_phone) = 10 THEN v_phone ELSE NULL END,
      v_role
    )
    ON CONFLICT (id) DO UPDATE SET
      email = coalesce(EXCLUDED.email, public.user_profiles.email),
      role = CASE
        WHEN lower(coalesce(EXCLUDED.email, '')) = 'ashisharya9611@gmail.com' THEN 'admin'
        ELSE public.user_profiles.role
      END,
      updated_at = now();
  END IF;

  RETURN NEW;
END;
$$;

-- Public-safe RPC to validate a referral code during signup (does not expose PII)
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
-- 4. AUTO-CREDIT ₹20 TO BOTH REFERRER & REFERRED USER ON FIRST DELIVERED ORDER
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.credit_referral_bonus_on_first_delivery()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile RECORD;
  v_other_delivered INTEGER := 0;
  v_reward CONSTANT NUMERIC(10, 2) := 20.00;
BEGIN
  -- Only fire when order transitions into `delivered` and belongs to a registered user
  IF NEW.status <> 'delivered' OR OLD.status = 'delivered' OR NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Lock referred user's profile row to guarantee atomic one-time payout
  SELECT id, referred_by, referral_rewarded
  INTO v_profile
  FROM public.profiles
  WHERE id = NEW.user_id
  FOR UPDATE;

  IF NOT FOUND OR v_profile.referred_by IS NULL OR v_profile.referral_rewarded = true THEN
    RETURN NEW;
  END IF;

  -- Verify this is the user's FIRST delivered order
  SELECT count(*) INTO v_other_delivered
  FROM public.orders
  WHERE user_id = NEW.user_id
    AND id <> NEW.id
    AND status = 'delivered';

  IF v_other_delivered > 0 THEN
    RETURN NEW;
  END IF;

  -- Credit ₹20 to the new (referred) user & mark referral_rewarded = true
  UPDATE public.profiles
  SET wallet_balance = wallet_balance + v_reward,
      referral_rewarded = true,
      updated_at = now()
  WHERE id = NEW.user_id;

  -- Credit ₹20 to the referrer
  UPDATE public.profiles
  SET wallet_balance = wallet_balance + v_reward,
      updated_at = now()
  WHERE id = v_profile.referred_by;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_credit_referral_on_first_delivery ON public.orders;
CREATE TRIGGER trg_credit_referral_on_first_delivery
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.credit_referral_bonus_on_first_delivery();

-- ----------------------------------------------------------------------------
-- 5. UPDATE `create_verified_order` TO SUPPORT SERVER-VERIFIED WALLET REDEMPTION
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
  p_use_wallet BOOLEAN DEFAULT false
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
  v_payable_before_wallet NUMERIC(10, 2) := 0;
  v_wallet_bal NUMERIC(10, 2) := 0;
  v_wallet_used NUMERIC(10, 2) := 0;
  v_remaining_wallet NUMERIC(10, 2) := 0;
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

  -- Promo code redemption (if provided)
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

  -- Server-verified Wallet Balance deduction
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
    promo_code, discount_amount, wallet_used,
    total, eta_range
  ) VALUES (
    v_order_id, auth.uid(), 'cart', v_loc.id, v_store.id,
    v_loc.name_en, v_loc.name_hi,
    v_clean_name, v_clean_phone, v_clean_landmark,
    p_payment_mode, v_payment_status, v_clean_upi_ref, v_clean_proof_url,
    'pending', 'pending', jsonb_build_object('pending', v_now_str),
    v_subtotal, v_delivery_fee, v_distance_km, v_target_lat, v_target_lng, v_free_applied,
    v_applied_promo_code, v_discount_amount, v_wallet_used,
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
    'wallet_used', v_wallet_used,
    'remaining_wallet_balance', v_remaining_wallet,
    'payment_proof_url', v_clean_proof_url,
    'total', v_total,
    'payment_status', v_payment_status,
    'status', 'pending'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.validate_referral_code(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_verified_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, BOOLEAN) TO anon, authenticated;
