import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { useToast } from '../components/ToastProvider'
import { createDog, fetchMyDogs } from '../lib/dogs'
import { setPrimaryDogId } from '../lib/primaryDog'
import { markOnboarding } from '../lib/onboarding'
import type { DogGender } from '../types/database'

export default function CreateDogPage() {
  const nav = useNavigate()
  const { showToast } = useToast()
  const [createName, setCreateName] = useState('')
  const [createGender, setCreateGender] = useState<DogGender>('unknown')
  const [createBreed, setCreateBreed] = useState('')
  const [createBirthDate, setCreateBirthDate] = useState('')
  const [hasDog, setHasDog] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchMyDogs().then(({ data }) => setHasDog(data.length > 0))
  }, [])

  async function onCreateDog() {
    if (!createName.trim()) return
    setBusy(true)
    const { data, error } = await createDog({
      name: createName,
      gender: createGender,
      breed: createBreed,
      birth_date: createBirthDate || undefined
    })
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    if (data?.id) setPrimaryDogId(data.id)
    markOnboarding('createdDog')
    showToast(`已建立 ${data?.name}！到「更多 → 家人」邀請家人一起記錄吧`)
    nav('/')
  }

  return (
    <AppShell>
      <div className="card accented accent-feed">
        <div className="section-header">
          <h1 className="title title-with-icon"><span className="title-icon">🐶</span>建立我家狗狗</h1>
          <Link to="/more" className="link-btn">返回</Link>
        </div>
        {hasDog ? (
          <p className="muted">你已經有狗狗了。一個帳號只能有一隻狗狗，可以到「更多 → 家人」邀請家人加入。</p>
        ) : (
          <>
            <p className="muted">建立後你就是主人，可以用邀請碼邀請家人。家人已經建立過的話，請改用邀請碼加入。</p>
            <div style={{ height: 10 }} />
            <input className="input" value={createName} onChange={(e) => setCreateName(e.target.value)} placeholder="狗狗名字" maxLength={40} />
            <div style={{ height: 8 }} />
            <input className="input" value={createBreed} onChange={(e) => setCreateBreed(e.target.value)} placeholder="品種（選填，預設柴犬）" />
            <div style={{ height: 8 }} />
            <select className="input" value={createGender} onChange={(e) => setCreateGender(e.target.value as DogGender)}>
              <option value="unknown">性別未知</option>
              <option value="male">男生</option>
              <option value="female">女生</option>
            </select>
            <div style={{ height: 8 }} />
            <label className="muted">生日（選填）</label>
            <input className="input" type="date" value={createBirthDate} onChange={(e) => setCreateBirthDate(e.target.value)} />
            <div style={{ height: 8 }} />
            <button className="btn" onClick={onCreateDog} disabled={!createName.trim() || busy}>
              建立並回首頁
            </button>
          </>
        )}
      </div>
    </AppShell>
  )
}
