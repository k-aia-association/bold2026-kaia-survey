/**
 * BOLD 2026 KAIA 부스 설문 수신 웹앱
 *
 * doPost: 응답 1건을 검증하고 시트에 적은 뒤 응답 번호를 돌려준다.
 * doGet ?action=stats: 선택형 문항 집계 숫자만 돌려준다(서술형, 개별 응답 없음).
 *
 * 개인정보(이름, 연락처, IP, UA)는 받지도 적지도 않는다.
 * 허용값은 아래 SPEC에만 있고, 프런트 questions.js와 같아야 한다(tools/check-spec.mjs로 대조).
 */

var SHEET_NAME = '응답';
var TEXT_MAX = 200;
var RATE_LIMIT_PER_MIN = 60;

var SPEC = {
  founder: {
    label: '창업가',
    questions: [
      { id: 'f1', title: '[창업가] 1. 회사 단계', type: 'single',
        options: ['예비창업', '창업 3년 이내', '창업 3~7년', '창업 7년 이상'] },
      { id: 'f2', title: '[창업가] 2. 받아 본 투자', type: 'multi', exclusive: '아직 없음',
        options: ['아직 없음', '엔젤투자자 또는 AC', 'VC(시리즈 A 이상)', 'TIPS 등 정부 매칭'] },
      { id: 'f3', title: '[창업가] 3. 받고 싶은 도움(최대 2)', type: 'multi', max: 2,
        options: ['후속투자 연결', '대기업 PoC와 판로 연결', '정부지원사업 연계(TIPS/LIPS)', '해외 진출',
          '인재 채용', '법무/세무/특허', '사업모델 코칭', '동기 창업가 네트워크'] },
      { id: 'f4', title: '[창업가] 4. 투자사 고를 때 중요한 것', type: 'single',
        options: ['투자 조건(기업가치/지분)', '담당 심사역', '후속투자 실적', '포트폴리오 네트워크',
          '투자 속도', '업계 평판'] },
      { id: 'f5', title: '[창업가] 5. 가장 답답했던 점', type: 'single',
        options: ['누가 투자하는지 정보가 없음', '답이 늦음', '계약 조건이 부담됨', '서류와 실사 부담',
          '아직 경험 없음'] },
      { id: 'f6', title: '[창업가] 6. 밸런스 게임', type: 'single', balance: true,
        options: ['기업가치를 높게 쳐 주는 투자자', '가치는 낮아도 실제로 돕는 투자자'] },
      { id: 'f7', title: '[창업가] 7. 초기투자사에게 한 줄', type: 'text' }
    ]
  },
  investor: {
    label: '투자사 및 유관기관',
    questions: [
      { id: 'i1', title: '[투자사] 1. 소속', type: 'single',
        options: ['창업기획자(AC)', 'VC', 'CVC', '엔젤투자자', '공공 및 지원기관', '기타'] },
      { id: 'i2', title: '[투자사] 2. 2027년 초기투자 시장 전망', type: 'single',
        options: ['좋아질 것', '비슷할 것', '나빠질 것'] },
      { id: 'i3', title: '[투자사] 3. 효과가 클 정책(최대 2)', type: 'multi', max: 2,
        options: ['모태펀드 초기 분야 출자 확대', '세제 혜택', '회수시장 활성화(M&A/세컨더리)',
          '투자 규제 합리화', 'TIPS/LIPS 등 매칭 확대', '개인투자조합 제도 개선'] },
      { id: 'i4', title: '[투자사] 4. 가장 큰 어려움', type: 'single',
        options: ['펀드 결성(LP 확보)', '좋은 딜 찾기', '회수', '규제와 보고 부담', '인력'] },
      { id: 'i5', title: '[투자사] 5. 밸런스 게임', type: 'single', balance: true,
        options: ['많은 기업에 소액 분산', '적은 기업에 집중 투자'] },
      { id: 'i6', title: '[투자사] 6. 협회에 바라는 일', type: 'single',
        options: ['정책 건의', '시장 통계와 정보', '교육', '네트워킹', 'LP와 후속투자 연결'] },
      { id: 'i7', title: '[투자사] 7. 정책에 한마디', type: 'text' }
    ]
  }
};

