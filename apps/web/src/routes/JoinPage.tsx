import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import AppShell from '../components/AppShell'
import { useToast } from '../components/ToastProvider'
import { calcAge, fetchAllDogs, fetchMyDogs, genderLabel } from '../lib/dogs'
import { fetchMyRequests, requestErrorMessage, submitCaretakerRequest } from '../lib/requests'
import type { Dog } from '../types/database'

export default function JoinPage() {
  const { showToast } = useToast()
  const [allDogs, setAllDogs] = useState<Dog[]>([])
  const [myDogIds, setMyDogIds] = useState<Set<string>>(new Set())
  const [myRequestDogIds, setMyRequestDogIds] = useState<Set<string>>(new Set())
  const [requestMessage, setRequestMessage] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      const [{ data: all }, { data: mine }, { data: reqs }] = await Promise.all([
        fetchAllDogs(),
        fetchMyDogs(),
        fetchMyRequests()
      ])
      setAllDogs(all ?? [])
      setMyDogIds(new Set(mine.map((d) => d.id)))
      setMyRequestDogIds(new Set((reqs ?? []).filter((r) => r.status === 'pending').map((r) => r.dog_id)))
    }
    load()
  }, [])

  async function onRequest(dog: Dog) {
    setBusyId(dog.id)
    const { error } = await submitCaretakerRequest(dog.id, requestMessage)
    setBusyId(null)
    if (error) {
      showToast(requestErrorMessage(error.message))
      return
    }
    setMyRequestDogIds((prev) => new Set([...prev, dog.id]))
    showToast(`已向 ${dog.name} 的主人送出申請`)
  }

  const available = allDogs.filter((d) => !myDogIds.has(d.id))

  return (
    <AppShell>
      <div className="card">
        <div className="section-header">
          <h1 className="title">加入現有狗狗</h1>
          <Link to="/more" className="link-btn">返回</Link>
        </div>
        <p className="muted">選擇系統中的狗狗，向主人申請共同扶養。</p>
        <div style={{ height: 10 }} />
        <input
          className="input"
          value={requestMessage}
          onChange={(e) => setRequestMessage(e.target.value)}
          placeholder="申請留言（選填，例如：我是狗狗阿姨）"
        />
      </div>

      {available.length === 0 ? (
        <div className="card">
          <div className="muted">目前沒有可申請的狗狗，或你已是所有狗狗的成員。</div>
        </div>
      ) : (
        available.map((dog) => {
          const pending = myRequestDogIds.has(dog.id)
          const age = calcAge(dog.birth_date)
          return (
            <div key={dog.id} className="card">
              <div className="dog-profile">
                <div className="dog-avatar">
                  {dog.avatar_url ? <img src={dog.avatar_url} alt={dog.name} /> : '🐶'}
                </div>
                <div style={{ flex: 1 }}>
                  <div className="dog-name">{dog.name}</div>
                  <div className="muted">
                    {dog.breed} ・ {age !== null ? `${age} 歲` : '年齡未知'} ・ {genderLabel(dog.gender)}
                  </div>
                </div>
              </div>
              <div style={{ height: 10 }} />
              {pending ? (
                <span className="pill">已送出申請，等待主人審核</span>
              ) : (
                <button className="btn" onClick={() => onRequest(dog)} disabled={busyId === dog.id}>
                  {busyId === dog.id ? '送出中…' : '申請共同扶養'}
                </button>
              )}
            </div>
          )
        })
      )}
    </AppShell>
  )
}
