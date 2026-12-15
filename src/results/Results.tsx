import { useEffect, useRef, useState, type ComponentType } from 'react'
import { AnimatePresence, LazyMotion, domAnimation, m, useReducedMotion } from 'motion/react'
import { BriefcaseBusiness, Gift, Rocket, Smartphone, Users } from 'lucide-react'
import { fetchStats, type QuestionStat, type Stats } from '@/api'
import { RESULTS_REFRESH_MS } from '@/config'
import { VERSIONS, type Question, type VersionId } from '@/questions'
import qrUrl from './survey-qr.svg' // tools/make-qr.ts가 빌드 때 만드는 정적 SVG(설문 주소)
import newsQrUrl from './newsletter-qr.svg' // 같은 스크립트가 만드는 협회 뉴스레터 QR

// 부스 모니터(16:9)용 실시간 결과. 선택형 문항 집계 숫자만 보인다(서술형, 개별 응답 없음).
// 지나가는 사람이 세부 표를 읽지 않아서, 한 번에 질문 하나만 크게 보이고 7초마다 넘긴다.
// 아래 탭을 누르거나 좌우 화살표로 넘길 수 있고, 마우스를 올리거나 스페이스를 누르면 멈춘다.
// 색은 dataviz 검증기로 확인한 값(어두운 네이비 바탕 #0F1E3D):
//   막대 1위 #1FA3A3, 나머지는 같은 색을 옅게. 밸런스 게임 A #1FA3A3 / B #DB8236

const HEAD: Record<VersionId, { word: string; sub: string; Icon: ComponentType<{ className?: string; strokeWidth?: number }> }> = {
  founder: { word: '창업가', sub: '스타트업 대표, 예비창업자', Icon: Rocket },
  investor: { word: '투자사', sub: 'AC, VC, CVC, 엔젤, 유관기관', Icon: BriefcaseBusiness },
}

// 넘기는 순서: 참여 현황 다음 창업가, 투자사를 번갈아. 응답자를 설명하는 문항(f1, f2, i1)은 참여 현황 장에만
type Card = { key: string; tab: string; v?: VersionId; qid?: string }
const CARDS: Card[] = [
  { key: 'who', tab: '참여 현황' },
  { key: 'f3', tab: '받고 싶은 도움', v: 'founder', qid: 'f3' },
  { key: 'i4', tab: '생태계 병목', v: 'investor', qid: 'i4' },
  { key: 'f6', tab: '이름값과 투자금', v: 'founder', qid: 'f6' },
  { key: 'i3', tab: '늘릴 정책', v: 'investor', qid: 'i3' },
  { key: 'f5', tab: '답답했던 점', v: 'founder', qid: 'f5' },
  { key: 'i5', tab: '팀과 시장', v: 'investor', qid: 'i5' },
  { key: 'f4', tab: '투자사 고르는 기준', v: 'founder', qid: 'f4' },
  { key: 'i2', tab: '2027년 전망', v: 'investor', qid: 'i2' },
  { key: 'i6', tab: 'KAIA에 바라는 일', v: 'investor', qid: 'i6' },
]
const CARD_MS = 7000
const TOP_N = 5
const SKIP = new Set(['아직 경험 없음', '아직 없음', '기타']) // 순위에서 빼는 보기(아래에 따로 적는다)

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0)
const findQ = (v: VersionId, qid: string) => VERSIONS[v].questions.find((x) => x.id === qid)!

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
    <LazyMotion features={domAnimation}>
      <div className="viz-root flex h-dvh w-full flex-col overflow-hidden px-[2.5rem] pt-[1.75rem] pb-[1.5rem]">
        <header className="flex items-end justify-between gap-[2.5rem]">
          <div className="shrink-0">
            <p className="text-[1rem] font-semibold tracking-wide text-[var(--text-secondary)]">BOLD 2026 KAIA 부스 설문</p>
            <h1 className="mt-[0.25rem] text-[2.25rem] leading-tight font-bold">지금까지의 응답 결과</h1>
          </div>
          <div className="flex shrink-0 items-end gap-[2.5rem] text-right">
            <Figure label="창업가" value={stats?.versions.founder?.n ?? 0} />
            <Figure label="투자사" value={stats?.versions.investor?.n ?? 0} />
            <Figure label="전체 참여" value={stats?.total ?? 0} hero />
          </div>
        </header>

        <div className="mt-[1.5rem] grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_max(250px,18rem)] gap-[2.5rem]">
          <Stage stats={stats} />
          <JoinPanel />
        </div>

        <footer className="mt-[0.75rem] flex justify-between text-[0.8125rem] text-[var(--text-secondary)]">
          <span>선택형 문항만 집계합니다. 아래 탭을 누르면 다른 질문을 볼 수 있어요.</span>
          <span aria-live="polite">
            {error ? '연결을 다시 시도하는 중입니다' : stats ? `${stats.updatedAt} 갱신, 15초마다 새로 고침` : '불러오는 중'}
          </span>
        </footer>
      </div>
    </LazyMotion>
  )
}

