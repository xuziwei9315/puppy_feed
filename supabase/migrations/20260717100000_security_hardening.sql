-- ---------------------------------------------------------------------------
-- 1. 用救援碼重設密碼後，撤銷這個人在所有裝置上的登入（只給 service_role 呼叫）
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.revoke_user_sessions(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- refresh_tokens 透過 session_id 外鍵一併刪除；舊版沒有 session 的 token 另外刪
  DELETE FROM auth.sessions WHERE user_id = p_user_id;
  DELETE FROM auth.refresh_tokens WHERE user_id = p_user_id::text;
END;
$$;
REVOKE ALL ON FUNCTION public.revoke_user_sessions(uuid) FROM public;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.revoke_user_sessions(uuid) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.revoke_user_sessions(uuid) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.revoke_user_sessions(uuid) TO service_role;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. 邀請碼改用密碼學安全的亂數（gen_random_uuid 內建於 PG13+，不需 pgcrypto）
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_invite_code()
RETURNS text
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 'hex');
  code text := '';
  i int;
BEGIN
  -- 每個字元取一個 byte；跳過 UUID 的版本 / variant 位元所在的 byte（6、8）
  FOR i IN 0..7 LOOP
    code := code || substr(alphabet, 1 + (get_byte(bytes, i + CASE WHEN i >= 6 THEN 10 ELSE 0 END) % length(alphabet)), 1);
  END LOOP;
  RETURN code;
END;
$$;
