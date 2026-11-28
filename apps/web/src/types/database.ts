export type DogGender = 'male' | 'female' | 'unknown'
export type DogStatus = 'sleeping' | 'idle' | 'playing'
export type MemberRole = 'owner' | 'caretaker'
export type RequestStatus = 'pending' | 'approved' | 'rejected'

export type Dog = {
  id: string
  owner_id: string
  name: string
  avatar_url: string | null
  birth_date: string | null
  gender: DogGender
  breed: string
  current_status: DogStatus
  /** 家人加入用的邀請碼（只有家人看得到） */
  invite_code: string
  created_at: string
  updated_at: string
}

export type DogMember = {
  id: string
  dog_id: string
  user_id: string
  role: MemberRole
  created_at: string
}

export type RoutePoint = {
  lat: number
  lng: number
  recorded_at: string
  accuracy?: number
}

export type Walk = {
  id: string
  dog_id: string
  user_id: string
  started_at: string
  ended_at: string | null
  route_points: RoutePoint[]
  is_manual: boolean
  notes: string | null
  created_at: string
}

export type FoodRecord = {
  id: string
  dog_id: string
  user_id: string
  /** 快速記一筆（不拍照）時為 null */
  image_url: string | null
  note: string | null
  recognition_label: string | null
  recognition_detail: string | null
  recorded_at: string
  created_at: string
}

export type CaretakerRequest = {
  id: string
  dog_id: string
  requester_id: string
  status: RequestStatus
  message: string | null
  created_at: string
  resolved_at: string | null
  resolved_by: string | null
  dogs?: Pick<Dog, 'id' | 'name'>
  requester_name?: string
  requester_primary_dog_name?: string | null
}

export type PottyType = 'poop' | 'pee'
export type PoopCondition = 'diarrhea' | 'normal' | 'soft' | 'hard'

export type PottyLog = {
  id: string
  dog_id: string
  user_id: string
  log_type: PottyType
  poop_condition: PoopCondition | null
  recorded_at: string
  created_at: string
}

export type VetVisit = {
  id: string
  dog_id: string
  user_id: string
  visit_date: string
  clinic_name: string | null
  reason: string | null
  notes: string | null
  created_at: string
}

export type HealthScheduleType = 'combo_11' | 'rabies' | 'heartworm' | 'flea'

export type HealthSchedule = {
  id: string
  dog_id: string
  schedule_type: HealthScheduleType
  last_date: string | null
  next_due_date: string | null
  notes: string | null
  created_at: string
  updated_at: string
}
