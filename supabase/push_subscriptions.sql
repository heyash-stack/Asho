-- ============================================================================
-- ASHO — WEB PUSH SUBSCRIPTIONS TABLE, RLS & RPC
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent.
--
-- Creates:
--   1. `public.push_subscriptions` storing `user_id`, `role` (admin/cafe_owner/customer),
--      `phone`, `store_id`, `endpoint` (unique per browser/device), and `subscription` (jsonb)
--   2. Strict RLS policies so users can only manage their own subscriptions
--   3. `public.upsert_push_subscription(...)` SECURITY DEFINER RPC (prevents role spoofing
--      while allowing both signed-in staff/customers and guest phone customers to subscribe)
--   4. `public.delete_push_subscription(p_endpoint TEXT)` RPC for clean unsubscribe
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. CREATE `public.push_subscriptions`
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('admin', 'cafe_owner', 'customer')),
  phone TEXT,
  store_id TEXT,
  endpoint TEXT NOT NULL UNIQUE,
  subscription JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer';
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS store_id TEXT;
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS endpoint TEXT;
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS subscription JSONB;
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_push_subs_user_id ON public.push_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_push_subs_role ON public.push_subscriptions(role);
CREATE INDEX IF NOT EXISTS idx_push_subs_phone ON public.push_subscriptions(phone);
CREATE INDEX IF NOT EXISTS idx_push_subs_store_id ON public.push_subscriptions(store_id);

-- 2. ENABLE ROW LEVEL SECURITY
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users read own push subscriptions"
  ON public.push_subscriptions FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

DROP POLICY IF EXISTS "Users delete own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users delete own push subscriptions"
  ON public.push_subscriptions FOR DELETE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 3. SECURE UPSERT RPC (Authoritatively verifies admin/cafe_owner role from `public.profiles`)
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT oid::regprocedure AS sig
    FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace
      AND proname IN ('upsert_push_subscription', 'delete_push_subscription')
  LOOP
    EXECUTE 'DROP FUNCTION IF EXISTS ' || r.sig || ' CASCADE';
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.upsert_push_subscription(
  p_subscription JSONB,
  p_phone TEXT DEFAULT NULL,
  p_role TEXT DEFAULT 'customer',
  p_store_id TEXT DEFAULT NULL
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
  v_effective_role TEXT := 'customer';
  v_effective_store_id TEXT := NULL;
BEGIN
  IF p_subscription IS NULL OR jsonb_typeof(p_subscription) <> 'object' THEN
    RAISE EXCEPTION 'Valid push subscription JSON object is required';
  END IF;

  v_endpoint := trim(coalesce(p_subscription ->> 'endpoint', ''));
  IF char_length(v_endpoint) < 16 OR v_endpoint NOT LIKE 'https://%' THEN
    RAISE EXCEPTION 'Valid HTTPS push subscription endpoint is required';
  END IF;

  v_clean_phone := NULLIF(right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 10), '');

  -- Authoritatively resolve role & store_id from database (never trust client-supplied staff roles)
  IF auth.uid() IS NOT NULL THEN
    IF lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com' THEN
      v_effective_role := 'admin';
    ELSE
      SELECT role, store_id, coalesce(v_clean_phone, phone)
      INTO v_db_role, v_db_store_id, v_clean_phone
      FROM public.profiles
      WHERE id = auth.uid();

      IF v_db_role = 'admin' THEN
        v_effective_role := 'admin';
      ELSIF v_db_role = 'shop_owner' THEN
        v_effective_role := 'cafe_owner';
        v_effective_store_id := coalesce(v_db_store_id, NULLIF(trim(coalesce(p_store_id, '')), ''));
      ELSE
        v_effective_role := 'customer';
      END IF;
    END IF;
  ELSE
    -- Unauthenticated guests can only subscribe as `customer`
    v_effective_role := 'customer';
  END IF;

  -- Allow admins testing `/shop` panel to explicitly opt into `cafe_owner` or `admin`
  IF v_effective_role = 'admin' AND p_role IN ('admin', 'cafe_owner', 'customer') THEN
    v_effective_role := p_role;
    IF p_role = 'cafe_owner' THEN
      v_effective_store_id := NULLIF(trim(coalesce(p_store_id, '')), '');
    END IF;
  END IF;

  INSERT INTO public.push_subscriptions (
    user_id, role, phone, store_id, endpoint, subscription, updated_at
  ) VALUES (
    auth.uid(),
    v_effective_role,
    v_clean_phone,
    v_effective_store_id,
    v_endpoint,
    p_subscription,
    now()
  )
  ON CONFLICT (endpoint) DO UPDATE SET
    user_id = coalesce(EXCLUDED.user_id, public.push_subscriptions.user_id),
    role = EXCLUDED.role,
    phone = coalesce(EXCLUDED.phone, public.push_subscriptions.phone),
    store_id = EXCLUDED.store_id,
    subscription = EXCLUDED.subscription,
    updated_at = now();

  RETURN jsonb_build_object(
    'ok', true,
    'role', v_effective_role,
    'store_id', v_effective_store_id,
    'phone', v_clean_phone
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_push_subscription(p_endpoint TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_endpoint IS NULL OR char_length(trim(p_endpoint)) < 16 THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  DELETE FROM public.push_subscriptions
  WHERE endpoint = trim(p_endpoint)
    AND (
      user_id IS NULL
      OR user_id = auth.uid()
      OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
      OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
    );

  RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_push_subscription(JSONB, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_push_subscription(TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