var VERSION_ORDER = ['founder', 'investor'];

function allQuestions_() {
  var out = [];
  VERSION_ORDER.forEach(function (v) {
    SPEC[v].questions.forEach(function (q) { out.push({ v: v, q: q }); });
  });
  return out;
}

function headers_() {
  var h = ['제출시각', '응답번호', '버전'];
  allQuestions_().forEach(function (x) { h.push(x.q.title); });
  h.push('clientId');
  return h;
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME, 0);
  }
  if (sh.getLastRow() === 0) {
    var h = headers_();
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function fail_(code) {
  // 화면에는 일반 오류 메시지만 보인다(code는 디버깅용 짧은 문자열).
  return json_({ ok: false, error: code });
}

/** 수식 주입 방지: =, +, -, @ 로 시작하면 앞에 작은따옴표 */
function safeText_(s) {
  s = String(s);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function validate_(body) {
  if (!body || typeof body !== 'object') return { err: 'bad_body' };
  if (body.website) return { err: 'rejected' }; // 허니팟
  var v = body.version;
  if (!SPEC.hasOwnProperty(v)) return { err: 'bad_version' };
  var cid = body.clientId;
  if (typeof cid !== 'string' || !/^[0-9a-f-]{16,64}$/i.test(cid)) return { err: 'bad_client' };
  var ans = body.answers;
  if (!ans || typeof ans !== 'object') return { err: 'bad_answers' };

  var row = {};
  var qs = SPEC[v].questions;
  var allowedIds = {};
  qs.forEach(function (q) { allowedIds[q.id] = true; });
  for (var k in ans) {
    if (ans.hasOwnProperty(k) && !allowedIds[k]) return { err: 'unknown_question' };
  }
  for (var i = 0; i < qs.length; i++) {
    var q = qs[i];
    var a = ans[q.id];
    if (q.type === 'text') {
      if (a === undefined || a === null || a === '') { row[q.id] = ''; continue; }
      if (typeof a !== 'string') return { err: 'bad_text' };
      a = a.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
      if (a.length > TEXT_MAX) return { err: 'text_too_long' };
      row[q.id] = safeText_(a);
    } else if (q.type === 'single') {
      if (typeof a !== 'string' || q.options.indexOf(a) < 0) return { err: 'bad_option_' + q.id };
      row[q.id] = a;
    } else if (q.type === 'multi') {
      if (!Array.isArray(a) || a.length === 0) return { err: 'bad_multi_' + q.id };
      var seen = {};
      for (var j = 0; j < a.length; j++) {
        if (typeof a[j] !== 'string' || q.options.indexOf(a[j]) < 0) return { err: 'bad_option_' + q.id };
        if (seen[a[j]]) return { err: 'dup_option_' + q.id };
        seen[a[j]] = true;
      }
      if (q.max && a.length > q.max) return { err: 'too_many_' + q.id };
      if (q.exclusive && seen[q.exclusive] && a.length > 1) return { err: 'exclusive_' + q.id };
      // 보기 순서로 정렬해 적는다
      row[q.id] = q.options.filter(function (o) { return seen[o]; }).join(', ');
    }
  }
  return { version: v, clientId: cid, row: row };
}

/** 전체 제출 속도 제한: 최근 1분(분 단위 버킷 2개) 제출 수가 상한을 넘으면 거부 */
function rateLimited_() {
  var cache = CacheService.getScriptCache();
  var now = Date.now();
  var bucket = Math.floor(now / 60000);
  var curKey = 'rl_' + bucket;
  var prevKey = 'rl_' + (bucket - 1);
  var got = cache.getAll([curKey, prevKey]);
  var cur = parseInt(got[curKey] || '0', 10);
  var prev = parseInt(got[prevKey] || '0', 10);
  // 슬라이딩 창 근사: 이전 분 버킷을 남은 비율만큼 더한다
  var frac = 1 - (now % 60000) / 60000;
  var est = cur + prev * frac;
  if (est >= RATE_LIMIT_PER_MIN) return true;
  cache.put(curKey, String(cur + 1), 180);
  return false;
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '');
  } catch (err) {
    return fail_('bad_json');
  }
  if (e && e.postData && e.postData.contents && e.postData.contents.length > 5000) return fail_('too_large');
  var r = validate_(body);
  if (r.err) return fail_(r.err);

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
  } catch (err) {
    return fail_('busy');
  }
  try {
    var sh = sheet_();
    var lastRow = sh.getLastRow();
    var cidCol = headers_().length;
    // 같은 clientId면 기존 번호를 돌려준다(속도 제한보다 먼저: 재전송은 막지 않음)
    if (lastRow > 1) {
      var found = sh.getRange(2, cidCol, lastRow - 1, 1)
        .createTextFinder(r.clientId).matchEntireCell(true).findNext();
      if (found) {
        var rr = found.getRow();
        var vals = sh.getRange(rr, 1, 1, 2).getDisplayValues()[0];
        return json_({ ok: true, duplicate: true, no: parseInt(vals[1], 10), submittedAt: vals[0] });
      }
    }
    if (rateLimited_()) return fail_('rate_limited');

    var no = lastRow; // 머리글이 1행이므로 다음 행 번호 - 1 = 순번
    var tz = 'Asia/Seoul';
    var ts = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
    var line = [ts, String(no), SPEC[r.version].label];
    allQuestions_().forEach(function (x) {
      line.push(x.v === r.version ? r.row[x.q.id] : '');
    });
    line.push(r.clientId);
    if (lastRow + 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 500);
    // 일반 텍스트 서식으로 적어 날짜, 수식 자동 변환을 막는다
    sh.getRange(lastRow + 1, 1, 1, line.length).setNumberFormat('@').setValues([line]);
    SpreadsheetApp.flush();
    CacheService.getScriptCache().remove('stats');
    return json_({ ok: true, duplicate: false, no: no, submittedAt: ts });
  } finally {
    lock.releaseLock();
  }
}

