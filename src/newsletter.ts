// KAIA 뉴스레터 신청(선택). 서버 apps-script/Code.js의 같은 이름 상수와 같아야 한다(npm run check:spec).
// 동의 문구를 바꾸면 CONSENT_VERSION을 올리고 Code.js도 함께 바꾼다.

export const CONSENT_VERSION = 'v1-261210'
export const NAME_MAX = 30
export const ORG_MAX = 50
export const EMAIL_MAX = 100
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export const CONSENT_LABEL = '뉴스레터 수신과 개인정보 수집, 이용에 동의합니다'

// 개인정보 보호법 제15조제2항 고지 사항(목적, 항목, 보유 기간, 거부 권리와 불이익) + 문의처
export const CONSENT_NOTICE: Array<[string, string]> = [
  ['수집, 이용 목적', 'KAIA 뉴스레터 발송'],
  ['수집 항목', '성함, 소속, 이메일'],
  ['보유, 이용 기간', '동의 철회(수신 거부) 때까지. 철회하면 바로 지웁니다'],
  ['동의 거부', '동의하지 않아도 설문 참여와 선물 수령에는 불이익이 없습니다'],
  ['문의, 수신 거부', 'kaia@k-aia.or.kr'],
]

export type Newsletter = { consent: true; name: string; org: string; email: string }
