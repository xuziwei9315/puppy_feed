import { supabase } from './supabase'
import type { RoutePoint, Walk } from '../types/database'

export async function syncWalkRoute(walkId: string, routePoints: RoutePoint[]) {
  return await supabase.from('walks').update({ route_points: routePoints }).eq('id', walkId)
}

export async function deleteWalk(walkId: string) {
  const { error } = await supabase.from('walks').delete().eq('id', walkId)
  return { error }
}

export async function updateWalkNotes(walkId: string, notes: string) {
  const { error } = await supabase.from('walks').update({ notes: notes.trim() || null }).eq('id', walkId)
  return { error }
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
