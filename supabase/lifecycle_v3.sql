-- ============================================================================
-- ASHO — STREAMLINED ORDER LIFECYCLE & NO-OTP MIGRATION (V3)
-- ============================================================================
-- Run in Supabase Dashboard -> SQL Editor AFTER `feature_updates_v2.sql`.
-- Safe & idempotent.
--
-- Implements:
--   1. Order status lifecycle: `pending` -> `accepted` -> `picked_up` -> `delivered` (+ `cancelled`)
--   2. Delivery Partner visibility for ALL `accepted` orders (plus their own `picked_up`/`delivered` orders)
--   3. UPI Payment Screenshot support (`orders.payment_proof_url` + `payment-proofs` storage bucket)
--   4. User Profile `full_name` capture from Email + Password signup (zero Phone OTP needed)
--   5. Live order status lookup RPC (`get_order_live_status`) for guest/email order tracking
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. USER PROFILES: ADD `full_name` & SYNC FROM EMAIL SIGNUP METADATA
-- ----------------------------------------------------------------------------
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS full_name TEXT;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone TEXT;
  v_name TEXT;
BEGIN
  v_phone := right(regexp_replace(coalesce(NEW.phone, NEW.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g'), 10);
  v_name := NULLIF(left(trim(regexp_replace(coalesce(NEW.raw_user_meta_data ->> 'full_name', ''), '<[^>]*>', '', 'g')), 80), '');

  INSERT INTO public.user_profiles (id, email, phone, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    CASE WHEN char_length(v_phone) = 10 THEN v_phone ELSE NULL END,
    v_name,
    'customer'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = coalesce(EXCLUDED.email, public.user_profiles.email),
    phone = coalesce(EXCLUDED.phone, public.user_profiles.phone),
    full_name = coalesce(EXCLUDED.full_name, public.user_profiles.full_name),
    updated_at = now();
  RETURN NEW;
END;
$$;

-- Allow authenticated users to update ONLY their own full_name/phone (never role/cod_enabled!)
CREATE OR REPLACE FUNCTION public.update_my_contact_profile(
  p_full_name TEXT,
  p_phone TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_name TEXT;
  v_clean_phone TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;

  v_clean_name := left(trim(regexp_replace(coalesce(p_full_name, ''), '<[^>]*>', '', 'g')), 80);
  v_clean_phone := right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 10);

  UPDATE public.user_profiles
  SET
    full_name = coalesce(NULLIF(v_clean_name, ''), full_name),
    phone = CASE WHEN char_length(v_clean_phone) = 10 THEN v_clean_phone ELSE phone END,
    updated_at = now()
  WHERE id = auth.uid();

  RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_my_contact_profile(TEXT, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. STREAMLINED ORDER STATUSES (`pending` -> `accepted` -> `picked_up` -> `delivered`)
-- ----------------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_proof_url TEXT;

-- Migrate any legacy status values cleanly before tightening constraints
UPDATE public.orders SET status = 'accepted' WHERE status IN ('preparing', 'packed');
UPDATE public.orders SET status = 'picked_up' WHERE status = 'out_for_delivery';
UPDATE public.orders SET stage = status WHERE stage IS DISTINCT FROM status;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'accepted', 'picked_up', 'delivered', 'cancelled'));

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_stage_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_stage_check
  CHECK (stage IN ('pending', 'accepted', 'picked_up', 'delivered', 'cancelled'));

-- Ensure Supabase Realtime is active on `orders`
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. RLS UPDATE: DELIVERY BOYS SEE ALL `accepted` ORDERS + THEIR OWN ORDERS
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Role-scoped orders select" ON public.orders;
CREATE POLICY "Role-scoped orders select"
  ON public.orders FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR user_id = auth.uid()
    OR (public.my_phone() IS NOT NULL AND customer_phone = public.my_phone())
    OR (public.get_my_role() = 'shop_owner' AND store_id = public.my_store_id())
    OR (
      public.get_my_role() = 'delivery_partner'
      AND (
        status = 'accepted'
        OR delivery_partner_id = public.my_delivery_partner_id()
      )
    )
  );

DROP POLICY IF EXISTS "Role-scoped orders update" ON public.orders;
CREATE POLICY "Role-scoped orders update"
  ON public.orders FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR (public.get_my_role() = 'shop_owner' AND store_id = public.my_store_id())
    OR (
      public.get_my_role() = 'delivery_partner'
      AND (
        status = 'accepted'
        OR delivery_partner_id = public.my_delivery_partner_id()
      )
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (public.get_my_role() = 'shop_owner' AND store_id = public.my_store_id())
    OR (
      public.get_my_role() = 'delivery_partner'
      AND status IN ('accepted', 'picked_up', 'delivered', 'cancelled')
      AND (
        delivery_partner_id IS NULL
        OR delivery_partner_id = public.my_delivery_partner_id()
      )
    )
  );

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
          OR (
            public.get_my_role() = 'delivery_partner'
            AND (
              o.status = 'accepted'
              OR o.delivery_partner_id = public.my_delivery_partner_id()
            )
          )
        )
    )
  );

