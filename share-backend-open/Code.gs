/** @OnlyCurrentDoc */   /* 권한을 '이 스프레드시트만'으로 좁힌다(코드를 붙여 넣어 설치할 때도 appsscript.json 과 같게) */
/** 우리 반 공유 뒷단 — 구글 시트에 붙여 쓰는 Apps Script. (배포판 science-hub-open 의 '우리 학교 연결 키트')
 *
 *  선생님마다 자기 구글 계정의 빈 시트에 이 코드를 붙여 넣고 메뉴 '우리 반 공유 → 준비하기' 를 한 번 누르면 필요한 탭이 모두 생기고,
 *  교사 열쇠·관리 열쇠·로그인 비밀 열쇠가 시트마다 새로 무작위로 만들어진다. 학생 자료는 그 시트에만 남는다.
 *  학년이 바뀌면 메뉴 '새 학기 정리'(newterm.gs)로 지난 기록을 보관하고 비운다.
 *  '설정' 탭의 학교 이름·선생님 이름·학생 로그인(예/아니요) 칸과 '반목록' 탭은 열쇠 없이 info 로 보인다
 *  (GET ?action=info 또는 POST {action:'info'} → { ok, app:'science-hub-open', school, teacher, classes:[[코드, 이름]…], login }).
 *
 *  시트 'share'  : 시각 | 반 | 별명 | 단원 | 단원이름 | 성과(JSON) | 한 문장 | 숨김
 *                  학생 한 명의 한 단원에 한 줄. 다시 올리면 그 줄을 덮어쓴다(지금 상태).
 *  시트 '활동'   : 시각 | 반 | 별명 | 단원 | 단원이름 | 올린 칸 수 | 처음/다시
 *                  올릴 때마다 한 줄씩 쌓기만 한다(반별 활동 기록). 덮어쓰지 않는다.
 *  시트 '설정'   : A1 '교사 열쇠' / B1 에 아무도 모르는 글자. 선생님 화면에서 이 열쇠를 넣어야
 *                  모든 반을 한눈에 볼 수 있다. 시트를 처음 쓸 때 저절로 만들어진다.
 *  시트 '반목록'(선택) : A열에 허용할 반 코드를 적으면 그 반만 받는다. 없으면 모두 받는다.
 *  시트 '투표'   : 시각 | 반 | 별명 | 단원 | 첫 추리 열쇠 | 처음 고른 보기 | 다시 고른 보기 | 숨김
 *                  첫 추리에서 학생이 ‘우리 반 투표에 보내기’를 누르면 쌓인다(같은 반·별명·단원·열쇠는 덮어쓴다).
 *  시트 '측정값' : 시각 | 반 | 별명 | 단원 | 측정 | 값(JSON {v:[숫자 1~3개], g:잰 자리}) | 숨김
 *                  단원의 ‘우리 반 측정값’(선택 활동, assets/measure.js)이 올린다. 같은 반·별명·단원·측정은 덮어쓴다.
 *
 *  'share' 의 '숨김' 칸에 아무 글자나 적으면 그 줄은 학생 화면에 나오지 않는다.
 *  한 반을 통째로 지우려면 POST {action:'wipe', key, cls, confirm:'지움'} (되돌릴 수 없다).
 *  교사 화면도 POST {action:'teacher', key} 로 받는다 — 열쇠가 주소에 남지 않게.
 */
var SHEET = 'share';
var LOG = '활동';
var CONF = '설정';
var MEASURE = '측정값';
var VOTE = '투표';

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.appendRow(['시각', '반', '별명', '단원', '단원이름', '성과(JSON)', '한 문장', '숨김']);
  }
  return sh;
}
function voteSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(VOTE);
  if (!sh) {
    sh = ss.insertSheet(VOTE);
    sh.appendRow(['시각', '반', '별명', '단원', '첫 추리 열쇠', '처음 고른 보기', '다시 고른 보기', '숨김']);
  }
  return sh;
}
function measureSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(MEASURE);
  if (!sh) {
    sh = ss.insertSheet(MEASURE);
    sh.appendRow(['시각', '반', '별명', '단원', '측정', '값(JSON)', '숨김']);
  }
  return sh;
}
function logSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(LOG);
  if (!sh) {
    sh = ss.insertSheet(LOG);
    sh.appendRow(['시각', '반', '별명', '단원', '단원이름', '올린 칸 수', '처음/다시']);
  }
  return sh;
}
/** 교사 열쇠. 없으면 만들어 둔다. */
function teacherKey_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(CONF);
  if (!sh) {
    sh = ss.insertSheet(CONF, 0);
    var made = 'sth-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);   /* 사본마다 새로 무작위 */
    sh.getRange('A1').setValue('교사 열쇠');
    sh.getRange('B1').setValue(made);
    sh.getRange('C1').setValue('이 열쇠를 선생님 화면(반별 활동·학생 기록)에 넣으면 모든 반을 볼 수 있습니다. 남에게 알려 주지 마세요. 바꾸고 싶으면 B1 을 고치세요.');
    sh.setColumnWidth(1, 140); sh.setColumnWidth(2, 300); sh.setColumnWidth(3, 520);
    confFields_(sh);
    return made;
  }
  return String(sh.getRange('B1').getValue()).trim();
}

/* ---- 설정 탭의 '선생님이 적는 칸' — 학교 이름 · 선생님 이름 · 학생 로그인 · 사이트 주소 ----
   열쇠 칸(B1·B3·B5·B6)과 겹치지 않게 8줄부터 둔다. 읽을 때는 A열 글자(이름표)로 찾으므로 줄을 옮겨도 된다. */
var CONF_SCHOOL = '학교 이름', CONF_TEACHER = '선생님 이름', CONF_LOGIN = '학생 로그인', CONF_SITE = '사이트 주소';
var CONF_FIELDS_ = [
  [CONF_SCHOOL, '', '예: ○○고등학교 — 학생이 연결 링크·QR 을 열면 "○○고등학교 ○○○ 선생님 반에 연결할까요?" 로 보입니다.'],
  [CONF_TEACHER, '', '예: 홍길동 — 이름만 적으세요("선생님" 은 화면이 붙입니다).'],
  [CONF_LOGIN, '아니요', '"예" 로 바꾸면 학생이 학번·이름·PIN 6자리로 로그인합니다(명단 탭에 학생을 먼저 넣어야 합니다). "아니요" 면 별명만 씁니다.'],
  [CONF_SITE, '', '(선택) 내 사이트 주소. 예: https://내계정.github.io/science-hub-open/ — 바로가기 탭의 링크에 씁니다.']
];
/** 설정 탭에 '선생님이 적는 칸' 이 없으면 더한다(이미 있는 칸·적어 둔 값은 그대로). */
function confFields_(sh) {
  var v = sh.getRange(1, 1, 40, 1).getValues().map(function (r) { return String(r[0]).trim(); });
  if (v.indexOf('▼ 선생님이 적는 칸') < 0 && !String(v[7])) {
    sh.getRange('A8').setValue('▼ 선생님이 적는 칸').setFontWeight('bold');
    sh.getRange('C8').setValue('B열에 적으세요. 반 목록은 "반목록" 탭에 적습니다. 다 적은 뒤 Apps Script 에서 배포 → 새 배포(웹 앱) 를 하면 됩니다.');
  }
  CONF_FIELDS_.forEach(function (f) {
    if (v.indexOf(f[0]) >= 0) return;
    var at = 9; while (at < 40 && String(v[at - 1])) at++;    /* 9줄부터 빈 줄에 */
    sh.getRange(at, 1, 1, 3).setValues([[f[0], f[1], f[2]]]);
    sh.getRange(at, 1).setFontWeight('bold');
    v[at - 1] = f[0];
    if (f[0] === CONF_LOGIN) {
      try { sh.getRange(at, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['예', '아니요'], true).build()); } catch (e) {}
    }
  });
  return sh;
}
/** 설정 탭에서 이름표(A열)로 값(B열)을 읽는다. 탭이 없거나 칸이 없으면 ''. 읽기만 한다(탭을 만들지 않음). */
function confGet_(label) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONF); if (!sh) return '';
  var v = sh.getRange(1, 1, 40, 2).getValues();
  for (var i = 0; i < v.length; i++) if (String(v[i][0]).trim() === label) return v[i][1];
  return '';
}
function yes_(x) { return x === true || /^(예|네|y|yes|true|o|on|켬|켜기|사용|사용함)$/i.test(String(x == null ? '' : x).trim()); }
/** 반목록 탭 → [[코드, 이름], …] (A열 코드가 빈 줄은 뺀다). 탭이 없으면 []. */
function classList_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('반목록');
  if (!sh || sh.getLastRow() < 1) return [];
  heal_(sh);
  return sh.getRange(1, 1, Math.min(sh.getLastRow(), 200), 2).getValues()
    .map(function (r) { return [cut_(clsv_(r[0]), 16), cut_(r[1], 60)]; })
    .filter(function (r) { return r[0]; });
}
/** info — 학생 연결 화면·허브 '우리 반 연결하기' 의 연결 시험이 부른다. 열쇠 없이 공개되는 것만:
 *  학교 이름 · 선생님 이름 · 반 목록(코드·이름) · 학생 로그인 여부. 열쇠·PIN·명단·학생 글은 절대 넣지 않는다. */
function info_() {
  return { ok: true, app: 'science-hub-open', school: cut_(confGet_(CONF_SCHOOL), 40), teacher: cut_(confGet_(CONF_TEACHER), 20),
           classes: classList_(), login: yes_(confGet_(CONF_LOGIN)) };
}
/** 관리 열쇠(설정 탭 B5) — 반 지우기·옛 기록 옮기기·명단 넣기·PIN 초기화처럼 되돌리기 어려운 일에만 쓴다.
 *  교사 열쇠(B1)와 따로 두어, 교사 열쇠가 새어도 자료를 지우거나 남의 계정을 풀 수는 없게 한다. 화면에는 저장하지 않는다. */
function adminKey_() {
  teacherKey_();                                           /* 설정 탭이 없으면 먼저 만든다 */
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONF);
  var v = String(sh.getRange('B5').getValue()).trim();
  if (!v) {
    v = 'adm-' + Utilities.getUuid().replace(/-/g, '').slice(0, 14);
    sh.getRange('A5').setValue('관리 열쇠');
    sh.getRange('B5').setValue(v);
    sh.getRange('C5').setValue('반 지우기·명단 넣기·PIN 초기화에만 씁니다. 화면에 저장되지 않으니 그때마다 넣으세요. 바꾸려면 B5 를 고치세요.');
  }
  return v;
}
/** 열쇠 비교 — 앞에서 틀려도 끝까지 비교하고(걸린 시간으로 열쇠를 짐작하지 못하게), 빈 열쇠는 늘 거절한다. */
function keyEq_(a, b) {
  a = String(a == null ? '' : a); b = String(b == null ? '' : b);
  var x = a.length ^ b.length, n = Math.max(a.length, b.length);
  for (var i = 0; i < n; i++) x |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return x === 0 && b.length > 0;
}
/** 열쇠 확인 — 맞으면 통과, 틀리면 바로 거절한다. 늦추거나 잠그는 장치는 두지 않는다
 *  (실행 시간·동시 실행 자리를 잡아먹거나 선생님을 막을 수 있어서). 열쇠는 무작위 10~14자리라 짐작할 수 없다. */
