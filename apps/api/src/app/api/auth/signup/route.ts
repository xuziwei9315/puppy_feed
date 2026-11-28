import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin'
import { allowAttempt, clientIp } from '../../../../lib/rateLimit'

function accountToEmail(account: string) {
  const trimmed = account.trim().toLowerCase()
  if (trimmed.includes('@')) return trimmed
  return `${trimmed}@doggo.local`
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
}

const bodySchema = z.object({
  account: z.string().trim().min(2).max(64),
  password: z.string().min(6).max(128)
})

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders })
}

export async function POST(req: Request) {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
      return NextResponse.json(
        { error: '伺服器未設定 SUPABASE_SERVICE_ROLE_KEY，無法註冊' },
        { status: 500, headers: corsHeaders }
      )
    }

    const json = await req.json()
    const parsed = bodySchema.safeParse(json)
    if (!parsed.success) {
      return NextResponse.json({ error: '帳號或密碼格式不正確' }, { status: 400, headers: corsHeaders })
    }

    const { account, password } = parsed.data
    if (!/^[\p{L}\p{N}._@+-]+$/u.test(account)) {
      return NextResponse.json({ error: '帳號只能包含文字、數字與 . _ - @' }, { status: 400, headers: corsHeaders })
    }

    // 每個 IP 每小時 5 次、全站每小時 60 次
    if (!(await allowAttempt(`signup:${clientIp(req)}`, 5, 60))) {
      return NextResponse.json({ error: '註冊太頻繁，請一小時後再試' }, { status: 429, headers: corsHeaders })
    }

    const email = accountToEmail(account)

    const { data, error } = await getSupabaseAdmin().auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { username: account.trim() }
    })

    if (error) {
      const msg = /already|registered|exists/i.test(error.message)
        ? '此帳號已被註冊，請直接登入'
        : error.message
      return NextResponse.json({ error: msg }, { status: 400, headers: corsHeaders })
    }

    return NextResponse.json({ ok: true, userId: data.user?.id ?? null }, { headers: corsHeaders })
  } catch (e) {
    const msg = e instanceof Error ? e.message : '註冊失敗'
    return NextResponse.json({ error: msg }, { status: 500, headers: corsHeaders })
  }
}
