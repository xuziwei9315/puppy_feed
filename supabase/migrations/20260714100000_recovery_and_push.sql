-- 1. 救援碼：用帳號名稱（xxx@doggo.local）註冊的人收不到重設密碼信，改用一次性救援碼重設
-- 2. Web Push 訂閱：讓疫苗到期、今天還沒餵等提醒在 App 關閉時也收得到

-- ---------------------------------------------------------------------------
-- 救援碼（只存雜湊；只有後端 service_role 能讀寫）
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.account_recovery (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.account_recovery ENABLE ROW LEVEL SECURITY;
-- 不建立任何 policy：前端完全碰不到

-- 使用者只能知道「自己有沒有設定、何時設定」
CREATE OR REPLACE FUNCTION public.my_recovery_status()
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT created_at FROM public.account_recovery WHERE user_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.my_recovery_status() FROM public;
GRANT EXECUTE ON FUNCTION public.my_recovery_status() TO authenticated;

-- 後端用：依 email 找使用者與救援碼雜湊（auth schema 不開放給 PostgREST，所以包成函式）
CREATE OR REPLACE FUNCTION public.recovery_lookup(p_email text)
RETURNS TABLE (user_id uuid, code_hash text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id, r.code_hash
  FROM auth.users u
  LEFT JOIN public.account_recovery r ON r.user_id = u.id
  WHERE lower(u.email) = lower(trim(p_email))
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.recovery_lookup(text) FROM public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Web Push 訂閱
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON public.push_subscriptions (user_id);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS push_subscriptions_select_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_select_own ON public.push_subscriptions
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS push_subscriptions_insert_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_insert_own ON public.push_subscriptions
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS push_subscriptions_update_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_update_own ON public.push_subscriptions
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS push_subscriptions_delete_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_delete_own ON public.push_subscriptions
  FOR DELETE TO authenticated USING (user_id = auth.uid());

-- 同一台裝置換帳號登入時，endpoint 會一樣：把舊帳號的訂閱轉給目前的使用者
CREATE OR REPLACE FUNCTION public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION '請先登入' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  VALUES (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 200))
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id = auth.uid(), p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
        user_agent = EXCLUDED.user_agent, created_at = now();
END;
$$;
REVOKE ALL ON FUNCTION public.save_push_subscription(text, text, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, text) TO authenticated;

-- 已送出的提醒（避免排程重跑時重複推播）
CREATE TABLE IF NOT EXISTS public.push_sent (
  key text PRIMARY KEY,
  sent_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.push_sent ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.recovery_lookup(text) TO service_role;
  END IF;
END $$;
