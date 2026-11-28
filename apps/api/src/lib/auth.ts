import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { getSupabaseAdmin } from './supabaseAdmin'

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization'
}

export function accountToEmail(account: string) {
  const trimmed = account.trim().toLowerCase()
  if (trimmed.includes('@')) return trimmed
  return `${trimmed}@doggo.local`
}

export function hasSupabaseAdmin() {
  return !!process.env.SUPABASE_URL?.trim() && !!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
}

/** 從 Authorization: Bearer <access token> 取得登入者 */
export async function getRequestUser(req: Request) {
  const auth = req.headers.get('authorization') ?? ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  if (!token) return null
  const { data, error } = await getSupabaseAdmin().auth.getUser(token)
  if (error || !data.user) return null
  return data.user
}

// 救援碼：16 碼、避開容易看錯的字元，約 80 bits，存 SHA-256 即可
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function generateRecoveryCode() {
  let raw = ''
  for (let i = 0; i < 16; i++) raw += ALPHABET[randomInt(ALPHABET.length)]
  return raw.match(/.{4}/g)!.join('-')
}

export function normalizeRecoveryCode(code: string) {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function hashRecoveryCode(code: string) {
  return createHash('sha256').update(`doggo-recovery:${normalizeRecoveryCode(code)}`).digest('hex')
}

export function sameHash(a: string, b: string) {
  const ba = Buffer.from(a, 'hex')
  const bb = Buffer.from(b, 'hex')
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}
