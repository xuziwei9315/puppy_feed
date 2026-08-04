import { supabase } from './supabase'
import type { CaretakerRequest } from '../types/database'

async function enrichRequests(requests: CaretakerRequest[]) {
  if (requests.length === 0) return requests

  const requesterIds = [...new Set(requests.map((r) => r.requester_id))]

  const [{ data: profiles }, { data: memberships }] = await Promise.all([
    supabase.from('profiles').select('id, display_name').in('id', requesterIds),
    supabase
      .from('dog_members')
      .select('user_id, role, created_at, dogs(id, name)')
      .in('user_id', requesterIds)
      .order('created_at')
  ])

  const nameMap = new Map<string, string>()
  for (const p of profiles ?? []) {
    if (p.display_name?.trim()) nameMap.set(p.id, p.display_name.trim())
  }

  const primaryDogMap = new Map<string, string>()
  type MemberRow = { user_id: string; role: string; dogs: { id: string; name: string } | { id: string; name: string }[] | null }
  const byUser = new Map<string, MemberRow[]>()
  for (const m of memberships ?? []) {
    const row = m as MemberRow
    const list = byUser.get(row.user_id) ?? []
    list.push(row)
    byUser.set(row.user_id, list)
  }
  for (const [userId, rows] of byUser) {
    const owned = rows.find((r) => r.role === 'owner')
    const pick = owned ?? rows[0]
    const rawDog = pick?.dogs
    const dog = Array.isArray(rawDog) ? rawDog[0] : rawDog
    if (dog?.name) primaryDogMap.set(userId, dog.name)
  }

  return requests.map((req) => ({
    ...req,
    requester_name: nameMap.get(req.requester_id) ?? `使用者 ${req.requester_id.slice(0, 6)}`,
    requester_primary_dog_name: primaryDogMap.get(req.requester_id) ?? null
  }))
}

export async function fetchPendingRequestsForOwner() {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { data: [] as CaretakerRequest[], error: null }

  const { data: owned, error: ownedErr } = await supabase
    .from('dog_members')
    .select('dog_id')
    .eq('user_id', userId)
    .eq('role', 'owner')

  if (ownedErr) return { data: [] as CaretakerRequest[], error: ownedErr }

  const dogIds = (owned ?? []).map((r) => r.dog_id)
  if (dogIds.length === 0) return { data: [] as CaretakerRequest[], error: null }

  const { data, error } = await supabase
    .from('caretaker_requests')
    .select('*, dogs(id, name)')
    .in('dog_id', dogIds)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })

  if (error) return { data: [] as CaretakerRequest[], error }

  const enriched = await enrichRequests((data ?? []) as CaretakerRequest[])
  return { data: enriched, error: null }
}

export async function fetchMyRequests() {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { data: [] as CaretakerRequest[], error: null }

  const { data, error } = await supabase
    .from('caretaker_requests')
    .select('*, dogs(id, name)')
    .eq('requester_id', userId)
    .order('created_at', { ascending: false })

  return { data: (data ?? []) as CaretakerRequest[], error }
}

export async function submitCaretakerRequest(dogId: string, message?: string) {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { data: null, error: new Error('請先登入') }

  const { data, error } = await supabase
    .from('caretaker_requests')
    .insert({
      dog_id: dogId,
      requester_id: userId,
      message: message?.trim() || null,
      status: 'pending'
    })
    .select()
    .single()

  return { data: data as CaretakerRequest | null, error }
}

export async function approveRequest(req: CaretakerRequest) {
  const { data: userData } = await supabase.auth.getUser()
  const resolverId = userData.user?.id
  if (!resolverId) return { error: new Error('請先登入') }

  const { error: memberError } = await supabase.from('dog_members').insert({
    dog_id: req.dog_id,
    user_id: req.requester_id,
    role: 'caretaker'
  })

  if (memberError) return { error: memberError }

  const { error } = await supabase
    .from('caretaker_requests')
    .update({
      status: 'approved',
      resolved_at: new Date().toISOString(),
      resolved_by: resolverId
    })
    .eq('id', req.id)

  return { error }
}

export async function rejectRequest(id: string) {
  const { data: userData } = await supabase.auth.getUser()
  const resolverId = userData.user?.id
  if (!resolverId) return { error: new Error('請先登入') }

  const { error } = await supabase
    .from('caretaker_requests')
    .update({
      status: 'rejected',
      resolved_at: new Date().toISOString(),
      resolved_by: resolverId
    })
    .eq('id', id)

  return { error }
}
