-- ============================================================================
-- ASHO — PUBLIC.PROFILES, PUBLIC.MENU_ITEMS & LIVE ADMIN SYNC MIGRATION (V4)
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent (`IF NOT EXISTS` / `CREATE OR REPLACE`).
--
-- Implements:
--   1. `public.profiles` table (authoritative user roles, COD & Free Delivery flags)
--      + automatic `role = 'admin'` grant for `ashisharya9611@gmail.com`
--   2. Auto-provisioning trigger on `auth.users` + safe self-insert RLS policy
--   3. `public.menu_items` table (synced with cafe menu + strict RLS)
--   4. Updated `is_admin()`, `get_my_role()`, `create_verified_order()`,
--      `check_cod_eligibility()`, `admin_update_user_controls()`, and
--      `review_partner_registration()` reading directly from `public.profiles` & `public.menu_items`
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PUBLIC.PROFILES TABLE (Primary User Profiles & RBAC Table)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'customer'
    CHECK (role IN ('customer', 'shop_owner', 'delivery_partner', 'admin')),
  store_id TEXT REFERENCES public.stores(id) ON DELETE SET NULL,
  delivery_partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  cod_enabled BOOLEAN NOT NULL DEFAULT false,
  free_delivery_enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES public.stores(id) ON DELETE SET NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS delivery_partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS free_delivery_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(lower(email));

-- Backfill `public.profiles` from `public.user_profiles` (if present) and `auth.users`
DO $$
BEGIN
  IF to_regclass('public.user_profiles') IS NOT NULL THEN
    ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS full_name TEXT;
    ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT false;
    ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS free_delivery_enabled BOOLEAN NOT NULL DEFAULT false;

    INSERT INTO public.profiles (
      id, email, full_name, phone, role, store_id, delivery_partner_id,
      cod_enabled, free_delivery_enabled, created_at, updated_at
    )
    SELECT
      id, email, full_name, phone,
      CASE WHEN lower(coalesce(email, '')) = 'ashisharya9611@gmail.com' THEN 'admin' ELSE role END,
      store_id, delivery_partner_id,
      coalesce(cod_enabled, false), coalesce(free_delivery_enabled, false),
      created_at, updated_at
    FROM public.user_profiles
    ON CONFLICT (id) DO UPDATE SET
      email = coalesce(EXCLUDED.email, public.profiles.email),
      role = CASE
        WHEN lower(coalesce(EXCLUDED.email, public.profiles.email, '')) = 'ashisharya9611@gmail.com' THEN 'admin'
        ELSE coalesce(public.profiles.role, EXCLUDED.role)
      END,
      store_id = coalesce(public.profiles.store_id, EXCLUDED.store_id),
      delivery_partner_id = coalesce(public.profiles.delivery_partner_id, EXCLUDED.delivery_partner_id),
      updated_at = now();
  END IF;
END $$;

