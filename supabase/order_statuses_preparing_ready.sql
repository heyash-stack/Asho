-- ============================================================================
-- ASHO — ADD `preparing` & `ready` ORDER STATUSES + `preparing_at` / `ready_at`
-- ============================================================================
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent.
--
-- New order lifecycle:
--   pending -> accepted -> preparing -> ready -> picked_up -> delivered
--   (cancelled stays available from earlier stages)
--
-- What this migration does:
--   1. Adds `preparing_at` and `ready_at` TIMESTAMPTZ columns to `public.orders`.
--   2. Expands `orders_status_check` and `orders_stage_check` constraints to include
--      'preparing' and 'ready'.
--   3. Adds a BEFORE UPDATE trigger on `public.orders` that automatically sets
--      `preparing_at` / `ready_at` (column + JSONB key inside `stage_timestamps`)
--      whenever status changes to 'preparing' or 'ready'.
--   4. Updates `public.delivery_partner_update_order` so delivery partners can only
--      mark an order `picked_up` when its current status is `ready`.
--   5. Updates `public.orders` & `public.order_items` delivery-partner RLS policies
--      so unassigned `ready` orders are visible & claimable by delivery partners.
--   6. Reloads PostgREST schema cache (`NOTIFY pgrst, 'reload schema'`).
-- ============================================================================

-- 1. ADD `preparing_at` & `ready_at` COLUMNS TO `public.orders`
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS preparing_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ready_at TIMESTAMPTZ;

-- 2. EXPAND STATUS & STAGE CHECK CONSTRAINTS
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered', 'cancelled'));

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_stage_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_stage_check
  CHECK (stage IN ('pending', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered', 'cancelled'));

-- 3. TRIGGER: AUTO-RECORD `preparing_at` AND `ready_at` IN COLUMNS & `stage_timestamps`
CREATE OR REPLACE FUNCTION public.record_order_stage_timestamps()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_now_str TEXT;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    v_now_str := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM');
    NEW.stage_timestamps := coalesce(NEW.stage_timestamps, '{}'::jsonb);

    IF NEW.status = 'preparing' THEN
      NEW.preparing_at := coalesce(NEW.preparing_at, now());
      IF NOT (NEW.stage_timestamps ? 'preparing') THEN
        NEW.stage_timestamps := NEW.stage_timestamps || jsonb_build_object('preparing', v_now_str);
      END IF;
      IF NOT (NEW.stage_timestamps ? 'preparing_at') THEN
        NEW.stage_timestamps := NEW.stage_timestamps || jsonb_build_object('preparing_at', v_now_str);
      END IF;
    ELSIF NEW.status = 'ready' THEN
      NEW.ready_at := coalesce(NEW.ready_at, now());
      IF NOT (NEW.stage_timestamps ? 'ready') THEN
        NEW.stage_timestamps := NEW.stage_timestamps || jsonb_build_object('ready', v_now_str);
      END IF;
      IF NOT (NEW.stage_timestamps ? 'ready_at') THEN
        NEW.stage_timestamps := NEW.stage_timestamps || jsonb_build_object('ready_at', v_now_str);
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_stage_timestamps ON public.orders;
CREATE TRIGGER trg_orders_stage_timestamps
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.record_order_stage_timestamps();

-- 4. UPDATE `delivery_partner_update_order`: ALLOW `picked_up` ONLY FROM `ready` FOR RIDERS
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
    IF v_order.delivery_partner_id IS NOT NULL
       AND v_order.delivery_partner_id IS DISTINCT FROM v_my_dp_id THEN
      RAISE EXCEPTION 'Order is assigned to another delivery partner';
    END IF;

    IF p_next_status = 'picked_up' AND v_order.status <> 'ready' THEN
      RAISE EXCEPTION 'Order must be marked Ready for Pickup before marking Picked Up';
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
    delivered_at = CASE WHEN p_next_status = 'delivered' THEN now() ELSE delivered_at END,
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

-- 5. UPDATE STRICT RLS POLICIES SO RIDERS CAN SEE & CLAIM UNASSIGNED `ready` ORDERS
DROP POLICY IF EXISTS "orders_strict_select" ON public.orders;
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
        OR (status = 'ready' AND delivery_partner_id IS NULL)
      )
    )
  );

DROP POLICY IF EXISTS "orders_strict_update" ON public.orders;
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
        OR (status = 'ready' AND delivery_partner_id IS NULL)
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
      AND status IN ('ready', 'picked_up', 'delivered', 'cancelled')
    )
  );

DROP POLICY IF EXISTS "order_items_strict_select" ON public.order_items;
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
              OR (o.status = 'ready' AND o.delivery_partner_id IS NULL)
            )
          )
        )
    )
  );

-- 6. RELOAD POSTGREST SCHEMA CACHE
NOTIFY pgrst, 'reload schema';
