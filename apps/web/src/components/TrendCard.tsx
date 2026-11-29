import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { TrendDay } from '../lib/trends'

type Props = {
  days: TrendDay[]
}

type Metric = {
  key: 'feeds' | 'walkMinutes'
  label: string
  unit: string
  summary: (days: TrendDay[]) => string
}

const METRICS: Metric[] = [
  {
    key: 'feeds',
    label: '餵食',
    unit: '次',
    summary: (d) => `平均每天 ${(d.reduce((s, x) => s + x.feeds, 0) / d.length).toFixed(1)} 次`
  },
  {
    key: 'walkMinutes',
    label: '遛狗',
    unit: '分',
    summary: (d) => `共 ${d.reduce((s, x) => s + x.walkMinutes, 0)} 分鐘`
  }
]

/**
 * 首頁的「這 7 天」：兩列小長條圖（餵食次數、遛狗分鐘），各自一個刻度，不做雙軸。
 * 單一系列所以不放圖例；點某一天顯示當天數值；今天的數值直接標在長條上。
 */
export default function TrendCard({ days }: Props) {
  const [selected, setSelected] = useState<number | null>(null)
  const pick = selected ?? days.length - 1
  const day = days[pick]

  return (
    <div className="card">
      <div className="section-header">
        <h2 className="title title-with-icon">
          <span className="title-icon">📈</span>這 7 天
        </h2>
        <Link to="/insights" className="link-btn">
          詳細
        </Link>
      </div>

      {METRICS.map((m) => {
        const max = Math.max(1, ...days.map((d) => d[m.key]))
        return (
          <div key={m.key} className="trend-row">
            <div className="trend-row-head">
              <span className="trend-label">{m.label}</span>
              <span className="muted">{m.summary(days)}</span>
            </div>
            <div className="trend-bars" role="group" aria-label={`${m.label}，最近 7 天`}>
              {days.map((d, i) => {
                const v = d[m.key]
                const h = v === 0 ? 0 : Math.max(4, Math.round((v / max) * 44))
                const isToday = i === days.length - 1
                return (
                  <button
                    key={d.date}
                    type="button"
                    className={`trend-col${pick === i ? ' picked' : ''}`}
                    onClick={() => setSelected(i)}
                    aria-label={`${d.date.slice(5).replace('-', '/')}（${d.weekday}）${m.label} ${v} ${m.unit}`}
                  >
                    {isToday && v > 0 ? <span className="trend-cap">{v}</span> : null}
                    <span className="trend-bar" style={{ height: h }} />
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}

      <div className="trend-days" aria-hidden>
        {days.map((d, i) => (
          <span key={d.date} className={pick === i ? 'picked' : ''}>
            {d.weekday}
          </span>
        ))}
      </div>

      <div className="trend-detail muted" aria-live="polite">
        {day.date.slice(5).replace('-', '/')}（{day.weekday === '今天' ? '今天' : `週${day.weekday}`}）：餵 {day.feeds} 次、遛狗{' '}
        {day.walkMinutes} 分鐘
      </div>
    </div>
  )
}
