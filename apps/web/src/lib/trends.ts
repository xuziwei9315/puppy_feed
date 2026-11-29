import { supabase } from './supabase'
import { toLocalDateString } from './health'

export type TrendDay = {
  date: string // YYYY-MM-DD（本地）
  weekday: string // 一、二…；今天顯示「今天」
  feeds: number
  walkMinutes: number
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

/** 最近 7 天（含今天）每天的餵食次數與遛狗分鐘 */
export async function fetchWeeklyTrend(dogId: string): Promise<TrendDay[]> {
  const start = new Date()
  start.setDate(start.getDate() - 6)
  start.setHours(0, 0, 0, 0)

  const days: TrendDay[] = []
  for (let i = 0; i < 7; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    days.push({
      date: toLocalDateString(d),
      weekday: i === 6 ? '今天' : WEEKDAYS[d.getDay()],
      feeds: 0,
      walkMinutes: 0
    })
  }
  const index = new Map(days.map((d, i) => [d.date, i]))

  const [{ data: feeds }, { data: walks }] = await Promise.all([
    supabase.from('food_records').select('recorded_at').eq('dog_id', dogId).gte('recorded_at', start.toISOString()),
    supabase
      .from('walks')
      .select('started_at, ended_at')
      .eq('dog_id', dogId)
      .gte('started_at', start.toISOString())
      .not('ended_at', 'is', null)
  ])

  for (const f of feeds ?? []) {
    const i = index.get(toLocalDateString(new Date(f.recorded_at)))
    if (i !== undefined) days[i].feeds++
  }
  for (const w of walks ?? []) {
    const i = index.get(toLocalDateString(new Date(w.started_at)))
    if (i === undefined || !w.ended_at) continue
    days[i].walkMinutes += Math.max(0, Math.round((Date.parse(w.ended_at) - Date.parse(w.started_at)) / 60000))
  }
  return days
}
