# BOLD 2026 KAIA 부스 설문

BOLD 2026(2026. 12. 15.~16., 서울 역삼 ST센터) KAIA 부스에서 쓰는 1분 모바일 설문과 부스 모니터용 실시간 결과 화면입니다.

- 설문: https://k-aia-association.github.io/bold2026-kaia-survey/
- 결과 화면(16:9 모니터): https://k-aia-association.github.io/bold2026-kaia-survey/results.html

## 구성

| 경로 | 내용 |
|---|---|
| `index.html`, `src/survey/` | 설문 화면. 첫 화면에서 창업가, 투자사 및 유관기관 두 갈래로 나뉜다 |
| `results.html`, `src/results/` | 결과 화면. 선택형 문항 집계만 15초마다 새로 고친다(서술형, 개별 응답은 보이지 않음). 오른쪽에 참가자가 휴대폰으로 찍는 설문 QR(1366x768에서도 220px 이상) |
| `src/questions.ts` | 문항 정의. 화면 문구(`label`)와 시트에 적히는 값(`v`) |
| `src/config.ts` | Apps Script 웹앱 주소(이 파일 한 곳에만 둠) |
| `apps-script/` | 응답을 받는 Apps Script(시트에 묶인 프로젝트). `doPost` 제출, `doGet?action=stats` 집계 |
| `tools/check-spec.ts` | 프런트 문항 정의와 Apps Script 허용값이 같은지 대조(`npm run build`가 먼저 돌림) |
| `tools/make-qr.ts` | 결과 화면 오른쪽 띠의 설문 주소 QR(`src/results/survey-qr.svg`)을 빌드 때 정적 SVG로 만든다(외부 서비스 호출 없음) |
| `tools/dump-copy.ts` | 화면 문구를 `docs/copy.md`로 뽑는다(문체 검사용) |
| `.github/workflows/deploy.yml` | main에 push하면 빌드해 GitHub Pages에 올린다 |

## 동작

- 제출은 `fetch(POST, Content-Type: text/plain)`로 보내 CORS 사전 요청을 피한다.
- 서버(Apps Script)가 허용값 목록으로 모든 값을 검사한다. 서술형은 200자까지 받고 숨은 칸(허니팟)에 값이 있으면 거부한다. 전체 제출은 1분에 60건까지 받는다.
- 응답 번호는 `LockService`로 잠근 뒤 시트 행 순서대로 매긴다. 같은 기기(브라우저 무작위 UUID)가 다시 보내면 처음 받은 번호를 돌려준다.
- 설문 응답에는 이름, 연락처, IP, 브라우저 정보를 받지도 적지도 않는다. 연락처는 아래 투자 연계 사업 안내 신청(선택)에서만 받는다.
- 같은 기기에서 다시 열면 완료 화면(같은 번호)을 다시 보여 준다(`localStorage`).
- 검색 노출을 막으려고 모든 페이지에 `noindex, nofollow`를 넣었다.

시트 열: 제출시각, 응답번호, 버전, 창업가 문항 7개와 「[창업가] 2. 기타 내용」, 투자사 문항 7개와 「[투자사] 1. 기타 내용」, 「[투자사] 6. 기타 내용」, clientId. 복수 응답은 쉼표로 이어 적는다(보기 값에는 쉼표를 쓰지 않는다).

「기타(직접 입력)」(창업가 2번, 투자사 1번과 6번)를 고르면 그 화면에 50자 입력 칸이 열린다. 단일 선택이어도 자동으로 넘어가지 않고 「다음」으로 진행한다. 서버는 기타를 고르지 않았는데 내용이 오면 거부한다. 결과 화면은 기타 내용 없이 건수만 보인다. 문항 구성이 바뀌면 서버가 데이터 행이 없을 때만 머리글을 새로 쓴다. 데이터가 있으면 제출을 거부한다(`header_mismatch`).

## 투자 연계 사업 안내 신청(선택)

문항 7개 뒤 「마지막 단계」에서 KAIA 투자 연계 사업 안내(협회 IR, 투자상담회, 지원사업 모집, 협회 소식지) 신청을 받는다. 제목 아래에 버전별 설명 한 줄을 둔다. 동의 문구(`src/newsletter.ts`)는 접지 않고 늘 보인다. 동의에 체크해야 성함, 소속, 이메일 칸이 열린다. 「신청 없이 제출」을 누르면 연락처 없이 응답만 보낸다.