function stats_() {
  var sh = sheet_();
  var lastRow = sh.getLastRow();
  var out = { total: 0, versions: {}, updatedAt: Utilities.formatDate(new Date(), 'Asia/Seoul', 'HH:mm:ss') };
  var all = allQuestions_();
  VERSION_ORDER.forEach(function (v) {
    out.versions[v] = { label: SPEC[v].label, n: 0, questions: {} };
    SPEC[v].questions.forEach(function (q) {
      if (q.type === 'text') return;
      var counts = {};
      q.options.forEach(function (o) { counts[o] = 0; });
      out.versions[v].questions[q.id] = { title: q.title, type: q.type, n: 0, counts: counts };
    });
  });
  if (lastRow < 2) return out;
  var width = 3 + all.length;
  var data = sh.getRange(2, 1, lastRow - 1, width).getDisplayValues();
  var labelToV = {};
  VERSION_ORDER.forEach(function (v) { labelToV[SPEC[v].label] = v; });
  data.forEach(function (row) {
    var v = labelToV[row[2]];
    if (!v) return;
    out.total++;
    out.versions[v].n++;
    all.forEach(function (x, idx) {
      if (x.v !== v || x.q.type === 'text') return;
      var cell = row[3 + idx];
      if (!cell) return;
      var st = out.versions[v].questions[x.q.id];
      st.n++;
      // 보기 이름에 쉼표가 없으므로 쉼표로 나눌 수 있다
      var picks = x.q.type === 'multi' ? cell.split(', ') : [cell];
      picks.forEach(function (p) {
        if (st.counts.hasOwnProperty(p)) st.counts[p]++;
      });
    });
  });
  return out;
}

function doGet(e) {
  var action = e && e.parameter && e.parameter.action;
  if (action !== 'stats') return json_({ ok: true, service: 'bold2026-kaia-survey' });
  var cache = CacheService.getScriptCache();
  var hit = cache.get('stats');
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
  var s = JSON.stringify({ ok: true, stats: stats_() });
  cache.put('stats', s, 10);
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
}

/** 처음 한 번 편집기나 clasp run으로 실행: 시트 머리글을 만들고 권한을 승인받는다 */
function setup() {
  var sh = sheet_();
  return 'ok rows=' + sh.getLastRow();
}

/** 테스트 행을 지운 뒤 확인용: 머리글만 남았는지 */
function rowCount() {
  return String(sheet_().getLastRow());
}
