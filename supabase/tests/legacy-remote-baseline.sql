-- 線上 Supabase 專案在套用 repo migration 之前的舊 schema（2026-11 從 Dashboard 唯讀查詢重建）。
-- 當時是用 Dashboard 手動建的（migration 紀錄只有 initial_dog_life_schema / potty_condition 兩筆），
-- 函式參數名稱、trigger、policy 名稱都和 repo 的 migration 不同。
-- `npm run test:db:legacy` 會先跑這個檔，再依序套用全部 migration，確認能在既有資料上升級。

-- ---------------------------------------------------------------------------
-- 表
-- ---------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.dogs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  avatar_url text,
  birth_date date,
  gender text NOT NULL DEFAULT 'unknown' CHECK (gender IN ('male', 'female', 'unknown')),
  breed text NOT NULL DEFAULT '柴犬',
  current_status text NOT NULL DEFAULT 'idle' CHECK (current_status IN ('sleeping', 'idle', 'playing')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.dog_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dog_id uuid NOT NULL REFERENCES public.dogs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'caretaker')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dog_id, user_id)
);
CREATE INDEX idx_dog_members_dog ON public.dog_members (dog_id);
CREATE INDEX idx_dog_members_user ON public.dog_members (user_id);

CREATE TABLE public.caretaker_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dog_id uuid NOT NULL REFERENCES public.dogs(id) ON DELETE CASCADE,
  requester_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX caretaker_requests_pending_unique ON public.caretaker_requests (dog_id, requester_id) WHERE status = 'pending';
CREATE INDEX idx_caretaker_requests_owner ON public.caretaker_requests (dog_id, status);

CREATE TABLE public.walks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dog_id uuid NOT NULL REFERENCES public.dogs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL,
  ended_at timestamptz,
  route_points jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_manual boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT walks_ended_after_started CHECK (ended_at IS NULL OR ended_at >= started_at)
);
CREATE INDEX idx_walks_dog_started ON public.walks (dog_id, started_at DESC);

CREATE TABLE public.food_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dog_id uuid NOT NULL REFERENCES public.dogs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  image_url text NOT NULL,
  recognition_label text,
  recognition_detail text,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.vet_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dog_id uuid NOT NULL REFERENCES public.dogs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  visit_date date NOT NULL,
  clinic_name text,
  reason text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.health_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dog_id uuid NOT NULL REFERENCES public.dogs(id) ON DELETE CASCADE,
  schedule_type text NOT NULL CHECK (schedule_type IN ('combo_11', 'rabies', 'heartworm', 'flea')),
  last_date date,
  next_due_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dog_id, schedule_type)
);

CREATE TABLE public.potty_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dog_id uuid NOT NULL REFERENCES public.dogs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_type text NOT NULL CHECK (log_type IN ('poop', 'pee')),
  poop_condition text CHECK (poop_condition IS NULL OR poop_condition IN ('diarrhea', 'normal', 'soft', 'hard')),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 函式與 trigger（參數名稱是 dog_uuid，repo 的是 p_dog_id）
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.is_dog_member(dog_uuid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT EXISTS (SELECT 1 FROM public.dog_members WHERE dog_id = dog_uuid AND user_id = auth.uid());
$function$;

CREATE FUNCTION public.is_dog_owner(dog_uuid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT EXISTS (SELECT 1 FROM public.dog_members WHERE dog_id = dog_uuid AND user_id = auth.uid() AND role = 'owner');
$function$;

CREATE FUNCTION public.handle_new_dog() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  INSERT INTO public.dog_members (dog_id, user_id, role) VALUES (NEW.id, NEW.owner_id, 'owner');
  RETURN NEW;
END;
$function$;

CREATE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)));
  RETURN NEW;
END;
$function$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
CREATE TRIGGER on_dog_created AFTER INSERT ON public.dogs FOR EACH ROW EXECUTE FUNCTION public.handle_new_dog();

