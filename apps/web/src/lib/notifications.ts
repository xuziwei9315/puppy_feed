import { SCHEDULE_LABELS, daysUntil, fetchHealthSchedules, toLocalDateString } from './health'
import type { HealthScheduleType } from '../types/database'

const REMINDER_KEY = 'doggo_notified_reminders'

export async function requestNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  const result = await Notification.requestPermission()
  return result === 'granted'
}

export function showLocalNotification(title: string, body: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  try {
    new Notification(title, { body, icon: '/icons/icon-192.png' })
  } catch {
    // ignore
  }
}

function getNotifiedSet(): Set<string> {
  try {
    const raw = localStorage.getItem(REMINDER_KEY)
    return new Set(raw ? (JSON.parse(raw) as string[]) : [])
  } catch {
    return new Set()
  }
}

function markNotified(key: string) {
  const set = getNotifiedSet()
  set.add(key)
  localStorage.setItem(REMINDER_KEY, JSON.stringify([...set].slice(-50)))
}

export type HealthReminder = {
  scheduleType: HealthScheduleType
  label: string
  days: number
  dogId: string
}

export async function fetchUpcomingReminders(dogId: string, withinDays = 7): Promise<HealthReminder[]> {
  const { data } = await fetchHealthSchedules(dogId)
  const reminders: HealthReminder[] = []

  for (const s of data ?? []) {
    const days = daysUntil(s.next_due_date)
    if (days === null || days > withinDays) continue
    reminders.push({
      scheduleType: s.schedule_type as HealthScheduleType,
      label: SCHEDULE_LABELS[s.schedule_type as HealthScheduleType],
      days,
      dogId
    })
  }

  return reminders.sort((a, b) => a.days - b.days)
}

export async function checkAndNotifyReminders(dogId: string, dogName: string) {
  // 不主動跳權限詢問（會打擾使用者，瀏覽器也可能因此封鎖）；在「帳號設定」由使用者自己開啟
  if (!('Notification' in window) || Notification.permission !== 'granted') return

  const reminders = await fetchUpcomingReminders(dogId, 3)
  const today = toLocalDateString(new Date())

  for (const r of reminders) {
    const key = `${dogId}-${r.scheduleType}-${today}`
    if (getNotifiedSet().has(key)) continue
    const body =
      r.days <= 0
        ? `${dogName}的${r.label}今天到期，請安排施打！`
        : `${dogName}的${r.label}${r.days} 天後到期`
    showLocalNotification('Doggo Life 健康提醒', body)
    markNotified(key)
  }
}
