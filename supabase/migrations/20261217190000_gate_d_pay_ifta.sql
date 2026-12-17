-- Gate D items 17-18: additive columns only. Applied live through the
-- Lovable database tool on Dec 17, 2026; this file is the repo record.
-- Lovable warned the change is not recorded in its Drizzle migrations.
-- All statements are idempotent (IF NOT EXISTS).
ALTER TABLE public.loads
  ADD COLUMN IF NOT EXISTS linehaul_amount numeric,
  ADD COLUMN IF NOT EXISTS pay_percentage numeric,
  ADD COLUMN IF NOT EXISTS fuel_surcharge_amount numeric,
  ADD COLUMN IF NOT EXISTS accessorials_amount numeric,
  ADD COLUMN IF NOT EXISTS per_stop_amount numeric,
  ADD COLUMN IF NOT EXISTS paid_stop_count numeric,
  ADD COLUMN IF NOT EXISTS hourly_rate numeric,
  ADD COLUMN IF NOT EXISTS regular_hours numeric,
  ADD COLUMN IF NOT EXISTS overtime_hours numeric;
ALTER TABLE public.fuel_logs
  ADD COLUMN IF NOT EXISTS jurisdiction_state text,
  ADD COLUMN IF NOT EXISTS jurisdiction_country text;
COMMENT ON COLUMN public.loads.linehaul_amount IS 'Percentage pay basis; excludes fuel surcharge, which is its own line.';
COMMENT ON COLUMN public.fuel_logs.jurisdiction_state IS 'State or province where fuel was purchased, for IFTA quarterly summary estimates.';
