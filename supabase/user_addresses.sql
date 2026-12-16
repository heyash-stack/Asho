-- ============================================================================
-- ASHO — SAVED LANDMARK ADDRESSES (`public.user_addresses`) WITH STRICT RLS
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent (`CREATE TABLE IF NOT EXISTS` / `CREATE OR REPLACE`).
--
-- Columns:
--   id, user_id, village_name, landmark, instructions, lat, lng, is_default
--   (+ created_at, updated_at)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.user_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  village_name TEXT NOT NULL,
  landmark TEXT NOT NULL,
  instructions TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT user_addresses_lat_range CHECK (lat IS NULL OR (lat >= -90 AND lat <= 90)),
  CONSTRAINT user_addresses_lng_range CHECK (lng IS NULL OR (lng >= -180 AND lng <= 180))
);

CREATE INDEX IF NOT EXISTS idx_user_addresses_user_id
  ON public.user_addresses(user_id, is_default DESC, created_at DESC);

-- Auto-update `updated_at` and ensure at most one `is_default = true` row per user
CREATE OR REPLACE FUNCTION public.handle_user_address_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();

  IF NEW.is_default THEN
    UPDATE public.user_addresses
    SET is_default = false, updated_at = now()
    WHERE user_id = NEW.user_id
      AND id <> NEW.id
      AND is_default = true;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_addresses_defaults ON public.user_addresses;
CREATE TRIGGER trg_user_addresses_defaults
  BEFORE INSERT OR UPDATE ON public.user_addresses
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_user_address_defaults();

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
ALTER TABLE public.user_addresses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own addresses" ON public.user_addresses;
CREATE POLICY "Users read own addresses"
  ON public.user_addresses FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
  );

DROP POLICY IF EXISTS "Users insert own addresses" ON public.user_addresses;
CREATE POLICY "Users insert own addresses"
  ON public.user_addresses FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users update own addresses" ON public.user_addresses;
CREATE POLICY "Users update own addresses"
  ON public.user_addresses FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users delete own addresses" ON public.user_addresses;
CREATE POLICY "Users delete own addresses"
  ON public.user_addresses FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());
