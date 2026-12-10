// 설문 문항 정의. 화면 문구와 시트에 적히는 값(v)을 함께 둔다.
// v는 apps-script/Code.js의 SPEC 허용값과 글자까지 같아야 한다(npm run check:spec으로 대조).
// v에는 쉼표를 쓰지 않는다(복수 응답을 쉼표로 이어 적기 때문).

export type VersionId = 'founder' | 'investor'

export type Option = {
  v: string // 시트에 적히는 값
  label: string // 화면 문구
  short?: string // 결과 화면용 짧은 이름(긴 보기만)
}

export type Question = {
  id: string
  type: 'single' | 'multi' | 'text'
  title: string
  help?: string
  options?: Option[]
  max?: number // 복수 선택 최대 개수
  exclusive?: string // 고르면 다른 보기가 풀리는 값(v)
  balance?: boolean // 두 카드 대결 화면
  placeholder?: string
  resultTitle?: string // 결과 화면 제목(짧게)
}

export type Version = {
  id: VersionId
  label: string // 시트 「버전」 열 값과 같다
  sub: string
  questions: Question[]
}

const o = (label: string, v: string = label, short?: string): Option => ({ v, label, short })

export const VERSIONS: Record<VersionId, Version> = {
  founder: {
    id: 'founder',
    label: '창업가',
    sub: '예비창업자 포함',
    questions: [
      {
        id: 'f1',
        type: 'single',
        title: '우리 회사는 지금 어느 단계인가요?',
        resultTitle: '회사 단계',
        options: [o('예비창업'), o('창업 3년 이내'), o('창업 3~7년'), o('창업 7년 이상')],
      },
      {
        id: 'f2',
        type: 'multi',
        title: '지금까지 받아 본 투자를 모두 골라 주세요',
        help: '해당하는 것을 모두 고른 뒤 다음을 누르세요',
        resultTitle: '받아 본 투자',
        exclusive: '아직 없음',
        options: [
          o('아직 없음'),
          o('엔젤투자자 또는 AC'),
          o('VC(시리즈 A 이상)'),
          o('TIPS 등 정부 매칭'),
        ],
      },
      {
        id: 'f3',
        type: 'multi',
        max: 2,
        title: '투자금 외에 초기투자사에게 가장 받고 싶은 도움은?',
        help: '최대 2개까지 고를 수 있어요',
        resultTitle: '투자금 외에 받고 싶은 도움',
        options: [
          o('후속투자 연결'),
          o('대기업 PoC와 판로 연결'),
          o('TIPS, LIPS 등 정부지원사업 연계', '정부지원사업 연계(TIPS/LIPS)'),
          o('해외 진출'),
          o('인재 채용'),
          o('법무, 세무, 특허', '법무/세무/특허'),
          o('사업모델 코칭'),
          o('동기 창업가 네트워크'),
        ],
      },
      {
        id: 'f4',
        type: 'single',
        title: '투자사를 고를 때 가장 중요하게 보는 것은?',
        resultTitle: '투자사를 고르는 기준',
        options: [
          o('투자 조건(기업가치, 지분)', '투자 조건(기업가치/지분)'),
          o('담당 심사역'),
          o('후속투자 실적'),
          o('포트폴리오 네트워크'),
          o('투자 속도'),
          o('업계 평판'),
        ],
      },
      {
        id: 'f5',
        type: 'single',
        title: '투자를 받는 과정에서 가장 답답했던 점은?',
        resultTitle: '투자 과정에서 답답했던 점',
        options: [
          o('누가 투자하는지 정보가 없음'),
          o('답이 늦음'),
          o('계약 조건이 부담됨'),
          o('서류와 실사 부담'),
          o('아직 경험 없음'),
        ],
      },
      {
        id: 'f6',
        type: 'single',
        balance: true,
        title: '둘 중 하나만 고른다면?',
        resultTitle: '어떤 투자자를 고를까',
        options: [o('기업가치를 높게 쳐 주는 투자자'), o('가치는 낮아도 실제로 돕는 투자자')],
      },
      {
        id: 'f7',
        type: 'text',
        title: '초기투자사에게 한 줄 남긴다면?',
        help: '안 써도 괜찮아요',
        placeholder: '하고 싶은 말을 적어 주세요',
      },
    ],
  },
  investor: {
    id: 'investor',
    label: '투자사 및 유관기관',
    sub: 'AC, VC, CVC, 엔젤투자자, 공공 및 지원기관',
    questions: [
      {
        id: 'i1',
        type: 'single',
        title: '어디에서 일하고 계신가요?',
        resultTitle: '소속',
        options: [
          o('창업기획자(AC)'),
          o('VC'),
          o('CVC'),
          o('엔젤투자자'),
          o('공공 및 지원기관'),
          o('기타'),
        ],
      },
      {
        id: 'i2',
        type: 'single',
        title: '2027년 초기투자 시장은 어떨까요?',
        resultTitle: '2027년 초기투자 시장 전망',
        options: [o('좋아질 것'), o('비슷할 것'), o('나빠질 것')],
      },
      {
        id: 'i3',
        type: 'multi',
        max: 2,
        title: '초기투자를 늘리는 데 가장 효과가 클 정책은?',
        help: '최대 2개까지 고를 수 있어요',
        resultTitle: '초기투자를 늘릴 정책',
        options: [
          o('모태펀드 초기 분야 출자 확대'),
          o('세제 혜택'),
          o('회수시장 활성화(M&A, 세컨더리)', '회수시장 활성화(M&A/세컨더리)', '회수시장(M&A, 세컨더리)'),
          o('투자 규제 합리화'),
          o('TIPS, LIPS 등 매칭 확대', 'TIPS/LIPS 등 매칭 확대'),
          o('개인투자조합 제도 개선'),
        ],
      },
      {
        id: 'i4',
        type: 'single',
        title: '지금 가장 큰 어려움은?',
        resultTitle: '지금 가장 큰 어려움',
        options: [
          o('펀드 결성(LP 확보)'),
          o('좋은 딜 찾기'),
          o('회수'),
          o('규제와 보고 부담'),
          o('인력'),
        ],
      },
      {
        id: 'i5',
        type: 'single',
        balance: true,
        title: '둘 중 하나만 고른다면?',
        resultTitle: '분산과 집중',
        options: [o('많은 기업에 소액 분산'), o('적은 기업에 집중 투자')],
      },
      {
        id: 'i6',
        type: 'single',
        title: 'KAIA가 가장 해 주었으면 하는 일은?',
        resultTitle: 'KAIA에 바라는 일',
        options: [
          o('정책 건의'),
          o('시장 통계와 정보'),
          o('교육'),
          o('네트워킹'),
          o('LP와 후속투자 연결'),
        ],
      },
      {
        id: 'i7',
        type: 'text',
        title: '정책에 한마디 한다면?',
        help: '안 써도 괜찮아요',
        placeholder: '바라는 점을 적어 주세요',
      },
    ],
  },
}

export const VERSION_ORDER: VersionId[] = ['founder', 'investor']

export const TEXT_MAX = 200
