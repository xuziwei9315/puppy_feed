-- 改為「一個家庭共養一隻狗」：
-- 1. 家人用邀請碼加入（取代公開列出所有狗狗 + 申請審核）
-- 2. 每位使用者只能屬於一隻狗
-- 3. 狗狗與家人資料只給家人看
-- 4. 餵食可以不拍照快速記一筆
-- 5. 註冊頻率限制

-- ---------------------------------------------------------------------------
-- helper
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_any_dog()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.dog_members WHERE user_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.shares_dog_with(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.dog_members mine
    JOIN public.dog_members theirs ON theirs.dog_id = mine.dog_id
    WHERE mine.user_id = auth.uid() AND theirs.user_id = p_user_id
  );
$$;

-- 8 碼、避開容易看錯的字元（0/O、1/I/L）
CREATE OR REPLACE FUNCTION public.generate_invite_code()
RETURNS text
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text := '';
  i int;
BEGIN
  FOR i IN 1..8 LOOP
    code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  END LOOP;
  RETURN code;
END;
$$;

-- ---------------------------------------------------------------------------
-- 邀請碼
-- ---------------------------------------------------------------------------
ALTER TABLE public.dogs ADD COLUMN IF NOT EXISTS invite_code text;
UPDATE public.dogs SET invite_code = public.generate_invite_code() WHERE invite_code IS NULL;
ALTER TABLE public.dogs ALTER COLUMN invite_code SET DEFAULT public.generate_invite_code();
ALTER TABLE public.dogs ALTER COLUMN invite_code SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS dogs_invite_code_key ON public.dogs (invite_code);

-- 邀請碼不能透過一般 UPDATE 修改，只能用 regenerate_invite_code()
CREATE OR REPLACE FUNCTION public.dogs_keep_owner()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.owner_id = OLD.owner_id;
  IF current_setting('doggo.allow_invite_update', true) IS DISTINCT FROM 'on' THEN
    NEW.invite_code = OLD.invite_code;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_dog_with_code(p_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION '請先登入' USING ERRCODE = '42501';
  END IF;
  IF public.has_any_dog() THEN
    RAISE EXCEPTION '你已經有狗狗了，一個帳號只能加入一隻狗狗' USING ERRCODE = '23505';
  END IF;

  SELECT id INTO target FROM public.dogs WHERE invite_code = upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g'));
  IF target IS NULL THEN
    RAISE EXCEPTION '邀請碼不正確' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.dog_members (dog_id, user_id, role)
  VALUES (target, auth.uid(), 'caretaker')
  ON CONFLICT (dog_id, user_id) DO NOTHING;

  RETURN target;
END;
$$;

CREATE OR REPLACE FUNCTION public.regenerate_invite_code(p_dog_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_code text;
BEGIN
  IF NOT public.is_dog_owner(p_dog_id) THEN
    RAISE EXCEPTION '只有主人可以更換邀請碼' USING ERRCODE = '42501';
  END IF;
  PERFORM set_config('doggo.allow_invite_update', 'on', true);
  LOOP
    new_code := public.generate_invite_code();
    BEGIN
      UPDATE public.dogs SET invite_code = new_code WHERE id = p_dog_id;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      -- 極少數撞碼，重抽
    END;
  END LOOP;
  PERFORM set_config('doggo.allow_invite_update', 'off', true);
  RETURN new_code;
END;
$$;

REVOKE ALL ON FUNCTION public.join_dog_with_code(text) FROM public;
REVOKE ALL ON FUNCTION public.regenerate_invite_code(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.join_dog_with_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.regenerate_invite_code(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 狗狗只給家人看；每人只能建立 / 屬於一隻狗
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS dogs_select_authenticated ON public.dogs;
DROP POLICY IF EXISTS dogs_select_member_or_public_list ON public.dogs;
DROP POLICY IF EXISTS dogs_select_family ON public.dogs;
-- owner_id = auth.uid() 讓剛建立的狗（INSERT ... RETURNING）在成員 trigger 之前也讀得到
CREATE POLICY dogs_select_family ON public.dogs
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.is_dog_member(id));

DROP POLICY IF EXISTS dogs_insert_own ON public.dogs;
CREATE POLICY dogs_insert_own ON public.dogs
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() AND NOT public.has_any_dog());

-- ---------------------------------------------------------------------------
-- 家人之間才看得到彼此的名字與成員資料
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.shares_dog_with(id));

DROP POLICY IF EXISTS dog_members_select ON public.dog_members;
CREATE POLICY dog_members_select ON public.dog_members
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_dog_member(dog_id));

-- 舊的「申請 → 審核」流程停用（表格與既有資料保留，不再接受新申請）
DROP POLICY IF EXISTS caretaker_requests_insert ON public.caretaker_requests;

-- ---------------------------------------------------------------------------
-- 餵食：照片改成選填，加上備註
-- ---------------------------------------------------------------------------
ALTER TABLE public.food_records ALTER COLUMN image_url DROP NOT NULL;
ALTER TABLE public.food_records ADD COLUMN IF NOT EXISTS note text
  CHECK (note IS NULL OR char_length(note) <= 100);

-- ---------------------------------------------------------------------------
-- 註冊頻率限制（只給後端用 service_role 呼叫）
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.signup_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS signup_attempts_ip_time_idx ON public.signup_attempts (ip, created_at DESC);
ALTER TABLE public.signup_attempts ENABLE ROW LEVEL SECURITY;
-- 沒有任何 policy：anon / authenticated 完全不能存取

-- 回傳 true 表示允許這次註冊（並記錄一次嘗試）
CREATE OR REPLACE FUNCTION public.record_signup_attempt(p_ip text, p_per_ip int DEFAULT 5, p_global int DEFAULT 60)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ip_count int;
  total_count int;
BEGIN
  DELETE FROM public.signup_attempts WHERE created_at < now() - interval '1 day';

  SELECT count(*) INTO ip_count FROM public.signup_attempts
  WHERE ip = coalesce(p_ip, 'unknown') AND created_at > now() - interval '1 hour';
  SELECT count(*) INTO total_count FROM public.signup_attempts
  WHERE created_at > now() - interval '1 hour';

  IF ip_count >= p_per_ip OR total_count >= p_global THEN
    RETURN false;
  END IF;

  INSERT INTO public.signup_attempts (ip) VALUES (coalesce(p_ip, 'unknown'));
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.record_signup_attempt(text, int, int) FROM public, anon, authenticated;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.record_signup_attempt(text, int, int) TO service_role;
  END IF;
END $$;
