import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { AnimatePresence, LazyMotion, domAnimation, m, useReducedMotion } from 'motion/react'
import { BriefcaseBusiness, Gift, Rocket, Smartphone } from 'lucide-react'
import { fetchStats, type QuestionStat, type Stats } from '@/api'
import { RESULTS_REFRESH_MS } from '@/config'
import { VERSIONS, VERSION_ORDER, type Question, type VersionId } from '@/questions'
import qrUrl from './survey-qr.svg' // tools/make-qr.ts가 빌드 때 만드는 정적 SVG(설문 주소)
import newsQrUrl from './newsletter-qr.svg' // 같은 스크립트가 만드는 협회 뉴스레터 QR

// 부스 모니터(16:9)용 실시간 결과. 선택형 문항 집계 숫자만 보인다(서술형, 개별 응답 없음).
// 색은 dataviz 검증기로 확인한 값(어두운 네이비 바탕 #0F1E3D):
//   막대(단일 계열) #1FA3A3, 밸런스 게임 A #1FA3A3 / B #DB8236 (명도 대역, CVD 구분, 대비 3:1 모두 통과)

// 두 칸에 나눠 놓는 순서(칸마다 막대 줄 수가 비슷하도록). 여기 없는 선택형 문항은 오른쪽 칸 끝에 붙는다
const LAYOUT: Record<VersionId, [string[], string[]]> = {
  founder: [['f1', 'f2', 'f5'], ['f3', 'f4']],
  investor: [['i1', 'i2', 'i4'], ['i3', 'i6']],
}

// 멀리서도 어느 칸인지 바로 읽히도록 칸 머리에 큰 키워드와 아이콘을 둔다(시트 「버전」 값은 questions.ts 그대로)
const HEAD: Record<VersionId, { word: string; sub: string; Icon: ComponentType<{ className?: string; strokeWidth?: number }> }> = {
  founder: { word: '창업가', sub: '스타트업 대표, 예비창업자', Icon: Rocket },
  investor: { word: '투자사', sub: 'AC, VC, CVC, 엔젤, 유관기관', Icon: BriefcaseBusiness },
}

// 스포트라이트 띠: 멀리서도 한 문장이 읽히게 문항별 1위를 돌아가며 크게 보인다.
// 창업가, 투자사를 번갈아 놓고, 응답자를 설명하는 문항(회사 단계, 투자받은 곳, 소속)은 뺀다
const SPOT_ORDER: [VersionId, string][] = [
  ['founder', 'f3'], ['investor', 'i4'], ['founder', 'f6'], ['investor', 'i3'], ['founder', 'f5'],
  ['investor', 'i5'], ['founder', 'f4'], ['investor', 'i2'], ['investor', 'i6'],
]
const SPOT_SKIP = new Set(['아직 경험 없음', '아직 없음', '기타']) // 1위로 내세우기 어색한 보기
const SPOT_MS = 10000

type Spot = { v: VersionId; title: string; main: string; value: string }

function buildSpots(stats: Stats | null): Spot[] {
  if (!stats) return []
  const out: Spot[] = []
  for (const [v, qid] of SPOT_ORDER) {
    const q = VERSIONS[v].questions.find((x) => x.id === qid)
    const st = stats.versions[v]?.questions[qid]
    if (!q || !st || st.n === 0) continue
    const rows = q.options!
      .map((o) => ({ label: o.short ?? o.label, count: st.counts[o.v] ?? 0, v: o.v }))
      .filter((r) => r.count > 0 && !SPOT_SKIP.has(r.v))
      .sort((a, b) => b.count - a.count)
    if (rows.length === 0) continue
    if (q.balance) {
      const [a, b] = q.options!
      const na = st.counts[a.v] ?? 0
      const nb = st.counts[b.v] ?? 0
      const tot = na + nb
      if (tot === 0) continue
      const title = `밸런스 게임, ${q.resultTitle}`
      if (na === nb) out.push({ v, title, main: '팽팽한 승부', value: '50 대 50' })
      else {
        const win = na > nb ? a : b
        out.push({ v, title, main: `${win.short ?? win.label} 우세`, value: `${pct(Math.max(na, nb), tot)}%` })
      }
      continue
    }
    const top = rows.filter((r) => r.count === rows[0].count)
    out.push({
      v,
      title: `${q.resultTitle} 1위${top.length > 1 ? '(공동)' : ''}`,
      main: top.slice(0, 2).map((r) => r.label).join(', ') + (top.length > 2 ? ` 외 ${top.length - 2}개` : ''),
      value: `${pct(rows[0].count, st.n)}%`,
    })
  }
  return out
}

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0)

