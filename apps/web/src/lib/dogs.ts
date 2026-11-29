import { supabase } from './supabase'
import type { DogGender, DogStatus, MemberRole } from '../types/database'
import type { DogWithRole } from './primaryDog'
import { parseLocalDate } from './health'
import { compressImage, fileExtension, storageErrorMessage } from './image'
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

export async function createDog(input: {
  name: string
  gender: DogGender
  birth_date?: string
  breed?: string
}) {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { data: null, error: new Error('請先登入') }

  // dog_members 的 owner 列由資料庫 trigger（dogs_add_owner_member）自動建立
  // 每個帳號只能有一隻狗，已經有狗時資料庫會拒絕（RLS）
  const result = await supabase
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
  if (result.error && /row-level security/i.test(result.error.message)) {
    return { ...result, error: new Error('你已經有狗狗了，一個帳號只能有一隻狗狗') }
  }
  return result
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

export async function uploadDogAvatar(dogId: string, original: File, previousUrl?: string | null) {
  const file = await compressImage(original, 640)
  const path = `${dogId}/avatar-${Date.now()}.${fileExtension(file)}`

  // 檔名含時間戳，不會撞名，所以不需要 upsert
  const { error: uploadErr } = await supabase.storage.from('dog-avatars').upload(path, file, {
    cacheControl: '3600',
    contentType: file.type || undefined,
    upsert: false
  })
  // 以前失敗時會存 blob: URL，重新整理或換裝置就壞掉，改為直接回報錯誤
  if (uploadErr) return { data: null, error: new Error(storageErrorMessage(uploadErr.message)) }

  const { data: urlData } = supabase.storage.from('dog-avatars').getPublicUrl(path)
  const result = await updateDog(dogId, { avatar_url: urlData.publicUrl })

  // 換成功後刪掉舊頭貼，避免 Storage 越堆越多
  const marker = '/storage/v1/object/public/dog-avatars/'
  if (!result.error && previousUrl?.includes(marker)) {
    const oldPath = decodeURIComponent(previousUrl.slice(previousUrl.indexOf(marker) + marker.length))
    if (oldPath !== path) await supabase.storage.from('dog-avatars').remove([oldPath])
  }
  return result
}

export function calcAge(birthDate: string | null) {
  if (!birthDate) return null
  const b = parseLocalDate(birthDate)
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
