import { supabase } from './supabase'
import type { DogMember, MemberRole } from '../types/database'

export type DogMemberRow = DogMember & {
  display_name: string | null
}

export async function fetchMyMemberships() {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { data: [] as { dog_id: string; role: MemberRole }[], error: null }

  const { data, error } = await supabase
    .from('dog_members')
    .select('dog_id, role')
    .eq('user_id', userId)

  return { data: (data ?? []) as { dog_id: string; role: MemberRole }[], error }
}

export async function fetchDogMembers(dogId: string) {
  const { data, error } = await supabase
    .from('dog_members')
    .select('id, dog_id, user_id, role, created_at, profiles(display_name)')
    .eq('dog_id', dogId)
    .order('created_at')

  if (error) return { data: [] as DogMemberRow[], error }

  const rows = (data ?? []).map((row) => {
    const profile = row.profiles as unknown as { display_name: string | null } | { display_name: string | null }[] | null
    const displayName = Array.isArray(profile) ? profile[0]?.display_name ?? null : profile?.display_name ?? null
    return {
      id: row.id,
      dog_id: row.dog_id,
      user_id: row.user_id,
      role: row.role as MemberRole,
      created_at: row.created_at,
      display_name: displayName
    }
  })

  return { data: rows, error: null }
}

export async function isDogOwner(dogId: string) {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return false

  const { data } = await supabase
    .from('dog_members')
    .select('role')
    .eq('dog_id', dogId)
    .eq('user_id', userId)
    .maybeSingle()

  return data?.role === 'owner'
}

export async function removeDogMember(memberId: string) {
  const { data, error } = await supabase.from('dog_members').delete().eq('id', memberId).select('id')
  if (error) return { error }
  if (!data || data.length === 0) return { error: new Error('沒有權限移除此成員') }
  return { error: null }
}

/** 用邀請碼加入家人的狗狗，成功回傳 dog id */
export async function joinWithInviteCode(code: string) {
  const { data, error } = await supabase.rpc('join_dog_with_code', { p_code: code })
  if (error) return { dogId: null, error: new Error(error.message) }
  return { dogId: data as string, error: null }
}

/** 主人更換邀請碼（舊的立刻失效） */
export async function regenerateInviteCode(dogId: string) {
  const { data, error } = await supabase.rpc('regenerate_invite_code', { p_dog_id: dogId })
  if (error) return { code: null, error: new Error(error.message) }
  return { code: data as string, error: null }
}

/** 顯示用：ABCD-EFGH */
export function formatInviteCode(code: string) {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code
}

/** 家人自行退出 */
export async function leaveDog(dogId: string) {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { error: new Error('請先登入') }

  const { data, error } = await supabase
    .from('dog_members')
    .delete()
    .eq('dog_id', dogId)
    .eq('user_id', userId)
    .eq('role', 'caretaker')
    .select('id')
  if (error) return { error }
  if (!data || data.length === 0) return { error: new Error('主人無法退出，請改用刪除狗狗') }
  return { error: null }
}

export async function deleteDog(dogId: string) {
  const owner = await isDogOwner(dogId)
  if (!owner) return { error: new Error('僅主人可刪除狗狗') }

  const { error } = await supabase.from('dogs').delete().eq('id', dogId)
  return { error }
}
