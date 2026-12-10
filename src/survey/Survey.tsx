import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, LazyMotion, domAnimation, m, useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { submitSurvey, type Answers } from '@/api'
import { OTHER_MAX, TEXT_MAX, VERSIONS, VERSION_ORDER, type Question, type VersionId } from '@/questions'
import { getClientId, loadDone, saveDone, type DoneRecord } from '@/storage'
import {
  CONSENT_LABEL,
  CONSENT_NOTICE,
  EMAIL_MAX,
  EMAIL_RE,
  NAME_MAX,
  ORG_MAX,
  OUTREACH_PITCH,
  OUTREACH_TITLE,
  type Newsletter,
} from '@/newsletter'

// 단일 선택 자동 넘김 전에 선택 표시를 보여 주는 시간
const AUTO_ADVANCE_MS = 400

type NlForm = { consent: boolean; name: string; org: string; email: string }
const EMPTY_NL: NlForm = { consent: false, name: '', org: '', email: '' }

type Phase = 'intro' | 'question' | 'newsletter' | 'sending' | 'error' | 'done'

export default function Survey() {
  const [done, setDone] = useState<DoneRecord | null>(() => loadDone())
  const [phase, setPhase] = useState<Phase>(() => (loadDone() ? 'done' : 'intro'))
  const [version, setVersion] = useState<VersionId | null>(null)
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [answers, setAnswers] = useState<Answers>({})
  const [celebrate, setCelebrate] = useState(false)
  const [nl, setNl] = useState<NlForm>(EMPTY_NL)
  const [subscribed, setSubscribed] = useState(false)
  // 연락처는 화면 메모리에만 둔다(localStorage에 저장하지 않음). 재전송용으로만 보관
  const lastNewsletter = useRef<Newsletter | null>(null)
  const honeypot = useRef<HTMLInputElement>(null)
  const reduce = useReducedMotion()
  const timer = useRef<number | undefined>(undefined)
  // 자동 넘김 예약이 걸린 문항 id. 같은 문항에서 두 번 넘어가지 않게 넘길 때 비운다
  const pending = useRef<string | null>(null)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const questions = version ? VERSIONS[version].questions : []
  const q: Question | undefined = questions[step]
  const total = questions.length

  // 이미 답한 문항에 다시 들어오면(뒤로 가기 등) 자동으로 넘기지 않고 「다음」 버튼으로 진행한다
  const [revisit, setRevisit] = useState(false)
  const goTo = useCallback(
    (next: number, d: number) => {
      setDir(d)
      setStep(next)
      const nq = questions[next]
      setRevisit(!!nq && answers[nq.id] !== undefined)
    },
    [questions, answers],
  )

  const start = (v: VersionId) => {
    setVersion(v)
    setAnswers({})
    setNl(EMPTY_NL)
    setDir(1)
    setStep(0)
    setRevisit(false)
    setPhase('question')
  }

  const back = useCallback(() => {
    window.clearTimeout(timer.current)
    pending.current = null
    if (phase === 'newsletter') {
      setDir(-1)
      setStep(total - 1)
      setRevisit(true)
      setPhase('question')
      return
    }
    if (phase !== 'question') return
    if (step === 0) {
      setDir(-1)
      setPhase('intro')
      return
    }
    goTo(step - 1, -1)
  }, [phase, step, total, goTo])

  const send = useCallback(
    async (finalAnswers: Answers, newsletter: Newsletter | null) => {
      if (!version) return
      lastNewsletter.current = newsletter
      setPhase('sending')
      try {
        const r = await submitSurvey({
          version,
          clientId: getClientId(),
          answers: cleanAnswers(VERSIONS[version].questions, finalAnswers),
          website: honeypot.current?.value ?? '',
          ...(newsletter ? { newsletter } : {}),
        })
        const rec: DoneRecord = { no: r.no, submittedAt: r.submittedAt, version }
        saveDone(rec)
        setDone(rec)
        setCelebrate(!r.duplicate)
        setSubscribed(!!newsletter && !r.duplicate)
        lastNewsletter.current = null
        setNl(EMPTY_NL)
        setPhase('done')
      } catch {
        setPhase('error')
      }
    },
    [version],
  )

  const next = useCallback(
    (_a: Answers = answers) => {
      if (!q) return
      if (step + 1 < total) goTo(step + 1, 1)
      else {
        // 문항 7개 뒤 마지막 단계: 투자 연계 사업 안내 신청(선택)
        setDir(1)
        setPhase('newsletter')
      }
    },
    [answers, q, step, total, goTo],
  )

  // 화면 전환 중 사라지는 문항을 누른 경우를 막으려고 문항 id를 함께 받는다
  const isCurrent = (qid: string, value: string) =>
    !!q && q.id === qid && !!q.options?.some((o) => o.v === value)

  const pickSingle = (qid: string, value: string) => {
    if (!q || !isCurrent(qid, value)) return
    window.clearTimeout(timer.current)
    if (q.other && value === q.other) {
      // 「기타」는 입력 칸을 열고 자동으로 넘어가지 않는다(「다음」 버튼으로 진행)
      setAnswers({ ...answers, [q.id]: value })
      return
    }
    const a = { ...answers, [q.id]: value }
    if (q.other) delete a[`${q.id}_etc`]
    setAnswers(a)
    if (revisit) return // 다시 본 문항은 「다음」 버튼으로 진행
    // 체크와 테두리가 보이도록 AUTO_ADVANCE_MS 머문 뒤 넘긴다. 머무는 동안 다시 고르면 타이머를 새로 건다
    pending.current = q.id
    const qid0 = q.id
    timer.current = window.setTimeout(() => {
      if (pending.current !== qid0) return
      pending.current = null
      next(a)
    }, AUTO_ADVANCE_MS)
  }

  const toggleMulti = (qid: string, value: string) => {
    if (!q || !isCurrent(qid, value)) return
    const cur = (answers[q.id] as string[] | undefined) ?? []
    let nextVals: string[]
    if (cur.includes(value)) {
      nextVals = cur.filter((x) => x !== value)
    } else if (q.exclusive && value === q.exclusive) {
      nextVals = [value]
    } else {
      nextVals = cur.filter((x) => x !== q.exclusive)
      if (q.max && nextVals.length >= q.max) return // 최대 개수에 닿으면 더 고르지 않음
      nextVals = [...nextVals, value]
    }
    const a = { ...answers, [q.id]: nextVals }
    if (q.other && !nextVals.includes(q.other)) delete a[`${q.id}_etc`]
    setAnswers(a)
  }

  const setOther = (value: string) => {
    if (!q) return
    setAnswers({ ...answers, [`${q.id}_etc`]: value.slice(0, OTHER_MAX) })
  }

  const setText = (value: string) => {
    if (!q) return
    setAnswers({ ...answers, [q.id]: value.slice(0, TEXT_MAX) })
  }

  // 키보드: 숫자로 보기 고르기, Enter로 다음
  useEffect(() => {
    if (phase !== 'question' || !q) return
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return
      const target = e.target as HTMLElement
      const typing = target.tagName === 'TEXTAREA' || target.tagName === 'INPUT'
      if (typing) return
      if (q.options && /^[1-9]$/.test(e.key)) {
        const opt = q.options[Number(e.key) - 1]
        if (!opt) return
        e.preventDefault()
        if (q.type === 'single') pickSingle(q.id, opt.v)
        else toggleMulti(q.id, opt.v)
      } else if (e.key === 'Enter' && target.tagName !== 'BUTTON') {
        const cur = answers[q.id]
        const ready = q.type === 'multi' ? Array.isArray(cur) && cur.length > 0 : !!q.other && cur === q.other
        if (ready) {
          e.preventDefault()
          next()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const progressValue =
    phase === 'newsletter' ? 100 : phase === 'question' && total ? ((step + 1) / total) * 100 : 0

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-5 pb-8 sm:px-8">
      {/* 허니팟: 사람에게는 보이지 않는 칸. 값이 있으면 서버가 거부한다 */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          웹사이트
          <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <header className="flex h-16 items-center gap-3 pt-2">
        {phase === 'question' || phase === 'newsletter' ? (
          <>
            <Button
              variant="ghost"
              size="icon-lg"
              onClick={back}
              aria-label="이전 문항으로"
              className="-ml-2 rounded-full text-foreground"
            >
              <ArrowLeft className="size-5" />
            </Button>
            <Progress
              value={progressValue}
              aria-label={phase === 'newsletter' ? '마지막 단계' : `${total}문항 중 ${step + 1}번째`}
              className="h-1.5 flex-1 bg-muted [&>[data-slot=progress-indicator]]:bg-teal [&>[data-slot=progress-indicator]]:duration-500"
            />
            <span className="min-w-12 text-right text-sm tabular-nums whitespace-nowrap text-muted-foreground">
              {phase === 'newsletter' ? '마지막 단계' : `${step + 1} / ${total}`}
            </span>
          </>
        ) : (
          <Wordmark />
        )}
      </header>

      <main className="relative flex flex-1 flex-col">
        <LazyMotion features={domAnimation} strict>
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          {phase === 'intro' && (
            <Slide key="intro" dir={dir} reduce={!!reduce}>
              <Intro onStart={start} />
            </Slide>
          )}
          {phase === 'question' && q && (
            <Slide key={`${version}-${q.id}`} dir={dir} reduce={!!reduce}>
              <QuestionView
                q={q}
                index={step}
                value={answers[q.id]}
                otherText={(answers[`${q.id}_etc`] as string | undefined) ?? ''}
                onOther={setOther}
                onSingle={pickSingle}
                onToggle={toggleMulti}
                onText={setText}
                onNext={() => next()}
                isLast={false}
                revisit={revisit}
              />
            </Slide>
          )}
          {phase === 'newsletter' && (
            <Slide key="newsletter" dir={dir} reduce={!!reduce}>
              <NewsletterStep
                pitch={version ? OUTREACH_PITCH[version] : ''}
                form={nl}
                onChange={setNl}
                onSubmit={(n) => void send(answers, n)}
              />
            </Slide>
          )}
          {phase === 'sending' && (
            <Slide key="sending" dir={1} reduce={!!reduce}>
              <div className="flex flex-1 flex-col items-center justify-center gap-4 py-24" role="status">
                <LoaderCircle className="size-8 animate-spin text-teal" aria-hidden="true" />
                <p className="text-lg font-medium">응답을 보내는 중입니다</p>
              </div>
            </Slide>
          )}
          {phase === 'error' && (
            <Slide key="error" dir={1} reduce={!!reduce}>
              <div className="flex flex-1 flex-col justify-center gap-6 py-16" role="alert">
                <div className="space-y-2">
                  <h1 className="text-2xl font-bold">응답을 보내지 못했습니다</h1>
                  <p className="text-muted-foreground">
                    네트워크가 불안정할 수 있습니다. 잠시 뒤 다시 눌러 주세요. 계속 안 되면 부스 직원에게 알려 주세요.
                  </p>
                </div>
                <Button size="lg" className="h-14 rounded-xl text-base" onClick={() => void send(answers, lastNewsletter.current)}>
                  다시 보내기
                </Button>
              </div>
            </Slide>
          )}
          {phase === 'done' && done && (
            <Slide key="done" dir={1} reduce={!!reduce}>
              <Done record={done} celebrate={celebrate} subscribed={subscribed} />
            </Slide>
          )}
        </AnimatePresence>
        </LazyMotion>
      </main>
    </div>
  )
}

function Wordmark() {
  return (
    <p className="text-sm font-semibold tracking-tight text-foreground">
      KAIA <span className="font-normal text-muted-foreground">BOLD 2026 부스</span>
    </p>
  )
}

function Slide({
  children,
  dir,
  reduce,
}: {
  children: React.ReactNode
  dir: number
  reduce: boolean
}) {
  const offset = reduce ? 0 : 28
  return (
    <m.section
      className="flex flex-1 flex-col"
      initial={{ opacity: 0, x: dir * offset }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -dir * offset }}
      transition={{ duration: reduce ? 0.01 : 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </m.section>
  )
}

function Intro({ onStart }: { onStart: (v: VersionId) => void }) {
  return (
    <div className="flex flex-1 flex-col pt-10 sm:pt-16">
      <h1 className="text-[2rem] leading-[1.2] font-bold tracking-tight sm:text-4xl">
        1분 설문 참여하고
        <br />
        <span className="text-teal-deep">선물</span> 받아 가세요
      </h1>
      <p className="mt-4 text-base text-muted-foreground">
        설문 응답은 익명 통계로만 씁니다. 사업 안내를 원하실 때만 연락처를 따로 받습니다.
      </p>

      <h2 className="mt-12 text-sm font-semibold text-muted-foreground" id="who">
        어느 쪽이신가요?
      </h2>
      <div className="mt-3 flex flex-col gap-3" role="group" aria-labelledby="who">
        {VERSION_ORDER.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => onStart(id)}
            className="group flex min-h-20 w-full items-center justify-between gap-4 rounded-2xl border border-border bg-card px-5 py-4 text-left transition-colors hover:border-teal focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:bg-teal-soft"
          >
            <span>
              <span className="block text-lg font-semibold">{VERSIONS[id].label}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{VERSIONS[id].sub}</span>
            </span>
            <ArrowRight
              className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-teal-deep"
              aria-hidden="true"
            />
          </button>
        ))}
      </div>

      <p className="mt-auto pt-12 text-xs text-muted-foreground">
        (사)초기투자액셀러레이터협회 KAIA
      </p>
    </div>
  )
}

function QuestionView({
  q,
  index,
  value,
  otherText,
  onOther,
  onSingle,
  onToggle,
  onText,
  onNext,
  isLast,
  revisit,
}: {
  q: Question
  index: number
  value: string | string[] | undefined
  otherText: string
  onOther: (v: string) => void
  onSingle: (qid: string, v: string) => void
  onToggle: (qid: string, v: string) => void
  onText: (v: string) => void
  onNext: () => void
  isLast: boolean
  revisit: boolean
}) {
  const headingId = `q-${q.id}`
  const helpId = `q-${q.id}-help`
  const selected = Array.isArray(value) ? value : value ? [value] : []
  const atMax = q.type === 'multi' && !!q.max && selected.length >= q.max
  const otherOn = !!q.other && selected.includes(q.other)
  const showNext = q.type === 'multi' || otherOn || (q.type === 'single' && revisit && selected.length > 0)
  // 단일 선택 안내 줄. 기타(직접 입력)가 있는 문항과 다시 본 문항은 자동으로 넘어가지 않으므로 앞 문장만
  const help =
    q.help ??
    (q.type !== 'single'
      ? undefined
      : q.balance
        ? revisit
          ? '둘 중 하나를 골라 주세요'
          : '둘 중 하나를 누르면 바로 넘어가요'
        : q.other || revisit
          ? '하나만 골라 주세요'
          : '하나만 골라 주세요. 고르면 바로 다음으로 넘어가요')

  return (
    <div className="flex flex-1 flex-col pt-6 sm:pt-10">
      <p className="text-sm font-semibold text-teal-deep">
        {q.balance ? '⚖️ 밸런스 게임' : `Q${index + 1}`}
      </p>
      <h1 id={headingId} className="mt-2 text-2xl leading-snug font-bold tracking-tight sm:text-[1.75rem]">
        {q.title}
      </h1>
      {help && (
        <p id={helpId} className="mt-2 text-sm text-muted-foreground">
          {help}
          {q.type === 'multi' && q.max ? (
            <span className="ml-1 tabular-nums" aria-live="polite">
              ({selected.length}/{q.max})
            </span>
          ) : null}
        </p>
      )}

      {q.type === 'text' ? (
        <TextAnswer q={q} value={(value as string) ?? ''} onText={onText} onNext={onNext} headingId={headingId} isLast={isLast} />
      ) : q.balance ? (
        <>
          <Balance q={q} selected={selected[0]} onPick={onSingle} headingId={headingId} helpId={help ? helpId : undefined} />
          {showNext && (
            <div className="sticky bottom-0 mt-auto bg-gradient-to-t from-background via-background pt-6 pb-1">
              <Button size="lg" className="h-14 w-full rounded-xl text-base" onClick={onNext}>
                다음
              </Button>
            </div>
          )}
        </>
      ) : (
        <>
          <div
            className="mt-7 flex flex-col gap-2.5"
            role={q.type === 'single' ? 'radiogroup' : 'group'}
            aria-labelledby={headingId}
            aria-describedby={help ? helpId : undefined}
          >
            {q.options!.map((opt, i) => {
              const on = selected.includes(opt.v)
              const disabled = q.type === 'multi' && !on && atMax && opt.v !== q.exclusive
              return (
                <button
                  key={opt.v}
                  type="button"
                  role={q.type === 'single' ? 'radio' : 'checkbox'}
                  aria-checked={on}
                  aria-disabled={disabled || undefined}
                  onClick={() => (q.type === 'single' ? onSingle(q.id, opt.v) : onToggle(q.id, opt.v))}
                  className={cn(
                    'flex min-h-14 w-full items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left text-[1.0625rem] transition-[border-color,background-color,opacity] duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                    on ? 'border-teal bg-teal-soft font-semibold shadow-[inset_0_0_0_1px_var(--brand-teal)]' : 'border-border hover:border-[#9fb3c8]',
                    disabled && 'opacity-45',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'hidden size-6 shrink-0 items-center justify-center rounded-md border text-xs tabular-nums sm:flex',
                      on ? 'border-teal bg-teal text-white' : 'border-input text-muted-foreground',
                    )}
                  >
                    {i + 1}
                  </span>
                  <span className="flex-1">{opt.label}</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex size-6 shrink-0 items-center justify-center rounded-full transition-opacity',
                      on ? 'bg-teal text-white opacity-100' : 'opacity-0',
                    )}
                  >
                    <Check className="size-4" strokeWidth={3} />
                  </span>
                </button>
              )
            })}
          </div>
          {otherOn && (
            <div className="mt-3">
              <label htmlFor={`${q.id}-etc`} className="text-sm font-medium text-muted-foreground">
                기타 내용 (선택)
              </label>
              <div className="relative mt-1.5">
                <input
                  id={`${q.id}-etc`}
                  type="text"
                  autoFocus
                  value={otherText}
                  maxLength={OTHER_MAX}
                  onChange={(e) => onOther(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) onNext()
                  }}
                  enterKeyHint={isLast ? 'send' : 'next'}
                  placeholder="직접 적어 주세요"
                  autoComplete="off"
                  className="h-13 w-full rounded-xl border border-input bg-card px-4 pr-16 text-[1.0625rem] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
                <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-xs tabular-nums text-muted-foreground">
                  {otherText.length}/{OTHER_MAX}
                </span>
              </div>
            </div>
          )}
          {showNext && (
            <div className="sticky bottom-0 mt-auto bg-gradient-to-t from-background via-background pt-6 pb-1">
              <Button
                size="lg"
                className="h-14 w-full rounded-xl text-base"
                disabled={selected.length === 0}
                onClick={onNext}
              >
                {isLast ? '제출하기' : '다음'}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Balance({
  q,
  selected,
  onPick,
  headingId,
  helpId,
}: {
  q: Question
  selected: string | undefined
  onPick: (qid: string, v: string) => void
  headingId: string
  helpId?: string
}) {
  const [a, b] = q.options!
  const card = (opt: { v: string; label: string }, side: 'a' | 'b', key: string) => {
    const on = selected === opt.v
    return (
      <button
        key={opt.v}
        type="button"
        role="radio"
        aria-checked={on}
        onClick={() => onPick(q.id, opt.v)}
        className={cn(
          'relative flex min-h-36 flex-1 flex-col justify-between rounded-2xl p-5 text-left transition-[transform,background-color,box-shadow] duration-200 focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.98] sm:min-h-52',
          // 두 카드는 같은 채도, 비슷한 명도의 진한 바탕 + 흰 글자(흰 글자 대비 A 4.92:1, B 4.90:1).
          // 결과 화면 막대 A #1FA3A3, B #DB8236과 같은 색상(hue)을 한 단계 진하게 쓴다
          side === 'a' ? 'bg-[#177D7D]' : 'bg-[#A85E1F]',
          'text-white',
          on && (side === 'a' ? 'ring-4 ring-[#177D7D]/35 ring-offset-2 ring-offset-background' : 'ring-4 ring-[#A85E1F]/35 ring-offset-2 ring-offset-background'),
        )}
      >
        <span className="text-xs font-semibold tracking-widest text-white/80">{key}</span>
        <span className="mt-6 text-xl leading-snug font-bold">{opt.label}</span>
        {on && (
          <span
            className={cn(
              'absolute top-4 right-4 flex size-7 items-center justify-center rounded-full bg-white',
              side === 'a' ? 'text-[#177D7D]' : 'text-[#A85E1F]',
            )}
          >
            <Check className="size-4" strokeWidth={3} aria-hidden="true" />
          </span>
        )}
      </button>
    )
  }
  return (
    <div className="mt-7 flex flex-col items-stretch gap-3 sm:flex-row" role="radiogroup" aria-labelledby={headingId} aria-describedby={helpId}>
      {card(a, 'a', 'A')}
      <div className="flex items-center justify-center" aria-hidden="true">
        <span className="text-sm font-black tracking-widest text-muted-foreground">VS</span>
      </div>
      {card(b, 'b', 'B')}
    </div>
  )
}

function TextAnswer({
  q,
  value,
  onText,
  onNext,
  headingId,
  isLast,
}: {
  q: Question
  value: string
  onText: (v: string) => void
  onNext: () => void
  headingId: string
  isLast: boolean
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  return (
    <div className="mt-7 flex flex-1 flex-col">
      <Textarea
        ref={ref}
        value={value}
        onChange={(e) => onText(e.target.value)}
        maxLength={TEXT_MAX}
        rows={4}
        placeholder={q.placeholder}
        aria-labelledby={headingId}
        className="min-h-32 rounded-xl border-input bg-card px-4 py-3 text-[1.0625rem] md:text-[1.0625rem]"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onNext()
        }}
      />
      <p className="mt-2 text-right text-xs tabular-nums text-muted-foreground">
        {value.length}/{TEXT_MAX}
      </p>
      <div className="sticky bottom-0 mt-auto flex gap-3 bg-gradient-to-t from-background via-background pt-6 pb-1">
        <Button
          variant="outline"
          size="lg"
          className="h-14 flex-1 rounded-xl text-base"
          onClick={() => {
            onText('')
            onNext()
          }}
        >
          {isLast ? '건너뛰고 제출' : '건너뛰기'}
        </Button>
        <Button size="lg" className="h-14 flex-[1.4] rounded-xl text-base" onClick={onNext} disabled={!value.trim()}>
          {isLast ? '제출하기' : '다음'}
        </Button>
      </div>
    </div>
  )
}

function NewsletterStep({
  pitch,
  form,
  onChange,
  onSubmit,
}: {
  pitch: string
  form: NlForm
  onChange: (f: NlForm) => void
  onSubmit: (n: Newsletter | null) => void
}) {
  const [tried, setTried] = useState(false)
  const name = form.name.trim()
  const org = form.org.trim()
  const email = form.email.trim()
  const errors = {
    name: !name ? '성함을 적어 주세요' : '',
    org: !org ? '소속을 적어 주세요' : '',
    email: !email ? '이메일을 적어 주세요' : !EMAIL_RE.test(email) ? '이메일 주소 형식을 확인해 주세요' : '',
  }
  const valid = !errors.name && !errors.org && !errors.email
  const set = (k: keyof NlForm, v: string | boolean) => onChange({ ...form, [k]: v })

  const apply = () => {
    setTried(true)
    if (!form.consent || !valid) {
      const first = !errors.name ? (!errors.org ? 'nl-email' : 'nl-org') : 'nl-name'
      document.getElementById(first)?.focus()
      return
    }
    onSubmit({ consent: true, name, org, email })
  }

  const field = (id: 'name' | 'org' | 'email', label: string, max: number, extra: React.InputHTMLAttributes<HTMLInputElement>) => {
    const err = tried ? errors[id] : ''
    return (
      <div>
        <label htmlFor={`nl-${id}`} className="text-sm font-medium">
          {label}
        </label>
        <input
          id={`nl-${id}`}
          value={form[id]}
          maxLength={max}
          onChange={(e) => set(id, e.target.value)}
          aria-invalid={!!err || undefined}
          aria-describedby={err ? `nl-${id}-err` : undefined}
          className="mt-1.5 h-12 w-full rounded-xl border border-input bg-card px-4 text-[1.0625rem] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20"
          {...extra}
        />
        {err && (
          <p id={`nl-${id}-err`} className="mt-1 text-sm text-destructive">
            {err}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col pt-6 sm:pt-10">
      <p className="text-sm font-semibold text-teal-deep">선택</p>
      <h1 id="nl-title" className="mt-2 text-2xl leading-snug font-bold tracking-tight sm:text-[1.75rem]">
        {OUTREACH_TITLE}
      </h1>
      {pitch && <p className="mt-3 text-[0.9375rem] leading-relaxed font-medium text-foreground/90">{pitch}</p>}
      <p className="mt-2 text-sm text-muted-foreground">신청하지 않아도 설문은 그대로 제출됩니다.</p>

      <dl className="mt-6 space-y-1.5 rounded-xl bg-muted/60 px-4 py-3.5 text-[0.8125rem] leading-relaxed">
        {CONSENT_NOTICE.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[6.5rem_1fr] gap-2">
            <dt className="text-muted-foreground">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      <label className="mt-5 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
        <input
          type="checkbox"
          checked={form.consent}
          onChange={(e) => {
            set('consent', e.target.checked)
            if (!e.target.checked) setTried(false)
          }}
          className="size-5 shrink-0 accent-[var(--brand-teal-deep)]"
        />
        <span className="text-[0.9375rem] font-medium">{CONSENT_LABEL}</span>
      </label>
      {tried && !form.consent && <p className="mt-1 text-sm text-destructive">신청하려면 동의에 체크해 주세요</p>}

      {form.consent && (
        <div className="mt-5 space-y-4" role="group" aria-labelledby="nl-title">
          {field('name', '성함', NAME_MAX, { autoComplete: 'name', autoFocus: true })}
          {field('org', '소속', ORG_MAX, { autoComplete: 'organization' })}
          {field('email', '이메일', EMAIL_MAX, {
            type: 'email',
            inputMode: 'email',
            autoComplete: 'email',
            placeholder: 'name@example.com',
            onKeyDown: (e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) apply()
            },
          })}
        </div>
      )}

      {/* 입력 칸이 많아 화면 아래 고정 대신 흐름 끝에 둔다(휴대폰 자판이 칸을 가리지 않게) */}
      <div className="mt-auto flex flex-col gap-2.5 pt-8 pb-1">
        <Button size="lg" className="h-14 w-full rounded-xl text-base" onClick={apply} disabled={!form.consent}>
          신청하고 제출
        </Button>
        <Button variant="outline" size="lg" className="h-14 w-full rounded-xl text-base" onClick={() => onSubmit(null)}>
          신청 없이 제출
        </Button>
      </div>
    </div>
  )
}

function formatTime(s: string) {
  // "2026-12-15 14:03:27" -> "12월 15일 14:03"
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(s)
  if (!m) return s
  return `${Number(m[2])}월 ${Number(m[3])}일 ${m[4]}:${m[5]}`
}

function Done({ record, celebrate, subscribed }: { record: DoneRecord; celebrate: boolean; subscribed: boolean }) {
  const reduce = useReducedMotion()
  const fired = useRef(false)
  const no = useMemo(() => String(record.no).padStart(3, '0'), [record.no])

  useEffect(() => {
    if (!celebrate || reduce || fired.current) return
    fired.current = true
    void import('canvas-confetti').then(({ default: confetti }) => {
      confetti({
        particleCount: 70,
        spread: 70,
        startVelocity: 38,
        origin: { y: 0.35 },
        colors: ['#182B52', '#28ACAC', '#7FCACA'],
        disableForReducedMotion: true,
        scalar: 0.9,
      })
    })
  }, [celebrate, reduce])

  return (
    <div className="flex flex-1 flex-col items-center pt-10 text-center sm:pt-16">
      <span className="flex size-12 items-center justify-center rounded-full bg-teal text-white">
        <Check className="size-6" strokeWidth={3} aria-hidden="true" />
      </span>
      <h1 className="mt-5 text-2xl font-bold">참여해 주셔서 감사합니다</h1>
      <p className="mt-2 text-muted-foreground">이 화면을 부스 직원에게 보여 주세요</p>

      <div className="mt-10 w-full rounded-3xl bg-primary px-6 py-9 text-primary-foreground" aria-live="polite">
        <p className="text-sm font-medium text-white/70">응답 번호</p>
        <p className="mt-1 text-7xl font-extrabold tracking-tight tabular-nums sm:text-8xl">
          <span className="sr-only">No. </span>
          <span aria-hidden="true" className="mr-1 align-top text-3xl font-bold text-teal sm:text-4xl">
            No.
          </span>
          {no}
        </p>
        <p className="mt-4 text-lg tabular-nums text-white/85">{formatTime(record.submittedAt)} 제출</p>
      </div>

      <p className="mt-8 text-sm text-muted-foreground">
        {VERSIONS[record.version].label} 응답이 저장되었습니다. 이 기기에서는 한 번만 참여할 수 있습니다.
      </p>
      {subscribed && <p className="mt-2 text-sm text-muted-foreground">투자 연계 사업 안내 신청도 접수했습니다.</p>}
    </div>
  )
}

/** 보내기 전 정리: 「기타」를 고르지 않은 문항의 입력은 빼고, 입력은 앞뒤 공백을 지운다 */
function cleanAnswers(questions: Question[], a: Answers): Answers {
  const out: Answers = {}
  for (const q of questions) {
    const v = a[q.id]
    if (v !== undefined) out[q.id] = v
    if (q.other) {
      const picked = Array.isArray(v) ? v.includes(q.other) : v === q.other
      const etc = typeof a[`${q.id}_etc`] === 'string' ? (a[`${q.id}_etc`] as string).trim() : ''
      if (picked && etc) out[`${q.id}_etc`] = etc
    }
  }
  return out
}