function keyOk_(given, which) {
  return keyEq_(cut_(given, 40), which === 'admin' ? adminKey_() : teacherKey_());
}
function isTeacher_(d) { return keyOk_(d && d.key, 't'); }
/** 관리 일 — 교사 열쇠(key)와 관리 열쇠(admin)가 둘 다 맞아야 한다. */
function isAdmin_(d) { return isTeacher_(d) && keyOk_(d && d.admin, 'admin'); }
var ADMIN_ERR = '관리 열쇠가 맞지 않습니다 (시트 설정 탭 B5)';
/** 공개 목록에 나가는 이름 — 로그인한 학생의 '@학번' 은 '친구 xxxx' 로 가린다(같은 학생은 늘 같은 글자, 학번은 알 수 없음).
 *  선생님 화면(교사 열쇠)에는 그대로 간다. 학생 화면은 me.pub 과 견주어 '(나)' 를 찾는다. */
function pubNick_(sid) { return '친구 ' + hmac_('pub|' + sid).replace(/[^A-Za-z0-9]/g, '').slice(0, 4); }
function nickOut_(nick) { nick = String(nick == null ? '' : nick); return nick.charAt(0) === '@' ? pubNick_(nick.slice(1)) : nick; }
/** 짧게 담아 두는 공개 목록(반 전체가 한꺼번에 새로 고칠 때 시트를 매번 읽지 않게). 올리면 그 칸은 바로 지운다. */
function cacheGet_(k) { var v = CacheService.getScriptCache().get(k); if (!v) return null; try { return JSON.parse(v); } catch (e) { return null; } }
/** UTF-8 바이트 수 — 캐시 한 칸은 100KB(바이트)까지라 한글은 글자 수의 3배로 센다. */
function utf8Len_(s) {
  var n = 0;
  for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); if (c < 0x80) n++; else if (c < 0x800) n += 2; else if (c >= 0xD800 && c <= 0xDBFF) { n += 4; i++; } else n += 3; }
  return n;
}
/** 캐시에 넣기 — 100KB 가 넘으면 넣지 않고, 캐시가 실패해도 응답에는 영향이 없게 한다. */
function cacheSet_(k, s, sec) { try { if (utf8Len_(String(s)) <= 100000) CacheService.getScriptCache().put(k, String(s), sec); } catch (e) {} }
function cachePut_(k, o, sec) { cacheSet_(k, JSON.stringify(o), sec); return o; }
/** 반별 캐시 세대 — 올리면 세대를 바꾼다. 목록은 '읽기 시작할 때의 세대' 이름으로만 담기므로,
 *  읽는 사이에 누가 올려도 옛 목록이 새 세대에 담기지 않는다(방금 쓴 글이 20초 동안 안 보이는 일 막기).
 *  세대 값이 캐시에서 사라지면 새 무작위 값으로 시작해 옛 칸과 겹치지 않는다. */
function genNew_() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function gen_(cls) {
  var c = CacheService.getScriptCache(), k = 'G|' + cls, g = null;
  try { g = c.get(k); } catch (e) {}
  if (!g) { g = genNew_(); try { c.put(k, g, 21600); } catch (e) {} }
  return g;
}
function bump_(cls) { try { CacheService.getScriptCache().put('G|' + cls, genNew_(), 21600); } catch (e) {} }
/** 별명 사칭 판별용 값(검사에만 쓴다, 저장·표시·글 식별에는 안 씀) — 유니코드를 맞추고(전각 ＠ → @),
 *  숨은 글자(Cf 등)는 모두 지우고, 앞쪽 공백·따옴표와 뒤쪽 공백을 떼어 낸다. 저장값은 손대지 않는다.
 *  시트는 앞의 ' 를 먹으므로 "'@10301" 은 저장될 때 @10301 이 된다 — 그래서 이 값으로 '@' 를 본다. */
var NICK_INV_ = '\\u0000-\\u001F\\u007F-\\u009F\\u00AD\\u034F\\u061C\\u115F\\u1160\\u17B4\\u17B5\\u180E\\u200B-\\u200F\\u2028-\\u202E\\u2060-\\u206F\\u3164\\uFEFF\\uFFA0\\s';
var NICK_HEAD_ = new RegExp('^[' + NICK_INV_ + '\'"`\\u2018-\\u201F\\u2032-\\u2037]+'), NICK_TAIL_ = new RegExp('[' + NICK_INV_ + ']+$');
function nickCheck_(s) {
  s = String(s == null ? '' : s);
  try { s = s.normalize('NFKC'); } catch (e) {}
  /* 검사용에서는 숨은 글자를 가운데까지 모두 지운다(ZWSP·ZWNJ·ZWJ·WJ·BOM·소프트하이픈 등 Cf 범주, 제어 문자, 한글 채움 문자) —
     '친구 a\u200Bbcd' 로 가린 이름 검사를 빠져나가지 못하게. 저장·표시용 별명(이모지의 ZWJ)은 그대로 둔다. */
  try { s = s.replace(new RegExp('[\\p{Cf}\\p{Cc}\\u034F\\u115F\\u1160\\u17B4\\u17B5\\u3164\\uFFA0]', 'gu'), ''); } catch (e) { s = s.replace(new RegExp('[' + NICK_INV_ + ']', 'g'), function (m) { return /\s/.test(m) ? m : ''; }); }
  return s.replace(NICK_HEAD_, '').replace(NICK_TAIL_, '').replace(/\s+/g, ' ');
}
/** '@학번' 이나 가린 이름('친구 xxxx')처럼 보이는 별명은 로그인(토큰)한 그 학생만 쓴다 */
function nickNeedsToken_(c) { return c.charAt(0) === '@' || /^친구 [A-Za-z0-9]{4}$/.test(c); }
/** 요청의 별명 → { nick: 저장할 별명, ok }. 평범한 별명은 보낸 그대로(cut_ 만) 저장해 글 식별·'(나)' 가 예전과 같다.
 *  토큰이 필요한 별명은 본인일 때만 받고, 저장은 '@학번' 한 가지 모양으로(공개 목록에서 늘 가려지게). */
function nickIn_(raw, t) {
  var n = cut_(raw, 12), c = nickCheck_(raw);   /* 검사는 cut_ 전의 원래 값으로(cut_ 가 BOM 등을 공백으로 바꾸기 전) */
  if (!nickNeedsToken_(c)) return { nick: n, ok: true };
  var w = whoAmI_(t);
  return w && c === '@' + w.sid ? { nick: c, ok: true } : { nick: n, ok: false };
}
/** 탭에서 고른 줄만 꺼낸다 — 앞쪽 짧은 칸(반·별명·단원…, B 열부터 keyCols 칸)과 숨김 칸만 먼저 읽고,
 *  긴 칸(성과 JSON)이 든 줄 전체(1~ncol 칸)는 고른 줄만 읽는다. test(앞쪽 칸 배열, 숨김 글자) */
function pickRows_(sh, ncol, keyCols, hidCol, test) {
  var n = sh.getLastRow() - 1; if (n < 1) return [];
  var k = sh.getRange(2, 2, n, keyCols).getValues(), h = sh.getRange(2, hidCol, n, 1).getValues(), pick = [];
  for (var i = 0; i < n; i++) { k[i][0] = clsv_(k[i][0]); if (test(k[i], String(h[i][0]).trim())) pick.push(i); }
  if (!pick.length) return [];
  var lo = pick[0], hi = pick[pick.length - 1];
  if (pick.length > 12 || hi - lo < 40) {                   /* 많거나 붙어 있으면 한 덩어리로 */
    var blk = sh.getRange(lo + 2, 1, hi - lo + 1, ncol).getValues();
    return pick.map(function (i) { return blk[i - lo]; });
  }
  return pick.map(function (i) { return sh.getRange(i + 2, 1, 1, ncol).getValues()[0]; });
}
/** 덮어쓸 줄 찾기 — 앞쪽 짧은 칸만 읽는다. match(앞쪽 칸 배열) 가 참인 첫 줄 번호(시트 줄, 없으면 0) */
function findKeyRow_(sh, keyCols, match) {
  var n = sh.getLastRow() - 1; if (n < 1) return 0;
  var k = sh.getRange(2, 2, n, keyCols).getValues();
  for (var i = 0; i < n; i++) { k[i][0] = clsv_(k[i][0]); if (match(k[i])) return i + 2; }
  return 0;
}
/** 시트의 표준시를 스크립트와 맞춘다. 다르면 시각이 몇 시간씩 어긋나 기록된다. */
function ensureTz_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getSpreadsheetTimeZone() !== 'Asia/Seoul') ss.setSpreadsheetTimeZone('Asia/Seoul');
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function cut_(s, n) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n); }
/** 학생이 보낸 글이 = + - @ 로 시작하면 시트가 수식으로 실행한다(=IMPORTXML 로 자료를 빼돌릴 수도 있다).
 *  앞에 ' 를 붙여 글자로만 저장한다. 시트에서 읽으면 ' 는 빠진 채로 돌아온다. */
