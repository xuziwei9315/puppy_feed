import { Link } from 'react-router-dom'
import type { HealthReminder } from '../lib/notifications'

type Props = {
  reminders: HealthReminder[]
  dogName: string
}

/** 首頁的精簡提醒列：一項一行，點了到健康頁 */
export default function ReminderBanner({ reminders, dogName }: Props) {
  if (reminders.length === 0) return null

  return (
    <Link to="/health" className="reminder-strip">
      <span className="reminder-strip-icon" aria-hidden>
        ⏰
      </span>
      <div className="reminder-strip-main">
        {reminders.map((r) => (
          <div key={r.scheduleType} className="reminder-strip-row">
            <span>
              {dogName}的{r.label}
            </span>
            <span className={`pill${r.days <= 3 ? ' urgent' : ''}`}>
              {r.days < 0 ? `逾期 ${-r.days} 天` : r.days === 0 ? '今天' : `${r.days} 天後`}
            </span>
          </div>
        ))}
      </div>
      <span className="menu-arrow" aria-hidden>
        ›
      </span>
    </Link>
  )
}