-- ---------------------------------------------------------------------------
-- RLS 與舊 policy
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dogs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dog_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caretaker_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.walks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vet_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.potty_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_insert_own ON public.profiles AS PERMISSIVE FOR INSERT TO public WITH CHECK ((auth.uid() = id));
CREATE POLICY profiles_select_own ON public.profiles AS PERMISSIVE FOR SELECT TO public USING ((auth.uid() = id));
CREATE POLICY profiles_update_own ON public.profiles AS PERMISSIVE FOR UPDATE TO public USING ((auth.uid() = id));
CREATE POLICY dogs_delete_owner ON public.dogs AS PERMISSIVE FOR DELETE TO public USING (is_dog_owner(id));
CREATE POLICY dogs_insert_authenticated ON public.dogs AS PERMISSIVE FOR INSERT TO public WITH CHECK ((auth.uid() = owner_id));
CREATE POLICY dogs_select_authenticated ON public.dogs AS PERMISSIVE FOR SELECT TO authenticated USING (true);
CREATE POLICY dogs_update_member ON public.dogs AS PERMISSIVE FOR UPDATE TO authenticated USING (is_dog_member(id)) WITH CHECK (is_dog_member(id));
CREATE POLICY dogs_update_owner ON public.dogs AS PERMISSIVE FOR UPDATE TO public USING (is_dog_owner(id));
CREATE POLICY dog_members_delete_owner ON public.dog_members AS PERMISSIVE FOR DELETE TO public USING (is_dog_owner(dog_id));
CREATE POLICY dog_members_insert_owner ON public.dog_members AS PERMISSIVE FOR INSERT TO public WITH CHECK (is_dog_owner(dog_id));
CREATE POLICY dog_members_select ON public.dog_members AS PERMISSIVE FOR SELECT TO public USING (((user_id = auth.uid()) OR is_dog_member(dog_id)));
CREATE POLICY caretaker_requests_insert ON public.caretaker_requests AS PERMISSIVE FOR INSERT TO public WITH CHECK (((auth.uid() = requester_id) AND (NOT is_dog_member(dog_id)) AND (NOT (EXISTS (SELECT 1 FROM caretaker_requests cr WHERE ((cr.dog_id = caretaker_requests.dog_id) AND (cr.requester_id = auth.uid()) AND (cr.status = 'pending'::text)))))));
CREATE POLICY caretaker_requests_select ON public.caretaker_requests AS PERMISSIVE FOR SELECT TO public USING (((requester_id = auth.uid()) OR is_dog_owner(dog_id)));
CREATE POLICY caretaker_requests_update_owner ON public.caretaker_requests AS PERMISSIVE FOR UPDATE TO public USING (is_dog_owner(dog_id));
CREATE POLICY walks_delete_member ON public.walks AS PERMISSIVE FOR DELETE TO public USING (((auth.uid() = user_id) AND is_dog_member(dog_id)));
CREATE POLICY walks_insert_member ON public.walks AS PERMISSIVE FOR INSERT TO public WITH CHECK (((auth.uid() = user_id) AND is_dog_member(dog_id)));
CREATE POLICY walks_select_member ON public.walks AS PERMISSIVE FOR SELECT TO public USING (is_dog_member(dog_id));
CREATE POLICY walks_update_member ON public.walks AS PERMISSIVE FOR UPDATE TO public USING (((auth.uid() = user_id) AND is_dog_member(dog_id)));
CREATE POLICY food_records_delete ON public.food_records AS PERMISSIVE FOR DELETE TO authenticated USING (((auth.uid() = user_id) AND is_dog_member(dog_id)));
CREATE POLICY food_records_insert ON public.food_records AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((auth.uid() = user_id) AND is_dog_member(dog_id)));
CREATE POLICY food_records_select ON public.food_records AS PERMISSIVE FOR SELECT TO authenticated USING (is_dog_member(dog_id));
CREATE POLICY vet_visits_all ON public.vet_visits AS PERMISSIVE FOR ALL TO authenticated USING (is_dog_member(dog_id)) WITH CHECK (((auth.uid() = user_id) AND is_dog_member(dog_id)));
CREATE POLICY health_schedules_all ON public.health_schedules AS PERMISSIVE FOR ALL TO authenticated USING (is_dog_member(dog_id)) WITH CHECK (is_dog_member(dog_id));
CREATE POLICY potty_logs_all ON public.potty_logs AS PERMISSIVE FOR ALL TO authenticated USING (is_dog_member(dog_id)) WITH CHECK (((auth.uid() = user_id) AND is_dog_member(dog_id)));

