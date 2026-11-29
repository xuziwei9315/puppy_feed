import { Link } from 'react-router-dom'
import type { HealthReminder } from '../lib/notifications'

type Props = {
  reminders: HealthReminder[]
  dogName: string
}

export default function ReminderBanner({ reminders, dogName }: Props) {
  if (reminders.length === 0) return null

  return (
    <div className="card reminder-card accented accent-alert">
      <div className="section-header">
        <h2 className="title title-with-icon"><span className="title-icon">⏰</span>健康提醒</h2>
        <Link to="/health" className="link-btn">
          查看
        </Link>
      </div>
      {reminders.map((r) => (
        <div key={r.scheduleType} className="reminder-row">
          <span className={`pill${r.days <= 3 ? ' urgent' : ''}`}>
            {r.days <= 0 ? '今天到期' : `${r.days} 天後`}
          </span>
          <span>
            {dogName}的{r.label}
          </span>
        </div>
      ))}
    </div>
  )
}
