-- Dog status + food records

ALTER TABLE public.dogs
  ADD COLUMN IF NOT EXISTS current_status text NOT NULL DEFAULT 'idle'
  CHECK (current_status IN ('sleeping', 'idle', 'playing'));

CREATE TABLE IF NOT EXISTS public.food_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dog_id uuid NOT NULL REFERENCES public.dogs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  image_url text NOT NULL,
  recognition_label text,
  recognition_detail text,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.food_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS food_records_select ON public.food_records;
CREATE POLICY food_records_select ON public.food_records
  FOR SELECT TO authenticated USING (public.is_dog_member(dog_id));

DROP POLICY IF EXISTS food_records_insert ON public.food_records;
CREATE POLICY food_records_insert ON public.food_records
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND public.is_dog_member(dog_id));

DROP POLICY IF EXISTS food_records_delete ON public.food_records;
CREATE POLICY food_records_delete ON public.food_records
  FOR DELETE TO authenticated USING (auth.uid() = user_id AND public.is_dog_member(dog_id));

DROP POLICY IF EXISTS dogs_update_member ON public.dogs;
CREATE POLICY dogs_update_member ON public.dogs
  FOR UPDATE TO authenticated
  USING (public.is_dog_member(id))
  WITH CHECK (public.is_dog_member(id));
