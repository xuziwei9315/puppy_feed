import { NextResponse } from 'next/server'
import { corsHeaders, getRequestUser, hasSupabaseAdmin } from '../../../../lib/auth'
import { pushConfigured, sendToUsers } from '../../../../lib/push'

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders })
}

/** 送一則測試推播到自己的所有裝置 */
export async function POST(req: Request) {
  if (!hasSupabaseAdmin() || !pushConfigured()) {
    return NextResponse.json({ error: '伺服器未設定推播' }, { status: 404, headers: corsHeaders })
  }
  const user = await getRequestUser(req)
  if (!user) return NextResponse.json({ error: '請先登入' }, { status: 401, headers: corsHeaders })

  const sent = await sendToUsers([user.id], {
    title: 'Doggo Life',
    body: '推播設定成功！疫苗到期、今天還沒餵都會通知你 🐶',
    url: '/',
    tag: 'test'
  })
  return NextResponse.json({ sent }, { headers: corsHeaders })
}
