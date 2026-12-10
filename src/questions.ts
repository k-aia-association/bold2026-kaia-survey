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
  other?: string // 고르면 직접 입력 칸이 열리는 값(v). 입력은 answers[id + '_etc']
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
        title: '지금까지 투자받은 곳은?',
        help: '해당하는 곳을 모두 골라 주세요',
        resultTitle: '투자받은 곳',
        exclusive: '아직 없음',
        other: '기타',
        options: [
          o('아직 없음'),
          o('창업기획자(AC)'),
          o('벤처투자회사(VC)'),
          o('기업형 벤처투자회사(CVC)'),
          o('엔젤투자자'),
          o('기타(직접 입력)', '기타', '기타'),
        ],
      },
      {
        id: 'f3',
        type: 'multi',
        max: 2,
        title: '초기투자사에게 투자금 말고 가장 받고 싶은 도움은?',
        help: '최대 2개까지 고를 수 있어요',
        resultTitle: '투자금 말고 받고 싶은 도움',
        options: [
          o('후속 투자자 연결'),
          o('고객 연결(판로, PoC)', '고객 연결(판로/PoC)'),
          o('사업 파트너 연결'),
          o('멘토링과 코칭'),
          o('창업가 네트워킹'),
          o('홍보와 언론 연결'),
          o('법무, 세무 등 경영지원', '법무/세무 등 경영지원'),
          o('사무공간과 인프라'),
          o('정부지원사업 연계(TIPS, LIPS)', '정부지원사업 연계(TIPS/LIPS)', '정부지원사업(TIPS, LIPS)'),
          o('해외 진출'),
        ],
      },
      {
        id: 'f4',
        type: 'single',
        title: '투자사를 고를 때 가장 중요한 것은?',
        resultTitle: '투자사를 고르는 기준',
        options: [
          o('투자 조건(기업가치, 계약 조건)', '투자 조건(기업가치/계약 조건)'),
          o('투자 후 지원(보육, 네트워크)', '투자 후 지원(보육/네트워크)'),
          o('후속투자 여력'),
          o('산업 전문성'),
          o('담당 심사역과의 신뢰'),
          o('평판과 이름값'),
          o('결정 속도'),
        ],
      },
      {
        id: 'f5',
        type: 'single',
        title: '투자 과정에서 가장 답답했던 점은?',
        resultTitle: '투자 과정에서 답답했던 점',
        options: [
          o('투자자 찾기(정보 부족)'),
          o('답이 늦음'),
          o('기업가치 협상'),
          o('계약 조건(연대책임 등)'),
          o('서류와 실사 부담'),
          o('투자 후 보고와 간섭'),
          o('아직 경험 없음'),
        ],
      },
      {
        id: 'f6',
        type: 'single',
        balance: true,
        title: '둘 중 하나만 고른다면?',
        resultTitle: '이름값과 투자금',
        options: [o('유명 투자사의 작은 투자'), o('덜 알려진 투자사의 큰 투자')],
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
    sub: 'AC, VC, CVC, 엔젤투자자, 공공기관과 창업지원기관',
    questions: [
      {
        id: 'i1',
        // 창업기획자와 벤처투자회사 등 여러 라이선스를 함께 가질 수 있어 복수 선택
        type: 'multi',
        title: '어디에서 일하고 계신가요?',
        help: '해당하는 것을 모두 골라 주세요',
        resultTitle: '소속',
        other: '기타',
        options: [
          o('창업기획자(AC)'),
          o('벤처투자회사(VC)'),
          o('기업형 벤처투자회사(CVC)'),
          o('엔젤투자자'),
          o('공공기관과 창업지원기관'),
          o('기타(직접 입력)', '기타', '기타'),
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
        title: '초기투자를 늘리는 데 가장 효과적인 정책은?',
        help: '최대 2개까지 고를 수 있어요',
        resultTitle: '초기투자를 늘릴 정책',
        options: [
          o('정책 출자 확대(모태펀드 초기 분야)', undefined, '정책 출자 확대(모태펀드)'),
          o('민간 출자 확대(연기금, 기업, 금융기관)', '민간 출자 확대(연기금/기업/금융기관)', '민간 출자 확대'),
          o('투자 규제 합리화(투자의무, 행위제한)', '투자 규제 합리화(투자의무/행위제한)', '투자 규제 합리화'),
          o('매칭 지원 확대(TIPS, LIPS)', '매칭 지원 확대(TIPS/LIPS)'),
          o('회수시장 활성화(세컨더리, M&A)', '회수시장 활성화(세컨더리/M&A)', '회수시장 활성화'),
          o('세제 혜택(투자자, 출자자)', '세제 혜택(투자자/출자자)'),
          o('운용사 관리보수와 운영비 현실화', undefined, '관리보수, 운영비 현실화'),
        ],
      },
      {
        id: 'i4',
        type: 'single',
        title: '지금 초기투자 생태계의 가장 큰 병목은?',
        resultTitle: '초기투자 생태계의 병목',
        options: [
          o('좋은 딜 부족'),
          o('초기 투자 재원(펀드 결성)'),
          o('후속투자 단절'),
          o('회수'),
          o('규제와 행정 부담'),
          o('전문 인력'),
        ],
      },
      {
        id: 'i5',
        type: 'single',
        balance: true,
        title: '초기투자에서 더 중요한 것은?',
        resultTitle: '팀과 시장',
        options: [o('창업팀'), o('시장')],
      },
      {
        id: 'i6',
        type: 'single',
        title: 'KAIA가 가장 해 주었으면 하는 일은?',
        resultTitle: 'KAIA에 바라는 일',
        other: '기타',
        options: [
          o('정책 건의'),
          o('시장 통계와 정보'),
          o('교육'),
          o('네트워킹'),
          o('LP와 후속투자 연결'),
          o('기타(직접 입력)', '기타', '기타'),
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
export const OTHER_MAX = 50
