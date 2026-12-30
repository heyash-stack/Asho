-- ============================================================================
-- ASHO — RIDER LIVE LOCATION (`last_lat`, `last_lng`, `last_location_at`)
-- ============================================================================
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent. Keeps all existing delivery partner rows valid (NULL).
-- ============================================================================

-- 1. ADD NULLABLE LIVE LOCATION COLUMNS TO `public.delivery_partners`
ALTER TABLE public.delivery_partners
  ADD COLUMN IF NOT EXISTS last_lat DOUBLE PRECISION DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS last_lng DOUBLE PRECISION DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS last_location_at TIMESTAMPTZ DEFAULT NULL;

ALTER TABLE public.delivery_partners DROP CONSTRAINT IF EXISTS delivery_partners_last_lat_check;
ALTER TABLE public.delivery_partners
  ADD CONSTRAINT delivery_partners_last_lat_check
  CHECK (last_lat IS NULL OR (last_lat >= -90 AND last_lat <= 90));

ALTER TABLE public.delivery_partners DROP CONSTRAINT IF EXISTS delivery_partners_last_lng_check;
ALTER TABLE public.delivery_partners
  ADD CONSTRAINT delivery_partners_last_lng_check
  CHECK (last_lng IS NULL OR (last_lng >= -180 AND last_lng <= 180));

-- 2. SECURE RPC: RIDER UPDATES ONLY THEIR OWN LAST KNOWN LOCATION
CREATE OR REPLACE FUNCTION public.update_my_delivery_location(
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_partner_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
  v_target_id UUID;
  v_now TIMESTAMPTZ := now();
  v_updated_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_lat IS NULL OR p_lng IS NULL OR p_lat < -90 OR p_lat > 90 OR p_lng < -180 OR p_lng > 180 THEN
    RAISE EXCEPTION 'Invalid coordinates';
  END IF;

  v_role := public.get_my_role();
  IF v_role = 'admin' AND p_partner_id IS NOT NULL THEN
    v_target_id := p_partner_id;
  ELSIF v_role IN ('delivery_partner', 'admin') THEN
    v_target_id := public.my_delivery_partner_id();
    IF v_target_id IS NULL THEN
      SELECT id INTO v_target_id
      FROM public.delivery_partners
      WHERE phone = public.my_phone()
      LIMIT 1;
    END IF;
  ELSE
    RAISE EXCEPTION 'Only delivery partners or admins can update rider location';
  END IF;

  IF v_target_id IS NULL THEN
    RAISE EXCEPTION 'Delivery partner profile not linked';
  END IF;

  IF v_role = 'delivery_partner' AND p_partner_id IS NOT NULL AND p_partner_id IS DISTINCT FROM v_target_id THEN
    RAISE EXCEPTION 'Not authorized to update another rider location';
  END IF;

  UPDATE public.delivery_partners
  SET
    last_lat = p_lat,
    last_lng = p_lng,
    last_location_at = v_now
  WHERE id = v_target_id
  RETURNING id INTO v_updated_id;

  IF v_updated_id IS NULL THEN
    RAISE EXCEPTION 'Delivery partner not found';
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_updated_id,
    'last_lat', p_lat,
    'last_lng', p_lng,
    'last_location_at', v_now
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_my_delivery_location(DOUBLE PRECISION, DOUBLE PRECISION, UUID) TO authenticated;

-- 3. SECURE RPC: CUSTOMER READS ONLY LOCATION OF THE RIDER FOR THEIR OWN ORDER
CREATE OR REPLACE FUNCTION public.get_order_rider_location(p_order_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_dp RECORD;
  v_role TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT id, user_id, store_id, delivery_partner_id
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id;

  IF NOT FOUND OR v_order.delivery_partner_id IS NULL THEN
    RETURN NULL;
  END IF;

  v_role := public.get_my_role();
  IF NOT (
    v_role = 'admin'
    OR v_order.user_id = auth.uid()
    OR (v_role = 'shop_owner' AND v_order.store_id = public.my_store_id())
    OR (v_role = 'delivery_partner' AND v_order.delivery_partner_id = public.my_delivery_partner_id())
  ) THEN
    RETURN NULL;
  END IF;

  SELECT last_lat, last_lng, last_location_at
  INTO v_dp
  FROM public.delivery_partners
  WHERE id = v_order.delivery_partner_id;

  IF NOT FOUND OR v_dp.last_lat IS NULL OR v_dp.last_lng IS NULL OR v_dp.last_location_at IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'last_lat', v_dp.last_lat,
    'last_lng', v_dp.last_lng,
    'last_location_at', v_dp.last_location_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_order_rider_location(TEXT) TO authenticated;

-- 4. RELOAD POSTGREST SCHEMA CACHE
NOTIFY pgrst, 'reload schema';
