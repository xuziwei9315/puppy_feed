import { supabase } from './supabase'
import type { RoutePoint, Walk } from '../types/database'

export async function syncWalkRoute(walkId: string, routePoints: RoutePoint[]) {
  return await supabase.from('walks').update({ route_points: routePoints }).eq('id', walkId)
}

export async function deleteWalk(walkId: string) {
  const { data, error } = await supabase.from('walks').delete().eq('id', walkId).select('id')
  if (error) return { error }
  if (!data || data.length === 0) return { error: new Error('只有遛狗的人或主人可以刪除這筆紀錄') }
  return { error: null }
}

/** 修改遛狗的起訖時間與備註（遛狗的人或主人） */
export async function updateWalk(walkId: string, input: { startedAt: string; endedAt: string; notes: string }) {
  if (Date.parse(input.endedAt) <= Date.parse(input.startedAt)) {
    return { error: new Error('結束時間必須晚於開始時間') }
  }
  const { data, error } = await supabase
    .from('walks')
    .update({ started_at: input.startedAt, ended_at: input.endedAt, notes: input.notes.trim() || null })
    .eq('id', walkId)
    .select('id')
  if (error) return { error }
  if (!data || data.length === 0) return { error: new Error('只有遛狗的人或主人可以修改') }
  return { error: null }
}

export async function fetchWalkById(walkId: string) {
  return await supabase.from('walks').select('*').eq('id', walkId).maybeSingle()
}

export async function fetchRecentWalks(dogId: string, limit = 10) {
  return await supabase
    .from('walks')
    .select('*')
    .eq('dog_id', dogId)
    .order('started_at', { ascending: false })
    .limit(limit)
}

export async function fetchActiveWalk(dogId: string) {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { data: null, error: null }

  return await supabase
    .from('walks')
    .select('*')
    .eq('dog_id', dogId)
    .eq('user_id', userId)
    .is('ended_at', null)
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle()
}

/** 其他家人正在進行中的遛狗（6 小時內開始、還沒結束） */
export async function fetchFamilyOngoingWalks(dogId: string, excludeUserId: string | null) {
  const since = new Date(Date.now() - 6 * 3600 * 1000).toISOString()
  let query = supabase
    .from('walks')
    .select('id, user_id, started_at')
    .eq('dog_id', dogId)
    .is('ended_at', null)
    .gte('started_at', since)
    .order('started_at', { ascending: false })
  if (excludeUserId) query = query.neq('user_id', excludeUserId)
  const { data } = await query
  return (data ?? []) as Pick<Walk, 'id' | 'user_id' | 'started_at'>[]
}

export async function startWalk(dogId: string) {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { data: null, error: new Error('請先登入') }

  return await supabase
    .from('walks')
    .insert({
      dog_id: dogId,
      user_id: userId,
      started_at: new Date().toISOString(),
      route_points: [],
      is_manual: false
    })
    .select()
    .single()
}

export async function endWalk(walkId: string, routePoints: RoutePoint[]) {
  return await supabase
    .from('walks')
    .update({
      ended_at: new Date().toISOString(),
      route_points: routePoints
    })
    .eq('id', walkId)
    .select()
    .single()
}

export async function createManualWalk(input: {
  dogId: string
  startedAt: string
  endedAt: string
  routePoints?: RoutePoint[]
  notes?: string
}) {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { data: null, error: new Error('請先登入') }

  return await supabase
    .from('walks')
    .insert({
      dog_id: input.dogId,
      user_id: userId,
      started_at: input.startedAt,
      ended_at: input.endedAt,
      route_points: input.routePoints ?? [],
      is_manual: true,
      notes: input.notes?.trim() || null
    })
    .select()
    .single()
}

const EARTH_RADIUS_M = 6371000

function haversine(a: RoutePoint, b: RoutePoint) {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h))
}

/** 路線總距離（公尺）。忽略精度太差的點，以及 GPS 漂移造成的極小位移 */
export function routeDistanceMeters(points: RoutePoint[] | null | undefined) {
  if (!points || points.length < 2) return 0
  const usable = points.filter((p) => p.accuracy === undefined || p.accuracy <= 50)
  let total = 0
  for (let i = 1; i < usable.length; i++) {
    const d = haversine(usable[i - 1], usable[i])
    if (d >= 2) total += d
  }
  return Math.round(total)
}

export function formatDistance(meters: number) {
  if (meters <= 0) return '—'
  if (meters < 1000) return `${meters} 公尺`
  return `${(meters / 1000).toFixed(2)} 公里`
}

export function formatDuration(startedAt: string, endedAt: string | null) {
  if (!endedAt) return '進行中'
  const ms = new Date(endedAt).getTime() - new Date(startedAt).getTime()
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const mm = Math.floor(totalSec / 60)
  const ss = totalSec % 60
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
}

export function formatWalkDate(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString('zh-TW', { month: 'short', day: 'numeric', weekday: 'short' })
}

export function formatWalkTime(iso: string) {
  const d = new Date(iso)
  return d.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })
}

export function groupWalksByDate(walks: Walk[]) {
  const map = new Map<string, Walk[]>()
  for (const w of walks) {
    const key = new Date(w.started_at).toLocaleDateString('zh-TW')
    const list = map.get(key) ?? []
    list.push(w)
    map.set(key, list)
  }
  return map
}
