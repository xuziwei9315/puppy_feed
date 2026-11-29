-- 健康相關表格補上 RLS policy（20260711140000 只開了 RLS，沒有任何 policy → 全部被擋）
-- 以及食物紀錄的主人刪除權限、Storage bucket 與存取規則

-- ---------------------------------------------------------------------------
-- potty_logs：同一隻狗的成員可互相新增/修正/刪除
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS potty_logs_dog_recorded_idx ON public.potty_logs (dog_id, recorded_at DESC);

DROP POLICY IF EXISTS potty_logs_select ON public.potty_logs;
CREATE POLICY potty_logs_select ON public.potty_logs
  FOR SELECT TO authenticated USING (public.is_dog_member(dog_id));

DROP POLICY IF EXISTS potty_logs_insert ON public.potty_logs;
CREATE POLICY potty_logs_insert ON public.potty_logs
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND public.is_dog_member(dog_id));

DROP POLICY IF EXISTS potty_logs_update ON public.potty_logs;
CREATE POLICY potty_logs_update ON public.potty_logs
  FOR UPDATE TO authenticated
  USING (public.is_dog_member(dog_id))
  WITH CHECK (public.is_dog_member(dog_id));

DROP POLICY IF EXISTS potty_logs_delete ON public.potty_logs;
CREATE POLICY potty_logs_delete ON public.potty_logs
  FOR DELETE TO authenticated USING (public.is_dog_member(dog_id));

-- ---------------------------------------------------------------------------
-- vet_visits
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS vet_visits_dog_date_idx ON public.vet_visits (dog_id, visit_date DESC);

DROP POLICY IF EXISTS vet_visits_select ON public.vet_visits;
CREATE POLICY vet_visits_select ON public.vet_visits
  FOR SELECT TO authenticated USING (public.is_dog_member(dog_id));

DROP POLICY IF EXISTS vet_visits_insert ON public.vet_visits;
CREATE POLICY vet_visits_insert ON public.vet_visits
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND public.is_dog_member(dog_id));

DROP POLICY IF EXISTS vet_visits_update ON public.vet_visits;
CREATE POLICY vet_visits_update ON public.vet_visits
  FOR UPDATE TO authenticated
  USING (public.is_dog_member(dog_id))
  WITH CHECK (public.is_dog_member(dog_id));

DROP POLICY IF EXISTS vet_visits_delete ON public.vet_visits;
CREATE POLICY vet_visits_delete ON public.vet_visits
  FOR DELETE TO authenticated USING (public.is_dog_member(dog_id));

-- ---------------------------------------------------------------------------
-- health_schedules（每隻狗每種項目一筆，前端用 upsert）
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS health_schedules_select ON public.health_schedules;
CREATE POLICY health_schedules_select ON public.health_schedules
  FOR SELECT TO authenticated USING (public.is_dog_member(dog_id));

DROP POLICY IF EXISTS health_schedules_insert ON public.health_schedules;
CREATE POLICY health_schedules_insert ON public.health_schedules
  FOR INSERT TO authenticated WITH CHECK (public.is_dog_member(dog_id));

DROP POLICY IF EXISTS health_schedules_update ON public.health_schedules;
CREATE POLICY health_schedules_update ON public.health_schedules
  FOR UPDATE TO authenticated
  USING (public.is_dog_member(dog_id))
  WITH CHECK (public.is_dog_member(dog_id));

DROP POLICY IF EXISTS health_schedules_delete ON public.health_schedules;
CREATE POLICY health_schedules_delete ON public.health_schedules
  FOR DELETE TO authenticated USING (public.is_dog_member(dog_id));

-- ---------------------------------------------------------------------------
-- food_records：除了上傳者本人，主人也可以刪除
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS food_records_dog_recorded_idx ON public.food_records (dog_id, recorded_at DESC);

DROP POLICY IF EXISTS food_records_delete ON public.food_records;
CREATE POLICY food_records_delete ON public.food_records
  FOR DELETE TO authenticated
  USING (public.is_dog_member(dog_id) AND (auth.uid() = user_id OR public.is_dog_owner(dog_id)));

-- ---------------------------------------------------------------------------
-- Storage：food-images / dog-avatars（公開讀取；路徑第一層必須是自己所屬狗狗的 id）
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('food-images', 'food-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']),
  ('dog-avatars', 'dog-avatars', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 安全地把路徑第一段轉成 uuid（格式不對回傳 NULL，而不是讓 policy 報錯）
CREATE OR REPLACE FUNCTION public.storage_dog_id(p_name text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  first_segment text := split_part(p_name, '/', 1);
BEGIN
  IF first_segment ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN first_segment::uuid;
  END IF;
  RETURN NULL;
END;
$$;

DROP POLICY IF EXISTS doggo_images_insert ON storage.objects;
CREATE POLICY doggo_images_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('food-images', 'dog-avatars')
    AND public.is_dog_member(public.storage_dog_id(name))
  );

DROP POLICY IF EXISTS doggo_images_update ON storage.objects;
CREATE POLICY doggo_images_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id IN ('food-images', 'dog-avatars')
    AND public.is_dog_member(public.storage_dog_id(name))
  );

DROP POLICY IF EXISTS doggo_images_delete ON storage.objects;
CREATE POLICY doggo_images_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('food-images', 'dog-avatars')
    AND public.is_dog_member(public.storage_dog_id(name))
  );
