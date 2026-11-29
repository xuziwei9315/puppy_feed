import { supabase } from './supabase'
import { recognizeFoodImage } from './api'
import { compressImage, fileExtension, storageErrorMessage } from './image'
import type { FoodRecord } from '../types/database'

async function analyzeFoodLocally(file: File): Promise<{ label: string; detail: string }> {
  return new Promise((resolve) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const canvas = document.createElement('canvas')
      const size = 48
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        URL.revokeObjectURL(url)
        resolve({ label: '狗食', detail: '已分析照片色調，推測為一般狗食。' })
        return
      }
      ctx.drawImage(img, 0, 0, size, size)
      const data = ctx.getImageData(0, 0, size, size).data
      let r = 0
      let g = 0
      let b = 0
      let n = 0
      for (let i = 0; i < data.length; i += 4) {
        r += data[i]
        g += data[i + 1]
        b += data[i + 2]
        n++
      }
      r = Math.round(r / n)
      g = Math.round(g / n)
      b = Math.round(b / n)
      URL.revokeObjectURL(url)

      if (r > 160 && g < 120 && b < 120) {
        resolve({ label: '肉類零食', detail: `偏紅色調 (RGB ${r},${g},${b})，可能是肉乾或肉條。` })
      } else if (g > r && g > b) {
        resolve({ label: '蔬菜點綴', detail: `偏綠色調，可能含有蔬菜成分。` })
      } else if (r > 140 && g > 100 && b < 90) {
        resolve({ label: '乾狗糧', detail: `偏棕黃色調，推測為乾糧或飼料。` })
      } else if (b > r && b > g) {
        resolve({ label: '濕食罐頭', detail: `色調偏深，可能是濕食或肉泥罐頭。` })
      } else {
        resolve({ label: '狗食', detail: `依照片色調分析 (RGB ${r},${g},${b})。` })
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve({ label: '狗食', detail: '無法分析照片，已記錄為一般狗食。' })
    }
    img.src = url
  })
}

async function recognizeFood(file: File) {
  const fromApi = await recognizeFoodImage(file)
  if (fromApi) return fromApi
  return await analyzeFoodLocally(file)
}

export async function deleteFoodRecord(record: Pick<FoodRecord, 'id' | 'image_url'>) {
  const { data, error } = await supabase.from('food_records').delete().eq('id', record.id).select('id')
  if (error) return { error }
  if (!data || data.length === 0) return { error: new Error('只有上傳者或主人可以刪除這筆紀錄') }
  const path = record.image_url ? storagePathFromUrl(record.image_url, 'food-images') : null
  if (path) await supabase.storage.from('food-images').remove([path])
  return { error: null }
}
/** 修改餵食紀錄的時間與內容（記錄的人或主人） */
export async function updateFoodRecord(recordId: string, input: { note: string; recordedAt: string }) {
  const { data, error } = await supabase
    .from('food_records')
    .update({ note: input.note.trim().slice(0, 100) || null, recorded_at: input.recordedAt })
    .eq('id', recordId)
    .select('id')
  if (error) return { error }
  if (!data || data.length === 0) return { error: new Error('只有記錄的人或主人可以修改') }
  return { error: null }
}

export async function fetchFoodRecords(dogId: string, limit = 50) {
  return await supabase
    .from('food_records')
    .select('*')
    .eq('dog_id', dogId)
    .order('recorded_at', { ascending: false })
    .limit(limit)
}

export async function fetchLatestFoodRecord(dogId: string) {
  return await supabase
    .from('food_records')
    .select('*')
    .eq('dog_id', dogId)
    .order('recorded_at', { ascending: false })
    .limit(1)
    .maybeSingle()
}

export async function uploadFoodPhoto(dogId: string, original: File) {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { data: null, error: new Error('請先登入') }

  const file = await compressImage(original)
  const path = `${dogId}/${Date.now()}.${fileExtension(file)}`

  // 上傳與辨識同時進行
  const [{ error: uploadErr }, recognition] = await Promise.all([
    supabase.storage.from('food-images').upload(path, file, {
      cacheControl: '3600',
      contentType: file.type || undefined,
      upsert: false
    }),
    recognizeFood(file)
  ])
  if (uploadErr) return { data: null, error: new Error(storageErrorMessage(uploadErr.message)) }

  const { data: urlData } = supabase.storage.from('food-images').getPublicUrl(path)

  const { data, error } = await supabase
    .from('food_records')
    .insert({
      dog_id: dogId,
      user_id: userId,
      image_url: urlData.publicUrl,
      recognition_label: recognition.label,
      recognition_detail: recognition.detail
    })
    .select()
    .single()

  if (error) {
    // 寫入失敗就把剛上傳的檔案清掉，避免留下孤兒檔
    await supabase.storage.from('food-images').remove([path])
  }

  return { data: data as FoodRecord | null, error }
}

/** 不拍照，快速記一筆餵食 */
export async function addQuickFeeding(dogId: string, note: string) {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { data: null, error: new Error('請先登入') }

  const { data, error } = await supabase
    .from('food_records')
    .insert({ dog_id: dogId, user_id: userId, note: note.trim().slice(0, 100) || null })
    .select()
    .single()
  return { data: data as FoodRecord | null, error }
}

/** 餵食的標題：有辨識結果用辨識結果，否則用備註 */
export function feedingTitle(r: Pick<FoodRecord, 'recognition_label' | 'note'>) {
  return r.note?.trim() || r.recognition_label || '餵食'
}

export function minutesSince(iso: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000))
}

export function formatAgo(iso: string) {
  const m = minutesSince(iso)
  if (m < 1) return '剛剛'
  if (m < 60) return `${m} 分鐘前`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} 小時前`
  return `${Math.floor(h / 24)} 天前`
}

/** 從公開網址反推 Storage 路徑（刪除紀錄時順便刪檔） */
function storagePathFromUrl(url: string, bucket: string) {
  const marker = `/storage/v1/object/public/${bucket}/`
  const idx = url.indexOf(marker)
  return idx >= 0 ? decodeURIComponent(url.slice(idx + marker.length)) : null
}

export function formatFoodDate(iso: string) {
  return new Date(iso).toLocaleDateString('zh-TW', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    weekday: 'short'
  })
}

export function formatFoodTime(iso: string) {
  return new Date(iso).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })
}

export function isSameDay(a: string, b: string) {
  const da = new Date(a)
  const db = new Date(b)
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  )
}

export function groupFoodByDate(records: FoodRecord[]) {
  const map = new Map<string, FoodRecord[]>()
  for (const r of records) {
    const key = new Date(r.recorded_at).toLocaleDateString('zh-TW')
    const list = map.get(key) ?? []
    list.push(r)
    map.set(key, list)
  }
  return [...map.entries()].map(([date, items]) => ({ date, items }))
}

export function getTodayRecords(records: FoodRecord[]) {
  const today = new Date().toLocaleDateString('zh-TW')
  return records.filter((r) => new Date(r.recorded_at).toLocaleDateString('zh-TW') === today)
}