function safe_(s) { s = String(s == null ? '' : s); return /^[\s'"\u2018\u2019]*[=+\-@]/.test(s) ? "'" + s : s; }   /* 앞 공백·따옴표 뒤의 = 도 막는다 */
/** 반 코드·별명처럼 글자 그대로 남아야 하는 값. 시트는 '1-1' 을 날짜(1월 1일)로, '0101' 을 숫자(101)로 바꿔 버리므로
 *  숫자·날짜처럼 보이면 앞에 ' 를 붙여 글자로 저장한다(읽으면 ' 는 빠진다). 그러지 않으면 1학년 반(1-1~1-7)의 기록이 제 반을 찾지 못한다. */
function txt_(s) { s = safe_(s); return /^[\d\s.,\/:-]*\d[\d\s.,\/:-]*$/.test(s) ? "'" + s : s; }
/** 시트에서 읽은 반 코드 — 이미 날짜로 바뀐 것은 '월-일' 로 되돌린다(heal_ 과 같은 규칙). */
function clsv_(x) { return x instanceof Date ? (x.getMonth() + 1) + '-' + x.getDate() : String(x == null ? '' : x).trim().replace(/^'/, ''); }
function ms_(v) { var t = v instanceof Date ? v.getTime() : Date.parse(v); return isNaN(t) ? null : t; }
/** 반목록 기본값 — 예시 한 줄뿐. 준비하기가 '반목록' 탭이 없을 때 만든다. 선생님이 시트의 탭을 고친다(A열 코드, B열 이름).
 *  코드는 학생 주소(?cls=)와 기록에 쓰이므로 짧게: 1-1, 2-3, 2-물리A … (12자 안, 띄어쓰기 없이) */
var CLASSES = [['1-1', '1학년 1반 (예시 — 지우고 우리 반을 적으세요)']];
function classSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('반목록');
  if (!sh) {
    sh = ss.insertSheet('반목록');
    sh.getRange(1, 1, 200, 1).setNumberFormat('@');                    /* '1-1' 이 날짜(1월 1일)로 바뀌지 않게 A열을 글자 칸으로 */
    sh.getRange(1, 1, CLASSES.length, 2).setValues(CLASSES);
    sh.getRange('D1').setValue('A열: 반 코드 (예: 1-3, 2-물리A — 12자 안, 띄어쓰기 없이)   B열: 반 이름 (예: 1학년 3반)');
    sh.getRange('D2').setValue('한 줄에 한 반. 첫 줄부터 적고 제목 줄은 두지 마세요. 여기 적은 반만 학생 올리기를 받습니다. 예시 줄은 지우세요.');
    sh.setColumnWidth(1, 140); sh.setColumnWidth(2, 320); sh.setColumnWidth(4, 640);
  }
  return heal_(sh);
}
/** 반목록 A열에 날짜로 바뀐 반 코드(예: 2026-01-01 ← '1-1')가 있으면 '월-일' 글자로 되돌린다. */
function heal_(sh) {
  var n = sh.getLastRow(); if (n < 1) return sh;
  var rg = sh.getRange(1, 1, n, 1), v = rg.getValues(), bad = false;
  v = v.map(function (r) { var x = r[0]; if (x instanceof Date) { bad = true; return [(x.getMonth() + 1) + '-' + x.getDate()]; } return [x]; });
  if (bad) { rg.setNumberFormat('@'); rg.setValues(v); }
  return sh;
}
/** 반 코드 칸에 날짜로 바뀌어 들어간 값('1-1' → 1월 1일)을 모든 기록 탭에서 '월-일' 글자로 되돌린다.
 *  txt_ 를 쓰기 전에 쌓인 기록을 고치는 것 — 시트를 열 때와, 요청이 올 때 6시간에 한 번 저절로 돈다. */
function healCls_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), fixed = 0;
  [[SHEET, [2]], [LOG, [2]], [VOTE, [2]], [MEASURE, [2]], ['돌려읽기', [2]], ['동료평가', [2]], ['질문', [2]], ['명단', [4, 5]]].forEach(function (t) {
    var sh = ss.getSheetByName(t[0]), n = sh ? sh.getLastRow() - 1 : 0; if (n < 1) return;
    t[1].forEach(function (col) {
      var rg = sh.getRange(2, col, n, 1), v = rg.getValues(), bad = false;
      /* 다시 쓸 때 글자는 모두 txt_ 로 — 그대로 쓰면 이미 글자로 있던 '1-2' 도 날짜로 바뀐다 */
      v = v.map(function (r) { if (r[0] instanceof Date) { bad = true; fixed++; return [txt_(clsv_(r[0]))]; } return [typeof r[0] === 'string' ? txt_(r[0]) : r[0]]; });
      if (bad) rg.setValues(v);
    });
  });
  return fixed;
}
function healClsOnce_() {
  var c = CacheService.getScriptCache(); if (c.get('clsHeal')) return;
  var lk = LockService.getScriptLock(); if (!lk.tryLock(5000)) return;
  try { healCls_(); c.put('clsHeal', '1', 21600); } catch (e) {} finally { lk.releaseLock(); }
}
function allowed_(cls) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('반목록');
  if (!sh || sh.getLastRow() < 1) return true;
  heal_(sh);
  var list = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(function (r) { return String(r[0]).trim(); }).filter(String);
  return list.length === 0 || list.indexOf(cls) !== -1;
}

