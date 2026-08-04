-- Poop condition for potty logs

ALTER TABLE public.potty_logs
  ADD COLUMN IF NOT EXISTS poop_condition text
  CHECK (poop_condition IS NULL OR poop_condition IN ('diarrhea', 'normal', 'soft', 'hard'));
