-- ============================================================================
-- ASHO — UPDATE CHAHACHILLUM CAFE EXACT COORDINATES (29.3942263, 79.2919727)
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor if you already ran
-- `feature_updates_v2.sql` earlier. Otherwise simply run `feature_updates_v2.sql`.
-- ============================================================================

UPDATE public.app_settings
SET
  cafe_latitude = 29.3942263,
  cafe_longitude = 79.2919727,
  updated_at = now()
WHERE id = 'default';

UPDATE public.stores
SET
  latitude = 29.3942263,
  longitude = 79.2919727
WHERE id = 'cafe-asho-main' OR category = 'cafe';

-- Re-anchor mapped village coordinates around ChahaChillum Cafe (29.3942263, 79.2919727)
UPDATE public.locations SET latitude = 29.4032, longitude = 79.2920, distance_km = 1.00 WHERE id = 'awala-kot';
UPDATE public.locations SET latitude = 29.4074, longitude = 79.2995, distance_km = 1.64 WHERE id = 'dohniya';
UPDATE public.locations SET latitude = 29.3845, longitude = 79.3035, distance_km = 1.56 WHERE id = 'pandey-gaon';
UPDATE public.locations SET latitude = 29.3814, longitude = 79.3080, distance_km = 2.11 WHERE id = 'naya-pandey-gaon';
UPDATE public.locations SET latitude = 29.4114, longitude = 79.3000, distance_km = 2.07 WHERE id = 'nauda';
UPDATE public.locations SET latitude = 29.3769, longitude = 79.2760, distance_km = 2.47 WHERE id = 'bajuniya-haldu';
UPDATE public.locations SET latitude = 29.3724, longitude = 79.2685, distance_km = 3.33 WHERE id = 'chandpur';
UPDATE public.locations SET latitude = 29.3709, longitude = 79.3110, distance_km = 3.18 WHERE id = 'nathujala';
UPDATE public.locations SET latitude = 29.3669, longitude = 79.3050, distance_km = 3.29 WHERE id = 'ginatigaon';
UPDATE public.locations SET latitude = 29.4209, longitude = 79.3155, distance_km = 3.74 WHERE id = 'sonjala';
UPDATE public.locations SET latitude = 29.3644, longitude = 79.2650, distance_km = 4.22 WHERE id = 'patliya';
UPDATE public.locations SET latitude = 29.3579, longitude = 79.3040, distance_km = 4.20 WHERE id = 'taliya';
UPDATE public.locations SET latitude = 29.3529, longitude = 79.3075, distance_km = 4.83 WHERE id = 'syat';