- 연락처는 응답과 따로 `newsletter` 묶음으로 보낸다. 서버는 `consent === true`일 때만 받는다. 동의 없이 연락처가 오면 제출 전체를 거부한다. 성함 30자, 소속 50자, 이메일 100자, 이메일 형식, 제어 문자 제거, 수식 방지를 검사한다.
- 연락처는 같은 시트의 「투자 연계 사업 안내 신청」 탭에만 적는다. 탭이 없으면 서버가 만든다. 예전 이름 탭이 머리글만 있는 빈 탭이면 이름을 바꿔 다시 쓴다. 데이터가 있으면 그대로 두고 새 탭을 만든다. 열: 신청일(날짜만), 버전, 성함, 소속, 이메일, 동의 문구 버전. 응답 번호, clientId, 응답 내용은 적지 않는다. 새 줄은 머리글 아래 무작위 위치에 끼워 넣어 응답 탭과 순서로 이어지지 않게 한다.
- 같은 이메일이 이미 있으면 새 줄을 만들지 않는다. 같은 기기의 재전송(중복 clientId)은 연락처를 다시 적지 않는다.
- 응답과 연락처는 같은 잠금 안에서 적는다. 집계(`?action=stats`)는 연락처 탭을 읽지 않고 건수도 내보내지 않는다.
- 연락처는 브라우저 `localStorage`에 남기지 않는다.
- 동의 문구를 바꾸면 `CONSENT_VERSION`(화면 `src/newsletter.ts`, 서버 `Code.js`)을 함께 올린다. `npm run check:spec`이 두 값과 글자 수 제한, 이메일 형식이 같은지 대조한다.

## 개발

```bash
npm install
npm run dev          # http://localhost:5173/bold2026-kaia-survey/
npm run build        # 문항 대조 → 타입 검사 → dist/
npm run copy:dump    # docs/copy.md 갱신 후 문체 검사기로 확인
```

문항을 바꿀 때는 `src/questions.ts`와 `apps-script/Code.js`의 `SPEC`을 함께 고친다. Apps Script는 `apps-script/`에서 `clasp push -f` 뒤 기존 배포를 새 버전으로 올린다(`clasp deploy -i <배포 ID>`). 배포 ID를 바꾸지 않으면 `src/config.ts`의 주소는 그대로다.

## 쓴 오픈소스와 라이선스

| 이름 | 쓰는 곳 | 라이선스 |
|---|---|---|
| [React](https://react.dev) | 화면 | MIT |
| [Vite](https://vite.dev) | 빌드 | MIT |
| [TypeScript](https://www.typescriptlang.org) | 타입 검사 | Apache-2.0 |
| [Tailwind CSS](https://tailwindcss.com) | 스타일 | MIT |
| [shadcn/ui](https://ui.shadcn.com) | 버튼, 진행 막대, 글 상자 컴포넌트 원본(`src/components/ui/`, KAIA 색으로 테마 변경) | MIT |
| [Radix UI](https://www.radix-ui.com) (`radix-ui`) | shadcn/ui 컴포넌트의 바탕 | MIT |
| [Motion](https://motion.dev) (구 Framer Motion) | 문항 전환 효과 | MIT |
| [Lucide](https://lucide.dev) (`lucide-react`) | 아이콘 | ISC |
| [class-variance-authority](https://cva.style) | 컴포넌트 변형 클래스 | Apache-2.0 |
| [clsx](https://github.com/lukeed/clsx), [tailwind-merge](https://github.com/dcastil/tailwind-merge) | 클래스 합치기 | MIT |
| [tw-animate-css](https://github.com/Wombosvideo/tw-animate-css) | shadcn/ui 애니메이션 클래스 | MIT |
| [qrcode](https://github.com/soldair/node-qrcode) | 빌드 때 설문 주소 QR SVG 생성(개발 의존성, 배포본에는 SVG만 들어감) | MIT |
| [canvas-confetti](https://github.com/catdad/canvas-confetti) | 완료 화면 축하 효과(한 번, 동작 줄이기 설정이면 끔) | ISC |
| [Pretendard](https://github.com/orioncactus/pretendard) | 글꼴(jsDelivr CDN) | SIL OFL 1.1 |
