import { supabase } from './supabase'
import { POOP_CONDITION_LABELS, toLocalDateString } from './health'
import { routeDistanceMeters } from './walks'
import type { PoopCondition, RoutePoint } from '../types/database'

export type WeeklyPottyStats = {
  poop: number
  pee: number
  byCondition: Record<PoopCondition, number>
}

export type WeeklyWalkStats = {
  count: number
  totalMinutes: number
  totalMeters: number
}

export async function fetchWeeklyPottyStats(dogId: string): Promise<WeeklyPottyStats> {
  const start = new Date()
  start.setDate(start.getDate() - 6)
  start.setHours(0, 0, 0, 0)

  const { data } = await supabase
    .from('potty_logs')
    .select('log_type, poop_condition')
    .eq('dog_id', dogId)
    .gte('recorded_at', start.toISOString())

  const rows = data ?? []
  const byCondition: Record<PoopCondition, number> = {
    diarrhea: 0,
    normal: 0,
    soft: 0,
    hard: 0
  }

  let poop = 0
  let pee = 0
  for (const r of rows) {
    if (r.log_type === 'poop') {
      poop++
      const c = r.poop_condition as PoopCondition | null
      if (c && c in byCondition) byCondition[c]++
    } else if (r.log_type === 'pee') {
      pee++
    }
  }

  return { poop, pee, byCondition }
}

export async function fetchWeeklyWalkStats(dogId: string): Promise<WeeklyWalkStats> {
  const start = new Date()
  start.setDate(start.getDate() - 6)
  start.setHours(0, 0, 0, 0)

  const { data } = await supabase
    .from('walks')
    .select('started_at, ended_at, route_points')
    .eq('dog_id', dogId)
    .gte('started_at', start.toISOString())
    .not('ended_at', 'is', null)

  let totalMinutes = 0
  let totalMeters = 0
  for (const w of data ?? []) {
    if (!w.ended_at) continue
    const ms = new Date(w.ended_at).getTime() - new Date(w.started_at).getTime()
    totalMinutes += Math.max(0, Math.floor(ms / 60000))
    totalMeters += routeDistanceMeters(w.route_points as RoutePoint[] | null)
  }

  return { count: data?.length ?? 0, totalMinutes, totalMeters }
}

export async function fetchMonthlyVetCount(dogId: string) {
  const start = new Date()
  start.setDate(1)
  start.setHours(0, 0, 0, 0)

  const { count } = await supabase
    .from('vet_visits')
    .select('*', { count: 'exact', head: true })
    .eq('dog_id', dogId)
    // 本地日期；用 toISOString 在台灣會變成上個月最後一天
    .gte('visit_date', toLocalDateString(start))

  return count ?? 0
}

export function formatPottyConditionSummary(byCondition: Record<PoopCondition, number>) {
  return (Object.entries(byCondition) as [PoopCondition, number][])
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${POOP_CONDITION_LABELS[k]}×${n}`)
    .join(' ・ ')
}
