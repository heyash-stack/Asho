-- ============================================================================
-- ASHO — ADD `rider` ROLE TO `public.push_subscriptions`
-- ============================================================================
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent. Keeps all existing push subscriptions valid.
-- ============================================================================

-- 1. OPTIONAL `delivery_partner_id` LINK FOR DETERMINISTIC RIDER TARGETING
ALTER TABLE public.push_subscriptions
  ADD COLUMN IF NOT EXISTS delivery_partner_id UUID
  REFERENCES public.delivery_partners(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_push_subs_delivery_partner_id
  ON public.push_subscriptions(delivery_partner_id);

-- 2. EXPAND ROLE CHECK CONSTRAINT TO INCLUDE 'rider'
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.push_subscriptions'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE public.push_subscriptions DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.push_subscriptions
  ADD CONSTRAINT push_subscriptions_role_check
  CHECK (role IN ('admin', 'cafe_owner', 'customer', 'rider'));

-- 3. UPDATE `upsert_push_subscription` RPC TO SUPPORT `delivery_partner` -> 'rider'
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT oid::regprocedure AS sig
    FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace
      AND proname = 'upsert_push_subscription'
  LOOP
    EXECUTE 'DROP FUNCTION IF EXISTS ' || r.sig || ' CASCADE';
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.upsert_push_subscription(
  p_subscription JSONB,
  p_phone TEXT DEFAULT NULL,
  p_role TEXT DEFAULT 'customer',
  p_store_id TEXT DEFAULT NULL,
  p_delivery_partner_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_endpoint TEXT;
  v_clean_phone TEXT;
  v_db_role TEXT;
  v_db_store_id TEXT;
  v_db_dp_id UUID;
  v_effective_role TEXT := 'customer';
  v_effective_store_id TEXT := NULL;
  v_effective_dp_id UUID := NULL;
BEGIN
  IF p_subscription IS NULL OR jsonb_typeof(p_subscription) <> 'object' THEN
    RAISE EXCEPTION 'Valid push subscription JSON object is required';
  END IF;

  v_endpoint := trim(coalesce(p_subscription ->> 'endpoint', ''));
  IF char_length(v_endpoint) < 16 OR v_endpoint NOT LIKE 'https://%' THEN
    RAISE EXCEPTION 'Valid HTTPS push subscription endpoint is required';
  END IF;

  v_clean_phone := NULLIF(right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 10), '');

  -- Authoritatively resolve role & store/rider link from `public.profiles`
  IF auth.uid() IS NOT NULL THEN
    IF lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com' THEN
      v_effective_role := 'admin';
    ELSE
      SELECT role, store_id, delivery_partner_id, coalesce(v_clean_phone, phone)
      INTO v_db_role, v_db_store_id, v_db_dp_id, v_clean_phone
      FROM public.profiles
      WHERE id = auth.uid();

      IF v_db_role = 'admin' THEN
        v_effective_role := 'admin';
      ELSIF v_db_role = 'shop_owner' THEN
        v_effective_role := 'cafe_owner';
        v_effective_store_id := coalesce(v_db_store_id, NULLIF(trim(coalesce(p_store_id, '')), ''));
      ELSIF v_db_role = 'delivery_partner' THEN
        v_effective_role := 'rider';
        v_effective_dp_id := coalesce(v_db_dp_id, p_delivery_partner_id);
      ELSE
        v_effective_role := 'customer';
      END IF;
    END IF;
  ELSE
    -- Unauthenticated guests can only subscribe as `customer`
    v_effective_role := 'customer';
  END IF;

  -- Allow admins testing `/shop` or `/delivery` to explicitly opt into staff push role
  IF v_effective_role = 'admin' AND p_role IN ('admin', 'cafe_owner', 'customer', 'rider') THEN
    v_effective_role := p_role;
    IF p_role = 'cafe_owner' THEN
      v_effective_store_id := NULLIF(trim(coalesce(p_store_id, '')), '');
    ELSIF p_role = 'rider' THEN
      v_effective_dp_id := p_delivery_partner_id;
    END IF;
  END IF;

  INSERT INTO public.push_subscriptions (
    user_id, role, phone, store_id, delivery_partner_id, endpoint, subscription, updated_at
  ) VALUES (
    auth.uid(),
    v_effective_role,
    v_clean_phone,
    v_effective_store_id,
    v_effective_dp_id,
    v_endpoint,
    p_subscription,
    now()
  )
  ON CONFLICT (endpoint) DO UPDATE SET
    user_id = coalesce(EXCLUDED.user_id, public.push_subscriptions.user_id),
    role = EXCLUDED.role,
    phone = coalesce(EXCLUDED.phone, public.push_subscriptions.phone),
    store_id = EXCLUDED.store_id,
    delivery_partner_id = EXCLUDED.delivery_partner_id,
    subscription = EXCLUDED.subscription,
    updated_at = now();

  RETURN jsonb_build_object(
    'ok', true,
    'role', v_effective_role,
    'store_id', v_effective_store_id,
    'delivery_partner_id', v_effective_dp_id,
    'phone', v_clean_phone
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_push_subscription(JSONB, TEXT, TEXT, TEXT, UUID) TO anon, authenticated;

-- 4. RELOAD POSTGREST SCHEMA CACHE
NOTIFY pgrst, 'reload schema';
