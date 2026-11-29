/** ISO 時間 → <input type="datetime-local"> 用的本地字串 YYYY-MM-DDTHH:mm */
export function toDatetimeLocal(iso: string) {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** datetime-local 字串（本地時間）→ ISO；格式錯誤回傳 null */
export function fromDatetimeLocal(value: string) {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** 清單用的短時間：上午 08:10 */
export function shortTime(iso: string) {
  return new Date(iso).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })
}

/** 清單分組用的日期標題：今天 / 昨天 / 11月27日 週五 */
export function dayHeading(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  if (same(d, today)) return '今天'
  if (same(d, yesterday)) return '昨天'
  return d.toLocaleDateString('zh-TW', { month: 'long', day: 'numeric', weekday: 'short' })
}

/** 依日期分組（保持原本排序） */
export function groupByDay<T>(items: T[], getIso: (item: T) => string) {
  const groups: { heading: string; items: T[] }[] = []
  for (const item of items) {
    const heading = dayHeading(getIso(item))
    const last = groups[groups.length - 1]
    if (last && last.heading === heading) last.items.push(item)
    else groups.push({ heading, items: [item] })
  }
  return groups
}
