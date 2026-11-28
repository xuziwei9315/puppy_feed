import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
}

function accountToEmail(account: string) {
  const trimmed = account.trim().toLowerCase()
  if (trimmed.includes('@')) return trimmed
  return `${trimmed}@doggo.local`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { account, password } = await req.json()
    if (!account || typeof account !== 'string' || account.trim().length < 2) {
      return new Response(JSON.stringify({ error: '帳號格式不正確' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return new Response(JSON.stringify({ error: '密碼至少 6 碼' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    if (!/^[\p{L}\p{N}._@+-]+$/u.test(account.trim()) || account.trim().length > 64 || password.length > 128) {
      return new Response(JSON.stringify({ error: '帳號只能包含文字、數字與 . _ - @' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    // 每個 IP 每小時 5 次、全站每小時 60 次（記錄在資料庫，見 record_signup_attempt）
    const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
    const { data: allowed, error: limitErr } = await supabaseAdmin.rpc('record_signup_attempt', {
      p_ip: `signup:${ip}`,
      p_per_ip: 5,
      p_global: 60
    })
    if (!limitErr && allowed === false) {
      return new Response(JSON.stringify({ error: '註冊太頻繁，請一小時後再試' }), {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const email = accountToEmail(account)
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { username: account.trim() }
    })

    if (error) {
      const msg = /already|registered|exists/i.test(error.message)
        ? '此帳號已被註冊，請直接登入'
        : error.message
      return new Response(JSON.stringify({ error: msg }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    return new Response(JSON.stringify({ ok: true, userId: data.user?.id ?? null }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : '註冊失敗'
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
