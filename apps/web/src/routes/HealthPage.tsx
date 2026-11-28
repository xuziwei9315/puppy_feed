import { useCallback, useEffect, useState } from 'react'
import AppShell from '../components/AppShell'
import { useToast } from '../components/ToastProvider'
import { fetchMyDogs } from '../lib/dogs'
import {
  SCHEDULE_LABELS,
  SCHEDULE_HINTS,
  POOP_CONDITION_LABELS,
  POOP_CONDITIONS,
  addPottyLog,
  addVetVisit,
  daysUntil,
  deletePottyLog,
  deleteVetVisit,
  dueLabel,
  fetchHealthSchedules,
  fetchPottyHistory,
  fetchTodayPottyLogs,
  fetchVetVisits,
  formatDate,
  removeLastPottyLog,
  updatePottyLog,
  updateVetVisit,
  upsertHealthSchedule
} from '../lib/health'
import { pickPrimaryDogId, setPrimaryDogId, primaryDogLabel } from '../lib/primaryDog'
import { markOnboarding } from '../lib/onboarding'
import type { DogWithRole } from '../lib/dogs'
import { fetchPendingRequestsForOwner } from '../lib/requests'
import type { HealthSchedule, HealthScheduleType, PoopCondition, PottyLog, VetVisit } from '../types/database'

const SCHEDULE_TYPES: HealthScheduleType[] = ['combo_11', 'rabies', 'heartworm', 'flea']

