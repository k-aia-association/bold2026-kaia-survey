/**
 * BOLD 2026 KAIA 부스 설문 수신 웹앱
 *
 * doPost: 응답 1건을 검증하고 시트에 적은 뒤 응답 번호를 돌려준다.
 * doGet ?action=stats: 선택형 문항 집계 숫자만 돌려준다(서술형, 개별 응답 없음).
 *
 * 설문 응답에는 개인정보(이름, 연락처, IP, UA)를 받지도 적지도 않는다.
 * 투자 연계 사업 안내 신청(선택, 동의한 경우만)의 성함, 소속, 이메일은 「투자 연계 사업 안내 신청」 탭에만 따로 적는다.
 * 허용값은 아래 SPEC에만 있고, 프런트 src/questions.ts와 같아야 한다(tools/check-spec.ts로 대조).
 */

var SHEET_NAME = '응답';
var TEXT_MAX = 200;
var RATE_LIMIT_PER_MIN = 60;

var OTHER_MAX = 50; // 「기타」 직접 입력 최대 글자 수

// 투자 연계 사업 안내 신청(선택). 연락처는 응답 탭과 분리된 이 탭에만 둔다.
// 응답 번호, clientId, 응답 내용은 적지 않고, 새 행은 탭 안 무작위 위치에 끼워 넣어 응답 탭과 줄 순서로 이어지지 않게 한다.
var NEWS_SHEET_NAME = '투자 연계 사업 안내 신청';
var NEWS_SHEET_OLD = ['\uB274\uC2A4\uB808\uD130 \uC2E0\uCCAD']; // 예전 탭 이름(빈 탭이면 이름을 바꿔 다시 쓴다)
var NEWS_HEADERS = ['신청일', '버전', '성함', '소속', '이메일', '동의 문구 버전'];
var CONSENT_VERSION = 'v2-261210'; // 화면 동의 문구(src/newsletter.ts)를 바꾸면 함께 올린다
var NAME_MAX = 30;
var ORG_MAX = 50;
var EMAIL_MAX = 100;
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

