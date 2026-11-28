import { Link } from 'react-router-dom'
import { useCallback, useEffect, useState } from 'react'
import AppShell from '../components/AppShell'
import { useToast } from '../components/ToastProvider'
import {
  approveRequest,
  cancelRequest,
  fetchMyRequests,
  fetchPendingRequestsForOwner,
  rejectRequest
} from '../lib/requests'
import type { CaretakerRequest } from '../types/database'

export default function RequestsPage() {
  const { showToast } = useToast()
  const [pending, setPending] = useState<CaretakerRequest[]>([])
  const [mine, setMine] = useState<CaretakerRequest[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [{ data: p }, { data: m }] = await Promise.all([
      fetchPendingRequestsForOwner(),
      fetchMyRequests()
    ])
    setPending(p ?? [])
    setMine(m ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function onApprove(req: CaretakerRequest) {
    setBusyId(req.id)
    const { error } = await approveRequest(req)
    setBusyId(null)
    if (error) showToast(error.message)
    else {
      showToast('已批准共同扶養申請')
      await load()
    }
  }

  async function onReject(id: string) {
    setBusyId(id)
    const { error } = await rejectRequest(id)
    setBusyId(null)
    if (error) showToast(error.message)
    else {
      showToast('已拒絕申請')
      await load()
    }
  }

  async function onCancel(id: string) {
    if (!confirm('確定撤回這筆申請？')) return
    setBusyId(id)
    const { error } = await cancelRequest(id)
    setBusyId(null)
    if (error) showToast(error.message)
    else {
      showToast('已撤回申請')
      await load()
    }
  }

  const statusLabel = (s: string) => {
    if (s === 'approved') return '已批准'
    if (s === 'rejected') return '已拒絕'
    return '待審核'
  }

  return (
    <AppShell pendingCount={pending.length}>
      <div className="card">
        <div className="section-header">
          <h1 className="title">共同扶養申請</h1>
          <Link to="/more" className="link-btn">返回</Link>
        </div>
        <p className="muted">身為主人時，可在這裡批准或拒絕申請。</p>
      </div>

      <div className="card">
        <h2 className="title">待審核（{pending.length}）</h2>
        {pending.length === 0 ? (
          <div className="muted" style={{ marginTop: 8 }}>
            目前沒有待審核的申請
          </div>
        ) : (
          pending.map((req) => (
            <div key={req.id} className="request-item">
              <div className="request-applicant">
                <div className="walk-item-title">{req.requester_name ?? '未知帳號'}</div>
                <div className="request-meta">
                  {req.requester_primary_dog_name ? (
                    <span>
                      主要扶養：<strong>{req.requester_primary_dog_name}</strong>
                    </span>
                  ) : (
                    <span className="muted">尚未建立主要扶養狗狗</span>
                  )}
                  <span>
                    申請加入：<strong>{req.dogs?.name ?? '未知狗狗'}</strong>
                  </span>
                </div>
                {req.message ? <div className="request-message">留言：{req.message}</div> : null}
                <div className="muted">{new Date(req.created_at).toLocaleString('zh-TW')}</div>
              </div>
              <div className="row" style={{ marginTop: 8 }}>
                <button className="btn" onClick={() => onApprove(req)} disabled={busyId === req.id}>
                  批准
                </button>
                <button className="btn secondary" onClick={() => onReject(req.id)} disabled={busyId === req.id}>
                  拒絕
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="card">
        <h2 className="title">我的申請紀錄</h2>
        {mine.length === 0 ? (
          <div className="muted" style={{ marginTop: 8 }}>
            你還沒有送出任何申請
          </div>
        ) : (
          mine.map((req) => (
            <div key={req.id} className="walk-item">
              <div>
                <div className="walk-item-title">{req.dogs?.name ?? '未知狗狗'}</div>
                <div className="muted">{new Date(req.created_at).toLocaleString('zh-TW')}</div>
              </div>
              <div className="row-actions">
                <span className="pill">{statusLabel(req.status)}</span>
                {req.status === 'pending' ? (
                  <button
                    className="btn secondary btn-sm"
                    onClick={() => onCancel(req.id)}
                    disabled={busyId === req.id}
                  >
                    撤回
                  </button>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>
    </AppShell>
  )
}
