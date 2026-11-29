import { useCallback, useEffect, useState } from 'react'
import AppShell from '../components/AppShell'
import { useConfirm } from '../components/ConfirmProvider'
import { useToast } from '../components/ToastProvider'
import DogSwitcher from '../components/DogSwitcher'
import { useFamilyDog } from '../lib/useFamilyDog'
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
  fetchHealthSchedules,
  fetchPottyHistory,
  fetchTodayPottyLogs,
  fetchVetVisits,
  formatDate,
  toLocalDateString,
  updatePottyLog,
  updateVetVisit,
  upsertHealthSchedule
} from '../lib/health'
import RecordRow, { RecordActions } from '../components/RecordRow'
import { fromDatetimeLocal, shortTime, toDatetimeLocal } from '../lib/datetime'
import { markOnboarding } from '../lib/onboarding'
import type { HealthSchedule, HealthScheduleType, PoopCondition, PottyLog, VetVisit } from '../types/database'

const SCHEDULE_TYPES: HealthScheduleType[] = ['combo_11', 'rabies', 'heartworm', 'flea']

export default function HealthPage() {
  const { showToast } = useToast()
  const confirm = useConfirm()
  const { dogs, dog, dogId: activeDogId, loaded, nameOf, switchDog } = useFamilyDog()
  const [poopCount, setPoopCount] = useState(0)
  const [peeCount, setPeeCount] = useState(0)
  const [pottyLogs, setPottyLogs] = useState<PottyLog[]>([])
  const [historyLogs, setHistoryLogs] = useState<PottyLog[]>([])
  const [showPoopPicker, setShowPoopPicker] = useState(false)
  const [editingPottyId, setEditingPottyId] = useState<string | null>(null)
  const [editPottyTime, setEditPottyTime] = useState('')
  const [editPottyCond, setEditPottyCond] = useState<PoopCondition | null>(null)
  const [editingVetId, setEditingVetId] = useState<string | null>(null)
  const [visits, setVisits] = useState<VetVisit[]>([])
  const [schedules, setSchedules] = useState<HealthSchedule[]>([])
  const [busy, setBusy] = useState(false)

  const [showVetForm, setShowVetForm] = useState(false)
  const [visitDate, setVisitDate] = useState('')
  const [clinicName, setClinicName] = useState('')
  const [reason, setReason] = useState('')
  const [visitNotes, setVisitNotes] = useState('')

  const [editingSchedule, setEditingSchedule] = useState<HealthScheduleType | null>(null)
  const [showAllHistory, setShowAllHistory] = useState(false)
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
    // 今天的紀錄已依時間新到舊排序，-1 就是刪掉最新那筆
    const last = pottyLogs.find((l) => l.log_type === type)
    if (!last) {
      showToast('今天還沒有紀錄可以減少')
      return
    }
    const label = type === 'poop' ? '便便' : '尿尿'
    const ok = await confirm({
      title: `${label} -1？`,
      message: `會刪掉今天 ${shortTime(last.recorded_at)} 由${nameOf(last.user_id)}記的那筆${label}紀錄。`,
      confirmLabel: '刪除',
      danger: true
    })
    if (!ok) return
    setBusy(true)
    const { error } = await deletePottyLog(last.id)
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

  function openNewVet() {
    const opening = !showVetForm
    setShowVetForm(opening)
    setEditingVetId(null)
    setVisitDate(opening ? toLocalDateString(new Date()) : '')
    setClinicName('')
    setReason('')
    setVisitNotes('')
  }

  function toggleEditVet(v: VetVisit) {
    if (editingVetId === v.id) {
      setEditingVetId(null)
      return
    }
    setShowVetForm(false)
    setEditingVetId(v.id)
    setVisitDate(v.visit_date)
    setClinicName(v.clinic_name ?? '')
    setReason(v.reason ?? '')
    setVisitNotes(v.notes ?? '')
  }

  async function onDeleteVet(id: string) {
    const ok = await confirm({
      title: '刪除這筆就醫紀錄？',
      message: '刪除後無法復原。',
      confirmLabel: '刪除',
      danger: true
    })
    if (!ok) return
    setBusy(true)
    const { error } = await deleteVetVisit(id)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      setEditingVetId(null)
      if (activeDogId) await loadHealth(activeDogId)
      showToast('已刪除')
    }
  }

  function toggleEditPotty(log: PottyLog) {
    if (editingPottyId === log.id) {
      setEditingPottyId(null)
      return
    }
    setEditingPottyId(log.id)
    setEditPottyTime(toDatetimeLocal(log.recorded_at))
    setEditPottyCond(log.poop_condition)
  }

  async function onSavePotty(log: PottyLog) {
    const iso = fromDatetimeLocal(editPottyTime)
    if (!iso) {
      showToast('請填寫時間')
      return
    }
    setBusy(true)
    const { error } = await updatePottyLog(log.id, {
      recordedAt: iso,
      poopCondition: log.log_type === 'poop' ? editPottyCond ?? 'normal' : undefined
    })
    setBusy(false)
    if (error) showToast(error.message)
    else {
      setEditingPottyId(null)
      if (activeDogId) await loadPotty(activeDogId)
      showToast('已更新')
    }
  }

  async function onDeletePotty(id: string) {
    const ok = await confirm({
      title: '刪除這筆排泄紀錄？',
      message: '刪除後無法復原。',
      confirmLabel: '刪除',
      danger: true
    })
    if (!ok) return
    setBusy(true)
    const { error } = await deletePottyLog(id)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      setEditingPottyId(null)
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
    <AppShell>
      {/* 只有一隻狗時不需要頁首卡片；沒有狗或舊帳號有多隻狗時才顯示 */}
      {loaded && (!dog || dogs.length > 1) ? (
        <div className="card">
          <h1 className="title title-with-icon"><span className="title-icon">🩺</span>健康</h1>
          {dog ? (
            <DogSwitcher dogs={dogs} dogId={activeDogId} onChange={switchDog} />
          ) : (
            <div className="muted" style={{ marginTop: 8 }}>
              請先到「更多」建立狗狗，或用邀請碼加入家人的狗狗
            </div>
          )}
        </div>
      ) : null}

      {activeDogId ? (
        <div className="card accented accent-health">
          <h2 className="title title-with-icon"><span className="title-icon">💩</span>今日排泄紀錄</h2>
          <div className="potty-grid">
            <div className="potty-card potty-poop">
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

            <div className="potty-card potty-pee">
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
            <h2 className="title title-with-icon"><span className="title-icon">🏥</span>就醫紀錄</h2>
            <button className="btn secondary btn-sm" onClick={openNewVet}>
              {showVetForm ? '取消' : '新增'}
            </button>
          </div>

          {showVetForm ? (
            <div className="rec-editor vet-new">
              <label>
                日期
                <input className="input" type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
              </label>
              <label>
                診所
                <input className="input" value={clinicName} onChange={(e) => setClinicName(e.target.value)} placeholder="例如：安心動物醫院" />
              </label>
              <label>
                原因
                <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="例如：年度健檢" />
              </label>
              <label>
                備註
                <input className="input" value={visitNotes} onChange={(e) => setVisitNotes(e.target.value)} placeholder="選填" />
              </label>
              <RecordActions busy={busy} onSave={onSaveVet} saveLabel="新增" />
            </div>
          ) : null}

          <div className="rec-list">
            {visits.length === 0 ? <div className="rec-empty">尚無就醫紀錄</div> : null}
            {visits.map((v) => (
              <RecordRow
                key={v.id}
                lead={formatDate(v.visit_date).slice(5)}
                title={`${v.clinic_name || '診所未填'}${v.reason ? ` ・ ${v.reason}` : ''}`}
                sub={`${v.visit_date.slice(0, 4) !== String(new Date().getFullYear()) ? `${v.visit_date.slice(0, 4)} 年 ・ ` : ''}${nameOf(v.user_id)}${v.notes ? ` ・ ${v.notes}` : ''}`}
                open={editingVetId === v.id}
                onToggle={() => toggleEditVet(v)}
              >
                <label>
                  日期
                  <input className="input" type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
                </label>
                <label>
                  診所
                  <input className="input" value={clinicName} onChange={(e) => setClinicName(e.target.value)} />
                </label>
                <label>
                  原因
                  <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
                </label>
                <label>
                  備註
                  <input className="input" value={visitNotes} onChange={(e) => setVisitNotes(e.target.value)} />
                </label>
                <RecordActions busy={busy} onSave={onSaveVet} onDelete={() => onDeleteVet(v.id)} />
              </RecordRow>
            ))}
          </div>
        </div>
      ) : null}

      {activeDogId && historyLogs.length > 0 ? (
        <div className="card">
          <h2 className="title title-with-icon"><span className="title-icon">📋</span>排泄歷史</h2>
          <div className="rec-list">
            {(showAllHistory ? historyLogs : historyLogs.slice(0, 5)).map((log) => (
              <RecordRow
                key={log.id}
                lead={<span className="rec-emoji">{log.log_type === 'poop' ? '💩' : '💧'}</span>}
                title={`${log.log_type === 'poop' ? '便便' : '尿尿'}${log.poop_condition ? ` ・ ${POOP_CONDITION_LABELS[log.poop_condition]}` : ''}`}
                sub={`${new Date(log.recorded_at).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })} ${shortTime(log.recorded_at)} ・ ${nameOf(log.user_id)}`}
                open={editingPottyId === log.id}
                onToggle={() => toggleEditPotty(log)}
              >
                {log.log_type === 'poop' ? (
                  <label>
                    狀況
                    <span className="rec-chips">
                      {POOP_CONDITIONS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={`rec-chip${(editPottyCond ?? 'normal') === c ? ' on' : ''}`}
                          onClick={() => setEditPottyCond(c)}
                        >
                          {POOP_CONDITION_LABELS[c]}
                        </button>
                      ))}
                    </span>
                  </label>
                ) : null}
                <label>
                  時間
                  <input className="input" type="datetime-local" value={editPottyTime} onChange={(e) => setEditPottyTime(e.target.value)} />
                </label>
                <RecordActions busy={busy} onSave={() => onSavePotty(log)} onDelete={() => onDeletePotty(log.id)} />
              </RecordRow>
            ))}
            {historyLogs.length > 5 ? (
              <button className="rec-more" onClick={() => setShowAllHistory(!showAllHistory)}>
                {showAllHistory ? '收起' : `看全部（${historyLogs.length} 筆）`}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {activeDogId ? (
        <div className="card accented accent-health">
          <h2 className="title title-with-icon"><span className="title-icon">💉</span>疫苗與用藥提醒</h2>
          <p className="muted" style={{ margin: '0 0 4px' }}>到期前 7 天會在首頁提醒。</p>
          {SCHEDULE_TYPES.map((type) => {
            const meta = SCHEDULE_HINTS[type]
            const item = scheduleMap.get(type)
            const days = daysUntil(item?.next_due_date ?? null)
            const urgent = days !== null && days <= 7
            const editing = editingSchedule === type
            return (
              <div key={type}>
                <div className="schedule-row">
                  <span aria-hidden>{meta.icon}</span>
                  <div className="schedule-row-main">
                    <div className="schedule-name">{SCHEDULE_LABELS[type]}</div>
                    <div className="muted">
                      {item?.next_due_date ? `下次 ${formatDate(item.next_due_date)}` : '尚未填寫'}
                    </div>
                  </div>
                  {item?.next_due_date && days !== null ? (
                    <span className={`pill${urgent ? ' urgent' : ''}`}>
                      {days < 0 ? `逾期 ${-days} 天` : days === 0 ? '今天' : `${days} 天後`}
                    </span>
                  ) : null}
                  {!editing ? (
                    <button className="btn secondary btn-sm" onClick={() => openScheduleEdit(type)}>
                      {item ? '更新' : '填寫'}
                    </button>
                  ) : null}
                </div>

                {editing ? (
                  <div className="schedule-form rec-editor">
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
                ) : null}
              </div>
            )
          })}
        </div>
      ) : null}
    </AppShell>
  )
}