export default function Results() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState(false)
  const busy = useRef(false)

  useEffect(() => {
    let alive = true
    const load = async () => {
      if (busy.current) return
      busy.current = true
      try {
        const s = await fetchStats()
        if (alive) {
          setStats(s)
          setError(false)
        }
      } catch {
        if (alive) setError(true)
      } finally {
        busy.current = false
      }
    }
    void load()
    const t = window.setInterval(load, RESULTS_REFRESH_MS)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [])

  return (
    <div className="viz-root flex h-dvh w-full flex-col overflow-hidden px-[2.5rem] pt-[1.75rem] pb-[1.5rem]">
      <header className="flex items-end justify-between gap-[2.5rem]">
        <div className="shrink-0">
          <p className="text-[1rem] font-semibold tracking-wide text-[var(--text-secondary)]">
            BOLD 2026 KAIA 부스 설문
          </p>
          <h1 className="mt-[0.25rem] text-[2.25rem] leading-tight font-bold">지금까지의 응답 결과</h1>
        </div>
        <Spotlight stats={stats} />
        <div className="shrink-0 text-right">
          <Figure label="전체 참여" value={stats?.total ?? 0} hero />
        </div>
      </header>

      {/* 오른쪽 띠: 참가자가 자기 휴대폰으로 찍는 설문 QR. 1366x768에서도 220px 이상 */}
      <div className="mt-[1.5rem] grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_max(250px,18rem)] gap-[2.5rem]">
        {VERSION_ORDER.map((v) => (
          <VersionColumn key={v} id={v} stats={stats} />
        ))}
        <JoinPanel />
      </div>

      <footer className="mt-[0.75rem] flex justify-between text-[0.8125rem] text-[var(--text-secondary)]">
        <span>선택형 문항만 집계합니다. 복수 응답 문항은 응답자 가운데 그 보기를 고른 비율이라 합이 100%를 넘습니다.</span>
        <span aria-live="polite">
          {error ? '연결을 다시 시도하는 중입니다' : stats ? `${stats.updatedAt} 갱신, 15초마다 새로 고침` : '불러오는 중'}
        </span>
      </footer>
    </div>
  )
}

function Spotlight({ stats }: { stats: Stats | null }) {
  const spots = useMemo(() => buildSpots(stats), [stats])
  const [tick, setTick] = useState(0)
  const reduce = useReducedMotion()
  useEffect(() => {
    const t = window.setInterval(() => setTick((x) => x + 1), SPOT_MS)
    return () => window.clearInterval(t)
  }, [])
  if (spots.length === 0) return <div className="flex-1" />
  const i = tick % spots.length
  const s = spots[i]
  const { word, Icon } = HEAD[s.v]
  return (
    <LazyMotion features={domAnimation}>
      <div
        className="relative flex h-[5.25rem] min-w-0 flex-1 items-center overflow-hidden rounded-[14px] bg-white/[0.06] px-[1.25rem]"
        aria-live="polite"
      >
        <span className="mr-[1.1rem] shrink-0 rounded-full bg-[var(--gift)] px-[0.8rem] py-[0.3rem] text-[1rem] font-black text-[var(--surface-1)]">
          지금 1위
        </span>
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={`${i}-${s.title}`}
            className="flex min-w-0 flex-1 items-center gap-[1rem]"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -18 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
          >
            <span className="grid size-[3rem] shrink-0 place-items-center rounded-full bg-[var(--text-primary)] text-[var(--surface-1)]">
              <Icon className="size-[1.75rem]" strokeWidth={2.25} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[1.0625rem] font-semibold text-[var(--text-secondary)]">
                {word}가 꼽은 {s.title}
              </span>
              <span className="mt-[0.15rem] flex min-w-0 items-baseline gap-[0.75rem]">
                <span className="truncate text-[2.1rem] leading-tight font-black">{s.main}</span>
                <span className="shrink-0 text-[2.1rem] leading-tight font-black text-[var(--gift)] tabular-nums">{s.value}</span>
              </span>
            </span>
          </m.div>
        </AnimatePresence>
        {/* 몇 번째 카드인지 점으로 */}
        <span className="ml-[1rem] flex shrink-0 gap-[0.35rem]" aria-hidden="true">
          {spots.map((_, k) => (
            <span key={k} className={`size-[0.45rem] rounded-full ${k === i ? 'bg-[var(--text-primary)]' : 'bg-white/20'}`} />
          ))}
        </span>
      </div>
    </LazyMotion>
  )
}

