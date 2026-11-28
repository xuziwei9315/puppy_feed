import { primaryDogLabel, type DogWithRole } from '../lib/primaryDog'

type Props = {
  dogs: DogWithRole[]
  dogId: string | null
  onChange: (id: string) => void
}

/** 只有舊帳號同時屬於多隻狗時才會出現 */
export default function DogSwitcher({ dogs, dogId, onChange }: Props) {
  if (dogs.length < 2) return null
  return (
    <select
      className="input"
      style={{ marginTop: 10 }}
      value={dogId ?? ''}
      onChange={(e) => e.target.value && onChange(e.target.value)}
      aria-label="切換狗狗"
    >
      {dogs.map((d) => (
        <option key={d.id} value={d.id}>
          {primaryDogLabel(dogs, d.id)}
        </option>
      ))}
    </select>
  )
}
