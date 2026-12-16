-- ============================================================================
-- ASHO — CAFES SYNC, CHAHACHILLUM CAFE OWNER LINKING & ADMIN DELETE/UPDATE RLS
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent; works whether `public.cafes.id` is UUID or TEXT.
--
-- Implements:
--   1. Ensures `public.cafes` exists with full columns & `is_active` / `is_open`
--   2. Stores `ChahaChillum Cafe` directly in `public.cafes` AND `public.stores`
--      so it is never local-only and appears in Home, Shop Panel, and Admin Panel
--   3. Links ChahaChillum Cafe to cafe owner / admin accounts in `public.profiles`
--   4. Adds strict Supabase RLS DELETE & UPDATE policies on `public.cafes` &
--      `public.stores` for Admins (and UPDATE for linked Cafe Owners)
--   5. Adds `admin_remove_cafe()` RPC + syncs `review_partner_registration()`
--      to insert approved cafes into both `public.cafes` and `public.stores`
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. ENSURE `public.cafes` & `public.stores` COLUMNS
-- ----------------------------------------------------------------------------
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
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS name_en TEXT;
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS name_hi TEXT;
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS area TEXT DEFAULT 'Awala Kot';
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS address TEXT DEFAULT 'Main Market, Awala Kot';
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS owner_name TEXT DEFAULT 'Cafe Partner';
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS owner_email TEXT;
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '7037313650';
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS whatsapp TEXT DEFAULT '917037313650';
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS rating NUMERIC(3, 2) NOT NULL DEFAULT 4.8;
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS eta_mins TEXT DEFAULT '20 mins';
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION DEFAULT 29.3942263;
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION DEFAULT 79.2919727;
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS is_open BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE public.cafes ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION DEFAULT 29.3942263;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION DEFAULT 79.2919727;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS owner_email TEXT;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS is_open BOOLEAN NOT NULL DEFAULT true;

-- Ensure `public.profiles` and `public.orders` have `store_id` and required columns BEFORE any UPDATE or RLS policy
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS store_id TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS delivery_partner_id UUID;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS store_id TEXT;

-- ----------------------------------------------------------------------------
-- 2. ENSURE `ChahaChillum Cafe` EXISTS IN BOTH `public.stores` AND `public.cafes`
-- ----------------------------------------------------------------------------
INSERT INTO public.stores (
  id, category, name_en, name_hi, owner_name, owner_email,
  address_en, address_hi, phone, whatsapp,
  rating, reviews_count, eta_mins, latitude, longitude, is_open, is_active, verified
) VALUES (
  'cafe-asho-main',
  'cafe',
  'ChahaChillum Cafe',
  'चाहाचिलम कैफ़े',
  'Ramesh Pant',
  'cafe@asho.in',
  'Main Market, Awala Kot',
  'मेन मार्केट, अवला कोट',
  '7037313650',
  '917037313650',
  4.8,
  124,
  '20 mins',
  29.3942263,
  79.2919727,
  true,
  true,
  true
)
ON CONFLICT (id) DO UPDATE SET
  name_en = 'ChahaChillum Cafe',
  name_hi = 'चाहाचिलम कैफ़े',
  phone = '7037313650',
  whatsapp = '917037313650',
  latitude = coalesce(public.stores.latitude, 29.3942263),
  longitude = coalesce(public.stores.longitude, 79.2919727),
  is_active = true;

-- Insert or sync ChahaChillum Cafe into `public.cafes` (compatible with both UUID & TEXT id)
DO $$
DECLARE
  v_id_type TEXT;
BEGIN
  SELECT data_type INTO v_id_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'cafes' AND column_name = 'id';

  IF NOT EXISTS (
    SELECT 1 FROM public.cafes
    WHERE store_id = 'cafe-asho-main'
       OR id::text = 'cafe-asho-main'
       OR lower(coalesce(name, name_en, '')) LIKE '%chahachillum%'
       OR lower(coalesce(name, name_en, '')) = 'asho town cafe'
  ) THEN
    IF v_id_type = 'uuid' THEN
      INSERT INTO public.cafes (
        store_id, name, name_en, name_hi, area, address,
        owner_name, owner_email, phone, whatsapp,
        rating, eta_mins, latitude, longitude, is_open, is_active
      ) VALUES (
        'cafe-asho-main', 'ChahaChillum Cafe', 'ChahaChillum Cafe', 'चाहाचिलम कैफ़े',
        'Awala Kot', 'Main Market, Awala Kot',
        'Ramesh Pant', 'cafe@asho.in', '7037313650', '917037313650',
        4.8, '20 mins', 29.3942263, 79.2919727, true, true
      );
    ELSE
      INSERT INTO public.cafes (
        id, store_id, name, name_en, name_hi, area, address,
        owner_name, owner_email, phone, whatsapp,
        rating, eta_mins, latitude, longitude, is_open, is_active
      ) VALUES (
        'cafe-asho-main', 'cafe-asho-main', 'ChahaChillum Cafe', 'ChahaChillum Cafe', 'चाहाचिलम कैफ़े',
        'Awala Kot', 'Main Market, Awala Kot',
        'Ramesh Pant', 'cafe@asho.in', '7037313650', '917037313650',
        4.8, '20 mins', 29.3942263, 79.2919727, true, true
      );
    END IF;
  ELSE
    UPDATE public.cafes
    SET store_id = 'cafe-asho-main',
        name = 'ChahaChillum Cafe',
        name_en = 'ChahaChillum Cafe',
        name_hi = 'चाहाचिलम कैफ़े',
        area = coalesce(NULLIF(area, ''), 'Awala Kot'),
        address = coalesce(NULLIF(address, ''), 'Main Market, Awala Kot'),
        owner_email = coalesce(NULLIF(owner_email, ''), 'cafe@asho.in'),
        phone = '7037313650',
        whatsapp = '917037313650',
        latitude = coalesce(latitude, 29.3942263),
        longitude = coalesce(longitude, 79.2919727),
        is_active = true,
        updated_at = now()
    WHERE store_id = 'cafe-asho-main'
       OR id::text = 'cafe-asho-main'
       OR lower(coalesce(name, name_en, '')) LIKE '%chahachillum%'
       OR lower(coalesce(name, name_en, '')) = 'asho town cafe';
  END IF;
