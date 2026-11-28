-- Doggo Life 基礎 schema
-- profiles / dogs / dog_members / caretaker_requests / walks + 權限 helper 函式
-- 之後的 migration（food_records、health_tables…）都依賴這裡建立的表與 is_dog_member()

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- dogs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dogs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 40),
  avatar_url text,
  birth_date date,
  gender text NOT NULL DEFAULT 'unknown' CHECK (gender IN ('male', 'female', 'unknown')),
  breed text NOT NULL DEFAULT '柴犬',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- dog_members
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dog_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dog_id uuid NOT NULL REFERENCES public.dogs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'caretaker')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dog_id, user_id)
);

CREATE INDEX IF NOT EXISTS dog_members_user_idx ON public.dog_members (user_id);

-- 既有使用者補建 profile，確保下面的 FK 能成立
INSERT INTO public.profiles (id, display_name)
SELECT u.id, COALESCE(NULLIF(trim(u.raw_user_meta_data ->> 'username'), ''), split_part(u.email, '@', 1))
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- 讓 PostgREST 能做 dog_members → profiles 的 embed（fetchDogMembers 用 profiles(display_name)）
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'dog_members_user_profile_fkey'
  ) THEN
    ALTER TABLE public.dog_members
      ADD CONSTRAINT dog_members_user_profile_fkey
      FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- caretaker_requests
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.caretaker_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dog_id uuid NOT NULL REFERENCES public.dogs(id) ON DELETE CASCADE,
  requester_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  message text CHECK (message IS NULL OR char_length(message) <= 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

-- 同一人對同一隻狗只能有一筆待審核申請
CREATE UNIQUE INDEX IF NOT EXISTS caretaker_requests_one_pending
  ON public.caretaker_requests (dog_id, requester_id)
  WHERE status = 'pending';

-- ---------------------------------------------------------------------------
-- walks
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.walks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dog_id uuid NOT NULL REFERENCES public.dogs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  route_points jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_manual boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ended_at IS NULL OR ended_at >= started_at)
);

CREATE INDEX IF NOT EXISTS walks_dog_started_idx ON public.walks (dog_id, started_at DESC);

-- ---------------------------------------------------------------------------
-- 權限 helper（SECURITY DEFINER 避免在 policy 內查詢同一張表造成遞迴）
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_dog_member(p_dog_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.dog_members
    WHERE dog_id = p_dog_id AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_dog_owner(p_dog_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.dog_members
    WHERE dog_id = p_dog_id AND user_id = auth.uid() AND role = 'owner'
  );
$$;

-- 申請者是否正在申請「我擁有的」狗（主人審核時需要看到申請者的名字與其他狗）
CREATE OR REPLACE FUNCTION public.has_pending_request_to_my_dog(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.caretaker_requests r
    JOIN public.dog_members m ON m.dog_id = r.dog_id
    WHERE r.requester_id = p_user_id
      AND r.status = 'pending'
      AND m.user_id = auth.uid()
      AND m.role = 'owner'
  );
$$;

-- ---------------------------------------------------------------------------
-- 觸發器
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS dogs_touch_updated_at ON public.dogs;
CREATE TRIGGER dogs_touch_updated_at
  BEFORE UPDATE ON public.dogs
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 主人不能被改掉
CREATE OR REPLACE FUNCTION public.dogs_keep_owner()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.owner_id = OLD.owner_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS dogs_keep_owner ON public.dogs;
CREATE TRIGGER dogs_keep_owner
  BEFORE UPDATE ON public.dogs
  FOR EACH ROW EXECUTE FUNCTION public.dogs_keep_owner();

-- 新增狗狗時自動把建立者加為 owner
CREATE OR REPLACE FUNCTION public.dogs_add_owner_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.dog_members (dog_id, user_id, role)
  VALUES (NEW.id, NEW.owner_id, 'owner')
  ON CONFLICT (dog_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS dogs_add_owner_member ON public.dogs;
CREATE TRIGGER dogs_add_owner_member
  AFTER INSERT ON public.dogs
  FOR EACH ROW EXECUTE FUNCTION public.dogs_add_owner_member();

-- 新使用者註冊時自動建立 profile
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'username'), ''), split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dogs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dog_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caretaker_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.walks ENABLE ROW LEVEL SECURITY;

