import { supabase } from './supabase'
import type { DogGender, DogStatus, MemberRole } from '../types/database'
import type { DogWithRole } from './primaryDog'
export type { DogWithRole } from './primaryDog'

export async function fetchMyDogs() {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { data: [] as DogWithRole[], error: null }

  const { data, error } = await supabase
    .from('dog_members')
    .select('role, created_at, dogs(*)')
    .eq('user_id', userId)
    .order('created_at')

  if (error) return { data: [] as DogWithRole[], error }

  const dogs = (data ?? [])
    .map((row) => {
      const dog = row.dogs as unknown as import('../types/database').Dog | null
      if (!dog) return null
      return { ...dog, member_role: row.role as MemberRole } as DogWithRole
    })
    .filter((d): d is DogWithRole => d !== null)

  return { data: dogs, error: null }
}

export async function fetchAllDogs() {
  const { data, error } = await supabase
    .from('dogs')
    .select('id, name, breed, gender, birth_date, avatar_url, owner_id')
    .order('name')

  return { data: (data ?? []) as import('../types/database').Dog[], error }
}

export async function createDog(input: {
  name: string
  gender: DogGender
  birth_date?: string
  breed?: string
}) {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { data: null, error: new Error('請先登入') }

  return await supabase
    .from('dogs')
    .insert({
      owner_id: userId,
      name: input.name.trim(),
      gender: input.gender,
      birth_date: input.birth_date || null,
      breed: input.breed?.trim() || '柴犬'
    })
    .select()
    .single()
    .then(async (result) => {
      if (result.error || !result.data) return result
      await supabase.from('dog_members').insert({
        dog_id: result.data.id,
        user_id: userId,
        role: 'owner'
      })
      return result
    })
}

export async function updateDogStatus(dogId: string, status: DogStatus) {
  return await supabase.from('dogs').update({ current_status: status }).eq('id', dogId).select().single()
}

export async function updateDog(
  dogId: string,
  input: {
    name?: string
    breed?: string
    gender?: DogGender
    birth_date?: string | null
    avatar_url?: string | null
  }
) {
  return await supabase.from('dogs').update(input).eq('id', dogId).select().single()
}

export async function uploadDogAvatar(dogId: string, file: File) {
  const ext = file.name.split('.').pop() || 'jpg'
  const path = `${dogId}/avatar-${Date.now()}.${ext}`

  const { error: uploadErr } = await supabase.storage.from('dog-avatars').upload(path, file, {
    cacheControl: '3600',
    upsert: true
  })

  let avatarUrl: string
  if (uploadErr) {
    avatarUrl = URL.createObjectURL(file)
  } else {
    const { data: urlData } = supabase.storage.from('dog-avatars').getPublicUrl(path)
    avatarUrl = urlData.publicUrl
  }

  return await updateDog(dogId, { avatar_url: avatarUrl })
}

export function calcAge(birthDate: string | null) {
  if (!birthDate) return null
  const b = new Date(birthDate)
  if (Number.isNaN(b.getTime())) return null
  const now = new Date()
  let y = now.getFullYear() - b.getFullYear()
  const m = now.getMonth() - b.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) y -= 1
  return Math.max(0, y)
}

export function genderLabel(gender: DogGender) {
  if (gender === 'male') return '男生'
  if (gender === 'female') return '女生'
  return '未知'
}

export function statusLabel(status: DogStatus) {
  if (status === 'sleeping') return '睡覺'
  if (status === 'playing') return '玩耍'
  return '發呆'
}

export function statusEmoji(status: DogStatus) {
  if (status === 'sleeping') return '😴'
  if (status === 'playing') return '🎾'
  return '😶'
}
