import { WEB_APP_URL } from './config'
import type { VersionId } from './questions'
import type { Newsletter } from './newsletter'

export type Answers = Record<string, string | string[]>

export type SubmitResult = { no: number; submittedAt: string; duplicate: boolean }

export type QuestionStat = { title: string; type: 'single' | 'multi'; n: number; counts: Record<string, number> }
export type Stats = {
  total: number
  updatedAt: string
  versions: Record<VersionId, { label: string; n: number; questions: Record<string, QuestionStat> }>
}

// Content-Type을 text/plain으로 보내 CORS 사전 요청(preflight)을 피한다.
export async function submitSurvey(payload: {
  version: VersionId
  clientId: string
  answers: Answers
  website: string
  newsletter?: Newsletter
}): Promise<SubmitResult> {
  const res = await fetch(WEB_APP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  })
  const data = await res.json()
  if (!data.ok) throw new Error(data.error || 'failed')
  return { no: data.no, submittedAt: data.submittedAt, duplicate: !!data.duplicate }
}

export async function fetchStats(): Promise<Stats> {
  const res = await fetch(`${WEB_APP_URL}?action=stats&t=${Date.now()}`, { redirect: 'follow' })
  const data = await res.json()
  if (!data.ok) throw new Error(data.error || 'failed')
  return data.stats as Stats
}