INSERT INTO public.profiles (id, email, full_name, phone, role)
SELECT
  u.id,
  u.email,
  NULLIF(left(trim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), 80), ''),
  NULLIF(right(regexp_replace(coalesce(u.phone, u.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g'), 10), ''),
  CASE WHEN lower(coalesce(u.email, '')) = 'ashisharya9611@gmail.com' THEN 'admin' ELSE 'customer' END
FROM auth.users u
ON CONFLICT (id) DO UPDATE SET
  email = coalesce(EXCLUDED.email, public.profiles.email),
  role = CASE
    WHEN lower(coalesce(EXCLUDED.email, public.profiles.email, '')) = 'ashisharya9611@gmail.com' THEN 'admin'
    ELSE public.profiles.role
  END,
  updated_at = now();

-- Explicitly ensure primary admin email has `admin` role in both tables
UPDATE public.profiles
SET role = 'admin', updated_at = now()
WHERE lower(coalesce(email, '')) = 'ashisharya9611@gmail.com';

DO $$
BEGIN
  IF to_regclass('public.user_profiles') IS NOT NULL THEN
    UPDATE public.user_profiles
    SET role = 'admin', updated_at = now()
    WHERE lower(coalesce(email, '')) = 'ashisharya9611@gmail.com';
  END IF;
END $$;

-- Auto-create profile row on every new Email/Password signup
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
BEGIN
  v_phone := right(regexp_replace(coalesce(NEW.phone, NEW.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g'), 10);
  v_name := NULLIF(left(trim(regexp_replace(coalesce(NEW.raw_user_meta_data ->> 'full_name', ''), '<[^>]*>', '', 'g')), 80), '');
  v_role := CASE
    WHEN lower(coalesce(NEW.email, '')) = 'ashisharya9611@gmail.com' THEN 'admin'
    ELSE 'customer'
  END;

  INSERT INTO public.profiles (id, email, full_name, phone, role)
  VALUES (
    NEW.id,
    NEW.email,
    v_name,
    CASE WHEN char_length(v_phone) = 10 THEN v_phone ELSE NULL END,
    v_role
  )
  ON CONFLICT (id) DO UPDATE SET
    email = coalesce(EXCLUDED.email, public.profiles.email),
    full_name = coalesce(EXCLUDED.full_name, public.profiles.full_name),
    phone = coalesce(EXCLUDED.phone, public.profiles.phone),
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 2. ROLE HELPER FUNCTIONS (Read `public.profiles` + Recognize Primary Admin Email)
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
    ELSE coalesce(
      (SELECT role FROM public.profiles WHERE id = auth.uid()),
      'anon'
    )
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

-- RLS Policies for `public.profiles`
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
CREATE POLICY "Users read own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users create own customer profile" ON public.profiles;
CREATE POLICY "Users create own customer profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    id = auth.uid()
    AND (
      role = 'customer'
      OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins manage all profiles" ON public.profiles;
CREATE POLICY "Admins manage all profiles"
  ON public.profiles FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 3. PUBLIC.MENU_ITEMS TABLE (Live Cafe Menu with Strict RLS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.menu_items (
  id TEXT PRIMARY KEY,
  store_id TEXT REFERENCES public.stores(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'Snacks',
  name_en TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  unit_en TEXT NOT NULL DEFAULT '1 Serving',
  unit_hi TEXT NOT NULL DEFAULT '1 सर्विंग',
  price INTEGER NOT NULL CHECK (price >= 0),
  mrp INTEGER NOT NULL CHECK (mrp >= 0),
  emoji TEXT NOT NULL DEFAULT '☕',
  image_url TEXT,
  bg_tint TEXT NOT NULL DEFAULT 'bg-[#FDF6EE]',
  tag_en TEXT,
  tag_hi TEXT,
  is_bestseller BOOLEAN NOT NULL DEFAULT false,
  in_stock BOOLEAN NOT NULL DEFAULT true,
  search_keywords TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Copy existing cafe items from `public.products` into `public.menu_items`
DO $$
BEGIN
  IF to_regclass('public.products') IS NOT NULL THEN
    INSERT INTO public.menu_items (
      id, store_id, category, name_en, name_hi, unit_en, unit_hi,
      price, mrp, emoji, image_url, bg_tint, tag_en, tag_hi,
      is_bestseller, in_stock, search_keywords, created_at
    )
    SELECT
      id, coalesce(store_id, 'cafe-asho-main'), category, name_en, name_hi, unit_en, unit_hi,
      price, mrp, emoji, image_url, bg_tint, tag_en, tag_hi,
      is_bestseller, in_stock, search_keywords, created_at
    FROM public.products
    WHERE store_id IS NOT NULL
       OR id LIKE 'cafe-%'
       OR category NOT IN ('kirana', 'medicines', 'fashion')
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;

-- Seed starter ChahaChillum Cafe items if `menu_items` is empty
INSERT INTO public.menu_items (
  id, store_id, category, name_en, name_hi, unit_en, unit_hi,
  price, mrp, emoji, bg_tint, is_bestseller, in_stock, search_keywords
) VALUES
  ('cafe-chai', 'cafe-asho-main', 'Beverages', 'Masala Chai', 'मसाला चाय', '1 Kulhad Cup', '1 कुल्हड़ कप', 20, 25, '☕', 'bg-amber-50', true, true, ARRAY['chai','tea','masala','चाय']),
  ('cafe-coffee', 'cafe-asho-main', 'Beverages', 'Hot Coffee', 'हॉट कॉफ़ी', '1 Mug (200 ml)', '1 मग (200 मिली)', 35, 45, '🧋', 'bg-orange-50', true, true, ARRAY['coffee','hot','कॉफ़ी']),
  ('cafe-momos', 'cafe-asho-main', 'Snacks', 'Veg Steamed Momos', 'वेज स्टीम्ड मोमोज़', '8 Pieces + Chutney', '8 पीस + तीखी चटनी', 60, 75, '🥟', 'bg-rose-50', true, true, ARRAY['momos','veg','snacks','मोमोज़']),
  ('cafe-burger', 'cafe-asho-main', 'Fast Food', 'Crispy Veg Burger', 'क्रिस्पी वेज बर्गर', '1 Loaded Burger', '1 बर्गर', 55, 70, '🍔', 'bg-yellow-50', true, true, ARRAY['burger','veg','fast food','बर्गर']),
  ('cafe-maggi', 'cafe-asho-main', 'Fast Food', 'Masala Maggi', 'मसाला मैगी', '1 Hot Bowl', '1 गरम बाउल', 45, 55, '🍜', 'bg-amber-50', true, true, ARRAY['maggi','noodles','मैगी']),
  ('cafe-cold-drink', 'cafe-asho-main', 'Cold Drinks', 'Chilled Cold Drink', 'ठंडा कोल्ड ड्रिंक', '300 ml Bottle', '300 मिली बोतल', 30, 35, '🥤', 'bg-sky-50', false, true, ARRAY['cold drink','coke','pepsi','soda','कोल्ड ड्रिंक'])
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read in-stock menu_items" ON public.menu_items;
CREATE POLICY "Public read in-stock menu_items"
  ON public.menu_items FOR SELECT
  TO anon, authenticated
  USING (
    in_stock = true
    OR store_id = public.my_store_id()
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Owners and admins insert menu_items" ON public.menu_items;
CREATE POLICY "Owners and admins insert menu_items"
  ON public.menu_items FOR INSERT
  TO authenticated
  WITH CHECK (store_id = public.my_store_id() OR public.is_admin());

DROP POLICY IF EXISTS "Owners and admins update menu_items" ON public.menu_items;
CREATE POLICY "Owners and admins update menu_items"
  ON public.menu_items FOR UPDATE
  TO authenticated
  USING (store_id = public.my_store_id() OR public.is_admin())
  WITH CHECK (store_id = public.my_store_id() OR public.is_admin());

DROP POLICY IF EXISTS "Owners and admins delete menu_items" ON public.menu_items;
CREATE POLICY "Owners and admins delete menu_items"
  ON public.menu_items FOR DELETE
  TO authenticated
  USING (store_id = public.my_store_id() OR public.is_admin());

-- Ensure `order_items` accepts items from `public.menu_items` (drop legacy `products` FK / category check if present)
ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_product_id_fkey;
ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_category_check;

-- Ensure `orders` & `customers` & `stores` have required columns for live GPS, payment proofs & COD controls
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS distance_km NUMERIC(6, 2);
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_lat DOUBLE PRECISION;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_lng DOUBLE PRECISION;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS free_delivery_applied BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_proof_url TEXT;

ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS free_delivery_enabled BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION DEFAULT 29.3942263;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION DEFAULT 79.2919727;

-- Ensure Haversine helper exists (for ₹10/km distance delivery calculation)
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
  v_r CONSTANT DOUBLE PRECISION := 6371.0;
  v_dlat DOUBLE PRECISION;
  v_dlon DOUBLE PRECISION;
  v_a DOUBLE PRECISION;
  v_c DOUBLE PRECISION;
BEGIN
  IF lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN
    RETURN 1.00;
  END IF;
  v_dlat := radians(lat2 - lat1);
  v_dlon := radians(lon2 - lon1);
  v_a := sin(v_dlat / 2)^2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(v_dlon / 2)^2;
  v_c := 2 * atan2(sqrt(v_a), sqrt(GREATEST(0.0, 1.0 - v_a)));
  RETURN ROUND((v_r * v_c)::NUMERIC, 2);
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. SYNC RPCs TO READ `public.profiles` & `public.menu_items`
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

-- Update `create_verified_order` to read prices from `public.menu_items` (fallback to `public.products`) and COD/free-delivery from `public.profiles`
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

  -- Lookup prices strictly from live `public.menu_items` (fallback to `public.products`)
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item ->> 'quantity')::INTEGER;
    IF v_qty IS NULL OR v_qty < 1 OR v_qty > 50 THEN
      RAISE EXCEPTION 'Invalid item quantity (must be 1..50)';
    END IF;

    SELECT id, name_en, name_hi, unit_en, unit_hi, category, price
    INTO v_prod
    FROM public.menu_items
    WHERE id = (v_item ->> 'product_id') AND in_stock = true;

    IF NOT FOUND AND to_regclass('public.products') IS NOT NULL THEN
      SELECT id, name_en, name_hi, unit_en, unit_hi, category, price
      INTO v_prod
      FROM public.products
      WHERE id = (v_item ->> 'product_id') AND in_stock = true;
    END IF;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Menu item % is unavailable or out of stock', (v_item ->> 'product_id');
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

  v_total := v_subtotal + v_delivery_fee;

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
    'payment_proof_url', v_clean_proof_url,
    'total', v_total,
    'payment_status', v_payment_status,
    'status', 'pending'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.haversine_km(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_cod_eligibility(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_verified_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, DOUBLE PRECISION, DOUBLE PRECISION, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_user_controls(UUID, TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_partner_registration(UUID, TEXT, TEXT) TO authenticated;