function doGet(e) {
  var p = (e && e.parameter) || {};

  /* 학교·선생님 이름·반 목록·로그인 여부 — 열쇠 없음(연결 시험·학생 연결 확인 창) */
  if (p.action === 'info') return out_(info_());

  /* 한 반의 한 단원 — 친구들이 올린 것 */
  if (p.action === 'list') {
    var cls = cut_(p.cls, 12), unit = cut_(p.unit, 24), lk0 = 'L|' + cls + '|' + unit + '|' + gen_(cls), hit0 = cacheGet_(lk0);
    if (hit0) return out_(hit0);
    var items = [];
    pickRows_(sheet_(), 8, 3, 8, function (k, hid) { return k[0] === cls && String(k[2]) === unit && !hid; }).forEach(function (r) {
      var res = {};
      try { res = JSON.parse(r[5] || '{}'); } catch (err) {}
      delete res._ev;                                           // 수업 효과 기록은 선생님 화면에서만
      items.push({ nick: nickOut_(r[2]), results: res, line: String(r[6] || ''), t: r[0] });   // '@학번' 은 가린다
    });
    return out_(cachePut_(lk0, { ok: true, items: items }, 20));
  }

  /* 한 반의 활동 기록 — 어느 단원에서 몇 명이, 마지막이 언제인지 */
  if (p.action === 'classlog') {
    var c2 = cut_(p.cls, 12), ck2 = 'C|' + c2 + '|' + gen_(c2), hit2 = cacheGet_(ck2);
    if (hit2) return out_(hit2);
    var sh2 = sheet_(), n2 = sh2.getLastRow() - 1, by = {};
    var rs = n2 > 0 ? sh2.getRange(2, 1, n2, 5).getValues() : [], hs = n2 > 0 ? sh2.getRange(2, 8, n2, 1).getValues() : [];   /* 긴 성과 칸은 읽지 않는다 */
    for (var k = 0; k < rs.length; k++) {
      var w = rs[k];
      if (clsv_(w[1]) !== c2 || String(hs[k][0]).trim()) continue;
      var u = String(w[3]);
      if (!by[u]) by[u] = { unit: u, label: String(w[4] || ''), n: 0, last: null };
      by[u].n++;
      if (String(w[4] || '')) by[u].label = String(w[4]);
      var t = ms_(w[0]);
      if (t !== null && (by[u].last === null || t > by[u].last)) by[u].last = t;
    }
    var units = Object.keys(by).map(function (u) { return by[u]; });
    units.sort(function (a, b) { return (b.last || 0) - (a.last || 0); });
    return out_(cachePut_(ck2, { ok: true, units: units }, 30));
  }

  /* 한 반의 한 단원 · 한 측정 — 친구들이 올린 측정값 (숨김 칸에 글자가 있으면 빼고) */
  if (p.action === 'measures') {
    var mc = cut_(p.cls, 12), mu = cut_(p.unit, 24), mk = cut_(p.key, 12), mitems = [], mck = 'M|' + mc + '|' + mu + '|' + mk + '|' + gen_(mc), mhit = cacheGet_(mck);
    if (mhit) return out_(mhit);
    var msh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MEASURE);
    (msh ? pickRows_(msh, 7, 4, 7, function (k, hid) { return k[0] === mc && String(k[2]) === mu && String(k[3]) === mk && !hid; }) : []).forEach(function (mr) {
      var mo = {}; try { mo = JSON.parse(mr[5] || '{}'); } catch (err4) {}
      if (mo instanceof Array) mo = { v: mo };
      mitems.push({ nick: nickOut_(mr[2]), v: mo.v || [], g: String(mo.g || ''), t: ms_(mr[0]) });
    });
    return out_(cachePut_(mck, { ok: true, items: mitems }, 20));
  }

  /* 한 반의 한 단원에서 처음에 많이 틀린 문항 — 별명 없이 문항별 인원만(학생 화면의 ‘다시 풀기’가 쓴다) */
  if (p.action === 'classmiss') {
    var xc = cut_(p.cls, 12), xu = cut_(p.unit, 24), cnt = {}, ns = 0, xck = 'X|' + xc + '|' + xu + '|' + gen_(xc), xhit = cacheGet_(xck);
    if (xhit) return out_(xhit);
    var xr = pickRows_(sheet_(), 8, 3, 8, function (k, hid) { return k[0] === xc && String(k[2]) === xu && !hid; });
    for (var xi = 0; xi < xr.length; xi++) {
      var xw = xr[xi];
      var xres = {}; try { xres = JSON.parse(xw[5] || '{}'); } catch (err5) {}
      var xe = String(xres._ev || ''); if (!xe) continue; ns++;
      xe.split('|').forEach(function (part) {
        if (part.slice(0, 2) !== 'x:') return;
        part.slice(2).split(',').forEach(function (id) { if (/^[\w-]{1,8}$/.test(id)) cnt[id] = (cnt[id] || 0) + 1; });
      });
    }
    var top = Object.keys(cnt).map(function (id) { return { id: id, n: cnt[id] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 10);
    return out_(cachePut_(xck, { ok: true, students: ns, items: top }, 60));
  }

  /* 바로가기 탭 만들기 — 내용은 코드에 박힌 공개 링크뿐이라 열쇠 없이도 된다(이미 최신이면 아무것도 안 한다). */
  if (p.action === 'links') { ensureLinks_(false); return out_({ ok: true, ver: LINKS_VER, n: LINKS.length }); }

  /* 받는 반 코드 목록(반목록 탭 A열) — 코드는 학생 화면 소스에도 있는 공개 정보다. 비어 있으면 모든 반을 받는다. */
  if (p.action === 'classes') {
    var csh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('반목록');
    if (csh) heal_(csh);
    var codes = csh && csh.getLastRow() ? csh.getRange(1, 1, csh.getLastRow(), 1).getValues().map(function (r) { return String(r[0]).trim(); }).filter(String) : [];
    return out_({ ok: true, sheet: !!csh, classes: codes });
  }

  return out_({ ok: true, hello: 'sth-share', tz: SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(),
                now: new Date(), nowMs: Date.now() });
}

function doPost(e) {
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: '형식 오류' }); }
  if (!d || typeof d !== 'object') return out_({ ok: false, error: '형식 오류' });
  if (d.action === 'info') return out_(info_());              /* 열쇠 없음 — GET 과 같은 답 */
  healClsOnce_();
  /* 학생 로그인·학습 기록(accounts.gs) — action 이 acc 로 시작하는 요청 */
  if (/^acc[A-Z]/.test(String(d.action || ''))) return out_(accounts_(d));
  /* 익명 돌려 읽기·동료 평가·궁금한 것 게시판(community.gs) — action 이 peer·q 로 시작하는 요청 */
  if (/^(peer|q)[A-Z]/.test(String(d.action || ''))) return out_(community_(d));
  /* '@학번' 이름은 로그인한 학생만 쓴다(투표·올리기·측정값) — 토큰이 그 학번과 맞아야 받는다 */
  /* 판별용 값(nickCheck_)으로 본다 — "'@10301"·"＠10301"·앞 공백 같은 우회를 막는다. 저장은 NK.nick */
  var NK = /^(vote|post|measure)$/.test(String(d.action || '')) ? nickIn_(d.nick, d.t) : null;
  if (NK && !NK.ok) return out_({ ok: false, error: '다시 로그인해 주세요' });
  /* 교사 열쇠가 드는 요청은 주소창·방문 기록에 남지 않도록 POST 로만 받는다 */
  /* 선생님 화면 — 모든 반을 한눈에. 교사 열쇠가 맞아야 한다. */
  if (d.action === 'teacher') {
    if (!isTeacher_(d)) return out_({ ok: false, error: '열쇠가 맞지 않습니다' });
    var rs2 = sheet_().getDataRange().getValues();
    var cls_ = {}, cell = {}, units2 = {}, cs = {}, UI = unitInfo_();
    for (var a = 1; a < rs2.length; a++) {
      var v = rs2[a];
      if (String(v[7]).trim()) continue;
      var c = String(v[1]), un = String(v[3]), lb = String(v[4] || ''), nk = String(v[2]), tt = ms_(v[0]);
      if (!c || !un) continue;
      if (!cls_[c]) cls_[c] = { cls: c, nicks: {}, units: {}, last: null };
      cls_[c].nicks[nk] = 1; cls_[c].units[un] = 1;
      if (tt !== null && (cls_[c].last === null || tt > cls_[c].last)) cls_[c].last = tt;
      /* 과목별 — 반마다 그 과목을 올린 학생 수 */
      var sj = (UI.by[un] || {}).subj || '기타', sk = c + '\u0000' + sj;
      if (!cs[sk]) cs[sk] = { cls: c, subj: sj, nicks: {}, units: {}, last: null };
      cs[sk].nicks[nk] = 1; cs[sk].units[un] = 1;
      if (tt !== null && (cs[sk].last === null || tt > cs[sk].last)) cs[sk].last = tt;
      var ck = c + '\u0000' + un;
      if (!cell[ck]) cell[ck] = { cls: c, unit: un, n: 0, last: null };
      cell[ck].n++;
      if (tt !== null && (cell[ck].last === null || tt > cell[ck].last)) cell[ck].last = tt;
      if (lb) units2[un] = lb;
      else if (!units2[un]) units2[un] = un;
    }
    var classes = Object.keys(cls_).map(function (c) {
      return { cls: c, students: Object.keys(cls_[c].nicks).length, units: Object.keys(cls_[c].units).length, last: cls_[c].last };
    });
    classes.sort(function (x, y) { return x.cls < y.cls ? -1 : (x.cls > y.cls ? 1 : 0); });

    /* 최근 활동 — '활동' 시트의 끝에서부터 */
    var lg = logSheet_(), recent = [];
    var lastRow = lg.getLastRow();
    if (lastRow > 1) {
      var from = Math.max(2, lastRow - 59);
      var block = lg.getRange(from, 1, lastRow - from + 1, 7).getValues();
      for (var b = block.length - 1; b >= 0; b--) {
        var g = block[b];
        recent.push({ t: ms_(g[0]), cls: String(g[1]), nick: String(g[2]), unit: String(g[3]), label: String(g[4] || ''), n: g[5], kind: String(g[6] || '') });
      }
    }
    var bySubj = Object.keys(cs).map(function (k4) { var x = cs[k4]; return { cls: x.cls, subj: x.subj, students: Object.keys(x.nicks).length, units: Object.keys(x.units).length, last: x.last }; });
    return out_({ ok: true, classes: classes, cells: Object.keys(cell).map(function (k2) { return cell[k2]; }), units: units2, recent: recent, bySubj: bySubj });
  }

  /* 수업 효과 — 단원 × 반 마다 완료율·첫 추리 정답률·한 번에 맞힌 비율·막힌 장면. 교사 열쇠가 맞아야 한다.
     학생 화면이 올린 results._ev ( g:키=1/0,… | e:이야기=푼/전체@막힌 장면,… | q:한 번에/손댄 | x:처음에 틀린 문항,… ) 를 모은다. */
  if (d.action === 'evidence') {
    if (!isTeacher_(d)) return out_({ ok: false, error: '열쇠가 맞지 않습니다' });
    var ev = sheet_().getDataRange().getValues(), agg = {};
    for (var x = 1; x < ev.length; x++) {
      var q = ev[x];
      if (String(q[7]).trim()) continue;
      var ec = String(q[1]), eu = String(q[3]);
      if (!ec || !eu) continue;
      var rr = {}; try { rr = JSON.parse(q[5] || '{}'); } catch (err2) {}
      var ak = eu + '\u0000' + ec;
      if (!agg[ak]) agg[ak] = { unit: eu, label: String(q[4] || ''), cls: ec, n: 0, withEv: 0, g1: 0, gn: 0, gates: {}, eps: {}, q1: 0, qt: 0, lab: 0, pc: {}, miss: {}, over: {} };
      var A = agg[ak]; A.n++;
      if (/응용 \d+\/\d+ 해결/.test(String(rr.rLab || '')) && !/응용 0\//.test(String(rr.rLab))) A.lab++;
      var s0 = String(rr._ev || '');
      if (!s0) continue;
      A.withEv++;
      s0.split('|').forEach(function (part) {
        var tag = part.slice(0, 2), body = part.slice(2);
        if (!body) return;
        body.split(',').forEach(function (it) {
          if (tag === 'g:') {
            var kv = it.split('='); if (kv.length < 2) return;
            var gg = A.gates[kv[0]] || (A.gates[kv[0]] = { k: kv[0], n: 0, ok: 0 });
            gg.n++; A.gn++; if (kv[1].charAt(0) === '1') { gg.ok++; A.g1++; }
          } else if (tag === 'e:') {
            var m = /^([^=]+)=(\d+)\/(\d+)(?:@(\d+))?$/.exec(it); if (!m) return;
            var ee = A.eps[m[1]] || (A.eps[m[1]] = { k: m[1], tot: +m[3], n: 0, done: 0, stuck: {} });
            ee.n++; if (+m[2] >= +m[3]) ee.done++; else if (m[4]) ee.stuck[m[4]] = (ee.stuck[m[4]] || 0) + 1;
          } else if (tag === 'q:') {
            var qm = /^(\d+)\/(\d+)$/.exec(it); if (qm) { A.q1 += +qm[1]; A.qt += +qm[2]; }
          } else if (tag === 'h:') {
            var hm = /^(\d+)\/(\d+)\/(\d+)$/.exec(it); if (hm) { A.ls = (A.ls || 0) + +hm[1]; A.lt = (A.lt || 0) + +hm[2]; A.hs = (A.hs || 0) + +hm[3]; }
          } else if (tag === 'p:') {
            pcAdd_(A.pc, it);
          } else if (tag === 'x:') {
            if (/^[\w-]{1,8}$/.test(it)) A.miss[it] = (A.miss[it] || 0) + 1;    // 처음에 틀린 문항
          } else if (tag === 'o:') {
            if (/^[\w-]{1,8}$/.test(it)) A.over[it] = (A.over[it] || 0) + 1;    // 확실하다고 했는데 틀린 문항
          }
        });
      });
    }
    var list = Object.keys(agg).map(function (k3) {
      var A = agg[k3];
      A.gates = Object.keys(A.gates).map(function (g2) { return A.gates[g2]; });
      A.eps = Object.keys(A.eps).map(function (e2) { return A.eps[e2]; });
      A.pc = Object.keys(A.pc).sort().map(function (p2) { return A.pc[p2]; });
      return A;
    });
    list.sort(function (a1, b1) { return a1.unit < b1.unit ? -1 : (a1.unit > b1.unit ? 1 : (a1.cls < b1.cls ? -1 : 1)); });
    return out_({ ok: true, rows: list });
  }

  /* 한 반 · 한 단원의 학생별 기록 — 모둠 편성과 '먼저 가 볼 학생'에 쓴다. 교사 열쇠가 맞아야 한다.
     학생 글(한 줄)은 보내지 않는다. 별명·첫 추리(맞음 여부·고른 보기)·이야기 진행·문항·실험실만. */
  if (d.action === 'students') {
    if (!isTeacher_(d)) return out_({ ok: false, error: '열쇠가 맞지 않습니다' });
    var wc = cut_(d.cls, 12), wu = cut_(d.unit, 24), sv = sheet_().getDataRange().getValues(), st = [];
    for (var y = 1; y < sv.length; y++) {
      var w = sv[y];
      if (String(w[7]).trim() || String(w[1]) !== wc || String(w[3]) !== wu) continue;
      var wr = {}; try { wr = JSON.parse(w[5] || '{}'); } catch (err3) {}
      var one = { nick: String(w[2]), t: ms_(w[0]), g: {}, e: {}, q: null, h: null, p: {}, x: [], o: [], r: null };
      String(wr._ev || '').split('|').forEach(function (part) {
        var tag = part.slice(0, 2), body = part.slice(2);
        if (!body) return;
        body.split(',').forEach(function (it) {
          if (tag === 'g:') { var kv = it.split('='); if (kv.length < 2) return; var gv = kv[1].split('~'); one.g[kv[0]] = [+gv[0], gv.length > 1 ? +gv[1] : null]; }
          else if (tag === 'e:') { var m = /^([^=]+)=(\d+)\/(\d+)(?:@(\d+))?$/.exec(it); if (m) one.e[m[1]] = [+m[2], +m[3], m[4] ? +m[4] : 0]; }
          else if (tag === 'q:') { var qm = /^(\d+)\/(\d+)$/.exec(it); if (qm) one.q = [+qm[1], +qm[2]]; }
          else if (tag === 'h:') { var hm = /^(\d+)\/(\d+)\/(\d+)$/.exec(it); if (hm) one.h = [+hm[1], +hm[2], +hm[3]]; }
          else if (tag === 'p:') { var pm = PC_RE.exec(it); if (pm) one.p[pm[1]] = [pm[2], pm[3] == null ? null : +pm[3]]; }
          else if (tag === 'x:') { if (/^[\w-]{1,8}$/.test(it)) one.x.push(it); }
          else if (tag === 'o:') { if (/^[\w-]{1,8}$/.test(it)) one.o.push(it); }
          else if (tag === 'r:') { var rm = /^(\d+)\/(\d+)$/.exec(it); if (rm) one.r = [+rm[1], +rm[2]]; }
        });
      });
      st.push(one);
    }
    return out_({ ok: true, cls: wc, unit: wu, students: st });
  }

  /* 옛 시트의 기록을 옮겨 붙인다 — 교사 열쇠와 confirm:'옮김' 이 있어야 한다. rows: share 줄들, logs: 활동 줄들(첫 칸은 시각 숫자). */
  if (d.action === 'import') {
    if (!isTeacher_(d) || d.confirm !== '옮김') return out_({ ok: false, error: '열쇠 또는 확인이 맞지 않습니다' });
    if (!isAdmin_(d)) return out_({ ok: false, error: ADMIN_ERR });
    ensureTz_();
    var ilk = LockService.getScriptLock(); if (!ilk.tryLock(20000)) return out_({ ok: false, error: '잠시 뒤 다시' });
    try {
      var fix = function (r, n) { var o = []; for (var c = 0; c < n; c++) { var v = r[c]; o.push(c === 0 ? new Date(+v || Date.parse(v) || Date.now()) : (c <= 2 ? txt_ : safe_)(v == null ? '' : v)); } return o; };
      var A1 = (d.rows || []).slice(0, 5000).map(function (r) { return fix(r, 8); });
      var A2 = (d.logs || []).slice(0, 20000).map(function (r) { return fix(r, 7); });
      if (A1.length) { var s1 = sheet_(); s1.getRange(s1.getLastRow() + 1, 1, A1.length, 8).setValues(A1); }
      if (A2.length) { var s2 = logSheet_(); s2.getRange(s2.getLastRow() + 1, 1, A2.length, 7).setValues(A2); }
    } finally { ilk.releaseLock(); }
    return out_({ ok: true, rows: A1.length, logs: A2.length });
  }

  /* 한 반의 자료를 지운다 — 교사 열쇠가 맞고 confirm 을 붙였을 때만.
     시험 자료를 치우거나 지난 학년도 반을 정리할 때 쓴다. 되돌릴 수 없다. */
  if (d.action === 'wipe') {
    if (!isTeacher_(d)) return out_({ ok: false, error: '열쇠가 맞지 않습니다' });
    if (!isAdmin_(d)) return out_({ ok: false, error: ADMIN_ERR });     /* 지우기는 관리 열쇠까지 */
    var wc = cut_(d.cls, 12);
    if (!wc) return out_({ ok: false, error: '지울 반을 적어 주세요' });
    if (cut_(d.confirm, 10) !== '지움') return out_({ ok: false, error: 'confirm=지움 이 필요합니다' });
    var gone = 0;
    var lk = LockService.getScriptLock(); if (!lk.tryLock(20000)) return out_({ ok: false, error: '잠시 뒤 다시 시도해 주세요' });
    try {
      [sheet_(), logSheet_(), measureSheet_(), voteSheet_()].forEach(function (sh) {
        var vs = sh.getDataRange().getValues();
        for (var r = vs.length - 1; r >= 1; r--) {
          if (String(vs[r][1]) === wc) { sh.deleteRow(r + 1); gone++; }
        }
      });
    } finally { lk.releaseLock(); }
    bump_(wc);
    return out_({ ok: true, removed: gone });
  }

  /* 첫 추리 투표 — 처음 고른 보기와 (짝과 이야기한 뒤) 다시 고른 보기의 번호만 받는다. 같은 반·별명·단원·열쇠는 덮어쓴다. */
  if (d.action === 'vote') {
    var vc = cut_(d.cls, 12), vn = NK.nick, vu = cut_(d.unit, 24), vk = cut_(d.key, 12);
    if (!vc || !vn || !vu || !vk) return out_({ ok: false, error: '반·별명·단원이 필요합니다' });
    if (!allowed_(vc)) return out_({ ok: false, error: '등록되지 않은 반 코드입니다' });
    var va = parseInt(d.a, 10), vb = d.b == null || d.b === '' ? '' : parseInt(d.b, 10);
    if (!(va >= 0 && va < 8) || (vb !== '' && !(vb >= 0 && vb < 8))) return out_({ ok: false, error: '보기 번호가 맞지 않습니다' });
    var vrow = [new Date(), txt_(vc), txt_(vn), safe_(vu), safe_(vk), va, vb, ''], vdone = false;
    ensureTz_();
    var vl = LockService.getScriptLock();
    if (!vl.tryLock(20000)) return out_({ ok: false, error: '지금 올리는 친구가 많습니다. 잠시 뒤 다시 눌러 주세요' });
    try {
      var vsh = voteSheet_(), vat = findKeyRow_(vsh, 4, function (k) { return k[0] === vc && String(k[1]) === vn && String(k[2]) === vu && String(k[3]) === vk; });
      if (vat) { vrow[7] = vsh.getRange(vat, 8).getValue(); vsh.getRange(vat, 1, 1, vrow.length).setValues([vrow]); vdone = true; }
      else vsh.appendRow(vrow);
    } finally { vl.releaseLock(); }
    return out_({ ok: true, updated: vdone });
  }

  /* 첫 추리 투표 모아 보기 — 교사 열쇠가 맞아야 한다. 보기마다 처음·다시 인원(별명은 보내지 않는다). */
  if (d.action === 'votes') {
    if (!isTeacher_(d)) return out_({ ok: false, error: '열쇠가 맞지 않습니다' });
    var wc2 = cut_(d.cls, 12), wu2 = cut_(d.unit, 24), gs = {};
    var vs2 = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VOTE), vv = vs2 ? vs2.getDataRange().getValues() : [];
    for (var vj = 1; vj < vv.length; vj++) {
      var q2 = vv[vj];
      if (String(q2[1]) !== wc2 || String(q2[3]) !== wu2 || String(q2[7]).trim()) continue;
      var gk = String(q2[4]), G = gs[gk] || (gs[gk] = { k: gk, n: 0, a: [], b: [], nb: 0, moved: 0, last: null });
      var a1 = +q2[5], b1 = q2[6] === '' ? null : +q2[6];
      G.n++; G.a[a1] = (G.a[a1] || 0) + 1;
      if (b1 !== null) { G.nb++; G.b[b1] = (G.b[b1] || 0) + 1; if (b1 !== a1) G.moved++; }
      var tq = ms_(q2[0]); if (tq !== null && (G.last === null || tq > G.last)) G.last = tq;
    }
    return out_({ ok: true, gates: Object.keys(gs).map(function (k5) { var G2 = gs[k5]; for (var z = 0; z < 8; z++) { G2.a[z] = G2.a[z] || 0; G2.b[z] = G2.b[z] || 0; } return G2; }) });
  }

  /* 우리 반 측정값(선택 활동) — 숫자 1~3개만 받는다. 같은 반·별명·단원·측정은 덮어쓴다. */
  if (d.action === 'measure') {
    var qc = cut_(d.cls, 12), qn = NK.nick, qu = cut_(d.unit, 24), qk = cut_(d.key, 12);
    if (!qc || !qn || !qu || !qk) return out_({ ok: false, error: '반·별명·단원이 필요합니다' });
    if (!allowed_(qc)) return out_({ ok: false, error: '등록되지 않은 반 코드입니다' });
    var qv = (d.v instanceof Array ? d.v : []).slice(0, 3).map(Number).filter(function (x) { return isFinite(x) && Math.abs(x) < 1e7; })
      .map(function (x) { return Math.round(x * 1000) / 1000; });
    if (!qv.length) return out_({ ok: false, error: '측정값이 없습니다' });
    var qg = cut_(d.g, 10).replace(/[<>&"]/g, '');                 // (선택) 잰 자리 같은 무리 이름
    var qrow = [new Date(), txt_(qc), txt_(qn), safe_(qu), safe_(qk), JSON.stringify(qg ? { v: qv, g: qg } : { v: qv }), ''], qa = false;
    ensureTz_();
    var ql = LockService.getScriptLock();
    if (!ql.tryLock(20000)) return out_({ ok: false, error: '지금 올리는 친구가 많습니다. 잠시 뒤 다시 눌러 주세요' });
    try {
      var qsh = measureSheet_(), qat = findKeyRow_(qsh, 4, function (k) { return k[0] === qc && String(k[1]) === qn && String(k[2]) === qu && String(k[3]) === qk; });
      if (qat) { qrow[6] = qsh.getRange(qat, 7).getValue(); qsh.getRange(qat, 1, 1, qrow.length).setValues([qrow]); qa = true; }
      else qsh.appendRow(qrow);
    } finally { ql.releaseLock(); }
    bump_(qc);
    return out_({ ok: true, updated: qa });
  }

  if (d.action !== 'post') return out_({ ok: false, error: '알 수 없는 요청' });
  var cls = cut_(d.cls, 12), nick = NK.nick, unit = cut_(d.unit, 24);
  if (!cls || !nick || !unit) return out_({ ok: false, error: '반·별명·단원이 필요합니다' });
  if (!allowed_(cls)) return out_({ ok: false, error: '등록되지 않은 반 코드입니다' });
  var res = {}, keys = Object.keys(d.results || {}).slice(0, 12);
  keys.forEach(function (k) { res[cut_(k, 8)] = cut_(d.results[k], 300); });
  var label = cut_(d.unitLabel, 60);
  var row = [new Date(), txt_(cls), txt_(nick), safe_(unit), safe_(label), JSON.stringify(res), safe_(cut_(d.line, 300)), ''];
  var again = false;

  ensureTz_();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return out_({ ok: false, error: '지금 올리는 친구가 많습니다. 잠시 뒤 다시 눌러 주세요' });
  try {
    var sh = sheet_(), at = findKeyRow_(sh, 3, function (k) { return k[0] === cls && String(k[1]) === nick && String(k[2]) === unit; });   /* 반·별명·단원 세 칸만 읽는다 */
    if (at) {
      row[7] = sh.getRange(at, 8).getValue();                  // 숨김 표시는 유지
      sh.getRange(at, 1, 1, row.length).setValues([row]);
      again = true;
    } else sh.appendRow(row);
    /* 활동 기록은 덮어쓰지 않고 쌓는다 */
    logSheet_().appendRow([new Date(), txt_(cls), txt_(nick), safe_(unit), safe_(label), keys.filter(function (k) { return k !== '_ev'; }).length, again ? '다시' : '처음']);
  } finally { lock.releaseLock(); }
  bump_(cls);                                                  /* 친구 목록이 바로 새로 보이게(세대를 바꾼다) */
  return out_({ ok: true, updated: again });
}

/** 준비하기에서 만드는 탭 — 빈 시트에서 이 순서로 모두 생긴다(이미 있는 탭은 그대로 둔다). */
var SETUP_TABS = ['설정', '반목록', '바로가기', 'share', '활동', '투표', '측정값', '명단', '기기', '학습', '학습기록', '돌려읽기', '동료평가', '질문'];
/** 빈 시트를 쓸 수 있게 만든다 — 탭·열쇠·설정 칸·반목록 예시. 여러 번 눌러도 적어 둔 값과 기록은 그대로다. */
function setup_() {
  ensureTz_();
  var key = teacherKey_(), adm = adminKey_();
  accSecretRead_();                                        /* 로그인 비밀 열쇠(설정 B3)도 사본마다 새로 */
  var ss = SpreadsheetApp.getActiveSpreadsheet(), conf = ss.getSheetByName(CONF);
  confFields_(conf);
  guide_(conf);                                            /* 설정 탭 16줄부터 '쓰는 법' */
  pinWinWrite_(pinWinRead_(true));                         /* 설정 6줄 'PIN 정하기 열림' 칸 */
  classSheet_();
  sheet_(); logSheet_(); voteSheet_(); measureSheet_();
  rosterSheet_(); deviceSheet_(); learnSheet_(); learnLogSheet_();
  peerSheet_(); rateSheet_(); qSheet_();
  ensureLinks_(true);
  /* 새 스프레드시트에 처음부터 있던 빈 탭(시트1 / Sheet1)은 치운다 */
  try {
    ['시트1', 'Sheet1'].forEach(function (n) { var b = ss.getSheetByName(n); if (b && b.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(b); });
  } catch (e) {}
  try { ss.setActiveSheet(conf); } catch (e) {}
  return { key: key, admin: adm, tabs: SETUP_TABS.filter(function (n) { return !!ss.getSheetByName(n); }) };
}
/** 시트 메뉴 '준비하기' — 권한을 승인하고, 탭을 만들고, 열쇠를 보여 준다. */
function 준비하기() {
  var r = setup_();
  SpreadsheetApp.getUi().alert('준비되었습니다.\n\n' +
    '1) 설정 탭: 학교 이름 · 선생님 이름 · 학생 로그인(예/아니요)을 B열에 적으세요.\n' +
    '2) 반목록 탭: 예시 줄을 지우고 A열에 반 코드, B열에 반 이름을 적으세요.\n' +
    '3) (로그인을 쓰면) 명단 탭 2줄부터 학번 · 이름 · 학년 · 반 · 수업 반을 적으세요.\n' +
    '4) 확장 프로그램 → Apps Script → 배포 → 새 배포 → 웹 앱 (실행: 나, 액세스: 모든 사용자) → 웹 앱 주소(…/exec)를 복사해 사이트의 class-config.js 에 넣으세요.\n' +
    '자세한 순서는 설정 탭 아래쪽 "쓰는 법" 에 있습니다.\n\n' +
    '교사 열쇠: ' + r.key + '\n선생님 화면(반별 활동·학생 기록)에 넣으면 모든 반이 보입니다(브라우저를 닫으면 잊습니다).\n\n' +
    '관리 열쇠: ' + r.admin + '\nPIN 초기화·명단 넣기·반 지우기 때만 한 번씩 넣습니다.\n\n두 열쇠는 설정 탭 B1·B5 에도 있습니다. 남에게 알려 주지 마세요.');
}
/** 시트 메뉴 — 한 반(또는 * = 모든 반)의 'PIN 정하기'를 20분 연다. 선생님 화면(학습 기록 → 명단 · 로그인)에서도 된다. */
function PIN정하기열기() {
  var ui = SpreadsheetApp.getUi(), r = ui.prompt('PIN 정하기 열기', '반 코드를 적으세요(예: 1-3). 모든 반은 * . 20분 동안 이 반이 열린 것으로 표시됩니다.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var c = cut_(r.getResponseText(), 16); if (!c) return;
  var o = pinWinRead_(true); o[c] = Date.now() + 20 * 60e3; pinWinWrite_(o);
  ui.alert(c + ' 반 PIN 정하기를 20분 열었습니다.');
}
/** 시트 메뉴 — 한 학생의 PIN · 잠금을 풀고 그 학생의 로그인을 모두 끊는다(학습 기록은 그대로).
 *  선생님 화면의 'PIN 초기화'(accPinReset)와 같다. 시트 주인만 메뉴를 누를 수 있으므로 열쇠는 묻지 않는다. */
function PIN초기화메뉴() {
  var ui = SpreadsheetApp.getUi(), r = ui.prompt('PIN 초기화', 'PIN 을 잊었거나 잠긴 학생의 학번을 적으세요. 그 학생은 다음 로그인 때 PIN 6자리를 새로 정합니다(학습 기록은 그대로).', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var sid = sid_(r.getResponseText()); if (!sid) { ui.alert('학번을 숫자로 적어 주세요.'); return; }
  var res = accounts_({ action: 'accPinReset', key: teacherKey_(), admin: adminKey_(), sid: sid });
  ui.alert(res.ok ? sid + ' 학생의 PIN 을 초기화했습니다. 다음 로그인 때 새 PIN 을 정합니다.' : (res.error || '초기화하지 못했습니다.'));
}
/** 설정 탭의 '쓰는 법' — 16줄부터 A열에 적는다. 다른 글이 있으면 건드리지 않는다(준비하기를 다시 눌러도 같은 글로 덮어씁). */
var GUIDE_AT_ = 16, GUIDE_TITLE_ = '▼ 쓰는 법 (짧게)';
var GUIDE_ = [
  GUIDE_TITLE_,
  '1) 반목록 탭: A열에 반 코드(예: 1-3, 2-물리A — 12자 안, 띄어쓰기 없이), B열에 반 이름. 예시 줄은 지웁니다. 여기 적힌 반만 학생 기록을 받습니다.',
  '2) 학생 로그인을 쓰려면 위 "학생 로그인" 칸을 예 로, 명단 탭 2줄부터 학번 · 이름 · 학년 · 반 · 수업 반(여러 개면 쉼표)을 적습니다. PIN 칸은 비워 둡니다.',
  '3) 확장 프로그램 › Apps Script › 배포 › 새 배포 › 유형: 웹 앱, 실행: 나, 액세스: 모든 사용자 → 배포 → 웹 앱 주소(…/exec)를 사이트의 class-config.js 에 넣습니다.',
  '4) 코드를 고친 뒤에는 새 배포가 아니라 배포 › 배포 관리 › 연필 › 버전: 새 버전 › 배포. 그래야 주소가 그대로입니다.',
  '5) 학생은 처음 로그인 때 명단의 학번 · 이름이 맞으면 PIN 6자리를 정합니다. 수업 시간에 다 함께 처음 로그인하게 하세요.',
  '6) PIN 을 잊었거나 잠기면 메뉴 우리 반 공유 › PIN 초기화 에 학번을 넣습니다(5번 틀리면 10분, 10번째부터 6시간 잠김).',
  '7) 학년 · 학기가 바뀌면 메뉴 우리 반 공유 › 새 학기 정리. 기록은 "보관 날짜" 탭으로 복사되고 원래 탭은 비워집니다. 되돌리는 법은 그 보관 안내 탭에 있습니다.',
  '8) 교사 열쇠(B1) · 관리 열쇠(B5) · 로그인 비밀 열쇠(B3)는 남에게 알려 주지 마세요. 이 시트의 공유는 "제한됨"으로 둡니다. 학생 자료는 이 시트에만 남습니다.'
];
function guide_(sh) {
  var top = String(sh.getRange(GUIDE_AT_, 1).getValue()).trim();
  if (top && top !== GUIDE_TITLE_) return sh;
  sh.getRange(GUIDE_AT_, 1, GUIDE_.length, 1).setValues(GUIDE_.map(function (s) { return [s]; }));
  try { sh.getRange(GUIDE_AT_, 1).setFontWeight('bold'); } catch (e) {}
  return sh;
}
function onOpen() {
  SpreadsheetApp.getUi().createMenu('우리 반 공유').addItem('준비하기 / 교사 열쇠 보기', '준비하기').addItem('바로가기 다시 만들기', '바로가기')
    .addItem('PIN 정하기 열기 (20분)', 'PIN정하기열기').addItem('PIN 초기화 (학생 한 명)', 'PIN초기화메뉴')
    .addItem('생각 점검 표 새로 만들기', '생각점검').addItem('과목별 보기 새로 만들기 (반별 명단 · 과목 탭)', '과목별보기메뉴')
    .addSeparator().addItem('새 학기 정리 (지난 기록 보관 후 비우기)', '새학기정리').addToUi();   /* newterm.gs */
  try { ensureLinks_(false); } catch (e) {}
  try { healCls_(); } catch (e) {}
  try { 과목별보기(true); } catch (e) {}                          /* 열 때마다 반별 명단·과목 탭을 최신으로 */
}
function 바로가기() { ensureLinks_(true); SpreadsheetApp.getActiveSpreadsheet().setActiveSheet(SpreadsheetApp.getActiveSpreadsheet().getSheetByName('바로가기')); }
/** 설정 탭 '사이트 주소' — https:// 로 시작하는 주소만, 끝에 / 를 붙여 돌려준다. 없거나 이상하면 ''. */
function siteBase_() {
  var b = cut_(confGet_(CONF_SITE), 200);
  if (!/^https:\/\/[^\s"<>]+$/.test(b)) return '';
  return b.replace(/[?#].*$/, '').replace(/\/*$/, '/');
}
/** '바로가기' 탭 — 내 사이트의 허브와 전 과목·전 단원 링크(links.gs 의 LINKS 는 사이트 안 상대 주소).
 *  앞 주소는 설정 탭 '사이트 주소' 칸. 목록·주소가 바뀌었거나 force 이면 다시 쓴다. */
function ensureLinks_(force) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('바로가기'), fresh = !sh;
  var base = siteBase_(), ver = LINKS_VER + '|' + base;
  if (!sh) sh = ss.insertSheet('바로가기', ss.getSheetByName('반목록') ? 2 : 1);
  if (!force && !fresh && String(sh.getRange('H1').getValue()) === ver) return sh;
  sh.clear();
  if (!base) {
    sh.getRange('A1').setValue('바로가기 — 설정 탭의 "사이트 주소" 칸에 내 사이트 주소(예: https://내계정.github.io/science-hub-open/)를 적은 뒤, 메뉴 우리 반 공유 → 바로가기 다시 만들기 를 누르면 모든 과목·단원 링크가 여기에 생깁니다.');
    sh.getRange('H1').setValue(ver).setFontColor('#bbbbbb');
    sh.setColumnWidth(1, 900);
    return sh;
  }
  var head = [['구분', '학년', '과목', '단원', '학생 화면', '교사 미리 보기(모든 장면 열림)']];
  var body = LINKS.map(function (r) {
    var u = base + r[4], q = function (s) { return String(s).replace(/"/g, '""'); };
    return [r[0], r[1], r[2], r[3], '=HYPERLINK("' + q(u) + '","' + q(r[3] && r[0] === '단원' ? '열기' : '열기 ↗') + '")',
            r[0] === '단원' ? '=HYPERLINK("' + q(u + '?open=1') + '","미리 보기")' : ''];
  });
  sh.getRange(1, 1, 1, 6).setValues(head).setFontWeight('bold').setBackground('#e8f0fe');
  sh.getRange(2, 1, body.length, 6).setValues(body);
  sh.getRange('H1').setValue(ver).setFontColor('#bbbbbb');
  sh.setFrozenRows(1);
  [70, 60, 150, 300, 90, 170].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  for (var i = 0; i < LINKS.length; i++) if (LINKS[i][0] !== '단원') sh.getRange(i + 2, 1, 1, 6).setBackground(LINKS[i][0] === '교사' ? '#fff4d6' : '#f3f6fb').setFontWeight('bold');
  return sh;
}

/* =========================================================================
   내 생각 점검(사전·사후 오개념 진단) — 학생 화면 assets/precheck.js 가 올리는 _ev 의 p: 조각
     p:문장=처음>나중,…   처음: 2 맞음·확실, 1 맞음·반반, 0 모름, -1 틀림·반반, -2 틀림·확실, n 답 없음 / 나중: 1 맞음, 0 틀림
   ========================================================================= */
var PC_RE = /^([a-z0-9]+)=(-?\d|n)(?:>(-?\d))?$/;
/** 한 문장의 처음·나중 기록을 더한다. 나중 값은 2·1(맞음)·-1·-2(틀림), 예전 기록의 0 은 틀림으로 본다.
 *  짝(처음·나중 모두 있는 것)으로 사전·사후 정답, 확신 오답(굳은 오개념), 변화 유형을 센다. */
function pcAdd_(store, it) {
  var m = PC_RE.exec(it); if (!m) return;
  var x = store[m[1]] || (store[m[1]] = { k: m[1], n: 0, ok: 0, sure: 0, wrong: 0, sureWrong: 0, unk: 0, an: 0, aok: 0, fix: 0,
                                           pn: 0, pre: 0, post: 0, preSW: 0, postSW: 0, keep: 0, slip: 0, stay: 0 });
  var f = m[2] === 'n' ? null : +m[2], a = m[3] == null ? null : +m[3];
  if (f !== null) {
    x.n++;
    if (f > 0) x.ok++; else if (f < 0) x.wrong++; else x.unk++;
    if (f === -2) x.sureWrong++;
    if (f === 2 || f === -2) x.sure++;
  }
  if (a !== null) {
    x.an++; if (a > 0) x.aok++;
    if (a > 0 && (f === null || f <= 0)) x.fix++;
    if (f !== null) {
      var p0 = f > 0, p1 = a > 0;
      x.pn++; if (p0) x.pre++; if (p1) x.post++;
      if (f === -2) x.preSW++; if (a === -2) x.postSW++;
      if (p0 && p1) x.keep++; else if (p0 && !p1) x.slip++; else if (!p0 && !p1) x.stay++;
    }
  }
}
/** 짝 기록 묶음의 정규화 향상도 g = (사후 정답 − 사전 정답) / (짝 수 − 사전 정답) */
function pcGain_(x) { return x.pn - x.pre > 0 ? Math.round((x.post - x.pre) / (x.pn - x.pre) * 100) / 100 : null; }
/** 단원의 생각 점검 문장 { p1: { s: '문장', a: true }, … } — precheck.gs 의 PC_ITEMS(도구가 만든 파일)에서 읽는다. */
function pcItems_(u) { return (typeof PC_ITEMS !== 'undefined' && PC_ITEMS[u]) || {}; }
function pct_(a, b) { return b ? Math.round(a / b * 100) + '%' : '–'; }
/** '생각 점검' 탭 — 단원 · 반 · 문장마다 처음 생각과 이야기 뒤 생각을 모은 표. 메뉴에서 누를 때마다 새로 쓴다. */
function 생각점검() {
  ensureTz_();
  var rs = sheet_().getDataRange().getValues(), agg = {}, labels = {};
  for (var i = 1; i < rs.length; i++) {
    var q = rs[i];
    if (String(q[7]).trim()) continue;
    var c = String(q[1]), u = String(q[3]); if (!c || !u) continue;
    var rr = {}; try { rr = JSON.parse(q[5] || '{}'); } catch (e) {}
    String(rr._ev || '').split('|').forEach(function (part) {
      if (part.slice(0, 2) !== 'p:' || !part.slice(2)) return;
      var key = u + '\u0000' + c;
      if (!agg[key]) agg[key] = { unit: u, cls: c, pc: {} };
      part.slice(2).split(',').forEach(function (it) { pcAdd_(agg[key].pc, it); });
    });
    if (String(q[4] || '')) labels[u] = String(q[4]);
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('생각 점검');
  if (!sh) sh = ss.insertSheet('생각 점검');
  sh.clear();
  var head = ['단원', '반', '번호', '문장', '정답', '처음에 답한 학생', '처음 맞음', '처음 확신 오답', '잘 모르겠다',
              '두 번 답한 학생', '사전 정답', '사후 정답', '사후 확신 오답', '오개념→바른 개념', '맞았다가 틀림', '남은 오개념', '정규화 향상도 g'];
  var body = [], cache = {}, sum = [];
  Object.keys(agg).sort().forEach(function (key) {
    var A = agg[key], items = cache[A.unit] || (cache[A.unit] = pcItems_(A.unit));
    var T = { pn: 0, pre: 0, post: 0, preSW: 0, postSW: 0, fix: 0, slip: 0, stay: 0 };
    Object.keys(A.pc).sort().forEach(function (k) {
      var x = A.pc[k], it = items[k] || {}, gx = pcGain_(x);
      Object.keys(T).forEach(function (t) { T[t] += x[t] || 0; });
      body.push([labels[A.unit] || A.unit, A.cls, k, it.s || '(문장 목록에 없음)', it.a == null ? '' : (it.a ? '맞다' : '틀리다'), x.n,
        pct_(x.ok, x.n), x.sureWrong + '명 (' + pct_(x.sureWrong, x.n) + ')', x.unk,
        x.pn, pct_(x.pre, x.pn), pct_(x.post, x.pn), x.postSW + '명', x.fix, x.slip, x.stay, gx === null ? '–' : gx]);
    });
    var gT = pcGain_(T);
    sum.push([labels[A.unit] || A.unit, A.cls, T.pn, pct_(T.pre, T.pn), pct_(T.post, T.pn), T.preSW + ' → ' + T.postSW, T.fix, T.slip, T.stay, gT === null ? '–' : gT]);
  });
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#e8f0fe');
  if (body.length) sh.getRange(2, 1, body.length, head.length).setValues(body.map(function (r) { return r.map(safe_); }));
  else sh.getRange(2, 1).setValue('아직 올라온 생각 점검 기록이 없습니다. 학생이 단원 첫머리의 생각 점검에 답하고 우리 반 탭에서 올리면 여기에 쌓입니다.');
  sh.setFrozenRows(1);
  [200, 100, 45, 380, 55, 80, 70, 100, 70, 80, 70, 70, 85, 95, 60, 75, 85].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.getRange(2, 4, Math.max(1, body.length), 1).setWrap(true);
  /* 아래쪽: 단원 × 반 요약 — 오개념이 바뀌었는지 한 줄로 */
  var top = body.length + 4;
  sh.getRange(top - 1, 1).setValue('단원 × 반 요약 — 처음과 이야기 뒤에 모두 답한 문장만 셉니다. g 0.7 이상 크게 바뀜 · 0.3~0.7 어느 정도 바뀜 · 0~0.3 조금 바뀜 · 0 이하 바뀌지 않음').setFontWeight('bold');
  var sh2 = [['단원', '반', '두 번 답한 응답 수', '사전 정답', '사후 정답', '확신 오답 사전 → 사후', '오개념→바른 개념', '맞았다가 틀림', '남은 오개념', '정규화 향상도 g']];
  sh.getRange(top, 1, 1, sh2[0].length).setValues(sh2).setFontWeight('bold').setBackground('#e6f4ea');
  if (sum.length) sh.getRange(top + 1, 1, sum.length, sh2[0].length).setValues(sum.map(function (r) { return r.map(safe_); }));
  sh.getRange('R1').setValue('만든 시각 ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm')).setFontColor('#999999');
  ss.setActiveSheet(sh);
}


/* =========================================================================
   과목별 보기 — 시트를 열 때와 메뉴 '과목별 보기 새로 만들기'에서 다시 쓴다.
   · '반별 명단' 탭 : 반 · 별명 마다 한 줄 — 어느 과목·몇 단원을 했는지, 처음·마지막 활동, 올린 횟수
   · '과목·○○' 탭 : 과목마다 하나. 위는 반 요약(반마다 학생 수, 단원마다 올린 학생 수),
                     아래는 반별 명단(학생 한 줄 × 단원 한 칸: 이야기 · 문제 · 생각 점검), 칸 색으로 진행 정도
   단원 순서·이름·이야기 수는 precheck.gs 의 UNIT_LIST(도구가 만든 파일)에서 읽는다.
   ========================================================================= */
var VIEW_PREFIX = '과목·';
var COLOR_DONE = '#d9f2e1', COLOR_PART = '#fff4c2', COLOR_TOUCH = '#eef1f5';
function unitInfo_() {
  var by = {}, order = [], subjects = [];
  (typeof UNIT_LIST !== 'undefined' ? UNIT_LIST : []).forEach(function (r, i) {
    by[r[0]] = { id: r[0], subj: r[1], name: r[2], grade: r[3], eps: r[4] || 0, i: i };
    order.push(r[0]);
    if (subjects.indexOf(r[1]) < 0) subjects.push(r[1]);
  });
  return { by: by, order: order, subjects: subjects };
}
/** 한 학생 · 한 단원의 _ev 를 읽어 짧은 요약으로 — 이야기 끝낸 수, 문제 한 번에 맞힘/손댄, 생각 점검 처음→나중 맞힌 수 */
function evSum_(ev, eps) {
  var o = { done: 0, started: 0, q1: 0, qt: 0, pn: 0, pre: 0, post: 0, f: 0, fok: 0 };
  String(ev || '').split('|').forEach(function (part) {
    var tag = part.slice(0, 2), body = part.slice(2);
    if (!body) return;
    body.split(',').forEach(function (it) {
      if (tag === 'e:') { var m = /^([^=]+)=(\d+)\/(\d+)/.exec(it); if (m) { o.started++; if (+m[2] >= +m[3]) o.done++; } }
      else if (tag === 'q:') { var qm = /^(\d+)\/(\d+)$/.exec(it); if (qm) { o.q1 = +qm[1]; o.qt = +qm[2]; } }
      else if (tag === 'p:') {
        var pm = PC_RE.exec(it); if (!pm) return;
        var f = pm[2] === 'n' ? null : +pm[2], a = pm[3] == null ? null : +pm[3];
        if (f !== null) { o.f++; if (f > 0) o.fok++; }
        if (f !== null && a !== null) { o.pn++; if (f > 0) o.pre++; if (a > 0) o.post++; }
      }
    });
  });
  o.eps = eps || o.started;
  var bits = [];
  if (o.eps) bits.push('이야기 ' + o.done + '/' + o.eps);
  if (o.qt) bits.push('문제 ' + o.q1 + '/' + o.qt);
  if (o.pn) bits.push('생각 ' + o.pre + '→' + o.post + '/' + o.pn);
  else if (o.f) bits.push('생각 처음 ' + o.fok + '/' + o.f);
  o.text = bits.join(' · ') || '올림';
  o.color = o.eps && o.done >= o.eps ? COLOR_DONE : (o.done || o.started ? COLOR_PART : COLOR_TOUCH);
  return o;
}
function day_(t) { return t == null ? '' : Utilities.formatDate(new Date(t), 'Asia/Seoul', 'M/d HH:mm'); }
function classOrder_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('반목록'), list = [];
  if (sh && sh.getLastRow()) { heal_(sh); list = sh.getRange(1, 1, sh.getLastRow(), 2).getValues().map(function (r) { return [String(r[0]).trim(), String(r[1] || '')]; }).filter(function (r) { return r[0]; }); }
  if (!list.length) list = CLASSES;
  var pos = {}, names = {};
  list.forEach(function (r, i) { pos[r[0]] = i; names[r[0]] = r[1]; });
  return { cmp: function (a, b) { var x = pos[a] == null ? 1e4 : pos[a], y = pos[b] == null ? 1e4 : pos[b]; return x !== y ? x - y : (a < b ? -1 : (a > b ? 1 : 0)); }, names: names };
}
function nickCmp_(a, b) { return a.localeCompare(b, 'ko', { numeric: true }); }
function freshTab_(name, after) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name, after == null ? ss.getNumSheets() : after);
  var f = sh.getFilter(); if (f) f.remove();
  sh.clear(); sh.setFrozenRows(0); sh.setFrozenColumns(0);
  return sh;
}
/** quiet: 시트를 열 때 저절로 부를 때는 탭을 옮겨 다니지 않는다 */
function 과목별보기(quiet) {
  ensureTz_();
  var U = unitInfo_(), CO = classOrder_();
  var rs = sheet_().getDataRange().getValues();
  var stu = {}, subjCls = {}, unitLabel = {};
  for (var i = 1; i < rs.length; i++) {
    var r = rs[i];
    if (String(r[7]).trim()) continue;
    var c = String(r[1]), nk = String(r[2]), u = String(r[3]); if (!c || !nk || !u) continue;
    var ui = U.by[u], subj = ui ? ui.subj : '기타';
    if (!ui && String(r[4] || '')) unitLabel[u] = String(r[4]);
    var rr = {}; try { rr = JSON.parse(r[5] || '{}'); } catch (e) {}
    var k = c + '\u0000' + nk, t = ms_(r[0]);
    var S = stu[k] || (stu[k] = { cls: c, nick: nk, units: {}, subj: {}, first: null, last: null, posts: 0, done: 0 });
    var sm = evSum_(rr._ev, ui ? ui.eps : 0); sm.t = t;
    S.units[u] = sm; S.subj[subj] = 1;
    if (sm.eps && sm.done >= sm.eps) S.done++;
    if (t !== null && (S.last === null || t > S.last)) S.last = t;
    (subjCls[subj] || (subjCls[subj] = {}))[c] = 1;
  }
  /* 활동 탭 — 올린 횟수와 처음 올린 시각 */
  var lg = logSheet_(), ln = lg.getLastRow();
  if (ln > 1) lg.getRange(2, 1, ln - 1, 3).getValues().forEach(function (g) {
    var S = stu[String(g[1]) + '\u0000' + String(g[2])]; if (!S) return;
    S.posts++; var t = ms_(g[0]); if (t !== null && (S.first === null || t < S.first)) S.first = t;
  });
  var keys = Object.keys(stu).sort(function (a, b) { var A = stu[a], B = stu[b]; return CO.cmp(A.cls, B.cls) || nickCmp_(A.nick, B.nick); });
  var stamp = '만든 시각 ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm') + ' · 시트를 열 때마다 새로 씁니다 (메뉴: 우리 반 공유 → 과목별 보기 새로 만들기)';

  /* ---- 반별 명단 ---- */
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var base = ss.getSheetByName('바로가기') ? ss.getSheetByName('바로가기').getIndex() : 0;
  var rl = freshTab_('반별 명단', base);
  var head = ['반', '반 이름', '별명', '과목', '올린 단원 수', '이야기를 다 마친 단원', '처음 올림', '마지막 활동', '올린 횟수'];
  var body = keys.map(function (k) {
    var S = stu[k], subs = U.subjects.filter(function (s) { return S.subj[s]; }).concat(S.subj['기타'] ? ['기타'] : []);
    return [S.cls, CO.names[S.cls] || '', S.nick, subs.join(', '), Object.keys(S.units).length, S.done, day_(S.first), day_(S.last), S.posts];
  });
  rl.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#e8f0fe');
  if (body.length) {
    rl.getRange(2, 1, body.length, head.length).setNumberFormat('@').setValues(body.map(function (r) { return r.map(function (v) { return typeof v === 'number' ? v : safe_(v); }); }));
    rl.getRange(2, 5, body.length, 2).setNumberFormat('0'); rl.getRange(2, 9, body.length, 1).setNumberFormat('0');
    /* 반이 바뀌는 줄에 옅은 띠 */
    var band = [], on = false, prev = null;
    body.forEach(function (r) { if (r[0] !== prev) { on = !on; prev = r[0]; } band.push(new Array(head.length).fill(on ? '#ffffff' : '#f6f8fb')); });
    rl.getRange(2, 1, body.length, head.length).setBackgrounds(band);
    rl.getRange(1, 1, body.length + 1, head.length).createFilter();
  } else rl.getRange(2, 1).setValue('아직 올린 학생이 없습니다.');
  rl.setFrozenRows(1);
  [60, 210, 100, 220, 85, 130, 90, 90, 70].forEach(function (w, j) { rl.setColumnWidth(j + 1, w); });
  rl.getRange('K1').setValue(stamp).setFontColor('#999999');

  /* ---- 과목·○○ 탭 ---- */
  var made = [];
  U.subjects.concat(subjCls['기타'] ? ['기타'] : []).forEach(function (subj) {
    var name = VIEW_PREFIX + subj, sh = ss.getSheetByName(name);
    if (!subjCls[subj]) { if (sh) { freshTab_(name).getRange(1, 1).setValue(subj + ' — 아직 올린 학생이 없습니다.'); } return; }
    made.push(name);
    sh = freshTab_(name);
    var units = subj === '기타' ? Object.keys(unitLabel) : U.order.filter(function (u) { return U.by[u].subj === subj; });
    var uname = function (u) { return U.by[u] ? U.by[u].name : (unitLabel[u] || u); };
    var classes = Object.keys(subjCls[subj]).sort(CO.cmp);
    var W = 3 + units.length, rows = [], colors = [], bold = [], heads = [];
    var push = function (r, col, b) { while (r.length < W) r.push(''); rows.push(r); colors.push(col || new Array(W).fill('#ffffff')); if (b) bold.push(rows.length); };
    push([subj + ' — 반별 활동', '', stamp], null, true);
    push([]);
    /* 위: 반 요약 */
    push(['반 요약', '학생 수', '다 마친 단원 수 (학생 합계)'].concat(units.map(uname)), new Array(W).fill('#e8f0fe'), true); heads.push(rows.length);
    classes.forEach(function (c) {
      var mine = keys.filter(function (k) { return stu[k].cls === c && stu[k].subj[subj]; });
      var doneCells = 0, cells = units.map(function (u) {
        var n = 0, d = 0; mine.forEach(function (k) { var x = stu[k].units[u]; if (x) { n++; if (x.eps && x.done >= x.eps) d++; } });
        doneCells += d; return n ? n + '명 올림 · ' + d + '명 다 마침' : '';
      });
      push([c + (CO.names[c] ? ' ' + CO.names[c] : ''), mine.length, doneCells].concat(cells));
    });
    push([]);
    push(['칸 읽는 법 — 이야기: 마친 수/전체 · 문제: 한 번에 맞힌 문항/풀어 본 문항 · 생각: 처음 맞힌 수→이야기 뒤 맞힌 수/두 번 답한 문장 수. 초록은 이야기를 다 마침, 노랑은 하는 중, 회색은 올렸지만 이야기 기록이 없음'], null, false);
    /* 아래: 반별 명단 */
    classes.forEach(function (c) {
      push([]);
      var mine = keys.filter(function (k) { return stu[k].cls === c && stu[k].subj[subj]; });
      push([c + (CO.names[c] ? ' ' + CO.names[c] : '') + ' — ' + mine.length + '명', '마지막 활동', '다 마친 단원'].concat(units.map(uname)), new Array(W).fill('#e6f4ea'), true); heads.push(rows.length);
      mine.forEach(function (k) {
        var S = stu[k], last = null, done = 0, col = ['#ffffff', '#ffffff', '#ffffff'];
        var cells = units.map(function (u) {
          var x = S.units[u]; if (!x) { col.push('#ffffff'); return ''; }
          if (x.t !== null && (last === null || x.t > last)) last = x.t;
          if (x.eps && x.done >= x.eps) done++;
          col.push(x.color); return x.text;
        });
        push([S.nick, day_(last), done + '/' + units.length].concat(cells), col);
      });
    });
    var rg = sh.getRange(1, 1, rows.length, W);
    rg.setNumberFormat('@');
    rg.setValues(rows.map(function (r) { return r.map(function (v) { return typeof v === 'number' ? String(v) : safe_(v); }); }));
    rg.setBackgrounds(colors).setVerticalAlignment('middle');
    sh.getRange(3, 4, rows.length - 2, Math.max(1, units.length)).setWrap(true);
    bold.forEach(function (n) { sh.getRange(n, 1, 1, W).setFontWeight('bold'); });
    sh.getRange(1, 1).setFontSize(13);
    sh.getRange(1, 3).setFontColor('#999999');
    sh.setFrozenColumns(1);
    sh.setColumnWidth(1, 190); sh.setColumnWidth(2, 85); sh.setColumnWidth(3, 95);
    for (var j = 0; j < units.length; j++) sh.setColumnWidth(4 + j, 165);
  });
  if (!quiet) {
    ss.setActiveSheet(rl);
    SpreadsheetApp.getActiveSpreadsheet().toast('반별 명단과 과목 탭 ' + made.length + '개를 새로 만들었습니다: ' + (made.join(', ') || '없음'), '과목별 보기', 6);
  }
  return made;
}
function 과목별보기메뉴() { 과목별보기(false); }
