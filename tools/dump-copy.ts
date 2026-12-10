// 화면 문구를 md 하나로 뽑는다(문체 검사용). 실행: npm run copy:dump
import { readFileSync, writeFileSync } from 'node:fs'
import { VERSIONS } from '../src/questions.ts'
import { CONSENT_LABEL, CONSENT_NOTICE, OUTREACH_PITCH, OUTREACH_TITLE } from '../src/newsletter.ts'

const lines: string[] = ['# 화면 문구 (자동 추출)', '']
for (const v of Object.values(VERSIONS)) {
  lines.push(`## ${v.label}`, '', v.sub, '')
  v.questions.forEach((q, i) => {
    lines.push(`${i + 1}. ${q.title}`)
    if (q.help) lines.push(`   - ${q.help}`)
    if (q.placeholder) lines.push(`   - ${q.placeholder}`)
    if (q.resultTitle) lines.push(`   - 결과 화면 제목: ${q.resultTitle}`)
    for (const o of q.options ?? []) lines.push(`   - ${o.label}${o.short ? ` (결과 화면: ${o.short})` : ""}`)
  })
  lines.push('')
}
lines.push('## 투자 연계 사업 안내 신청 문구', '', `- ${OUTREACH_TITLE}`, `- 창업가: ${OUTREACH_PITCH.founder}`, `- 투자사 및 유관기관: ${OUTREACH_PITCH.investor}`, `- ${CONSENT_LABEL}`)
for (const [k, v] of CONSENT_NOTICE) lines.push(`- ${k}: ${v}`)
lines.push('')
lines.push('## 화면 고정 문구', '')
for (const f of ['src/survey/Survey.tsx', 'src/results/Results.tsx', 'index.html', 'results.html']) {
  const src = readFileSync(f, 'utf8')
  const found = new Set<string>()
  for (const m of src.matchAll(/[>'"`{]\s*([^<>'"`{}\n]*[가-힣][^<>'"`{}\n]*)/g)) {
    const t = m[1].trim()
    if (t && !t.startsWith('//')) found.add(t)
  }
  // 주석은 빼고 화면 문구만
  for (const t of found) if (!/^(\/\/|\/\*|=)/.test(t)) lines.push(`- ${t}`)
}
writeFileSync('docs/copy.md', lines.join('\n') + '\n')
console.log('docs/copy.md 작성')
