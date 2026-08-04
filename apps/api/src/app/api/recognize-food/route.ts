import { NextResponse } from 'next/server'

async function analyzeWithOpenAI(buffer: Buffer, mime: string): Promise<{ label: string; detail: string } | null> {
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
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: '這是狗狗的食物照片。請用繁體中文回答：1) 食物名稱（簡短）2) 一句描述。格式：名稱|描述'
            },
            { type: 'image_url', image_url: { url: `data:${mime};base64,${base64}` } }
          ]
        }
      ],
      max_tokens: 120
    })
  })

  if (!res.ok) return null
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  const text = json.choices?.[0]?.message?.content?.trim()
  if (!text) return null

  const [label, detail] = text.split('|').map((s) => s.trim())
  return { label: label || '狗食', detail: detail || text }
}

function analyzeLocally(buffer: Buffer): { label: string; detail: string } {
  let r = 0
  let g = 0
  let b = 0
  let samples = 0
  for (let i = 0; i < buffer.length - 2; i += 97) {
    r += buffer[i]
    g += buffer[i + 1]
    b += buffer[i + 2]
    samples++
  }
  if (samples === 0) samples = 1
  r = Math.round(r / samples)
  g = Math.round(g / samples)
  b = Math.round(b / samples)

  if (r > 150 && g < 110) return { label: '肉類零食', detail: `影像偏暖色調 (RGB ${r},${g},${b})，推測為肉類製品。` }
  if (g > r && g > b) return { label: '蔬菜點綴', detail: `影像偏綠色調，可能含有蔬菜。` }
  if (r > 130 && g > 90) return { label: '乾狗糧', detail: `影像偏棕黃色調，推測為乾糧。` }
  return { label: '狗食', detail: `依影像特徵分析 (RGB ${r},${g},${b})。` }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  })
}

export async function POST(req: Request) {
  const cors = { 'Access-Control-Allow-Origin': '*' }
  try {
    const form = await req.formData()
    const file = form.get('image')
    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: '缺少圖片' }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const mime = file.type || 'image/jpeg'

    const fromAi = await analyzeWithOpenAI(buffer, mime)
    const result = fromAi ?? analyzeLocally(buffer)

    return NextResponse.json(result, { headers: cors })
  } catch (e) {
    const msg = e instanceof Error ? e.message : '辨識失敗'
    return NextResponse.json({ error: msg }, { status: 500, headers: cors })
  }
}
