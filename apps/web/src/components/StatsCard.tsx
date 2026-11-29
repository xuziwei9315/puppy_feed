import { Link } from 'react-router-dom'
import { formatPottyConditionSummary } from '../lib/stats'
import { formatDistance } from '../lib/walks'
import type { WeeklyPottyStats, WeeklyWalkStats } from '../lib/stats'

type Props = {
  potty: WeeklyPottyStats
  walks: WeeklyWalkStats
  vetCount: number
}

export default function StatsCard({ potty, walks, vetCount }: Props) {
  const condSummary = formatPottyConditionSummary(potty.byCondition)

  return (
    <div className="card accented accent-family">
      <div className="section-header">
        <h2 className="title title-with-icon"><span className="title-icon">📊</span>本週回顧</h2>
        <Link to="/insights" className="link-btn">
          詳細
        </Link>
      </div>
      <div className="stats-grid">
        <div className="stat-item tone-poop">
          <div className="stat-value">{potty.poop}</div>
          <div className="stat-label">便便</div>
        </div>
        <div className="stat-item tone-pee">
          <div className="stat-value">{potty.pee}</div>
          <div className="stat-label">尿尿</div>
        </div>
        <div className="stat-item tone-walk">
          <div className="stat-value">{walks.count}</div>
          <div className="stat-label">遛狗次數</div>
        </div>
        <div className="stat-item tone-time">
          <div className="stat-value">{walks.totalMinutes}</div>
          <div className="stat-label">分鐘</div>
        </div>
      </div>
      {condSummary ? <div className="muted" style={{ marginTop: 8 }}>便便狀況：{condSummary}</div> : null}
      <div className="muted" style={{ marginTop: 4 }}>
        {walks.totalMeters > 0 ? `本週遛狗 ${formatDistance(walks.totalMeters)} ・ ` : ''}本月就醫 {vetCount} 次
      </div>
    </div>
  )
}
