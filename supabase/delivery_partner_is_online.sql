-- ============================================================================
-- ASHO — ADD `is_online` TO `public.delivery_partners` + SELF-TOGGLE RPC
-- ============================================================================
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent. Keeps all existing delivery partners valid (default false).
-- ============================================================================

-- 1. ADD `is_online` COLUMN (nullable-safe, default false)
ALTER TABLE public.delivery_partners
  ADD COLUMN IF NOT EXISTS is_online BOOLEAN DEFAULT false;

UPDATE public.delivery_partners
SET is_online = false
WHERE is_online IS NULL;

-- 2. SECURE RPC: RIDER CAN TOGGLE ONLY THEIR OWN `is_online` FLAG
--    (Admin may optionally pass p_partner_id to toggle a specific rider.)
CREATE OR REPLACE FUNCTION public.set_my_delivery_online_status(
  p_is_online BOOLEAN,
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
  v_next_val BOOLEAN := coalesce(p_is_online, false);
  v_updated_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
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
    RAISE EXCEPTION 'Only delivery partners or admins can update availability';
  END IF;

  IF v_target_id IS NULL THEN
    RAISE EXCEPTION 'Delivery partner profile not linked';
  END IF;

  IF v_role = 'delivery_partner' AND p_partner_id IS NOT NULL AND p_partner_id IS DISTINCT FROM v_target_id THEN
    RAISE EXCEPTION 'Not authorized to update another rider';
  END IF;

  UPDATE public.delivery_partners
  SET is_online = v_next_val
  WHERE id = v_target_id
  RETURNING id INTO v_updated_id;

  IF v_updated_id IS NULL THEN
    RAISE EXCEPTION 'Delivery partner not found';
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_updated_id,
    'is_online', v_next_val
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_my_delivery_online_status(BOOLEAN, UUID) TO authenticated;

-- 3. RELOAD POSTGREST SCHEMA CACHE
NOTIFY pgrst, 'reload schema';
