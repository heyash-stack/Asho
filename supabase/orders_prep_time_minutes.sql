-- ============================================================================
-- ASHO — ADD OPTIONAL `prep_time_minutes` TO `public.orders`
-- ============================================================================
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- Safe & idempotent. Keeps all existing orders valid (nullable, default NULL).
-- ============================================================================

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS prep_time_minutes INTEGER DEFAULT NULL;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_prep_time_minutes_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_prep_time_minutes_check
  CHECK (prep_time_minutes IS NULL OR (prep_time_minutes >= 1 AND prep_time_minutes <= 120));

NOTIFY pgrst, 'reload schema';
