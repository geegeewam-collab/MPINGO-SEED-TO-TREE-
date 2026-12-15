-- 0026: a seed request can be approved for fewer than the quantity asked for (partial approval).
-- Null means the full requested quantity was approved. Safe to run more than once.
ALTER TABLE public.seed_requests ADD COLUMN IF NOT EXISTS approved_quantity INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'seed_requests_approved_quantity_check') THEN
    ALTER TABLE public.seed_requests ADD CONSTRAINT seed_requests_approved_quantity_check CHECK (approved_quantity IS NULL OR approved_quantity >= 0);
  END IF;
END $$;
