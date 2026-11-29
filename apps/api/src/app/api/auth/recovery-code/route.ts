import { NextResponse } from 'next/server'
import { corsHeaders, generateRecoveryCode, getRequestUser, hasSupabaseAdmin, hashRecoveryCode } from '../../../../lib/auth'
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin'

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders })
}

/** 產生（或重新產生）救援碼。明碼只在這次回應中出現一次，資料庫只存雜湊。 */
export async function POST(req: Request) {
  if (!hasSupabaseAdmin()) {
    return NextResponse.json({ error: '伺服器未設定 Supabase' }, { status: 500, headers: corsHeaders })
  }
  const user = await getRequestUser(req)
  if (!user) return NextResponse.json({ error: '請先登入' }, { status: 401, headers: corsHeaders })

  const code = generateRecoveryCode()
  const { error } = await getSupabaseAdmin()
    .from('account_recovery')
    .upsert({ user_id: user.id, code_hash: hashRecoveryCode(code), created_at: new Date().toISOString() })
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: corsHeaders })

  return NextResponse.json({ code }, { headers: corsHeaders })
}