function JoinPanel() {
  return (
    <aside className="flex min-h-0 flex-col items-center text-center" aria-label="설문 참여 안내">
      {/* 선물 띠: 화면에서 가장 밝은 면이라 멀리서 먼저 눈에 들어온다 */}
      <div className="gift-band w-full rounded-[16px] bg-[var(--gift)] px-[1rem] pt-[1rem] pb-[1.1rem] text-[var(--surface-1)]">
        <Gift className="mx-auto size-[3.25rem]" strokeWidth={2.25} aria-hidden="true" />
        <p className="mt-[0.35rem] text-[1.25rem] font-bold">1분 설문 참여하면</p>
        <p className="text-[3rem] leading-[1.1] font-black tracking-tight">선물 증정</p>
      </div>
      <div className="mt-[1.1rem] rounded-[12px] bg-white p-[max(10px,0.75rem)]">
        <img
          src={qrUrl}
          alt="설문 주소 QR 코드"
          className="block aspect-square w-[max(200px,14.5rem)]"
          style={{ imageRendering: 'pixelated' }}
        />
      </div>
      <p className="mt-[0.9rem] flex items-center gap-[0.5rem] text-[1.375rem] font-bold">
        <Smartphone className="size-[1.6rem]" aria-hidden="true" />
        카메라로 찍고 바로 참여
      </p>
      <p className="mt-[0.3rem] text-[1rem] text-[var(--text-secondary)]">설문 끝 화면을 부스에 보여 주세요</p>
      {/* 협회 뉴스레터: 설문 QR보다 한 단계 작게, 구분선 아래 가로 배치 */}
      <div className="mt-auto flex w-full items-center gap-[1rem] border-t border-[var(--grid)] pt-[1rem] text-left">
        <div className="shrink-0 rounded-[10px] bg-white p-[0.45rem]">
          <img
            src={newsQrUrl}
            alt="KAIA 뉴스레터 주소 QR 코드"
            className="block aspect-square w-[max(110px,7.5rem)]"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>
        <div className="min-w-0">
          <p className="text-[1rem] font-semibold text-[var(--text-secondary)]">협회 소식도 함께</p>
          <p className="mt-[0.2rem] text-[1.5rem] leading-tight font-bold">
            KAIA
            <br />
            뉴스레터 보기
          </p>
        </div>
      </div>
    </aside>
  )
}

function Figure({ label, value, hero }: { label: string; value: number; hero?: boolean }) {
  return (
    <div>
      <p className="text-[0.9375rem] text-[var(--text-secondary)]">{label}</p>
      <p
        className={
          hero
            ? 'text-[3.5rem] leading-none font-bold tabular-nums'
            : 'text-[2rem] leading-none font-semibold tabular-nums text-[var(--text-primary)]/90'
        }
      >
        {value.toLocaleString('ko-KR')}
        <span className="ml-[0.2rem] text-[0.45em] font-medium text-[var(--text-secondary)]">명</span>
      </p>
    </div>
  )
}