-- profiles：登入者可看顯示名稱；只能寫自己的
DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- dogs：「加入狗狗」頁需要列出所有狗，所以 SELECT 對登入者開放。
-- 這個 policy 名稱會在 20260707190000 被 DROP 後以 dogs_select_authenticated 重建。
DROP POLICY IF EXISTS dogs_select_member_or_public_list ON public.dogs;
DROP POLICY IF EXISTS dogs_select_authenticated ON public.dogs;
CREATE POLICY dogs_select_member_or_public_list ON public.dogs
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS dogs_insert_own ON public.dogs;
CREATE POLICY dogs_insert_own ON public.dogs
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS dogs_delete_owner ON public.dogs;
CREATE POLICY dogs_delete_owner ON public.dogs
  FOR DELETE TO authenticated USING (owner_id = auth.uid());
-- dogs UPDATE policy 在 20260711130000 建立（成員都可更新狀態/資料）

-- dog_members
DROP POLICY IF EXISTS dog_members_select ON public.dog_members;
CREATE POLICY dog_members_select ON public.dog_members
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_dog_member(dog_id)
    OR public.has_pending_request_to_my_dog(user_id)
  );

-- 一般情況由 trigger / approve_caretaker_request() 寫入；這裡只允許主人為自己的狗補 owner 列
DROP POLICY IF EXISTS dog_members_insert_owner_self ON public.dog_members;
CREATE POLICY dog_members_insert_owner_self ON public.dog_members
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND role = 'owner'
    AND EXISTS (SELECT 1 FROM public.dogs d WHERE d.id = dog_id AND d.owner_id = auth.uid())
  );

-- 主人可移除共同扶養者；共同扶養者可自行退出
DROP POLICY IF EXISTS dog_members_delete ON public.dog_members;
CREATE POLICY dog_members_delete ON public.dog_members
  FOR DELETE TO authenticated
  USING (
    role = 'caretaker'
    AND (user_id = auth.uid() OR public.is_dog_owner(dog_id))
  );

-- caretaker_requests
DROP POLICY IF EXISTS caretaker_requests_select ON public.caretaker_requests;
CREATE POLICY caretaker_requests_select ON public.caretaker_requests
  FOR SELECT TO authenticated
  USING (requester_id = auth.uid() OR public.is_dog_owner(dog_id));

DROP POLICY IF EXISTS caretaker_requests_insert ON public.caretaker_requests;
CREATE POLICY caretaker_requests_insert ON public.caretaker_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    requester_id = auth.uid()
    AND status = 'pending'
    AND NOT public.is_dog_member(dog_id)
  );

DROP POLICY IF EXISTS caretaker_requests_update_owner ON public.caretaker_requests;
CREATE POLICY caretaker_requests_update_owner ON public.caretaker_requests
  FOR UPDATE TO authenticated
  USING (public.is_dog_owner(dog_id))
  WITH CHECK (public.is_dog_owner(dog_id));

-- 申請者可撤回自己尚未審核的申請
DROP POLICY IF EXISTS caretaker_requests_delete_own_pending ON public.caretaker_requests;
CREATE POLICY caretaker_requests_delete_own_pending ON public.caretaker_requests
  FOR DELETE TO authenticated
  USING (requester_id = auth.uid() AND status = 'pending');

-- walks
DROP POLICY IF EXISTS walks_select ON public.walks;
CREATE POLICY walks_select ON public.walks
  FOR SELECT TO authenticated USING (public.is_dog_member(dog_id));

DROP POLICY IF EXISTS walks_insert ON public.walks;
CREATE POLICY walks_insert ON public.walks
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_dog_member(dog_id));

DROP POLICY IF EXISTS walks_update ON public.walks;
CREATE POLICY walks_update ON public.walks
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_dog_owner(dog_id))
  WITH CHECK (public.is_dog_member(dog_id));

DROP POLICY IF EXISTS walks_delete ON public.walks;
CREATE POLICY walks_delete ON public.walks
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_dog_owner(dog_id));

-- ---------------------------------------------------------------------------
-- RPC：批准共同扶養申請（原子操作：加入成員 + 更新申請狀態）
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_caretaker_request(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  req public.caretaker_requests%ROWTYPE;
BEGIN
  SELECT * INTO req FROM public.caretaker_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION '找不到申請' USING ERRCODE = 'P0002';
  END IF;
  IF NOT public.is_dog_owner(req.dog_id) THEN
    RAISE EXCEPTION '僅主人可審核申請' USING ERRCODE = '42501';
  END IF;
  IF req.status <> 'pending' THEN
    RAISE EXCEPTION '此申請已處理過' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.dog_members (dog_id, user_id, role)
  VALUES (req.dog_id, req.requester_id, 'caretaker')
  ON CONFLICT (dog_id, user_id) DO NOTHING;

  UPDATE public.caretaker_requests
  SET status = 'approved', resolved_at = now(), resolved_by = auth.uid()
  WHERE id = p_request_id;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_caretaker_request(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.approve_caretaker_request(uuid) TO authenticated;