function Stage({ stats }: { stats: Stats | null }) {
  const [i, setI] = useState(0)
  const [hover, setHover] = useState(false)
  const [held, setHeld] = useState(false) // 스페이스로 멈춤
  const paused = hover || held || !stats // 집계가 오기 전에는 넘기지 않는다
  const reduce = useReducedMotion()
  const go = (k: number) => setI(((k % CARDS.length) + CARDS.length) % CARDS.length)

  // 장이 바뀔 때마다 타이머를 새로 건다(손으로 넘겨도 그 장에서 처음부터 다시 센다)
  useEffect(() => {
    if (paused) return
    const t = window.setTimeout(() => setI((x) => (x + 1) % CARDS.length), CARD_MS)
    return () => window.clearTimeout(t)
  }, [i, paused])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setI((x) => (x + 1) % CARDS.length)
      else if (e.key === 'ArrowLeft') setI((x) => (x - 1 + CARDS.length) % CARDS.length)
      else if (e.key === ' ') {
        e.preventDefault()
        setHeld((h) => !h)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const card = CARDS[i]
  return (
    <section
      className="flex min-h-0 flex-col"
      aria-label="질문별 결과"
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-[18px] bg-white/[0.045] px-[2.75rem] pt-[2.25rem] pb-[2rem]">
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={card.key}
            className="flex h-full flex-col"
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: 60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: -60 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
            aria-live="polite"
          >
            {!stats ? (
              <p className="m-auto text-[2rem] text-[var(--text-secondary)]">결과를 불러오는 중</p>
            ) : card.key === 'who' ? (
              <WhoCard stats={stats} />
            ) : (
              <QuestionCard v={card.v!} q={findQ(card.v!, card.qid!)} n={stats.versions[card.v!]?.n ?? 0} st={stats.versions[card.v!]?.questions[card.qid!]} />
            )}
          </m.div>
        </AnimatePresence>
        {(hover || held) && stats && (
          <span className="absolute top-[1.1rem] right-[1.4rem] rounded-full bg-white/10 px-[0.75rem] py-[0.2rem] text-[0.875rem] text-[var(--text-secondary)]">
            멈춤
          </span>
        )}
      </div>

      {/* 탭: 지금 장은 CARD_MS 동안 채워지는 막대로 다음 장까지 남은 시간을 보인다 */}
      <nav className="mt-[0.9rem] grid gap-[0.5rem]" style={{ gridTemplateColumns: `repeat(${CARDS.length}, minmax(0, 1fr))` }}>
        {CARDS.map((c, k) => {
          const on = k === i
          const head = c.v ? HEAD[c.v] : null
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => go(k)}
              aria-current={on ? 'true' : undefined}
              className={`relative overflow-hidden rounded-[10px] px-[0.7rem] pt-[0.45rem] pb-[0.6rem] text-left transition-colors ${
                on ? 'bg-white/[0.14]' : 'bg-white/[0.04] hover:bg-white/[0.09]'
              }`}
            >
              <span className={`block text-[0.8125rem] font-semibold ${on ? 'text-[var(--gift)]' : 'text-[var(--text-secondary)]'}`}>
                {head ? head.word : '전체'}
              </span>
              <span className={`block truncate text-[1rem] font-bold ${on ? '' : 'text-[var(--text-primary)]/70'}`}>{c.tab}</span>
              {on && (
                <span
                  key={`fill-${i}`}
                  className="tab-fill absolute bottom-0 left-0 h-[4px] bg-[var(--gift)]"
                  style={{ animationDuration: `${CARD_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }}
                />
              )}
            </button>
          )
        })}
      </nav>
    </section>
  )
}

// 숫자가 0(또는 직전 값)에서 목표까지 0.9초 동안 올라간다
function useCountUp(target: number, ms = 900) {
  const reduce = useReducedMotion()
  const [v, setV] = useState(0)
  const cur = useRef(0)
  useEffect(() => {
    if (reduce) {
      cur.current = target
      setV(target)
      return
    }
    const from = cur.current
    const s = performance.now()
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - s) / ms)
      const x = Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3)))
      cur.current = x
      setV(x)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, ms, reduce])
  return v
}

function Num({ value, suffix }: { value: number; suffix?: string }) {
  const v = useCountUp(value)
  return (
    <>
      {v.toLocaleString('ko-KR')}
      {suffix && <span className="text-[0.5em] font-semibold">{suffix}</span>}
    </>
  )
}

function VersionBadge({ v, n }: { v: VersionId; n: number }) {
  const { word, Icon } = HEAD[v]
  return (
    <div className="flex items-center gap-[0.9rem]">
      <span className="grid size-[3.5rem] shrink-0 place-items-center rounded-full bg-[var(--text-primary)] text-[var(--surface-1)]">
        <Icon className="size-[2rem]" strokeWidth={2.25} aria-hidden="true" />
      </span>
      <span className="text-[2.5rem] leading-none font-black tracking-tight">{word}</span>
      <span className="ml-[0.25rem] self-end pb-[0.2rem] text-[1.25rem] font-semibold text-[var(--text-secondary)] tabular-nums">
        {n.toLocaleString('ko-KR')}명이 답했어요
      </span>
    </div>
  )
}

function QuestionCard({ v, q, n, st }: { v: VersionId; q: Question; n: number; st?: QuestionStat }) {
  return (
    <>
      <VersionBadge v={v} n={n} />
      <h2 className="mt-[1.25rem] text-[2.75rem] leading-[1.2] font-bold tracking-tight">{q.title}</h2>
      {q.balance ? <BalanceBody q={q} st={st} /> : <BarsBody q={q} st={st} />}
    </>
  )
}

function BarsBody({ q, st }: { q: Question; st?: QuestionStat }) {
  const n = st?.n ?? 0
  const all = q.options!.map((o) => ({ v: o.v, label: o.short ?? o.label, count: st?.counts[o.v] ?? 0 }))
  const rows = all.filter((r) => !SKIP.has(r.v)).sort((a, b) => b.count - a.count).slice(0, TOP_N)
  const skipped = all.filter((r) => SKIP.has(r.v) && r.count > 0)
  const top = rows[0]?.count ?? 0
  const max = Math.max(1, top)
  const notes = [
    q.type === 'multi' ? '복수 응답이라 합이 100%를 넘습니다' : '',
    ...skipped.map((r) => `${r.label} ${pct(r.count, n)}%`),
    all.filter((r) => !SKIP.has(r.v)).length > TOP_N ? `상위 ${TOP_N}개만 보입니다` : '',
  ].filter(Boolean)
  return (
    <div className="mt-[1.75rem] flex min-h-0 flex-1 flex-col">
      <ul className="flex flex-1 flex-col justify-center gap-[1.6rem]">
        {rows.map((r, k) => {
          const p = pct(r.count, n)
          const lead = r.count === top && top > 0
          const rank = rows.findIndex((x) => x.count === r.count) + 1 // 같은 수면 같은 순위
          return (
            <li key={r.v} className="grid grid-cols-[3.25rem_minmax(0,22rem)_minmax(0,1fr)_8rem] items-center gap-[1.25rem]">
              <span
                className={`grid size-[3rem] place-items-center rounded-full text-[1.5rem] font-black tabular-nums ${
                  lead ? 'bg-[var(--gift)] text-[var(--surface-1)]' : 'bg-white/[0.08] text-[var(--text-secondary)]'
                }`}
              >
                {rank}
              </span>
              <span className={`truncate ${lead ? 'text-[2.25rem] font-black' : 'text-[1.875rem] font-semibold text-[var(--text-primary)]/85'}`}>
                {r.label}
              </span>
              <span className="relative h-[3rem]">
                <span className="absolute inset-0 rounded-[6px] bg-[var(--track)]" />
                <m.span
                  className="absolute inset-y-0 left-0 rounded-[6px]"
                  style={{ background: 'var(--series-a)', opacity: lead ? 1 : 0.45 }}
                  initial={{ width: 0 }}
                  animate={{ width: `${(r.count / max) * 100}%` }}
                  transition={{ duration: 0.9, delay: 0.15 + k * 0.08, ease: 'easeOut' }}
                />
              </span>
              <span className={`text-right tabular-nums ${lead ? 'text-[3rem] font-black text-[var(--gift)]' : 'text-[2.25rem] font-bold'}`}>
                <Num value={p} suffix="%" />
              </span>
            </li>
          )
        })}
      </ul>
      {notes.length > 0 && <p className="pt-[1rem] text-[1.125rem] text-[var(--text-secondary)]">{notes.join(', ')}</p>}
    </div>
  )
}

function BalanceBody({ q, st }: { q: Question; st?: QuestionStat }) {
  const [a, b] = q.options!
  const na = st?.counts[a.v] ?? 0
  const nb = st?.counts[b.v] ?? 0
  const n = na + nb
  const pa = pct(na, n)
  const pb = n ? 100 - pa : 0
  const verdict = n === 0 ? '' : na === nb ? '팽팽한 승부' : `${(na > nb ? a : b).label} 우세`
  return (
    <div className="mt-[1.5rem] flex min-h-0 flex-1 flex-col">
      <p className="text-[1.75rem] font-bold text-[var(--gift)]">밸런스 게임{verdict && `, ${verdict}`}</p>
      <div className="flex flex-1 flex-col justify-center">
      <div className="flex items-end justify-between gap-[2rem]">
        <BalanceSide label={a.label} value={pa} count={na} color="var(--series-a)" win={na > nb} />
        <span className="pb-[3rem] text-[2.5rem] font-black tracking-widest text-[var(--text-secondary)]">VS</span>
        <BalanceSide label={b.label} value={pb} count={nb} color="var(--series-b)" win={nb > na} right />
      </div>
      <div
        className="mt-[1.75rem] flex h-[3.5rem] w-full gap-[3px] overflow-hidden rounded-[8px] bg-[var(--track)]"
        role="img"
        aria-label={`${a.label} ${pa}%, ${b.label} ${pb}%, 응답 ${n}명`}
      >
        {n > 0 && (
          <>
            <m.div
              className="h-full"
              style={{ background: 'var(--series-a)' }}
              initial={{ width: '50%' }}
              animate={{ width: `${(na / n) * 100}%` }}
              transition={{ duration: 1, delay: 0.2, ease: 'easeOut' }}
            />
            <div className="h-full flex-1" style={{ background: 'var(--series-b)' }} />
          </>
        )}
      </div>
      </div>
    </div>
  )
}

function BalanceSide({
  label,
  value,
  count,
  color,
  win,
  right,
}: {
  label: string
  value: number
  count: number
  color: string
  win: boolean
  right?: boolean
}) {
  return (
    <div className={`min-w-0 flex-1 ${right ? 'text-right' : ''}`}>
      <p className={`leading-none font-black tabular-nums ${win ? 'text-[9rem]' : 'text-[6.5rem] text-[var(--text-primary)]/80'}`}>
        <Num value={value} suffix="%" />
      </p>
      <p className={`mt-[0.6rem] flex items-center gap-[0.6rem] text-[1.75rem] font-bold ${right ? 'justify-end' : ''}`}>
        <span className="inline-block size-[1rem] shrink-0 rounded-[3px]" style={{ background: color }} aria-hidden="true" />
        {label}
      </p>
      <p className="mt-[0.2rem] text-[1.125rem] text-[var(--text-secondary)] tabular-nums">{count.toLocaleString('ko-KR')}명</p>
    </div>
  )
}

// 첫 장: 누가 답했는지. 창업가, 투자사 비율 막대와 응답자를 설명하는 문항(f1, f2, i1)의 1위
function WhoCard({ stats }: { stats: Stats }) {
  const f = stats.versions.founder
  const iv = stats.versions.investor
  const nf = f?.n ?? 0
  const ni = iv?.n ?? 0
  const tot = nf + ni
  const topOf = (v: VersionId, qid: string, skip = new Set<string>()) => {
    const q = findQ(v, qid)
    const st = stats.versions[v]?.questions[qid]
    if (!st || st.n === 0) return null
    const r = q.options!.filter((o) => !skip.has(o.v)).map((o) => ({ label: o.short ?? o.label, c: st.counts[o.v] ?? 0 }))
    r.sort((a, b) => b.c - a.c)
    return r[0].c > 0 ? `${r[0].label} ${pct(r[0].c, st.n)}%` : null
  }
  const noInv = f?.questions.f2 ? pct(f.questions.f2.counts['아직 없음'] ?? 0, f.questions.f2.n) : 0
  const facts: Record<VersionId, string[]> = {
    founder: [topOf('founder', 'f1') ?? '', nf ? `아직 투자 전 ${noInv}%` : ''].filter(Boolean),
    investor: [topOf('investor', 'i1', new Set(['기타'])) ?? ''].filter(Boolean),
  }
  return (
    <>
      <div className="flex items-center gap-[0.9rem]">
        <span className="grid size-[3.5rem] shrink-0 place-items-center rounded-full bg-[var(--gift)] text-[var(--surface-1)]">
          <Users className="size-[2rem]" strokeWidth={2.25} aria-hidden="true" />
        </span>
        <span className="text-[2.5rem] leading-none font-black tracking-tight">참여 현황</span>
      </div>
      <h2 className="mt-[1.25rem] text-[2.75rem] leading-[1.2] font-bold tracking-tight">
        지금까지 <span className="text-[var(--gift)] tabular-nums">{tot.toLocaleString('ko-KR')}명</span>이 답했어요
      </h2>
      <div className="flex flex-1 flex-col justify-center">
      <div className="grid grid-cols-2 gap-[3rem]">
        {(['founder', 'investor'] as VersionId[]).map((v) => {
          const { word, sub, Icon } = HEAD[v]
          const n = v === 'founder' ? nf : ni
          return (
            <div key={v}>
              <p className="flex items-center gap-[0.7rem] text-[2rem] font-black">
                <Icon className="size-[2rem]" strokeWidth={2.25} aria-hidden="true" />
                {word}
              </p>
              <p className="mt-[0.2rem] text-[1rem] text-[var(--text-secondary)]">{sub}</p>
              <p className="mt-[0.6rem] text-[6rem] leading-none font-black tabular-nums">
                <Num value={n} suffix="명" />
              </p>
              <ul className="mt-[0.8rem] space-y-[0.25rem] text-[1.5rem] font-semibold text-[var(--text-primary)]/85">
                {facts[v].map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
      <div className="mt-[2.5rem] flex h-[1.5rem] w-full gap-[3px] overflow-hidden rounded-[6px] bg-[var(--track)]" aria-hidden="true">
        {tot > 0 && (
          <>
            <m.div
              className="h-full"
              style={{ background: 'var(--series-a)' }}
              initial={{ width: 0 }}
              animate={{ width: `${(nf / tot) * 100}%` }}
              transition={{ duration: 1, ease: 'easeOut' }}
            />
            <div className="h-full flex-1" style={{ background: 'var(--series-b)' }} />
          </>
        )}
      </div>
      </div>
    </>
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
            : 'text-[2.25rem] leading-none font-semibold tabular-nums text-[var(--text-primary)]/90'
        }
      >
        {value.toLocaleString('ko-KR')}
        <span className="ml-[0.2rem] text-[0.45em] font-medium text-[var(--text-secondary)]">명</span>
      </p>
    </div>
  )
}
