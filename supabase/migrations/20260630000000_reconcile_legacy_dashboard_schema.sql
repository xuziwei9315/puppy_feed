-- 清掉線上專案早期用 Dashboard 手動建立的舊物件，讓後面的 migration 能在既有資料上套用。
--
-- 為什麼需要：
--   * 舊的 is_dog_member / is_dog_owner 參數叫 dog_uuid，後面的 CREATE OR REPLACE 用 p_dog_id，
--     Postgres 不允許改參數名稱，init_schema 會直接失敗。
--   * 舊的 on_dog_created trigger 也會把建立者加進 dog_members（沒有 ON CONFLICT），
--     和新的 dogs_add_owner_member 一起跑會撞唯一鍵，變成無法新增狗狗。
--   * 舊 policy 的名稱多半和新的不同，不會被後面的 DROP POLICY 清掉；policy 是 OR 起來的，
--     留著會讓權限比設計的寬（例如任何登入者都能看到所有狗狗、上傳到 dog-avatars 任意路徑）。
--
-- 只有偵測到舊版（is_dog_member 的參數叫 dog_uuid）才會動作；全新的資料庫、
-- 或已經套用過新 migration 的資料庫上什麼都不做（有幾條舊 policy 和新的同名，不能誤刪）。
-- 資料表與資料都不動。

DO $$
DECLARE
  item record;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc
    WHERE oid = to_regprocedure('public.is_dog_member(uuid)') AND proargnames = ARRAY['dog_uuid']
  ) THEN
    RAISE NOTICE '沒有偵測到 Dashboard 手動建立的舊 schema，略過';
    RETURN;
  END IF;

  FOR item IN
    SELECT * FROM (VALUES
      ('public.profiles', 'profiles_select_own'),
      ('public.dogs', 'dogs_select_authenticated'),
      ('public.dogs', 'dogs_insert_authenticated'),
      ('public.dogs', 'dogs_update_member'),
      ('public.dogs', 'dogs_update_owner'),
      ('public.dogs', 'dogs_delete_owner'),
      ('public.dog_members', 'dog_members_select'),
      ('public.dog_members', 'dog_members_insert_owner'),
      ('public.dog_members', 'dog_members_delete_owner'),
      ('public.caretaker_requests', 'caretaker_requests_insert'),
      ('public.caretaker_requests', 'caretaker_requests_select'),
      ('public.caretaker_requests', 'caretaker_requests_update_owner'),
      ('public.walks', 'walks_select_member'),
      ('public.walks', 'walks_insert_member'),
      ('public.walks', 'walks_update_member'),
      ('public.walks', 'walks_delete_member'),
      ('public.food_records', 'food_records_select'),
      ('public.food_records', 'food_records_insert'),
      ('public.food_records', 'food_records_delete'),
      ('public.vet_visits', 'vet_visits_all'),
      ('public.health_schedules', 'health_schedules_all'),
      ('public.potty_logs', 'potty_logs_all'),
      ('storage.objects', 'dog_avatars_authenticated_upload'),
      ('storage.objects', 'dog_avatars_owner_update'),
      ('storage.objects', 'dog_avatars_owner_delete'),
      ('storage.objects', 'dog_avatars_public_read')
    ) AS t(tbl, pol)
  LOOP
    IF to_regclass(item.tbl) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON %s', item.pol, item.tbl);
    END IF;
  END LOOP;

  IF to_regclass('public.dogs') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS on_dog_created ON public.dogs;
  END IF;
  DROP FUNCTION IF EXISTS public.handle_new_dog();

  -- 依賴它們的舊 policy 上面已經刪掉了；若還有其他東西依賴，這裡會報錯而不是默默 CASCADE 掉
  DROP FUNCTION public.is_dog_member(uuid);
  IF EXISTS (
    SELECT 1 FROM pg_proc
    WHERE oid = to_regprocedure('public.is_dog_owner(uuid)') AND proargnames = ARRAY['dog_uuid']
  ) THEN
    DROP FUNCTION public.is_dog_owner(uuid);
  END IF;
END $$;
