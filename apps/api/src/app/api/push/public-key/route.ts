import { NextResponse } from 'next/server'
import { corsHeaders } from '../../../../lib/auth'
import { pushConfigured } from '../../../../lib/push'

export const dynamic = 'force-dynamic'

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders })
}

/** 前端訂閱推播時需要的 VAPID 公鑰；未設定時回 404，前端改用 App 內通知 */
export function GET() {
  if (!pushConfigured()) {
    return NextResponse.json({ error: '伺服器未設定推播' }, { status: 404, headers: corsHeaders })
  }
  return NextResponse.json({ publicKey: process.env.VAPID_PUBLIC_KEY!.trim() }, { headers: corsHeaders })
}
