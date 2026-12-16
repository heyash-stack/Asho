-- ============================================================================
-- ASHO — "KUCH BHI MANGWAO" CUSTOM ORDERS (`public.custom_orders`) + RLS
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent (`CREATE TABLE IF NOT EXISTS` / `DO $$`).
--
-- Columns:
--   id, user_id, pickup_location, item_description, image_url,
--   delivery_address, estimated_fee, status, created_at
--   (+ customer_name, customer_phone, delivery_partner_id, updated_at)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.custom_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name TEXT,
  customer_phone TEXT,
  pickup_location TEXT NOT NULL,
  item_description TEXT NOT NULL,
  image_url TEXT,
  delivery_address TEXT NOT NULL,
  estimated_fee INTEGER CHECK (estimated_fee IS NULL OR estimated_fee >= 0),
  delivery_partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'assigned', 'picked_up', 'delivered', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_custom_orders_user_id ON public.custom_orders(user_id);
CREATE INDEX IF NOT EXISTS idx_custom_orders_status ON public.custom_orders(status);
CREATE INDEX IF NOT EXISTS idx_custom_orders_created_at ON public.custom_orders(created_at DESC);

-- Auto-update `updated_at`
CREATE OR REPLACE FUNCTION public.set_custom_orders_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_custom_orders_updated_at ON public.custom_orders;
CREATE TRIGGER trg_custom_orders_updated_at
  BEFORE UPDATE ON public.custom_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_custom_orders_updated_at();

-- Enable Supabase Realtime for live Admin alerts
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.custom_orders;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
ALTER TABLE public.custom_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own custom orders and admin reads all" ON public.custom_orders;
CREATE POLICY "Users read own custom orders and admin reads all"
  ON public.custom_orders FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'admin' OR (p.role = 'delivery_partner' AND p.delivery_partner_id = public.custom_orders.delivery_partner_id))
    )
  );

DROP POLICY IF EXISTS "Authenticated users create own custom orders" ON public.custom_orders;
CREATE POLICY "Authenticated users create own custom orders"
  ON public.custom_orders FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Guests create custom orders without user_id" ON public.custom_orders;
CREATE POLICY "Guests create custom orders without user_id"
  ON public.custom_orders FOR INSERT
  TO anon
  WITH CHECK (user_id IS NULL);

DROP POLICY IF EXISTS "Admins and assigned riders update custom orders" ON public.custom_orders;
CREATE POLICY "Admins and assigned riders update custom orders"
  ON public.custom_orders FOR UPDATE
  TO authenticated
  USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'admin' OR (p.role = 'delivery_partner' AND p.delivery_partner_id = public.custom_orders.delivery_partner_id))
    )
  )
  WITH CHECK (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'admin' OR (p.role = 'delivery_partner' AND p.delivery_partner_id = public.custom_orders.delivery_partner_id))
    )
  );

DROP POLICY IF EXISTS "Admins delete custom orders" ON public.custom_orders;
CREATE POLICY "Admins delete custom orders"
  ON public.custom_orders FOR DELETE
  TO authenticated
  USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- ----------------------------------------------------------------------------
-- SUPABASE STORAGE BUCKET FOR LIST / PRESCRIPTION PHOTOS (`custom-orders`)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'custom-orders',
  'custom-orders',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Public read custom order images" ON storage.objects;
CREATE POLICY "Public read custom order images"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'custom-orders');

DROP POLICY IF EXISTS "Customers upload custom order images" ON storage.objects;
CREATE POLICY "Customers upload custom order images"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'custom-orders');
