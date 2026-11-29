import { useEffect, useRef, useState } from 'react'
import { calcAge, genderLabel, statusEmoji, updateDog, uploadDogAvatar } from '../lib/dogs'
import { useToast } from './ToastProvider'
import type { Dog, DogGender, DogStatus } from '../types/database'

const STATUS_OPTIONS: { value: DogStatus; label: string }[] = [
  { value: 'sleeping', label: '睡覺' },
  { value: 'idle', label: '發呆' },
  { value: 'playing', label: '玩耍' }
]

type Props = {
  dog: Dog
  onUpdated: (dog: Dog) => void
  onStatusChange?: (status: DogStatus) => void
  statusBusy?: boolean
}

/** 首頁最上方的狗狗大卡片：頭貼、名字、基本資料、目前狀態 */
export default function DogProfileCard({ dog, onUpdated, onStatusChange, statusBusy = false }: Props) {
  const { showToast } = useToast()
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState(dog.name)
  const [breed, setBreed] = useState(dog.breed)
  const [gender, setGender] = useState<DogGender>(dog.gender)
  const [birthDate, setBirthDate] = useState(dog.birth_date ?? '')

  useEffect(() => {
    setName(dog.name)
    setBreed(dog.breed)
    setGender(dog.gender)
    setBirthDate(dog.birth_date ?? '')
  }, [dog])

  const age = calcAge(dog.birth_date)
  const currentStatus = dog.current_status ?? 'idle'

  async function onAvatarChange(file: File) {
    setBusy(true)
    const { data, error } = await uploadDogAvatar(dog.id, file, dog.avatar_url)
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    if (data) {
      onUpdated(data as Dog)
      showToast('頭貼已更新')
    }
  }

  async function onSave() {
    if (!name.trim()) {
      showToast('請輸入狗狗名字')
      return
    }
    setBusy(true)
    const { data, error } = await updateDog(dog.id, {
      name: name.trim(),
      breed: breed.trim() || '柴犬',
      gender,
      birth_date: birthDate || null
    })
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    if (data) {
      onUpdated(data as Dog)
      setEditing(false)
      showToast('狗狗資訊已儲存')
    }
  }

  return (
    <div className="card dog-hero">
      <div className="dog-hero-top">
        <button
          className="dog-hero-avatar"
          onClick={() => avatarInputRef.current?.click()}
          disabled={busy}
          aria-label="更換頭貼"
        >
          {dog.avatar_url ? <img src={dog.avatar_url} alt={dog.name} /> : '🐶'}
          <span className="avatar-camera" aria-hidden>
            📷
          </span>
        </button>
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onAvatarChange(file)
            e.target.value = ''
          }}
        />
        <div style={{ minWidth: 0 }}>
          <div className="dog-hero-name">{dog.name}</div>
          <div className="hero-chips">
            <span className="hero-chip">{dog.breed}</span>
            <span className="hero-chip">{age !== null ? `${age} 歲` : '年齡未知'}</span>
            <span className="hero-chip">{genderLabel(dog.gender)}</span>
          </div>
        </div>
        <button className="hero-edit" onClick={() => setEditing(!editing)} disabled={busy}>
          {editing ? '取消' : '編輯'}
        </button>
      </div>

      {editing ? (
        <div className="dog-hero-edit">
          <label className="muted">名字</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          <div style={{ height: 8 }} />
          <label className="muted">品種</label>
          <input className="input" value={breed} onChange={(e) => setBreed(e.target.value)} />
          <div style={{ height: 8 }} />
          <label className="muted">性別</label>
          <select className="input" value={gender} onChange={(e) => setGender(e.target.value as DogGender)}>
            <option value="unknown">性別未知</option>
            <option value="male">男生</option>
            <option value="female">女生</option>
          </select>
          <div style={{ height: 8 }} />
          <label className="muted">生日</label>
          <input className="input" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
          <div style={{ height: 10 }} />
          <button className="btn" onClick={onSave} disabled={busy}>
            儲存資訊
          </button>
        </div>
      ) : null}

      {onStatusChange ? (
        <>
          <div className="hero-status-label">{dog.name}現在在做什麼？</div>
          <div className="status-grid">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                className={`status-btn status-${opt.value}${currentStatus === opt.value ? ' active' : ''}`}
                onClick={() => onStatusChange(opt.value)}
                disabled={statusBusy || busy}
                aria-pressed={currentStatus === opt.value}
              >
                {statusEmoji(opt.value)} {opt.label}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}
