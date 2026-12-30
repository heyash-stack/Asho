-- ============================================================================
-- ASHO — STRICT PRIVACY & RLS MIGRATION FOR `public.orders` & `public.order_items`
-- ============================================================================
-- Run this entire script once in Supabase Dashboard -> SQL Editor.
-- Fixes the privacy leak where normal customers could see all orders in the DB.
--
-- What this script does:
--   1. Ensures `orders.user_id` exists, is indexed, and auto-fills `auth.uid()` on INSERT
--   2. Ensures authoritative role helper functions (`get_my_role`, `is_admin`,
--      `my_store_id`, `my_delivery_partner_id`) read `public.profiles` + admin email
--   3. Enables RLS on `public.orders` and `public.order_items`
--   4. Dynamically drops ALL existing policies on `public.orders` & `public.order_items`
--      (removing any legacy `USING (true)` policies such as `MVP orders select` or `Read own orders`)
--   5. Enforces strict `SELECT` policies:
--        - Normal authenticated users: ONLY rows where `auth.uid() = user_id`
--        - Cafe Owners (`shop_owner`): ONLY rows for their linked `store_id`
--        - Delivery Partners (`delivery_partner`): ONLY assigned or unassigned `accepted` orders
--        - Admin (`profiles.role = 'admin'` or `ashisharya9611@gmail.com`): ALL orders
--        - Anonymous (`anon`): ZERO read access to `orders` or `order_items`
--   6. Reloads PostgREST schema cache (`NOTIFY pgrst, 'reload schema'`)
-- ============================================================================

-- 1. ENSURE `user_id` COLUMN & INDEX ON `public.orders`
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders(user_id);

-- Auto-populate `user_id = auth.uid()` on any direct INSERT if omitted
CREATE OR REPLACE FUNCTION public.ensure_order_user_id()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.user_id IS NULL AND auth.uid() IS NOT NULL THEN
    NEW.user_id := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_autofill_user_id ON public.orders;
CREATE TRIGGER trg_orders_autofill_user_id
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_order_user_id();

-- 2. AUTHORITATIVE ROLE HELPER FUNCTIONS
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN lower(coalesce(auth.jwt() ->> 'email', '')) = 'ashisharya9611@gmail.com' THEN 'admin'
    ELSE coalesce((SELECT role FROM public.profiles WHERE id = auth.uid()), 'customer')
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

-- 3. ENABLE RLS ON `public.orders` & `public.order_items`
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- 4. DROP EVERY EXISTING POLICY ON `public.orders` & `public.order_items`
--    (Guarantees zero leftover permissive `USING (true)` policies!)
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('orders', 'order_items')
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON %I.%I',
      r.policyname, r.schemaname, r.tablename
    );
  END LOOP;
END $$;

-- 5. STRICT POLICIES FOR `public.orders`
-- SELECT: Authenticated customers read ONLY `auth.uid() = user_id`;
--         Cafe owners read ONLY their `store_id`;
--         Delivery partners read ONLY assigned or unassigned `accepted` orders;
--         Admins read ALL orders. `anon` has ZERO read access.
CREATE POLICY "orders_strict_select"
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR auth.uid() = user_id
    OR (
      public.get_my_role() = 'shop_owner'
      AND public.my_store_id() IS NOT NULL
      AND store_id = public.my_store_id()
    )
    OR (
      public.get_my_role() = 'delivery_partner'
      AND public.my_delivery_partner_id() IS NOT NULL
      AND (
        delivery_partner_id = public.my_delivery_partner_id()
        OR (status = 'accepted' AND delivery_partner_id IS NULL)
      )
    )
  );

-- INSERT: Customers normally insert via `create_verified_order` RPC (SECURITY DEFINER),
--         and any direct INSERT requires `auth.uid() = user_id` or Admin.
CREATE POLICY "orders_strict_insert"
  ON public.orders
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR auth.uid() = user_id
  );

-- UPDATE: Only Admin, linked Cafe Owner, or assigned/claiming Delivery Partner
CREATE POLICY "orders_strict_update"
  ON public.orders
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR (
      public.get_my_role() = 'shop_owner'
      AND public.my_store_id() IS NOT NULL
      AND store_id = public.my_store_id()
    )
    OR (
      public.get_my_role() = 'delivery_partner'
      AND public.my_delivery_partner_id() IS NOT NULL
      AND (
        delivery_partner_id = public.my_delivery_partner_id()
        OR (status = 'accepted' AND delivery_partner_id IS NULL)
      )
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (
      public.get_my_role() = 'shop_owner'
      AND public.my_store_id() IS NOT NULL
      AND store_id = public.my_store_id()
    )
    OR (
      public.get_my_role() = 'delivery_partner'
      AND public.my_delivery_partner_id() IS NOT NULL
    )
  );

-- DELETE: Admin only
CREATE POLICY "orders_strict_delete"
  ON public.orders
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 6. STRICT POLICIES FOR `public.order_items` (Mirror parent `public.orders` visibility)
CREATE POLICY "order_items_strict_select"
  ON public.order_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.orders o
      WHERE o.id = public.order_items.order_id
        AND (
          public.is_admin()
          OR o.user_id = auth.uid()
          OR (
            public.get_my_role() = 'shop_owner'
            AND public.my_store_id() IS NOT NULL
            AND o.store_id = public.my_store_id()
          )
          OR (
            public.get_my_role() = 'delivery_partner'
            AND public.my_delivery_partner_id() IS NOT NULL
            AND (
              o.delivery_partner_id = public.my_delivery_partner_id()
              OR (o.status = 'accepted' AND o.delivery_partner_id IS NULL)
            )
          )
        )
    )
  );

CREATE POLICY "order_items_admin_write"
  ON public.order_items
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7. RELOAD POSTGREST SCHEMA CACHE
NOTIFY pgrst, 'reload schema';