INSERT INTO storage.buckets (id, name, public) VALUES ('dog-avatars', 'dog-avatars', true);
CREATE POLICY dog_avatars_authenticated_upload ON storage.objects AS PERMISSIVE FOR INSERT TO public WITH CHECK (((bucket_id = 'dog-avatars'::text) AND (auth.role() = 'authenticated'::text)));
CREATE POLICY dog_avatars_owner_delete ON storage.objects AS PERMISSIVE FOR DELETE TO public USING (((bucket_id = 'dog-avatars'::text) AND ((auth.uid())::text = (storage.foldername(name))[1])));
CREATE POLICY dog_avatars_owner_update ON storage.objects AS PERMISSIVE FOR UPDATE TO public USING (((bucket_id = 'dog-avatars'::text) AND ((auth.uid())::text = (storage.foldername(name))[1])));
CREATE POLICY dog_avatars_public_read ON storage.objects AS PERMISSIVE FOR SELECT TO public USING ((bucket_id = 'dog-avatars'::text));

-- ---------------------------------------------------------------------------
-- 和線上同樣形狀的既有資料（id 為假造）：
-- 3 隻狗；其中一人同時是自己狗的主人、又是另一隻狗的照顧者；
-- 餵食照片是舊版存下的 blob: 網址；有一筆已核准的照顧申請與一張頭貼
-- ---------------------------------------------------------------------------
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('11111111-0000-0000-0000-000000000001', 'legacy1@doggo.local', '{"username":"legacy1"}'),
  ('11111111-0000-0000-0000-000000000002', 'legacy2@doggo.local', '{"username":"legacy2"}'),
  ('11111111-0000-0000-0000-000000000003', 'legacy3@example.com', '{}'),
  ('11111111-0000-0000-0000-000000000004', 'legacy4@doggo.local', '{"username":"legacy4"}');

INSERT INTO public.dogs (id, owner_id, name, avatar_url) VALUES
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', '舊狗一',
   'https://example.supabase.co/storage/v1/object/public/dog-avatars/22222222-0000-0000-0000-000000000001/avatar-1.jpg'),
  ('22222222-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000002', '舊狗二', NULL),
  ('22222222-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000003', '舊狗三', NULL);
INSERT INTO public.dog_members (dog_id, user_id, role) VALUES
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000002', 'caretaker');
INSERT INTO public.caretaker_requests (dog_id, requester_id, status, resolved_at, resolved_by) VALUES
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000002', 'approved', now(), '11111111-0000-0000-0000-000000000001');

INSERT INTO public.walks (dog_id, user_id, started_at, ended_at) VALUES
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', now() - interval '1 hour', now() - interval '30 minutes');
INSERT INTO public.food_records (dog_id, user_id, image_url) VALUES
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'blob:http://localhost:5173/aaaa'),
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000002', 'blob:http://localhost:5173/bbbb'),
  ('22222222-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000003', 'blob:http://192.168.1.2:5173/cccc');
INSERT INTO public.potty_logs (dog_id, user_id, log_type, poop_condition) VALUES
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'poop', 'normal'),
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000002', 'pee', NULL);
INSERT INTO public.health_schedules (dog_id, schedule_type, next_due_date) VALUES
  ('22222222-0000-0000-0000-000000000001', 'rabies', current_date + 30),
  ('22222222-0000-0000-0000-000000000001', 'heartworm', current_date + 5);
INSERT INTO storage.objects (bucket_id, name) VALUES
  ('dog-avatars', '22222222-0000-0000-0000-000000000001/avatar-1.jpg');