var SPEC = {
  founder: {
    label: '창업가',
    questions: [
      { id: 'f1', title: '[창업가] 1. 회사 단계', type: 'single',
        options: ['예비창업', '창업 3년 이내', '창업 3~7년', '창업 7년 이상'] },
      { id: 'f2', title: '[창업가] 2. 투자받은 곳', type: 'multi', exclusive: '아직 없음', other: '기타',
        otherTitle: '[창업가] 2. 기타 내용',
        options: ['아직 없음', '창업기획자(AC)', '벤처투자회사(VC)', '기업형 벤처투자회사(CVC)', '엔젤투자자', '기타'] },
      { id: 'f3', title: '[창업가] 3. 받고 싶은 도움(최대 2)', type: 'multi', max: 2,
        options: ['후속 투자자 연결', '고객 연결(판로/PoC)', '사업 파트너 연결', '멘토링과 코칭', '창업가 네트워킹',
          '홍보와 언론 연결', '법무/세무 등 경영지원', '사무공간과 인프라', '정부지원사업 연계(TIPS/LIPS)', '해외 진출'] },
      { id: 'f4', title: '[창업가] 4. 투자사 고를 때 중요한 것', type: 'single',
        options: ['투자 조건(기업가치/계약 조건)', '투자 후 지원(보육/네트워크)', '후속투자 여력', '산업 전문성',
          '담당 심사역과의 신뢰', '평판과 이름값', '결정 속도'] },
      { id: 'f5', title: '[창업가] 5. 가장 답답했던 점', type: 'single',
        options: ['투자자 찾기(정보 부족)', '답이 늦음', '기업가치 협상', '계약 조건(연대책임 등)', '서류와 실사 부담',
          '투자 후 보고와 간섭', '아직 경험 없음'] },
      { id: 'f6', title: '[창업가] 6. 밸런스 게임', type: 'single', balance: true,
        options: ['유명 투자사의 작은 투자', '덜 알려진 투자사의 큰 투자'] },
      { id: 'f7', title: '[창업가] 7. 초기투자사에게 한 줄', type: 'text' }
    ]
  },
  investor: {
    label: '투자사 및 유관기관',
    questions: [
      { id: 'i1', title: '[투자사] 1. 소속', type: 'single', other: '기타', otherTitle: '[투자사] 1. 기타 내용',
        options: ['창업기획자(AC)', '벤처투자회사(VC)', '기업형 벤처투자회사(CVC)', '엔젤투자자', '공공기관과 창업지원기관', '기타'] },
      { id: 'i2', title: '[투자사] 2. 2027년 초기투자 시장 전망', type: 'single',
        options: ['좋아질 것', '비슷할 것', '나빠질 것'] },
      { id: 'i3', title: '[투자사] 3. 효과적인 정책(최대 2)', type: 'multi', max: 2,
        options: ['정책 출자 확대(모태펀드 초기 분야)', '민간 출자 확대(연기금/기업/금융기관)',
          '투자 규제 합리화(투자의무/행위제한)', '매칭 지원 확대(TIPS/LIPS)', '회수시장 활성화(세컨더리/M&A)',
          '세제 혜택(투자자/출자자)', '운용사 관리보수와 운영비 현실화'] },
      { id: 'i4', title: '[투자사] 4. 가장 큰 병목', type: 'single',
        options: ['좋은 딜 부족', '초기 투자 재원(펀드 결성)', '후속투자 단절', '회수', '규제와 행정 부담', '전문 인력'] },
      { id: 'i5', title: '[투자사] 5. 밸런스 게임', type: 'single', balance: true,
        options: ['창업팀', '시장'] },
      { id: 'i6', title: '[투자사] 6. 협회에 바라는 일', type: 'single', other: '기타', otherTitle: '[투자사] 6. 기타 내용',
        options: ['정책 건의', '시장 통계와 정보', '교육', '네트워킹', 'LP와 후속투자 연결', '기타'] },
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

/** 문항 열 목록. 「기타」가 있는 문항은 바로 뒤에 「기타 내용」 열을 둔다 */
function columns_() {
  var cols = [];
  allQuestions_().forEach(function (x) {
    cols.push({ v: x.v, q: x.q, key: x.q.id, title: x.q.title });
    if (x.q.other) cols.push({ v: x.v, q: x.q, key: x.q.id + '_etc', title: x.q.otherTitle, etc: true });
  });
  return cols;
}

function headers_() {
  var h = ['제출시각', '응답번호', '버전'];
  columns_().forEach(function (c) { h.push(c.title); });
  h.push('clientId');
  return h;
}

/**
 * 머리글이 현재 문항 구성과 다르면, 데이터 행이 없을 때만 1행을 새로 쓴다.
 * 데이터 행이 있는데 다르면 쓰지 않고 오류를 낸다(열이 어긋난 채 쌓이지 않게).
 */
function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME, 0);
  }
  var h = headers_();
  var lastRow = sh.getLastRow();
  var cur = lastRow === 0 ? [] : sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), h.length)).getDisplayValues()[0];
  var same = cur.length >= h.length && h.every(function (t, i) { return cur[i] === t; }) &&
    cur.slice(h.length).every(function (t) { return t === ''; });
  if (!same) {
    if (lastRow > 1) throw new Error('header_mismatch');
    if (sh.getMaxColumns() < h.length) sh.insertColumnsAfter(sh.getMaxColumns(), h.length - sh.getMaxColumns());
    sh.getRange(1, 1, 1, sh.getMaxColumns()).clearContent();
    sh.getRange(1, 1, 1, h.length).setNumberFormat('@').setValues([h]).setFontWeight('bold');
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
  qs.forEach(function (q) {
    allowedIds[q.id] = true;
    if (q.other) allowedIds[q.id + '_etc'] = true;
  });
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
    if (q.other) {
      var etc = ans[q.id + '_etc'];
      if (etc === undefined || etc === null || etc === '') { row[q.id + '_etc'] = ''; continue; }
      if (typeof etc !== 'string') return { err: 'bad_etc_' + q.id };
      var picked = Array.isArray(a) ? a.indexOf(q.other) >= 0 : a === q.other;
      if (!picked) return { err: 'etc_without_other_' + q.id };
      etc = etc.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
      if (etc.length > OTHER_MAX) return { err: 'etc_too_long_' + q.id };
      row[q.id + '_etc'] = safeText_(etc);
    }
  }
  var nl = validateNewsletter_(body.newsletter);
  if (nl.err) return { err: nl.err };
  return { version: v, clientId: cid, row: row, contact: nl.contact };
}

