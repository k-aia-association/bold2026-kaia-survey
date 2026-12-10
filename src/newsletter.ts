// KAIA 투자 연계 사업 안내 신청(선택). 코드 식별자 newsletter는 내부 이름으로만 쓴다. 서버 apps-script/Code.js의 같은 이름 상수와 같아야 한다(npm run check:spec).
// 동의 문구를 바꾸면 CONSENT_VERSION을 올리고 Code.js도 함께 바꾼다.

export const CONSENT_VERSION = 'v2-261210'
export const NAME_MAX = 30
export const ORG_MAX = 50
export const EMAIL_MAX = 100
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export const CONSENT_LABEL = '투자 연계 사업 안내 수신과 개인정보 수집, 이용에 동의합니다'

// 개인정보 보호법 제15조제2항 고지 사항(목적, 항목, 보유 기간, 거부 권리와 불이익) + 문의처
export const CONSENT_NOTICE: Array<[string, string]> = [
  ['수집, 이용 목적', 'KAIA 투자 연계 사업 안내 발송(협회 IR, 투자상담회, 지원사업 모집, 협회 소식지 포함)'],
  ['수집 항목', '성함, 소속, 이메일'],
  ['보유, 이용 기간', '동의 철회(수신 거부) 때까지. 철회하면 바로 지웁니다'],
  ['동의 거부', '동의하지 않아도 설문 참여와 선물 수령에는 불이익이 없습니다'],
  ['문의, 수신 거부', 'kaia@k-aia.or.kr'],
]

export const OUTREACH_TITLE = 'KAIA 투자 연계 사업 안내를 받아 보시겠어요?'

// 제목 아래 버전별 설명 한 줄
export const OUTREACH_PITCH = {
  founder: '투자 유치 기회를 먼저 알려 드려요. 협회 IR, 투자상담회, 투자 연계 지원사업 모집 소식',
  investor: '좋은 딜을 먼저 만나 보세요. 협회 IR, 데모데이 초청과 투자 연계 사업 협력 소식',
} as const

export type Newsletter = { consent: true; name: string; org: string; email: string }
