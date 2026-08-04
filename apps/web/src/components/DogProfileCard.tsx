import { useEffect, useRef, useState } from 'react'

import { calcAge, genderLabel, statusEmoji, statusLabel, updateDog, uploadDogAvatar } from '../lib/dogs'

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

    const { data, error } = await uploadDogAvatar(dog.id, file)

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

    <div className="card">

      <div className="section-header">

        <h2 className="title">狗狗資訊</h2>

        <button className="btn secondary btn-sm" onClick={() => setEditing(!editing)} disabled={busy}>

          {editing ? '取消' : '編輯'}

        </button>

      </div>



      <div className="dog-profile">

        <button className="dog-avatar dog-avatar-btn" onClick={() => avatarInputRef.current?.click()} disabled={busy}>

          {dog.avatar_url ? <img src={dog.avatar_url} alt={dog.name} /> : '🐶'}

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

        <div style={{ flex: 1 }}>

          {editing ? (

            <>

              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="名字" />

              <div style={{ height: 8 }} />

              <input className="input" value={breed} onChange={(e) => setBreed(e.target.value)} placeholder="品種" />

              <div style={{ height: 8 }} />

              <select className="input" value={gender} onChange={(e) => setGender(e.target.value as DogGender)}>

                <option value="unknown">性別未知</option>

                <option value="male">男生</option>

                <option value="female">女生</option>

              </select>

              <div style={{ height: 8 }} />

              <input className="input" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />

              <div style={{ height: 8 }} />

              <button className="btn" onClick={onSave} disabled={busy}>

                儲存資訊

              </button>

            </>

          ) : (

            <>

              <div className="dog-name">{dog.name}</div>

              <div className="muted">

                {dog.breed} ・ {age !== null ? `${age} 歲` : '年齡未知'} ・ {genderLabel(dog.gender)}

              </div>

              <div className="muted" style={{ marginTop: 4 }}>

                點頭貼可更換照片

              </div>

            </>

          )}

        </div>

      </div>



      {onStatusChange ? (

        <div className="dog-status-section">

          <div className="section-header">

            <h3 className="subtitle">目前狀態</h3>

            <span className="pill">

              {statusEmoji(currentStatus)} {statusLabel(currentStatus)}

            </span>

          </div>

          <div className="status-grid">

            {STATUS_OPTIONS.map((opt) => (

              <button

                key={opt.value}

                className={`status-btn${currentStatus === opt.value ? ' active' : ''}`}

                onClick={() => onStatusChange(opt.value)}

                disabled={statusBusy || busy}

              >

                {statusEmoji(opt.value)} {opt.label}

              </button>

            ))}

          </div>

        </div>

      ) : null}

    </div>

  )

}

