import { supabase } from './supabase'
import type { HealthSchedule, HealthScheduleType, PoopCondition, PottyLog, PottyType, VetVisit } from '../types/database'

export const SCHEDULE_LABELS: Record<HealthScheduleType, string> = {
  combo_11: '11合1疫苗',
  rabies: '狂犬病疫苗',
  heartworm: '心絲蟲預防',
  flea: '跳蚤藥'
}

export const SCHEDULE_HINTS: Record<
  HealthScheduleType,
  { icon: string; summary: string; lastHint: string; nextHint: string; notesHint: string }
> = {
  combo_11: {
    icon: '💉',
    summary: '每年施打的綜合疫苗，預防多種常見疾病。',
    lastHint: '最近一次在獸醫院施打的日期',
    nextHint: '獸醫建議的下次施打日期（通常一年一次）',
    notesHint: '例：XX動物醫院、疫苗品牌'
  },
  rabies: {
    icon: '🦠',
    summary: '依法規定期施打的狂犬病疫苗。',
    lastHint: '最近一次施打狂犬病疫苗的日期',
    nextHint: '下次應施打日期（依法規或獸醫建議）',
    notesHint: '例：施打診所、證明編號'
  },
  heartworm: {
    icon: '❤️',
    summary: '預防心絲蟲感染，多為每月口服或外用。',
    lastHint: '最近一次給藥或施打的日期',
    nextHint: '下次應給藥日期（通常每月一次）',
    notesHint: '例：藥品名稱、用量'
  },
  flea: {
    icon: '🐜',
    summary: '預防跳蚤、壁蝨等體外寄生蟲。',
    lastHint: '最近一次使用跳蚤藥的日期',
    nextHint: '下次應使用日期（依產品建議）',
    notesHint: '例：藥品名稱、滴劑或口服'
  }
}

export const POOP_CONDITION_LABELS: Record<PoopCondition, string> = {
  diarrhea: '拉稀',
  normal: '條型',
  soft: '軟便',
  hard: '偏硬'
}

export const POOP_CONDITIONS: PoopCondition[] = ['diarrhea', 'normal', 'soft', 'hard']

function todayStartIso() {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  return start.toISOString()
}

export async function fetchTodayPottyLogs(dogId: string) {
  const { data, error } = await supabase
    .from('potty_logs')
    .select('*')
    .eq('dog_id', dogId)
    .gte('recorded_at', todayStartIso())
    .order('recorded_at', { ascending: false })

  if (error) return { logs: [] as PottyLog[], poop: 0, pee: 0, error }

  const logs = (data ?? []) as PottyLog[]
  const poop = logs.filter((r) => r.log_type === 'poop').length
  const pee = logs.filter((r) => r.log_type === 'pee').length
  return { logs, poop, pee, error: null }
}

export async function fetchTodayPottyCounts(dogId: string) {
  const { poop, pee, error } = await fetchTodayPottyLogs(dogId)
  return { poop, pee, error }
}

export async function addPottyLog(dogId: string, logType: PottyType, poopCondition?: PoopCondition) {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { error: new Error('請先登入') }

  if (logType === 'poop' && !poopCondition) {
    return { error: new Error('請選擇便便狀況') }
  }

  const { error } = await supabase.from('potty_logs').insert({
    dog_id: dogId,
    user_id: userId,
    log_type: logType,
    poop_condition: logType === 'poop' ? poopCondition : null
  })
  return { error }
}

export async function fetchPottyHistory(dogId: string, limit = 30) {
  return await supabase
    .from('potty_logs')
    .select('*')
    .eq('dog_id', dogId)
    .order('recorded_at', { ascending: false })
    .limit(limit)
}

/** 修改排泄紀錄的時間（與便便狀況） */
export async function updatePottyLog(logId: string, input: { recordedAt: string; poopCondition?: PoopCondition | null }) {
  const patch: { recorded_at: string; poop_condition?: PoopCondition | null } = { recorded_at: input.recordedAt }
  if (input.poopCondition !== undefined) patch.poop_condition = input.poopCondition
  const { error } = await supabase.from('potty_logs').update(patch).eq('id', logId)
  return { error }
}