export default function HealthPage() {
  const { showToast } = useToast()
  const [dogs, setDogs] = useState<DogWithRole[]>([])
  const [activeDogId, setActiveDogId] = useState<string | null>(null)
  const [poopCount, setPoopCount] = useState(0)
  const [peeCount, setPeeCount] = useState(0)
  const [pottyLogs, setPottyLogs] = useState<PottyLog[]>([])
  const [historyLogs, setHistoryLogs] = useState<PottyLog[]>([])
  const [showPoopPicker, setShowPoopPicker] = useState(false)
  const [editingPottyId, setEditingPottyId] = useState<string | null>(null)
  const [editingVetId, setEditingVetId] = useState<string | null>(null)
  const [visits, setVisits] = useState<VetVisit[]>([])
  const [schedules, setSchedules] = useState<HealthSchedule[]>([])
  const [pendingCount, setPendingCount] = useState(0)
  const [busy, setBusy] = useState(false)

  const [showVetForm, setShowVetForm] = useState(false)
  const [visitDate, setVisitDate] = useState('')
  const [clinicName, setClinicName] = useState('')
  const [reason, setReason] = useState('')
  const [visitNotes, setVisitNotes] = useState('')

  const [editingSchedule, setEditingSchedule] = useState<HealthScheduleType | null>(null)
  const [lastDate, setLastDate] = useState('')
  const [nextDueDate, setNextDueDate] = useState('')
  const [scheduleNotes, setScheduleNotes] = useState('')

  const loadPotty = useCallback(async (dogId: string) => {
    const [{ logs, poop, pee }, { data: history }] = await Promise.all([
      fetchTodayPottyLogs(dogId),
      fetchPottyHistory(dogId, 20)
    ])
    setPottyLogs(logs)
    setPoopCount(poop ?? 0)
    setPeeCount(pee ?? 0)
    setHistoryLogs((history as PottyLog[]) ?? [])
  }, [])

  const loadHealth = useCallback(async (dogId: string) => {
    const [{ data: v }, { data: s }] = await Promise.all([
      fetchVetVisits(dogId),
      fetchHealthSchedules(dogId)
    ])
    setVisits((v as VetVisit[]) ?? [])
    setSchedules((s as HealthSchedule[]) ?? [])
  }, [])

  useEffect(() => {
    Promise.all([fetchMyDogs(), fetchPendingRequestsForOwner()]).then(([{ data }, { data: pending }]) => {
      setDogs(data)
      setPendingCount(pending?.length ?? 0)
      if (data.length > 0) setActiveDogId(pickPrimaryDogId(data))
    })
  }, [])

  useEffect(() => {
    if (!activeDogId) return
    loadPotty(activeDogId)
    loadHealth(activeDogId)
  }, [activeDogId, loadPotty, loadHealth])

  async function onAddPotty(type: 'poop' | 'pee', poopCondition?: PoopCondition) {
    if (!activeDogId) return
    if (type === 'poop' && !poopCondition) {
      setShowPoopPicker(true)
      return
    }
    setBusy(true)
    const { error } = await addPottyLog(activeDogId, type, poopCondition)
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    setShowPoopPicker(false)
    markOnboarding('triedHealth')
    await loadPotty(activeDogId)
    if (type === 'poop' && poopCondition) {
      showToast(`便便 +1（${POOP_CONDITION_LABELS[poopCondition]}）`)
    } else {
      showToast('尿尿 +1')
    }
  }

  async function onRemovePotty(type: 'poop' | 'pee') {
    if (!activeDogId) return
    setBusy(true)
    const { error } = await removeLastPottyLog(activeDogId, type)
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    if (type === 'poop') setShowPoopPicker(false)
    await loadPotty(activeDogId)
    showToast(type === 'poop' ? '便便 -1' : '尿尿 -1')
  }

  const poopSummary = POOP_CONDITIONS.map((cond) => {
    const count = pottyLogs.filter((l) => l.log_type === 'poop' && l.poop_condition === cond).length
    return count > 0 ? `${POOP_CONDITION_LABELS[cond]}×${count}` : null
  }).filter(Boolean)

  async function onSaveVet() {
    if (!activeDogId || !visitDate) {
      showToast('請填寫就醫日期')
      return
    }
    setBusy(true)
    const { error } = editingVetId
      ? await updateVetVisit(editingVetId, { visitDate, clinicName, reason, notes: visitNotes })
      : await addVetVisit({ dogId: activeDogId, visitDate, clinicName, reason, notes: visitNotes })
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    const wasEdit = !!editingVetId
    markOnboarding('triedHealth')
    setShowVetForm(false)
    setEditingVetId(null)
    setVisitDate('')
    setClinicName('')
    setReason('')
    setVisitNotes('')
    await loadHealth(activeDogId)
    showToast(wasEdit ? '就醫紀錄已更新' : '就醫紀錄已新增')
  }

  function openEditVet(v: VetVisit) {
    setEditingVetId(v.id)
    setShowVetForm(true)
    setVisitDate(v.visit_date)
    setClinicName(v.clinic_name ?? '')
    setReason(v.reason ?? '')
    setVisitNotes(v.notes ?? '')
  }

  async function onDeleteVet(id: string) {
    if (!confirm('確定刪除此就醫紀錄？')) return
    setBusy(true)
    const { error } = await deleteVetVisit(id)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      if (activeDogId) await loadHealth(activeDogId)
      showToast('已刪除')
    }
  }

  async function onUpdatePottyCondition(logId: string, cond: PoopCondition) {
    setBusy(true)
    const { error } = await updatePottyLog(logId, cond)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      setEditingPottyId(null)
      if (activeDogId) await loadPotty(activeDogId)
      showToast('便便狀況已更新')
    }
  }

  async function onDeletePotty(id: string) {
    setBusy(true)
    const { error } = await deletePottyLog(id)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      if (activeDogId) await loadPotty(activeDogId)
      showToast('紀錄已刪除')
    }
  }

  function openScheduleEdit(type: HealthScheduleType) {
    const existing = schedules.find((s) => s.schedule_type === type)
    setEditingSchedule(type)
    setLastDate(existing?.last_date ?? '')
    setNextDueDate(existing?.next_due_date ?? '')
    setScheduleNotes(existing?.notes ?? '')
  }

  async function onSaveSchedule() {
    if (!activeDogId || !editingSchedule) return
    setBusy(true)
    const { error } = await upsertHealthSchedule({
      dogId: activeDogId,
      scheduleType: editingSchedule,
      lastDate: lastDate || null,
      nextDueDate: nextDueDate || null,
      notes: scheduleNotes
    })
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    setEditingSchedule(null)
    markOnboarding('triedHealth')
    await loadHealth(activeDogId)
    showToast('施打紀錄已更新')
  }

  const scheduleMap = new Map(schedules.map((s) => [s.schedule_type, s]))

  return (
    <AppShell pendingCount={pendingCount}>
      <div className="card">
        <h1 className="title">健康</h1>
        {dogs.length > 0 ? (
          <>
            <div style={{ height: 10 }} />
            <select
              className="input"
              value={activeDogId ?? ''}
              onChange={(e) => {
                const id = e.target.value || null
                setActiveDogId(id)
                if (id) setPrimaryDogId(id)
              }}
            >
              {dogs.map((d) => (
                <option key={d.id} value={d.id}>
                  {primaryDogLabel(dogs, d.id)}
                </option>
              ))}
            </select>
          </>
        ) : (
          <div className="muted" style={{ marginTop: 8 }}>
            請先到「更多」新增或加入狗狗
          </div>
        )}
      </div>

      {activeDogId ? (
        <div className="card">
          <h2 className="title">今日排泄紀錄</h2>
          <div className="potty-grid">
            <div className="potty-card">
              <div className="potty-card-head">
                <span className="potty-emoji">💩</span>
                <span className="potty-label">便便</span>
              </div>
              <div className="potty-counter">
                <button
                  className="potty-step-btn"
                  onClick={() => onRemovePotty('poop')}
                  disabled={busy || poopCount === 0}
                  aria-label="減少便便"
                >
                  −
                </button>
                <span className="potty-count">{poopCount}</span>
                <button
                  className="potty-step-btn"
                  onClick={() => onAddPotty('poop')}
                  disabled={busy}
                  aria-label="增加便便"
                >
                  +
                </button>
              </div>
              {showPoopPicker ? (
                <div className="poop-condition-picker">
                  <div className="muted" style={{ marginBottom: 6 }}>
                    選擇便便狀況
                  </div>
                  <div className="poop-condition-grid">
                    {POOP_CONDITIONS.map((cond) => (
                      <button
                        key={cond}
                        className="poop-condition-btn"
                        onClick={() => onAddPotty('poop', cond)}
                        disabled={busy}
                      >
                        {POOP_CONDITION_LABELS[cond]}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {poopSummary.length > 0 ? (
                <div className="potty-summary muted">今日：{poopSummary.join(' ・ ')}</div>
              ) : null}
            </div>

            <div className="potty-card">
              <div className="potty-card-head">
                <span className="potty-emoji">💧</span>
                <span className="potty-label">尿尿</span>
              </div>
              <div className="potty-counter">
                <button
                  className="potty-step-btn"
                  onClick={() => onRemovePotty('pee')}
                  disabled={busy || peeCount === 0}
                  aria-label="減少尿尿"
                >
                  −
                </button>
                <span className="potty-count">{peeCount}</span>
                <button
                  className="potty-step-btn"
                  onClick={() => onAddPotty('pee')}
                  disabled={busy}
                  aria-label="增加尿尿"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {activeDogId ? (
        <div className="card">
          <div className="section-header">
            <h2 className="title">就醫紀錄</h2>
            <button className="btn secondary btn-sm" onClick={() => setShowVetForm(!showVetForm)}>
              新增
            </button>
          </div>

          {showVetForm ? (
            <div style={{ marginTop: 10 }}>
              <input className="input" type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
              <div style={{ height: 8 }} />
              <input className="input" value={clinicName} onChange={(e) => setClinicName(e.target.value)} placeholder="診所名稱" />
              <div style={{ height: 8 }} />
              <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="原因" />
              <div style={{ height: 8 }} />
              <input className="input" value={visitNotes} onChange={(e) => setVisitNotes(e.target.value)} placeholder="備註" />
              <div style={{ height: 8 }} />
              <button className="btn" onClick={onSaveVet} disabled={busy}>
                儲存
              </button>
            </div>
          ) : null}

          {visits.length === 0 ? (
            <div className="muted" style={{ marginTop: 8 }}>
              尚無就醫紀錄
            </div>
          ) : (
            visits.map((v) => (
              <div key={v.id} className="health-row">
                <div style={{ flex: 1 }}>
                  <div className="walk-item-title">{formatDate(v.visit_date)}</div>
                  <div className="muted">
                    {v.clinic_name || '診所未填'}
                    {v.reason ? ` ・ ${v.reason}` : ''}
                  </div>
                  {v.notes ? <div className="muted" style={{ marginTop: 4 }}>備註：{v.notes}</div> : null}
                </div>
                <div className="row-actions">
                  <button className="btn secondary btn-sm" onClick={() => openEditVet(v)} disabled={busy}>編輯</button>
                  <button className="btn secondary btn-sm" onClick={() => onDeleteVet(v.id)} disabled={busy}>刪除</button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}

      {activeDogId && historyLogs.length > 0 ? (
        <div className="card">
          <h2 className="title">排泄歷史</h2>
          {historyLogs.map((log) => (
            <div key={log.id} className="health-row">
              <div style={{ flex: 1 }}>
                <div className="walk-item-title">
                  {log.log_type === 'poop' ? '💩 便便' : '💧 尿尿'}
                  {log.poop_condition ? ` ・ ${POOP_CONDITION_LABELS[log.poop_condition]}` : ''}
                </div>
                <div className="muted">
                  {new Date(log.recorded_at).toLocaleString('zh-TW')}
                </div>
              </div>
              {log.log_type === 'poop' ? (
                <div className="row-actions">
                  {editingPottyId === log.id ? (
                    <div className="poop-condition-grid compact">
                      {POOP_CONDITIONS.map((c) => (
                        <button key={c} className="poop-condition-btn" onClick={() => onUpdatePottyCondition(log.id, c)} disabled={busy}>
                          {POOP_CONDITION_LABELS[c]}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button className="btn secondary btn-sm" onClick={() => setEditingPottyId(log.id)} disabled={busy}>改狀況</button>
                  )}
                  <button className="btn secondary btn-sm" onClick={() => onDeletePotty(log.id)} disabled={busy}>刪除</button>
                </div>
              ) : (
                <button className="btn secondary btn-sm" onClick={() => onDeletePotty(log.id)} disabled={busy}>刪除</button>
              )}
            </div>
          ))}
        </div>
      ) : null}

      {activeDogId ? (
        <div className="card">
          <h2 className="title">疫苗與用藥提醒</h2>
          <p className="muted schedule-intro">
            記錄每項的施打或給藥日期，到期前會在首頁提醒你。
          </p>
          {SCHEDULE_TYPES.map((type) => {
            const meta = SCHEDULE_HINTS[type]
            const item = scheduleMap.get(type)
            const days = daysUntil(item?.next_due_date ?? null)
            const urgent = days !== null && days <= 7
            const editing = editingSchedule === type
            return (
              <div key={type} className="schedule-card">
                <div className="schedule-card-head">
                  <span className="schedule-icon" aria-hidden>
                    {meta.icon}
                  </span>
                  <div className="schedule-card-titles">
                    <div className="schedule-title">{SCHEDULE_LABELS[type]}</div>
                    <div className="schedule-summary">{meta.summary}</div>
                  </div>
                  <span className={`pill${urgent ? ' urgent' : ''}`}>{dueLabel(days)}</span>
                </div>

                {editing ? (
                  <div className="schedule-form">
                    <label className="form-field">
                      <span className="field-label">上次施打／給藥日期</span>
                      <span className="field-hint">{meta.lastHint}</span>
                      <input
                        className="input"
                        type="date"
                        value={lastDate}
                        onChange={(e) => setLastDate(e.target.value)}
                      />
                    </label>
                    <label className="form-field">
                      <span className="field-label">下次到期日期</span>
                      <span className="field-hint">{meta.nextHint}</span>
                      <input
                        className="input"
                        type="date"
                        value={nextDueDate}
                        onChange={(e) => setNextDueDate(e.target.value)}
                      />
                    </label>
                    <label className="form-field">
                      <span className="field-label">備註（選填）</span>
                      <span className="field-hint">{meta.notesHint}</span>
                      <input
                        className="input"
                        value={scheduleNotes}
                        onChange={(e) => setScheduleNotes(e.target.value)}
                        placeholder={meta.notesHint}
                      />
                    </label>
                    <div className="row" style={{ marginTop: 4 }}>
                      <button className="btn" onClick={onSaveSchedule} disabled={busy}>
                        儲存
                      </button>
                      <button
                        className="btn secondary"
                        onClick={() => setEditingSchedule(null)}
                        disabled={busy}
                      >
                        取消
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="schedule-status">
                      <div className="schedule-status-row">
                        <span className="schedule-status-label">上次</span>
                        <span>{item?.last_date ? formatDate(item.last_date) : '尚未填寫'}</span>
                      </div>
                      <div className="schedule-status-row">
                        <span className="schedule-status-label">下次</span>
                        <span>{item?.next_due_date ? formatDate(item.next_due_date) : '尚未填寫'}</span>
                      </div>
                      {item?.notes ? (
                        <div className="schedule-status-row">
                          <span className="schedule-status-label">備註</span>
                          <span>{item.notes}</span>
                        </div>
                      ) : null}
                    </div>
                    <button
                      className="btn secondary btn-sm schedule-edit-btn"
                      onClick={() => openScheduleEdit(type)}
                    >
                      {item ? '更新紀錄' : '填寫紀錄'}
                    </button>
                  </>
                )}
              </div>
            )
          })}
        </div>
      ) : null}
    </AppShell>
  )
}