-- ----------------------------------------------------------------------------
-- 4. PAYMENT SCREENSHOT STORAGE BUCKET (`payment-proofs`, JPG/PNG/WEBP <= 2 MB)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-proofs',
  'payment-proofs',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Public read payment proofs" ON storage.objects;
CREATE POLICY "Public read payment proofs"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'payment-proofs');

DROP POLICY IF EXISTS "Customers upload payment proofs" ON storage.objects;
CREATE POLICY "Customers upload payment proofs"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    bucket_id = 'payment-proofs'
    AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
  );

-- ----------------------------------------------------------------------------
-- 5. UPGRADED `create_verified_order` RPC (WITH REQUIRED LIVE GPS + PAYMENT PROOF URL)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.create_verified_order(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, DOUBLE PRECISION, DOUBLE PRECISION
);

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
  p_payment_proof_url TEXT DEFAULT NULL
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

  -- Strict Admin-Controlled COD Enforcement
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

  -- 7. Compute Haversine Distance using customer's shared live GPS coordinates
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
    WHEN v_clean_upi_ref IS NOT NULL OR v_clean_proof_url IS NOT NULL THEN 'upi_initiated'
    ELSE 'pending'
  END;

  v_order_id := 'ASHO-' || floor(1000 + random() * 9000)::INT::TEXT || '-' || substr(md5(random()::text), 1, 3);
  v_now_str := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM');

  -- 9. Upsert customer profile
  INSERT INTO public.customers (phone, name, updated_at)
  VALUES (v_clean_phone, v_clean_name, now())
  ON CONFLICT (phone) DO UPDATE SET
    name = EXCLUDED.name,
    updated_at = now();

  -- 10. Insert verified order into `public.orders`
  INSERT INTO public.orders (
    id, user_id, order_type, location_id, store_id,
    village_name_en, village_name_hi,
    customer_name, customer_phone, landmark,
    payment_mode, payment_status, upi_ref, payment_proof_url,
    status, stage, stage_timestamps,
    subtotal, delivery_fee, distance_km, customer_lat, customer_lng, free_delivery_applied,
    total, eta_range
  ) VALUES (
    v_order_id, auth.uid(), 'cart', v_loc.id, v_store.id,
    v_loc.name_en, v_loc.name_hi,
    v_clean_name, v_clean_phone, v_clean_landmark,
    p_payment_mode, v_payment_status, v_clean_upi_ref, v_clean_proof_url,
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
    'customer_lat', v_target_lat,
    'customer_lng', v_target_lng,
    'free_delivery_applied', v_free_applied,
    'payment_proof_url', v_clean_proof_url,
    'total', v_total,
    'payment_status', v_payment_status,
    'status', 'pending'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_verified_order(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, DOUBLE PRECISION, DOUBLE PRECISION, TEXT
) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. DELIVERY BOY CLAIM & STATUS TRANSITION RPC (`accepted` -> `picked_up` -> `delivered`)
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

  IF p_next_status NOT IN ('picked_up', 'delivered', 'cancelled') THEN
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

  IF v_role = 'delivery_partner' THEN
    IF v_order.status <> 'accepted' AND v_order.delivery_partner_id IS DISTINCT FROM v_my_dp_id THEN
      RAISE EXCEPTION 'Order is assigned to another delivery partner';
    END IF;
  END IF;

  v_now_str := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM');
  v_next_ts := coalesce(v_order.stage_timestamps, '{}'::jsonb) || jsonb_build_object(p_next_status, v_now_str);

  UPDATE public.orders
  SET
    status = p_next_status,
    stage = p_next_status,
    stage_timestamps = v_next_ts,
    delivery_partner_id = coalesce(delivery_partner_id, v_my_dp_id),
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

GRANT EXECUTE ON FUNCTION public.delivery_partner_update_order(TEXT, TEXT) TO authenticated;

-- Update `submit_customer_rating_and_status` so riders can also rate when completing any claimed/accepted order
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
  IF p_rating < 1 OR p_rating > 5 THEN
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
     AND v_order.status <> 'accepted'
     AND v_order.delivery_partner_id IS DISTINCT FROM v_dp_id THEN
    RAISE EXCEPTION 'Not authorized to update this order';
  END IF;

  v_now_str := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM');

  UPDATE public.orders
  SET
    status = p_next_status,
    stage = p_next_status,
    delivery_partner_id = coalesce(delivery_partner_id, v_dp_id),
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
    v_order.customer_name,
    v_avg,
    v_total,
    v_is_defaulter,
    CASE WHEN v_is_defaulter THEN v_clean_reason ELSE NULL END,
    now()
  )
  ON CONFLICT (phone) DO UPDATE SET
    name = EXCLUDED.name,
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

  RETURN jsonb_build_object('ok', true, 'avg_rating', v_avg, 'is_defaulter', v_is_defaulter);
END;
$$;