export async function deletePottyLog(logId: string) {
  const { error } = await supabase.from('potty_logs').delete().eq('id', logId)
  return { error }
}

export async function updateVetVisit(
  visitId: string,
  input: { visitDate: string; clinicName?: string; reason?: string; notes?: string }
) {
  const { error } = await supabase
    .from('vet_visits')
    .update({
      visit_date: input.visitDate,
      clinic_name: input.clinicName?.trim() || null,
      reason: input.reason?.trim() || null,
      notes: input.notes?.trim() || null
    })
    .eq('id', visitId)
  return { error }
}

export async function deleteVetVisit(visitId: string) {
  const { error } = await supabase.from('vet_visits').delete().eq('id', visitId)
  return { error }
}

export async function removeLastPottyLog(dogId: string, logType: PottyType) {
  const { data, error: fetchErr } = await supabase
    .from('potty_logs')
    .select('id')
    .eq('dog_id', dogId)
    .eq('log_type', logType)
    .gte('recorded_at', todayStartIso())
    .order('recorded_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (fetchErr) return { error: fetchErr }
  if (!data) return { error: new Error('今日尚無紀錄可減少') }

  const { error } = await supabase.from('potty_logs').delete().eq('id', data.id)
  return { error }
}

export async function fetchVetVisits(dogId: string) {
  return await supabase
    .from('vet_visits')
    .select('*')
    .eq('dog_id', dogId)
    .order('visit_date', { ascending: false })
}

export async function addVetVisit(input: {
  dogId: string
  visitDate: string
  clinicName?: string
  reason?: string
  notes?: string
}) {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { error: new Error('請先登入') }

  const { error } = await supabase.from('vet_visits').insert({
    dog_id: input.dogId,
    user_id: userId,
    visit_date: input.visitDate,
    clinic_name: input.clinicName?.trim() || null,
    reason: input.reason?.trim() || null,
    notes: input.notes?.trim() || null
  })
  return { error }
}

export async function fetchHealthSchedules(dogId: string) {
  return await supabase
    .from('health_schedules')
    .select('*')
    .eq('dog_id', dogId)
    .order('schedule_type')
}

export async function upsertHealthSchedule(input: {
  dogId: string
  scheduleType: HealthScheduleType
  lastDate?: string | null
  nextDueDate?: string | null
  notes?: string | null
}) {
  const { error } = await supabase.from('health_schedules').upsert(
    {
      dog_id: input.dogId,
      schedule_type: input.scheduleType,
      last_date: input.lastDate || null,
      next_due_date: input.nextDueDate || null,
      notes: input.notes?.trim() || null,
      updated_at: new Date().toISOString()
    },
    { onConflict: 'dog_id,schedule_type' }
  )
  return { error }
}

/**
 * 資料庫的 date 欄位是 'YYYY-MM-DD'。new Date('YYYY-MM-DD') 會被當成 UTC 午夜，
 * 在 UTC 負時區會變成前一天，所以純日期一律用本地時間建立。
 */
export function parseLocalDate(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return new Date(value)
}

/** 本地日期的 'YYYY-MM-DD'（不要用 toISOString，那是 UTC 日期） */
export function toLocalDateString(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function formatDate(iso: string | null) {
  if (!iso) return '—'
  return parseLocalDate(iso).toLocaleDateString('zh-TW')
}

export function daysUntil(iso: string | null) {
  if (!iso) return null
  const due = parseLocalDate(iso)
  const now = new Date()
  due.setHours(0, 0, 0, 0)
  now.setHours(0, 0, 0, 0)
  // 用 round：遇到日光節約時間切換，一天不一定剛好 24 小時
  return Math.round((due.getTime() - now.getTime()) / 86400000)
}

export function dueLabel(days: number | null) {
  if (days === null) return '尚未設定'
  if (days < 0) return `已逾期 ${Math.abs(days)} 天`
  if (days === 0) return '今天到期'
  if (days <= 7) return `${days} 天後到期`
  return `${days} 天後`
}

export type { PottyLog, VetVisit, HealthSchedule }
