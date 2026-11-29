-- 紀錄可編輯
-- 1. 餵食紀錄補上 UPDATE policy：記錄的人或主人可以改時間與內容（與刪除規則一致）
-- 2. 所有紀錄表：修改時不能改掉「是誰記的」與「屬於哪隻狗」

DROP POLICY IF EXISTS food_records_update ON public.food_records;
CREATE POLICY food_records_update ON public.food_records
  FOR UPDATE TO authenticated
  USING (public.is_dog_member(dog_id) AND (auth.uid() = user_id OR public.is_dog_owner(dog_id)))
  WITH CHECK (public.is_dog_member(dog_id));

CREATE OR REPLACE FUNCTION public.keep_record_owner()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.dog_id = OLD.dog_id;
  NEW.user_id = OLD.user_id;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['food_records', 'walks', 'potty_logs', 'vet_visits'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I_keep_owner ON public.%I', t, t);
    EXECUTE format(
      'CREATE TRIGGER %I_keep_owner BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.keep_record_owner()',
      t, t
    );
  END LOOP;
END $$;
