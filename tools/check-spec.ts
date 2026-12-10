// 프런트 문항 정의(src/questions.ts)와 Apps Script 허용값(apps-script/Code.js SPEC)이 같은지 대조한다.
// 실행: npm run check:spec  (Node 22.18+ 타입 지우기 사용)
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { OTHER_MAX, VERSIONS } from '../src/questions.ts'
import * as NL from '../src/newsletter.ts'

const code = readFileSync(new URL('../apps-script/Code.js', import.meta.url), 'utf8')
const ctx: Record<string, unknown> = {}
vm.runInNewContext(code + '\n;this.__SPEC = SPEC; this.__OTHER_MAX = OTHER_MAX; this.__NL = { CONSENT_VERSION, NAME_MAX, ORG_MAX, EMAIL_MAX, EMAIL_RE: EMAIL_RE.source };', ctx)
const SPEC = ctx.__SPEC as Record<string, { label: string; questions: Array<Record<string, unknown>> }>

let bad = 0
const fail = (m: string) => {
  bad++
  console.error('불일치:', m)
}
for (const [vid, ver] of Object.entries(VERSIONS)) {
  const s = SPEC[vid]
  if (!s) { fail(`버전 ${vid} 없음`); continue }
  if (s.label !== ver.label) fail(`${vid} 라벨 ${s.label} != ${ver.label}`)
  if (s.questions.length !== ver.questions.length) fail(`${vid} 문항 수`)
  ver.questions.forEach((q, i) => {
    const g = s.questions[i]
    if (!g || g.id !== q.id) return fail(`${vid} ${i}번 id`)
    if (g.type !== q.type) fail(`${q.id} type`)
    if ((g.max ?? null) !== (q.max ?? null)) fail(`${q.id} max`)
    if ((g.exclusive ?? null) !== (q.exclusive ?? null)) fail(`${q.id} exclusive`)
    if (!!g.balance !== !!q.balance) fail(`${q.id} balance`)
    if ((g.other ?? null) !== (q.other ?? null)) fail(`${q.id} other`)
    if (q.other && !(q.options ?? []).some((o) => o.v === q.other)) fail(`${q.id} other 값이 보기에 없음`)
    if (g.other && !g.otherTitle) fail(`${q.id} otherTitle 없음`)
    const a = JSON.stringify((q.options ?? []).map((o) => o.v))
    const b = JSON.stringify((g.options as string[] | undefined) ?? [])
    if (a !== b) fail(`${q.id} 보기\n  front ${a}\n  gas   ${b}`)
    for (const o of q.options ?? []) if (o.v.includes(',')) fail(`${q.id} 값에 쉼표: ${o.v}`)
  })
}
const OTHER_MAX_GAS = (ctx as Record<string, unknown>).__OTHER_MAX
if (OTHER_MAX_GAS !== OTHER_MAX) fail(`기타 글자 수 ${OTHER_MAX_GAS} != ${OTHER_MAX}`)
const G = (ctx as Record<string, Record<string, unknown>>).__NL
for (const k of ['CONSENT_VERSION', 'NAME_MAX', 'ORG_MAX', 'EMAIL_MAX'] as const) {
  if (G[k] !== NL[k]) fail(`사업 안내 ${k} ${G[k]} != ${NL[k]}`)
}
if (G.EMAIL_RE !== NL.EMAIL_RE.source) fail('사업 안내 EMAIL_RE 다름')
if (bad) { console.error(`불일치 ${bad}건`); process.exit(1) }
console.log('문항 정의 일치')
