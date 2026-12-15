// 결과 화면에 넣는 QR(설문 주소, 협회 뉴스레터)을 정적 SVG로 만든다(외부 서비스 호출 없음).
// 실행: npm run qr  (npm run build가 먼저 돌린다)
import { writeFileSync } from 'node:fs'
import QRCode from 'qrcode'

export const SURVEY_URL = 'https://k-aia-association.github.io/bold2026-kaia-survey/'
export const NEWSLETTER_URL = 'https://kaianewsletter.stibee.com/'

const make = async (url: string, file: string) => {
  const svg = await QRCode.toString(url, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 4, // 표준 여백(quiet zone) 4모듈
    color: { dark: '#0f1e3dff', light: '#ffffffff' },
  })
  writeFileSync(new URL(`../src/results/${file}`, import.meta.url), svg)
  console.log(`src/results/${file} 작성:`, url)
}

await make(SURVEY_URL, 'survey-qr.svg')
await make(NEWSLETTER_URL, 'newsletter-qr.svg')