function cleanField_(x) {
  return String(x).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** 동의(consent === true)했을 때만 연락처를 받는다. 동의 없이 연락처가 오면 거부 */
function validateNewsletter_(n) {
  if (n === undefined || n === null) return { contact: null };
  if (typeof n !== 'object' || Array.isArray(n)) return { err: 'bad_newsletter' };
  var keys = ['consent', 'name', 'org', 'email'];
  for (var k in n) {
    if (n.hasOwnProperty(k) && keys.indexOf(k) < 0) return { err: 'bad_newsletter' };
  }
  var has = function (x) { return x !== undefined && x !== null && x !== ''; };
  if (n.consent !== true) {
    if (has(n.name) || has(n.org) || has(n.email)) return { err: 'contact_without_consent' };
    return { contact: null };
  }
  if (typeof n.name !== 'string' || typeof n.org !== 'string' || typeof n.email !== 'string') return { err: 'bad_contact' };
  var name = cleanField_(n.name);
  var org = cleanField_(n.org);
  var email = cleanField_(n.email).toLowerCase();
  if (!name || !org || !email) return { err: 'contact_required' };
  if (name.length > NAME_MAX || org.length > ORG_MAX || email.length > EMAIL_MAX) return { err: 'contact_too_long' };
  if (!EMAIL_RE.test(email)) return { err: 'bad_email' };
  return { contact: { name: safeText_(name), org: safeText_(org), email: safeText_(email) } };
}

function newsSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(NEWS_SHEET_NAME);
  if (!sh) {
    // 예전 이름 탭이 머리글 외 데이터 없이 비어 있으면 이름을 바꿔 다시 쓴다. 데이터가 있으면 건드리지 않는다
    for (var i = 0; i < NEWS_SHEET_OLD.length && !sh; i++) {
      var old = ss.getSheetByName(NEWS_SHEET_OLD[i]);
      if (old && old.getLastRow() <= 1) {
        old.setName(NEWS_SHEET_NAME);
        sh = old;
      }
    }
  }
  if (!sh) sh = ss.insertSheet(NEWS_SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, NEWS_HEADERS.length).setNumberFormat('@').setValues([NEWS_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** 같은 이메일이 있으면 새 줄을 만들지 않는다. 새 줄은 머리글 아래 무작위 위치에 끼워 넣는다 */
function saveContact_(version, c) {
  var sh = newsSheet_();
  var last = sh.getLastRow();
  if (last > 1) {
    var dup = sh.getRange(2, 5, last - 1, 1).createTextFinder(c.email).matchEntireCell(true).matchCase(false).findNext();
    if (dup) return;
  }
  var pos = 2 + Math.floor(Math.random() * last); // 2 ~ last+1
  if (pos <= last) {
    sh.insertRowBefore(pos);
  } else if (pos > sh.getMaxRows()) {
    sh.insertRowsAfter(sh.getMaxRows(), 100);
  }
  var day = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
  sh.getRange(pos, 1, 1, NEWS_HEADERS.length)
    .setNumberFormat('@')
    .setFontWeight('normal')
    .setValues([[day, SPEC[version].label, c.name, c.org, c.email, CONSENT_VERSION]]);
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
    var sh;
    try {
      sh = sheet_();
    } catch (err) {
      return fail_('header_mismatch');
    }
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
    columns_().forEach(function (c) {
      line.push(c.v === r.version ? (r.row[c.key] || '') : '');
    });
    line.push(r.clientId);
    if (lastRow + 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 500);
    // 일반 텍스트 서식으로 적어 날짜, 수식 자동 변환을 막는다
    sh.getRange(lastRow + 1, 1, 1, line.length).setNumberFormat('@').setValues([line]);
    // 연락처는 같은 잠금 안에서 별도 탭에만 적는다(중복 재전송이면 위에서 이미 돌아감)
    if (r.contact) saveContact_(r.version, r.contact);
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
  var cols = columns_();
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
  var width = 3 + cols.length;
  var data = sh.getRange(2, 1, lastRow - 1, width).getDisplayValues();
  var labelToV = {};
  VERSION_ORDER.forEach(function (v) { labelToV[SPEC[v].label] = v; });
  data.forEach(function (row) {
    var v = labelToV[row[2]];
    if (!v) return;
    out.total++;
    out.versions[v].n++;
    // 「기타 내용」 열과 서술형은 집계하지 않는다(건수만, 내용은 내보내지 않음)
    cols.forEach(function (c, idx) {
      if (c.v !== v || c.etc || c.q.type === 'text') return;
      var cell = row[3 + idx];
      if (!cell) return;
      var st = out.versions[v].questions[c.q.id];
      st.n++;
      // 보기 이름에 쉼표가 없으므로 쉼표로 나눌 수 있다
      var picks = c.q.type === 'multi' ? cell.split(', ') : [cell];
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
  var st;
  try {
    st = stats_();
  } catch (err) {
    return fail_('header_mismatch');
  }
  var s = JSON.stringify({ ok: true, stats: st });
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
