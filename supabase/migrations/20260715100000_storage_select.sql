-- Storage 補上 SELECT policy。
-- 公開 bucket 的圖片網址不需要這條就能讀，但 Storage API 的
--   * upload(..., { upsert: true })（覆蓋同名檔案，例如更換頭貼）
--   * remove()（刪除餵食紀錄時一併刪照片）
-- 都會先查詢 storage.objects，沒有 SELECT 權限就會被 RLS 擋下。
DROP POLICY IF EXISTS doggo_images_select ON storage.objects;
CREATE POLICY doggo_images_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id IN ('food-images', 'dog-avatars')
    AND public.is_dog_member(public.storage_dog_id(name))
  );