function VersionColumn({ id, stats }: { id: VersionId; stats: Stats | null }) {
  const ver = VERSIONS[id]
  const vs = stats?.versions[id]
  const balance = ver.questions.find((q) => q.balance)!
  const others = ver.questions.filter((q) => !q.balance && q.type !== 'text')
  const [leftIds, rightIds] = LAYOUT[id]
  const pick = (ids: string[]) => ids.map((qid) => others.find((q) => q.id === qid)).filter((q): q is Question => !!q)
  const left = pick(leftIds)
  const right = [...pick(rightIds), ...others.filter((q) => !leftIds.includes(q.id) && !rightIds.includes(q.id))]
  return (
    <section className="flex min-h-0 flex-col" aria-label={`${ver.label} 응답`}>
      <ColumnHead id={id} n={vs?.n ?? 0} />
      <BalancePanel q={balance} st={vs?.questions[balance.id]} />
      <div className="mt-[1.25rem] grid min-h-0 flex-1 grid-cols-2 gap-x-[2rem]">
        {[left, right].map((col, i) => (
          <div key={i} className="flex min-h-0 flex-col gap-y-[1.1rem]">
            {col.map((q) => (
              <BarPanel key={q.id} q={q} st={vs?.questions[q.id]} />
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

function ColumnHead({ id, n }: { id: VersionId; n: number }) {
  const { word, sub, Icon } = HEAD[id]
  return (
    <h2 className="flex items-center gap-[1rem] border-b-[3px] border-[var(--text-primary)] pb-[0.75rem]">
      <span className="grid size-[4.25rem] shrink-0 place-items-center rounded-full bg-[var(--text-primary)] text-[var(--surface-1)]">
        <Icon className="size-[2.4rem]" strokeWidth={2.25} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[3.5rem] leading-none font-black tracking-tight">{word}</span>
        <span className="mt-[0.35rem] block truncate text-[1rem] font-medium text-[var(--text-secondary)]">{sub}</span>
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <span className="text-[3rem] leading-none font-bold">{n.toLocaleString('ko-KR')}</span>
        <span className="ml-[0.2rem] text-[1.25rem] font-semibold text-[var(--text-secondary)]">명 응답</span>
      </span>
    </h2>
  )
}

function BalancePanel({ q, st }: { q: Question; st?: QuestionStat }) {
  const [a, b] = q.options!
  const na = st?.counts[a.v] ?? 0
  const nb = st?.counts[b.v] ?? 0
  const n = na + nb
  const pa = pct(na, n)
  const pb = n ? 100 - pa : 0
  return (
    <div className="mt-[1rem]">
      <p className="text-[1rem] font-semibold text-[var(--text-secondary)]">
        밸런스 게임 <span className="font-normal">{q.resultTitle}</span>
      </p>
      <div className="mt-[0.5rem] flex items-end justify-between gap-6">
        <BalanceSide label={a.label} value={pa} count={na} color="var(--series-a)" align="left" />
        <span className="pb-[0.6rem] text-[1rem] font-black tracking-widest text-[var(--text-secondary)]">VS</span>
        <BalanceSide label={b.label} value={pb} count={nb} color="var(--series-b)" align="right" />
      </div>
      {/* 두 조각 막대: 조각 사이 2px 바탕색 틈, 양 끝 4px 둥근 모서리 */}
      <div
        className="mt-[0.6rem] flex h-[1.5rem] w-full gap-[2px] overflow-hidden rounded-[4px] bg-[var(--track)]"
        role="img"
        aria-label={`${a.label} ${pa}%, ${b.label} ${pb}%, 응답 ${n}명`}
      >
        {n > 0 && (
          <>
            <div
              className="h-full transition-[width] duration-700 ease-out"
              style={{ width: `${(na / n) * 100}%`, background: 'var(--series-a)' }}
              title={`${a.label} ${na}명`}
            />
            <div
              className="h-full flex-1 transition-[width] duration-700 ease-out"
              style={{ background: 'var(--series-b)' }}
              title={`${b.label} ${nb}명`}
            />
          </>
        )}
      </div>
    </div>
  )
}

function BalanceSide({
  label,
  value,
  count,
  color,
  align,
}: {
  label: string
  value: number
  count: number
  color: string
  align: 'left' | 'right'
}) {
  return (
    <div className={align === 'right' ? 'flex-1 text-right' : 'flex-1'}>
      <p className="text-[3.75rem] leading-none font-bold tabular-nums">
        {value}
        <span className="text-[0.45em] font-semibold">%</span>
      </p>
      <p className={`mt-[0.35rem] flex items-center gap-[0.5rem] text-[1.125rem] font-medium ${align === 'right' ? 'justify-end' : ''}`}>
        {/* 색 표식은 글자 옆 네모로만(글자는 글자색) */}
        <span className="inline-block size-[0.75rem] shrink-0 rounded-[3px]" style={{ background: color }} aria-hidden="true" />
        {label}
        <span className="text-[0.875rem] font-normal text-[var(--text-secondary)] tabular-nums">{count}명</span>
      </p>
    </div>
  )
}

function BarPanel({ q, st }: { q: Question; st?: QuestionStat }) {
  const n = st?.n ?? 0
  const rows = q.options!.map((o) => ({ ...o, count: st?.counts[o.v] ?? 0 }))
  const many = rows.length > 6
  return (
    <div className="min-h-0">
      <p className="text-[0.9375rem] font-semibold">
        {q.resultTitle}
        {q.type === 'multi' && (
          <span className="ml-[0.4rem] text-[0.8125rem] font-normal text-[var(--text-secondary)]">복수 응답</span>
        )}
      </p>
      <ul className={`mt-[0.4rem] ${many ? 'space-y-[0.2rem]' : 'space-y-[0.35rem]'}`}>
        {rows.map((r) => {
          const p = pct(r.count, n)
          return (
            <li
              key={r.v}
              className="grid grid-cols-[minmax(0,10.5rem)_minmax(2rem,1fr)_2.75rem] items-center gap-[0.6rem]"
              title={`${r.label} ${r.count}명`}
            >
              <span className={`truncate text-[var(--text-secondary)] ${many ? 'text-[0.78rem]' : 'text-[0.84rem]'}`}>{r.short ?? r.label}</span>
              <span className="relative h-[0.75rem]">
                <span className="absolute inset-y-0 left-0 w-full bg-[var(--track)]" />
                <span
                  className="absolute inset-y-0 left-0 rounded-r-[4px] transition-[width] duration-700 ease-out"
                  style={{ width: `${p}%`, background: 'var(--series-a)' }}
                />
              </span>
              <span className="text-right text-[0.84rem] font-semibold tabular-nums">{p}%</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