END $$;

-- Link ChahaChillum Cafe (`cafe-asho-main`) to its owner & primary admin accounts in `public.profiles`
UPDATE public.profiles
SET store_id = 'cafe-asho-main',
    role = CASE WHEN role = 'customer' THEN 'shop_owner' ELSE role END,
    updated_at = now()
WHERE (lower(coalesce(email, '')) = 'cafe@asho.in' OR phone = '7037313650')
  AND store_id IS NULL;

UPDATE public.profiles
SET store_id = 'cafe-asho-main',
    updated_at = now()
WHERE role = 'shop_owner' AND store_id IS NULL;

UPDATE public.profiles
SET store_id = coalesce(store_id, 'cafe-asho-main'),
    updated_at = now()
WHERE lower(coalesce(email, '')) = 'ashisharya9611@gmail.com';

-- ----------------------------------------------------------------------------
-- 3. STRICT RLS POLICIES FOR `public.cafes` & `public.stores` (ADMIN DELETE/UPDATE)
-- ----------------------------------------------------------------------------
ALTER TABLE public.cafes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active cafes" ON public.cafes;
CREATE POLICY "Public read active cafes"
  ON public.cafes FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role = 'admin'
          OR (p.role = 'shop_owner' AND (p.store_id = public.cafes.store_id OR p.store_id = public.cafes.id::text))
        )
    )
  );

DROP POLICY IF EXISTS "Admins insert cafes" ON public.cafes;
CREATE POLICY "Admins insert cafes"
  ON public.cafes FOR INSERT
  TO authenticated
  WITH CHECK (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admins and owners update cafes" ON public.cafes;
CREATE POLICY "Admins and owners update cafes"
  ON public.cafes FOR UPDATE
  TO authenticated
  USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role = 'admin'
          OR (p.role = 'shop_owner' AND (p.store_id = public.cafes.store_id OR p.store_id = public.cafes.id::text))
        )
    )
  )
  WITH CHECK (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role = 'admin'
          OR (p.role = 'shop_owner' AND (p.store_id = public.cafes.store_id OR p.store_id = public.cafes.id::text))
        )
    )
  );

DROP POLICY IF EXISTS "Admins delete cafes" ON public.cafes;
CREATE POLICY "Admins delete cafes"
  ON public.cafes FOR DELETE
  TO authenticated
  USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- Ensure Admin DELETE & UPDATE policies also exist on `public.stores`
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins delete stores" ON public.stores;
CREATE POLICY "Admins delete stores"
  ON public.stores FOR DELETE
  TO authenticated
  USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admins and owners update stores" ON public.stores;
CREATE POLICY "Admins and owners update stores"
  ON public.stores FOR UPDATE
  TO authenticated
  USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'admin' OR (p.role = 'shop_owner' AND p.store_id = public.stores.id))
    )
  )
  WITH CHECK (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'admin' OR (p.role = 'shop_owner' AND p.store_id = public.stores.id))
    )
  );

-- ----------------------------------------------------------------------------
-- 4. ADMIN REMOVE / DEACTIVATE CAFE RPC (HANDLES FK ORDERS SAFELY)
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
  v_is_admin BOOLEAN;
  v_target_store TEXT := coalesce(NULLIF(trim(p_store_id), ''), trim(p_cafe_id));
  v_has_orders BOOLEAN := false;
BEGIN
  SELECT (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  ) INTO v_is_admin;

  IF NOT coalesce(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin privileges required to remove a cafe';
  END IF;

  -- Remove from `public.cafes` (both by id and by store_id)
  DELETE FROM public.cafes
  WHERE id::text = p_cafe_id
     OR (v_target_store IS NOT NULL AND store_id = v_target_store);

  -- Check if historical orders reference this store in `public.stores`
  SELECT EXISTS(
    SELECT 1 FROM public.orders WHERE store_id = v_target_store
  ) INTO v_has_orders;

  IF v_has_orders THEN
    -- Preserve historical order FK integrity by deactivating in `public.stores`
    UPDATE public.stores
    SET is_active = false, is_open = false
    WHERE id = v_target_store;
  ELSE
    DELETE FROM public.stores WHERE id = v_target_store;
  END IF;

  -- Unlink store_id from profiles that pointed to this removed cafe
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

GRANT EXECUTE ON FUNCTION public.admin_remove_cafe(TEXT, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. UPDATE `review_partner_registration` SO APPROVED CAFES INSERT INTO `public.cafes` TOO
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
  IF NOT (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  ) THEN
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

      -- Also insert into `public.cafes` (compatible with both UUID & TEXT `id`)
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

GRANT EXECUTE ON FUNCTION public.review_partner_registration(UUID, TEXT, TEXT) TO authenticated;
