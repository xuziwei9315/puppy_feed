import type { Dog, MemberRole } from '../types/database'

export type DogWithRole = Dog & { member_role: MemberRole }

const PRIMARY_DOG_KEY = 'doggo_primary_dog'

export function pickPrimaryDogId(dogs: DogWithRole[]): string | null {
  if (dogs.length === 0) return null
  const saved = localStorage.getItem(PRIMARY_DOG_KEY)
  if (saved && dogs.some((d) => d.id === saved)) return saved
  const owned = dogs.find((d) => d.member_role === 'owner')
  return owned?.id ?? dogs[0].id
}

export function setPrimaryDogId(dogId: string) {
  localStorage.setItem(PRIMARY_DOG_KEY, dogId)
}

export function primaryDogLabel(dogs: DogWithRole[], activeId: string | null) {
  const dog = dogs.find((d) => d.id === activeId)
  if (!dog) return ''
  return dog.member_role === 'owner' ? `${dog.name}（我的狗狗）` : `${dog.name}（共同扶養）`
}
