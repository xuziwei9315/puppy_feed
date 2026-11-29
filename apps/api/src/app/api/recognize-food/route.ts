import { NextResponse } from 'next/server'
import { getSupabaseAdmin } from '../../../lib/supabaseAdmin'

const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization'
}

type Recognition = { label: string; detail: string }

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: corsHeaders })
}

/** 有設定 Supabase 時，要求帶上登入者的 access token，避免 AI 額度被外人刷爆 */
async function verifyUser(req: Request): Promise<boolean> {
  const hasSupabase = !!process.env.SUPABASE_URL?.trim() && !!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!hasSupabase) return true // 純本機開發、未接 Supabase 時不擋

  const auth = req.headers.get('authorization') ?? ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  if (!token) return false

  const { data, error } = await getSupabaseAdmin().auth.getUser(token)
  return !error && !!data.user
}

function parseAnswer(text: string): Recognition {
  // 預期格式「名稱|描述」，但模型偶爾會加前綴或換行
  const cleaned = text.replace(/^[「"']|[」"']$/g, '').trim()
  const parts = cleaned.split(/[|｜]/).map((s) => s.replace(/^(名稱|描述)\s*[:：]\s*/, '').trim())
  const label = (parts[0] || '狗食').slice(0, 30)
  const detail = (parts.slice(1).join('，') || cleaned).slice(0, 200)
  return { label, detail }
}

async function analyzeWithOpenAI(buffer: Buffer, mime: string): Promise<Recognition | null> {
  const key = process.env.OPENAI_API_KEY
  if (!key) return null

  const base64 = buffer.toString('base64')
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: process.env.OPENAI_VISION_MODEL || 'gpt-4o-mini',
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text:
                '這是狗狗的食物照片。請用繁體中文回答：1) 食物名稱（簡短）2) 一句描述，' +
                '若看得出對狗狗有風險的食物（巧克力、葡萄、洋蔥、木醣醇等）請在描述中提醒。' +
                '只輸出一行，格式：名稱|描述。若照片不是食物，名稱填「非食物」。'
            },
            { type: 'image_url', image_url: { url: `data:${mime};base64,${base64}` } }
          ]
        }
      ],
      max_tokens: 150
    }),
    signal: AbortSignal.timeout(20000)
  })

  if (!res.ok) return null
  const body = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  const text = body.choices?.[0]?.message?.content?.trim()
  if (!text) return null
  return parseAnswer(text.split('\n')[0])
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders })
}

export async function POST(req: Request) {
  try {
    if (!(await verifyUser(req))) {
      return json({ error: '請先登入' }, 401)
    }

    const form = await req.formData()
    const file = form.get('image')
    if (!(file instanceof Blob)) {
      return json({ error: '缺少圖片' }, 400)
    }
    if (file.size > MAX_BYTES) {
      return json({ error: '圖片太大（上限 5MB）' }, 413)
    }
    const mime = file.type || 'image/jpeg'
    if (!ALLOWED_MIME.has(mime)) {
      return json({ error: '不支援的圖片格式' }, 415)
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const result = await analyzeWithOpenAI(buffer, mime)
    if (!result) {
      // 沒有設定 AI 或 AI 失敗 → 回 503，前端會改用瀏覽器端的色調分析
      return json({ error: '辨識服務暫不可用' }, 503)
    }

    return json(result)
  } catch (e) {
    const msg = e instanceof Error ? e.message : '辨識失敗'
    return json({ error: msg }, 500)
  }
}
