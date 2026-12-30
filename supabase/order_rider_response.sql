-- ============================================================================
-- ASHO — ADD `rider_response` TO `public.orders` + ACCEPT/DECLINE RPC
-- ============================================================================
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent. Keeps all existing orders valid (nullable, default NULL).
--
-- Allowed values: 'pending', 'accepted', 'declined', or NULL.
-- ============================================================================

-- 1. ADD `rider_response` COLUMN (nullable, default NULL)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS rider_response TEXT DEFAULT NULL;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_rider_response_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_rider_response_check
  CHECK (rider_response IS NULL OR rider_response IN ('pending', 'accepted', 'declined'));

-- 2. SECURE RPC: ASSIGNED RIDER ACCEPTS OR DECLINES AN ASSIGNMENT
--    - 'accepted': keeps rider assigned and sets rider_response = 'accepted'
--    - 'declined': sets rider_response = 'declined' and clears delivery_partner_id / rider
--      so the order returns to unassigned cleanly under strict RLS.
CREATE OR REPLACE FUNCTION public.rider_respond_to_assignment(
  p_order_id TEXT,
  p_response TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_role TEXT;
  v_my_dp_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_response NOT IN ('accepted', 'declined') THEN
    RAISE EXCEPTION 'Response must be accepted or declined';
  END IF;

  v_role := public.get_my_role();
  IF v_role NOT IN ('delivery_partner', 'admin') THEN
    RAISE EXCEPTION 'Only delivery partners or admins can respond to assignments';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  v_my_dp_id := public.my_delivery_partner_id();
  IF v_role = 'delivery_partner' THEN
    IF v_my_dp_id IS NULL OR v_order.delivery_partner_id IS DISTINCT FROM v_my_dp_id THEN
      RAISE EXCEPTION 'This order is not assigned to you';
    END IF;
  END IF;

  IF p_response = 'accepted' THEN
    UPDATE public.orders
    SET
      rider_response = 'accepted',
      updated_at = now()
    WHERE id = p_order_id;

    RETURN jsonb_build_object(
      'ok', true,
      'rider_response', 'accepted',
      'delivery_partner_id', v_order.delivery_partner_id
    );
  ELSE
    UPDATE public.orders
    SET
      rider_response = 'declined',
      delivery_partner_id = NULL,
      rider = '{}'::jsonb,
      updated_at = now()
    WHERE id = p_order_id;

    RETURN jsonb_build_object(
      'ok', true,
      'rider_response', 'declined',
      'delivery_partner_id', NULL
    );
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rider_respond_to_assignment(TEXT, TEXT) TO authenticated;

-- 3. RELOAD POSTGREST SCHEMA CACHE
NOTIFY pgrst, 'reload schema';
