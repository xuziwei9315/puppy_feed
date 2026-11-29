import { NextResponse } from 'next/server'
import { z } from 'zod'
import { accountToEmail, corsHeaders, hasSupabaseAdmin, hashRecoveryCode, sameHash } from '../../../../lib/auth'
import { allowAttempt, clientIp } from '../../../../lib/rateLimit'
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin'

const bodySchema = z.object({
  account: z.string().trim().min(2).max(64),
  code: z.string().trim().min(16).max(40),
  password: z.string().min(6).max(128)
})

const WRONG = '帳號或救援碼不正確'

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders })
}

/** 用救援碼重設密碼。成功後救援碼作廢，需要登入後重新產生。 */
export async function POST(req: Request) {
  if (!hasSupabaseAdmin()) {
    return NextResponse.json({ error: '伺服器未設定 Supabase' }, { status: 500, headers: corsHeaders })
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: '請填寫帳號、救援碼與新密碼（至少 6 碼）' }, { status: 400, headers: corsHeaders })
  }

  // 防暴力猜測：每個 IP 每小時 10 次
  if (!(await allowAttempt(`recover:${clientIp(req)}`, 10, 300))) {
    return NextResponse.json({ error: '嘗試太多次，請一小時後再試' }, { status: 429, headers: corsHeaders })
  }

  const { account, code, password } = parsed.data
  const admin = getSupabaseAdmin()
  const { data, error } = await admin.rpc('recovery_lookup', { p_email: accountToEmail(account) })
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: corsHeaders })

  const row = (Array.isArray(data) ? data[0] : data) as { user_id: string; code_hash: string | null } | undefined
  if (!row?.user_id || !row.code_hash || !sameHash(row.code_hash, hashRecoveryCode(code))) {
    return NextResponse.json({ error: WRONG }, { status: 400, headers: corsHeaders })
  }

  const { error: updateErr } = await admin.auth.admin.updateUserById(row.user_id, { password })
  if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 500, headers: corsHeaders })

  await admin.from('account_recovery').delete().eq('user_id', row.user_id)
  // 密碼重設後，其他裝置上的舊登入全部失效（例如手機遺失時）
  const { error: revokeErr } = await admin.rpc('revoke_user_sessions', { p_user_id: row.user_id })
  if (revokeErr) console.warn('[recover] 撤銷舊登入失敗：', revokeErr.message)
  return NextResponse.json({ ok: true }, { headers: corsHeaders })
}
