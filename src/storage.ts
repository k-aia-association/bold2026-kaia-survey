import type { VersionId } from './questions'

const KEY_DONE = 'bold2026-kaia-survey:done'
const KEY_CID = 'bold2026-kaia-survey:cid'

export type DoneRecord = { no: number; submittedAt: string; version: VersionId }

function uuid(): string {
  const c = globalThis.crypto
  if (typeof c?.randomUUID === 'function') return c.randomUUID()
  const b = new Uint8Array(16)
  c.getRandomValues(b)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function getClientId(): string {
  try {
    let id = localStorage.getItem(KEY_CID)
    if (!id) {
      id = uuid()
      localStorage.setItem(KEY_CID, id)
    }
    return id
  } catch {
    return uuid()
  }
}

export function loadDone(): DoneRecord | null {
  try {
    const raw = localStorage.getItem(KEY_DONE)
    if (!raw) return null
    const d = JSON.parse(raw)
    if (typeof d?.no === 'number' && typeof d?.submittedAt === 'string') return d
  } catch {
    /* 저장소를 못 쓰면 완료 기록 없음으로 본다 */
  }
  return null
}

export function saveDone(d: DoneRecord) {
  try {
    localStorage.setItem(KEY_DONE, JSON.stringify(d))
  } catch {
    /* 사생활 보호 모드 등: 화면 표시는 그대로 */
  }
}
