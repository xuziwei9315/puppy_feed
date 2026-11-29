import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { fetchMyDogs } from './dogs'
import { fetchDogMembers, type DogMemberRow } from './members'
import { pickPrimaryDogId, setPrimaryDogId, type DogWithRole } from './primaryDog'
import type { Dog } from '../types/database'

/**
 * 這個 App 是「一個家庭共養一隻狗」：每個帳號只會有一隻狗。
 * 各頁面用這個 hook 取得狗狗、家人名單，以及「這筆紀錄是誰記的」。
 * （早期版本允許多隻狗，舊帳號若有多隻，仍可用 DogSwitcher 切換）
 */
export function useFamilyDog() {
  const [dogs, setDogs] = useState<DogWithRole[]>([])
  const [dogId, setDogId] = useState<string | null>(null)
  const [members, setMembers] = useState<DogMemberRow[]>([])
  const [myUserId, setMyUserId] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)

  const reload = useCallback(async () => {
    const [{ data: myDogs }, { data: userData }] = await Promise.all([fetchMyDogs(), supabase.auth.getUser()])
    setMyUserId(userData.user?.id ?? null)
    setDogs(myDogs)
    setDogId((prev) => (prev && myDogs.some((d) => d.id === prev) ? prev : pickPrimaryDogId(myDogs)))
    setLoaded(true)
    return myDogs
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  useEffect(() => {
    if (!dogId) {
      setMembers([])
      return
    }
    fetchDogMembers(dogId).then(({ data }) => setMembers(data))
  }, [dogId])

  const dog = useMemo(() => dogs.find((d) => d.id === dogId) ?? null, [dogs, dogId])
  const isOwner = dog?.member_role === 'owner'

  const nameMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const m of members) {
      map.set(m.user_id, m.display_name?.trim() || `家人 ${m.user_id.slice(0, 4)}`)
    }
    return map
  }, [members])

  /** 紀錄是誰記的：自己顯示「我」，已離開的家人顯示「前家人」 */
  const nameOf = useCallback(
    (userId: string | null | undefined) => {
      if (!userId) return ''
      if (userId === myUserId) return '我'
      return nameMap.get(userId) ?? '前家人'
    },
    [nameMap, myUserId]
  )

  const switchDog = useCallback((id: string) => {
    setPrimaryDogId(id)
    setDogId(id)
  }, [])

  /** 本地更新狗狗資料（編輯、改狀態後） */
  const replaceDog = useCallback((next: Dog) => {
    setDogs((prev) => prev.map((d) => (d.id === next.id ? { ...next, member_role: d.member_role } : d)))
  }, [])

  const reloadMembers = useCallback(async () => {
    if (!dogId) return
    const { data } = await fetchDogMembers(dogId)
    setMembers(data)
  }, [dogId])

  return {
    dogs,
    dog,
    dogId,
    isOwner,
    members,
    myUserId,
    loaded,
    nameOf,
    reload,
    reloadMembers,
    switchDog,
    replaceDog
  }
}
