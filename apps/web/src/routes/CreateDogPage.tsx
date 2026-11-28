import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { useToast } from '../components/ToastProvider'
import { createDog } from '../lib/dogs'
import { setPrimaryDogId } from '../lib/primaryDog'
import { markOnboarding } from '../lib/onboarding'
import type { DogGender } from '../types/database'

export default function CreateDogPage() {
  const nav = useNavigate()
  const { showToast } = useToast()
  const [createName, setCreateName] = useState('')
  const [createGender, setCreateGender] = useState<DogGender>('unknown')
  const [createBirthDate, setCreateBirthDate] = useState('')
  const [busy, setBusy] = useState(false)

  async function onCreateDog() {
    if (!createName.trim()) return
    setBusy(true)
    const { data, error } = await createDog({
      name: createName,
      gender: createGender,
      birth_date: createBirthDate || undefined
    })
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    if (data?.id) setPrimaryDogId(data.id)
    markOnboarding('createdDog')
    showToast(`已建立 ${data?.name}！`)
    nav('/')
  }

  return (
    <AppShell>
      <div className="card">
        <div className="section-header">
          <h1 className="title">新增狗狗</h1>
          <Link to="/more" className="link-btn">返回</Link>
        </div>
        <div style={{ height: 10 }} />
        <input className="input" value={createName} onChange={(e) => setCreateName(e.target.value)} placeholder="狗狗名字" />
        <div style={{ height: 8 }} />
        <select className="input" value={createGender} onChange={(e) => setCreateGender(e.target.value as DogGender)}>
          <option value="unknown">性別未知</option>
          <option value="male">男生</option>
          <option value="female">女生</option>
        </select>
        <div style={{ height: 8 }} />
        <input className="input" type="date" value={createBirthDate} onChange={(e) => setCreateBirthDate(e.target.value)} />
        <div style={{ height: 8 }} />
        <button className="btn" onClick={onCreateDog} disabled={!createName.trim() || busy}>
          建立並回首頁
        </button>
      </div>
    </AppShell>
  )
}
