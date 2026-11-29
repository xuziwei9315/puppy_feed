import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { useConfirm } from '../components/ConfirmProvider'
import DogSwitcher from '../components/DogSwitcher'
import PhotoModal from '../components/PhotoModal'
import RecordRow, { RecordActions } from '../components/RecordRow'
import { useToast } from '../components/ToastProvider'
import { fromDatetimeLocal, groupByDay, shortTime, toDatetimeLocal } from '../lib/datetime'
import { deleteFoodRecord, feedingTitle, fetchFoodRecords, updateFoodRecord } from '../lib/foods'
import { useFamilyDog } from '../lib/useFamilyDog'
import type { FoodRecord } from '../types/database'

export default function FoodHistoryPage() {
  const { showToast } = useToast()
  const confirm = useConfirm()
  const { dogs, dog, dogId, loaded, isOwner, myUserId, nameOf, switchDog } = useFamilyDog()
  const [records, setRecords] = useState<FoodRecord[]>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [editTime, setEditTime] = useState('')
  const [editNote, setEditNote] = useState('')
  const [preview, setPreview] = useState<FoodRecord | null>(null)
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async (id: string) => {
    const { data } = await fetchFoodRecords(id, 100)
    setRecords((data as FoodRecord[]) ?? [])
  }, [])

  useEffect(() => {
    if (dogId) reload(dogId)
  }, [dogId, reload])

  function toggle(r: FoodRecord) {
    if (openId === r.id) {
      setOpenId(null)
      return
    }
    setOpenId(r.id)
    setEditTime(toDatetimeLocal(r.recorded_at))
    setEditNote(r.note ?? r.recognition_label ?? '')
  }

  async function onSave(r: FoodRecord) {
    const iso = fromDatetimeLocal(editTime)
    if (!iso) {
      showToast('請填寫時間')
      return
    }
    setBusy(true)
    const { error } = await updateFoodRecord(r.id, { note: editNote, recordedAt: iso })
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    setOpenId(null)
    if (dogId) await reload(dogId)
    showToast('已更新')
  }

  async function onDelete(r: FoodRecord) {
    const ok = await confirm({
      title: '刪除這筆餵食紀錄？',
      message: `${shortTime(r.recorded_at)} ${feedingTitle(r)}，刪除後無法復原。`,
      confirmLabel: '刪除',
      danger: true
    })
    if (!ok) return
    setBusy(true)
    const { error } = await deleteFoodRecord(r)
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    setOpenId(null)
    setRecords((prev) => prev.filter((x) => x.id !== r.id))
    showToast('已刪除')
  }

  const groups = groupByDay(records, (r) => r.recorded_at)

  return (
    <AppShell>
      <div className="card">
        <div className="section-header">
          <h1 className="title title-with-icon">
            <span className="title-icon">🍽️</span>餵食紀錄
          </h1>
          <Link to="/" className="link-btn">
            回首頁
          </Link>
        </div>
        {dog ? <DogSwitcher dogs={dogs} dogId={dogId} onChange={switchDog} /> : null}
      </div>

      {loaded && !dog ? <div className="rec-list rec-empty">還沒有狗狗</div> : null}
      {dog && records.length === 0 ? <div className="rec-list rec-empty">還沒有餵食紀錄，在首頁記一筆吧</div> : null}

      {groups.map((g) => (
        <div key={g.heading} className="rec-group">
          <div className="rec-day">
            <span>{g.heading}</span>
            <span>{g.items.length} 次</span>
          </div>
          <div className="rec-list">
            {g.items.map((r) => {
              const canEdit = isOwner || r.user_id === myUserId
              return (
                <RecordRow
                  key={r.id}
                  lead={shortTime(r.recorded_at)}
                  title={feedingTitle(r)}
                  sub={nameOf(r.user_id)}
                  trail={r.image_url ? <img src={r.image_url} alt="" /> : null}
                  open={openId === r.id}
                  editable={canEdit}
                  onToggle={() => toggle(r)}
                >
                  {r.image_url ? (
                    <button type="button" className="rec-photo" onClick={() => setPreview(r)}>
                      <img src={r.image_url} alt={feedingTitle(r)} />
                    </button>
                  ) : null}
                  <label>
                    吃了什麼
                    <input
                      className="input"
                      value={editNote}
                      maxLength={100}
                      onChange={(e) => setEditNote(e.target.value)}
                      placeholder="例如：乾糧一碗"
                    />
                  </label>
                  <label>
                    時間
                    <input className="input" type="datetime-local" value={editTime} onChange={(e) => setEditTime(e.target.value)} />
                  </label>
                  <RecordActions busy={busy} onSave={() => onSave(r)} onDelete={() => onDelete(r)} />
                </RecordRow>
              )
            })}
          </div>
        </div>
      ))}

      {preview?.image_url ? (
        <PhotoModal src={preview.image_url} alt={feedingTitle(preview)} onClose={() => setPreview(null)} />
      ) : null}
    </AppShell>
  )
}
