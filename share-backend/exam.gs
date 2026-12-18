/** 수업용 기출 — 학교 수업 목적(저작권법 제25조 제3항)으로, 로그인한 '그 과목 수업을 듣는 학생'에게만 문항 그림을 보낸다.
 *
 *  법이 요구하는 조치(시행령 제9조)와 이 파일의 대응:
 *   · 접근제한  : 문항 그림은 공개 저장소·Pages 에 두지 않고 이 시트에만 둔다. 학생 토큰(accounts.gs whoAmI_)이 맞고
 *                 그 단원 과목을 듣는 학생이어야(examCan_) 보낸다. 선생님은 교사 열쇠로 본다.
 *   · 복제방지  : 화면(exam/index.html)이 그림을 캔버스에 학번 워터마크와 함께 그리고, 오른쪽 클릭·끌기·인쇄를 막는다.
 *                 (Apps Script 에는 그림 합성 도구가 없어 서버에서 워터마크를 넣지는 못한다 — 화면 쪽 조치다.)
 *   · 경고문구  : 화면 맨 위와 문항마다 표시한다.
 *
 *  받는 과목(EXAM_UNIT): 통합과학1·2(is1·is2, 명단의 1학년 = 이 선생님 수업을 듣는 1학년), 지구과학(eshs)·지구시스템과학(esys)
 *  (2학년 수업 반 '2-지구과학…'·'2-지구시스템…' 으로 확인, accounts.gs classOfUnit_). 다른 과목은 넣지도 보내지도 않는다.
 *
 *  시트 '기출'     : id | 단원(공백으로 여러 개) | 소단원 | 출처 | 번호 | 정답 | 배점 | 핵심 | 너비 | 높이 | 숨김 | 넣은 날 | 판
 *                    | 출제 의도 | 해설 | 해설 출처 | 해설 주소   (해설은 시험 기관·EBS 의 공식 정답 및 해설을 그대로 옮긴 것)
 *                    '숨김' 칸에 아무 글자나 적으면 학생에게 보이지 않는다(선생님은 보임). '판'은 넣을 때마다 새로 정하는 글자.
 *  시트 '기출그림' : id | 판 | 조각 수 | 조각1 … 조각8   (webp 를 base64 로 4만 자씩. 수식으로 읽히지 않게 조각 앞에 'x')
 *                    그림은 '기출' 줄과 '판'이 같을 때만 보낸다 — 넣는 도중이거나 어긋나 있으면 보내지 않는다.
 *
 *  요청(POST, action 이 exam 으로 시작 — Code.gs doPost 가 넘긴다):
 *   examPass {key}                  → 기출 교사 통행증(교사 기기가 기억, 기출 보기에만 통함, B1 바꾸면 끝)
 *   examList {t | key | pass, unit}          → 그 단원 문항 목록(그림 없이)
 *   examImg  {t | key | pass, id}            → 그림 한 장(data URL)
 *   examAns  {t | key | pass, id}            → 그 문항의 정답·배점·출제 의도·해설·해설 출처(학생이 '정답 보기'를 누를 때만)
 *   examPut  {key, admin, items:[…]}  → 넣기·덮어쓰기(관리 열쇠). 항목: {id, unit, sec, src, no, ans, pts, topic, w, h, aim, expl, explSrc, explUrl, data(base64 webp, 꼭 있어야 함)}
 *   examDel  {key, admin, ids:[…]}    → 지우기(관리 열쇠)
 */
var EXAM = '기출', EXAMIMG = '기출그림', EXAM_CHUNK = 40000, EXAM_MAXCHUNK = 8, EXAM_COLS = 17, EXAM_MAXUNITS = 6, EXAM_EXPL = 3000, EXAMIMG_COLS = 3 + EXAM_MAXCHUNK;
var EXAM_ID = /^[a-z0-9][a-z0-9-]{2,39}$/, EXAM_UNIT = /^(is[12]-[1-3]-[1-3]|eshs-[1-3]-[1-2]|esys-[12]-[12])$/;
var EXAM_DENY = '이 단원 기출은 이 과목 수업을 듣는 학생만 볼 수 있습니다.';

function examSheet_() { return accSheet_(EXAM, ['id', '단원', '소단원', '출처', '번호', '정답', '배점', '핵심', '너비', '높이', '숨김', '넣은 날', '판', '출제 의도', '해설', '해설 출처', '해설 주소']); }
function examImgSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(EXAMIMG);
  if (!sh) {
    sh = ss.insertSheet(EXAMIMG);
    sh.appendRow(['id', '판', '조각 수', '조각1', '조각2', '조각3', '조각4', '조각5', '조각6', '조각7', '조각8']);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1000, EXAMIMG_COLS).setNumberFormat('@');
  }
  return sh;
}
function examPre_(unit) { return String(unit || '').replace(/[0-9]*-.*$/, '').replace(/[0-9]+$/, ''); }
/** 이 학생이 이 단원 수업을 듣는가 */
function examCan_(who, unit) {
  if (!who || !EXAM_UNIT.test(String(unit || ''))) return false;
  if (examPre_(unit) === 'is') {
    /* 통합과학 = 1학년. 학년 칸이 정확히 '1' 이고 반 칸이 '1-반번호' 형식일 때만 — 둘 중 하나라도 비었거나 어긋나면(명단 입력 실수) 거절 */
    return String(who.grade) === '1' && /^1-[1-9][0-9]?$/.test(String(who.cls));
  }
  /* 2학년 선택 과목: 학년 '2', 본반 '2-반번호', 수업 반 코드가 '2-과목코드' + 반 표시(A~Z 한 글자 또는 1~3자리 번호)와 통째로 같을 때만.
     공용 classOfUnit_(앞부분만 비교)은 바꾸지 않고, 기출 열람에서만 더 엄격하게 본다 */
  var code = UNIT_CLASS_[examPre_(unit)]; if (!code) return false;
  if (String(who.grade) !== '2' || !/^2-[1-9][0-9]?$/.test(String(who.cls))) return false;
  var re = new RegExp('^2-' + code + '(?:[A-Z]|[1-9][0-9]{0,2})$');
  return (who.classes || []).some(function (c) { return re.test(String(c)); });
}
/** 기출 교사 통행증 — 교사 기기가 교사 열쇠 대신 기억해 두는 값. 기출 보기(목록·그림·정답)에만 통하고,
 *  명단·PIN·반 관리 같은 다른 교사 일과 기출 넣기·지우기(관리 열쇠)에는 쓸 수 없다.
 *  교사 열쇠(설정 B1)에서 만들어지므로 B1 을 바꾸면 모든 기기의 통행증이 한꺼번에 끝난다. */
var EXAM_PASS = /^xp1\.[A-Za-z0-9_-]{20,64}$/;
/** 통행증 번호(폐기용) — '기출열쇠기록' 탭 C2 = 번호, D2 = 그 번호를 만들 때의 B1 확인값.
 *  B1 이 그때와 다르면(바꿈, 옛 값으로 되돌림 모두) 새 번호를 만든다 → 그 전 통행증은 다시 살아나지 않는다. C2 를 지우거나 고쳐도 모든 통행증이 끝난다.
 *  locked = 부른 쪽이 이미 스크립트 잠금을 쥐고 있음. 번호를 못 정하면 '' (통행증 없음) */
function examEpoch_(k, locked) {
  var hk = 'h' + hmac_('examB1|' + k), sh = examFailSheet_();
  var read = function () { var v = sh.getRange(2, 3, 1, 2).getValues()[0]; return /^s[0-9a-f]{32}$/.test(String(v[0])) && String(v[1]) === hk ? String(v[0]) : ''; };
  var e = read(); if (e) return e;
  var lk = null;
  if (!locked) { lk = LockService.getScriptLock(); if (!lk.tryLock(8000)) return ''; }
  try {
    e = read(); if (e) return e;
    e = 's' + Utilities.getUuid().replace(/-/g, '');
    sh.getRange(2, 3, 1, 2).setNumberFormat('@'); sh.getRange(2, 3, 1, 2).setValues([[e, hk]]);
    if (SpreadsheetApp.flush) SpreadsheetApp.flush();
    return read() === e ? e : '';
  } finally { if (lk) lk.releaseLock(); }
}
/** 모든 교사 통행증 폐기 — 번호 칸(C2:D2)을 비운다. 다음 요청에서 새 번호가 생겨 그 전 통행증은 영영 맞지 않는다 */
function examPassRevoke_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('기출열쇠기록');
  if (sh) { sh.getRange(2, 3, 1, 2).setValues([['', '']]); if (SpreadsheetApp.flush) SpreadsheetApp.flush(); }
}
/** 시트 메뉴 — 교사 열쇠(B1)를 바꾸지 않고도 모든 기기의 기출 교사 보기를 끝낸다(교사 기기를 잃어버렸거나 학생이 썼을 때).
 *  B1 을 바꿀 때도 이 메뉴를 먼저 누르면 확실하다. 다음에 기출 화면에서 '선생님 열쇠'를 다시 넣으면 된다 */
function 기출교사보기끝내기() {
  var lk = LockService.getScriptLock(); lk.waitLock(15000);
  try { examPassRevoke_(); } finally { lk.releaseLock(); }
  try { SpreadsheetApp.getUi().alert('모든 기기의 수업용 기출 교사 보기를 끝냈습니다. 다시 볼 때는 기출 화면에서 선생님 열쇠를 넣으세요.'); } catch (e) {}
}
/** 시트에서 손으로 설정 B1(교사 열쇠)을 고치면 바로 모든 통행증을 폐기한다(단순 트리거 — 설치 필요 없음).
 *  바꾼 뒤 옛 값으로 되돌려도, 그 사이 요청이 없었어도 옛 통행증은 살아나지 않는다 */
function onEdit(e) {
  try {
    var r = e && e.range; if (!r || r.getSheet().getName() !== CONF) return;
    if (r.getRow() <= 1 && r.getLastRow() >= 1 && r.getColumn() <= 2 && r.getLastColumn() >= 2) examPassRevoke_();
  } catch (x) {}
}
function examPassFor_(k, locked) { k = String(k == null ? '' : k); if (!k) return ''; var e = examEpoch_(k, locked); return e ? 'xp1.' + hmac_('examPass|' + k + '|' + e) : ''; }   /* k = 한 번 읽은 B1 값 */
function examPassOk_(p) { if (typeof p !== 'string' || !EXAM_PASS.test(p)) return false; var want = examPassFor_(teacherKey_()); return !!want && keyEq_(p, want); }   /* 글자만(배열·숫자 등은 거절) */
/** 교사 열쇠 → 이 기기가 기억할 기출 통행증.
 *  B1 은 한 번만 읽어 그 값으로 열쇠 확인과 통행증 만들기를 같이 한다(그 사이 B1 이 바뀌어도 옛 열쇠로 새 통행증을 받지 못하게).
 *  틀린 열쇠가 최근 10분 안에 30번이면 그때부터 10분 동안 맞는 열쇠도 막는다 — 확인·세기는 잠금 안에서(동시 요청에도 빠짐없이 센다).
 *  기록은 캐시(중간에 사라질 수 있음)가 아니라 시트 '기출열쇠기록' 탭 2행에 둔다: A2 = 최근 틀린 시각들(ms, JSON), B2 = 막힘 끝 시각(ms) */
var EXAM_FAIL_N = 30, EXAM_FAIL_WIN = 600e3;
function examFailSheet_() { return accSheet_('기출열쇠기록', ['틀린 교사 열쇠 시각(최근 10분 30번이면 10분 막음)', '막힘 끝', '교사 통행증 번호(지우면 모든 기기 교사 보기 끝)', 'B1 확인값']); }
function examPass_(d) {
  var given = d && d.key;
  var lk = LockService.getScriptLock();
  if (!lk.tryLock(8000)) return { ok: false, error: '잠시 뒤 다시 넣어 주세요' };
  try {
    var now = Date.now(), fsh = examFailSheet_(), fv = fsh.getRange(2, 1, 1, 2).getValues()[0], fl = [];
    try { fl = JSON.parse(String(fv[0] || '[]')); } catch (e) { fl = []; }
    if (!Array.isArray(fl)) fl = [];
    fl = fl.map(Number).filter(function (x) { return isFinite(x) && x <= now && now - x < EXAM_FAIL_WIN; });
    if ((+fv[1] || 0) > now) return { ok: false, error: '잠시 뒤 다시 넣어 주세요' };
    var k = teacherKey_();
    if (typeof given !== 'string' || !keyEq_(cut_(given, 40), k)) {
      fl.push(now); fl = fl.slice(-EXAM_FAIL_N);
      fsh.getRange(2, 1, 1, 2).setValues([[JSON.stringify(fl), fl.length >= EXAM_FAIL_N ? String(now + EXAM_FAIL_WIN) : '']]);
      if (SpreadsheetApp.flush) SpreadsheetApp.flush();
      return { ok: false, error: '교사 열쇠가 맞지 않습니다' };
    }
    var pass = examPassFor_(k, true); if (!pass) return { ok: false, error: '잠시 뒤 다시 넣어 주세요' };
    return { ok: true, pass: pass };
  } finally { lk.releaseLock(); }
}
/** 누가 묻는가 — 교사 열쇠·교사 통행증이면 { teacher: true }, 학생 토큰이면 학생, 아니면 null */
function examWho_(d) {
  if (d && d.key && isTeacher_(d)) return { teacher: true };
  if (d && d.pass && examPassOk_(d.pass)) return { teacher: true };
  var me = whoAmI_(d && d.t); if (!me || !me.sid) return null;
  /* whoAmI_ 는 학생 정보를 최대 1시간 캐시한다 — 기출은 요청마다 지금 명단에서 학년·반·수업 반을 다시 읽어 판단한다(명단에서 빠졌거나 수업 반이 바뀌면 바로 막힘) */
  var rs = rosterSheet_(), rr = findRow_(rs, 1, String(me.sid));
  if (!rr) return null;
  var v = rs.getRange(rr, 1, 1, 11).getValues()[0];
  if (String(v[0]) !== String(me.sid)) return null;
  var now = profile_(v); now.pub = me.pub;
  /* profile_ 은 숫자 0·FALSE 를 빈칸으로 바꾼다 — 열람 판단에서는 원본이 정말 빈칸(null·'')일 때만 빈칸으로 보고, 다른 값은 그대로 글자로 남겨 검사한다 */
  var blank = function (x) { return x == null || x === ''; };
  now.grade = blank(v[2]) ? '' : String(v[2]);
  now.cls = blank(v[3]) ? '' : (clsv_(v[3]) || String(v[3]));
  return now;
}
function examUnits_(r) { return String(r[1] || '').split(/[\s,]+/).filter(function (u) { return EXAM_UNIT.test(u); }); }
function examItem_(r) {
  return { id: String(r[0]), units: examUnits_(r), sec: cut_(r[2], 4), src: cut_(r[3], 80), no: +r[4] || 0,
    ans: r[5] === '' || r[5] == null ? null : cut_(r[5], 10), pts: +r[6] || null, topic: cut_(r[7], 40), w: +r[8] || 0, h: +r[9] || 0,
    hidden: r[10] != null && r[10] !== '', ver: examVer_(r),
    aim: cut_(r[13], 200), expl: examText_(r[14], EXAM_EXPL), explSrc: cut_(r[15], 100), explUrl: cut_(r[16], 300) };
}
/** 해설 글 — 문단(줄바꿈)은 남기고 줄 안의 겹친 공백만 줄인다 */
function examText_(s, n) {
  return String(s == null ? '' : s).replace(/\r\n?/g, '\n').split('\n').map(function (l) { return l.replace(/[ \t\u00a0]+/g, ' ').trim(); })
    .join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
}
/** 단원 칸 — 형식이 맞는 것만, 겹친 것 빼고, 최대 EXAM_MAXUNITS 개 */
function examUnitList_(s) {
  var out = [];
  String(s || '').split(/[\s,]+/).forEach(function (u) { if (u && out.indexOf(u) < 0) out.push(u); });
  return out;
}
/** WebP 인가 — 앞 24바이트를 풀어 'RIFF' · 'WEBP' · 첫 조각('VP8 '·'VP8L'·'VP8X')을 바이트로 보고, RIFF 가 적은 길이+8 이 실제 길이와 같은지 본다 */
function examWebp_(s) {
  if (s.length < 40 || s.length % 4) return false;
  var pad = /==$/.test(s) ? 2 : /=$/.test(s) ? 1 : 0, len = s.length / 4 * 3 - pad;
  var b = Utilities.base64Decode(s.slice(0, 32)).map(function (x) { return x & 255; });
  var str = function (i) { return String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]); };
  if (str(0) !== 'RIFF' || str(8) !== 'WEBP' || ['VP8 ', 'VP8L', 'VP8X'].indexOf(str(12)) < 0) return false;
  var riff = (b[4] | (b[5] << 8) | (b[6] << 16)) + b[7] * 16777216;
  return riff + 8 === len && len > 30;
}
/** 봉인 — 누가 무엇을 받는지 정하는 칸(id·단원·정답·출제 의도·해설·해설 출처·주소)을 묶은 확인 값 — 출처·주제 같은 칸은 손으로 고쳐도 그대로 보인다. 마지막에 판(M)에 '판:봉인' 으로 적고, 읽을 때마다 다시 계산해 맞을 때만 판으로 인정한다.
    그래서 넣는 도중 줄이 밀려 다른 문항 칸이 섞이거나, 글 칸만 바뀌고 멈춘 줄은 판이 없는 것으로 보고 학생에게 아무것도 주지 않는다 */
function examSeal_(r) {
  var s = [0, 1, 5, 13, 14, 15, 16].map(function (i) { return String(r[i] == null ? '' : r[i]); }).join('\u0001');
  var h1 = 0x811c9dc5, h2 = 0x2f6b1d3a;
  for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 ^ c, 2246822519) >>> 0; h2 = ((h2 << 13) | (h2 >>> 19)) >>> 0; }
  return ('0000000' + h1.toString(16)).slice(-8) + ('0000000' + h2.toString(16)).slice(-8);
}
function examVer_(r) {
  var m = String(r[12] == null ? '' : r[12]), k = m.indexOf(':');
  return k > 0 && m.slice(k + 1) === examSeal_(r) ? m.slice(0, k) : '';
}
/** r 줄이 아직 그 id 인지 보고, 아니면(그사이 줄이 밀림) 다시 찾는다. 없으면 0 */
function examAt_(sh, id, r) {
  if (r && String(sh.getRange(r, 1).getValue()) === id) return r;
  return (examRow_(sh, id, 1) || {}).row || 0;
}
/** id 줄을 찾아 읽고, 읽은 줄의 id 가 정말 그 id 인지 다시 본다(그사이 다른 줄이 지워져 줄이 밀렸으면 한 번 더 찾는다). */
function examRow_(sh, id, ncol) {
  for (var k = 0; k < 2; k++) {
    var r = findRow_(sh, 1, id); if (!r) return null;
    var v = sh.getRange(r, 1, 1, ncol).getValues()[0];
    if (String(v[0]) === id) return { row: r, v: v };
  }
  return null;
}

function exam_(d) {
  var a = String(d.action || '');
  if (a === 'examPut' || a === 'examDel') {
    if (!isAdmin_(d)) return { ok: false, error: ADMIN_ERR };
    return a === 'examPut' ? examPut_(d.items) : examDel_(d.ids);
  }
  if (a === 'examPass') return examPass_(d);
  if (a !== 'examList' && a !== 'examImg' && a !== 'examAns') return { ok: false, error: '모르는 요청' };
  var who = examWho_(d);
  if (!who) return { ok: false, need: 'login', error: '로그인해야 볼 수 있습니다' };
  if (!who.teacher && !hit_('exq:' + who.sid, 600, 3600)) return { ok: false, error: '잠시 뒤 다시 열어 주세요' };

  if (a === 'examList') {
    var unit = String(d.unit || '');
    if (!EXAM_UNIT.test(unit)) return { ok: false, error: '단원이 맞지 않습니다' };
    if (!who.teacher && !examCan_(who, unit)) return { ok: false, error: EXAM_DENY };
    var sh = examSheet_(), n = sh.getLastRow(), rows = n < 2 ? [] : sh.getRange(2, 1, n - 1, EXAM_COLS).getValues();
    var items = rows.map(examItem_).filter(function (it) {
      return EXAM_ID.test(it.id) && it.units.indexOf(unit) >= 0 && (who.teacher || (!it.hidden && !!it.ver));   /* 판이 빈 문항 = 넣는 중·넣다 멈춤 */
    }).map(function (it) {
      /* 정답·해설은 목록에 싣지 않는다 — 학생이 누를 때 examAns 가 권한(숨김 포함)을 다시 보고 준다 */
      var o = { id: it.id, sec: it.sec, src: it.src, no: it.no, pts: it.pts, topic: it.topic, w: it.w, h: it.h };
      if (it.expl || it.aim) o.ex = 1;   /* 해설 글은 목록에 싣지 않는다 — 누를 때 examAns 로 */
      if (who.teacher) o.hidden = it.hidden;
      return o;
    });
    items.sort(function (x, y) { return x.sec < y.sec ? -1 : x.sec > y.sec ? 1 : x.src < y.src ? -1 : x.src > y.src ? 1 : x.no - y.no; });
    return { ok: true, unit: unit, items: items, mark: who.teacher ? '선생님' : who.sid };
  }

  /* examImg·examAns — 권한은 '기출' 줄(단원·숨김)로 보고, 그림은 그 줄과 '판'이 같은 것만 보낸다. 캐시 열쇠에도 판을 넣는다. */
  var id = String(d.id || '');
  if (!EXAM_ID.test(id)) return { ok: false, error: '문항이 없습니다' };
  var hit = examRow_(examSheet_(), id, EXAM_COLS);
  if (!hit) return { ok: false, error: '문항이 없습니다' };
  var it = examItem_(hit.v);
  if (!who.teacher) {
    if (it.hidden || !it.ver) return { ok: false, error: '문항이 없습니다' };   /* 판이 비어 있으면(넣는 중·넣다 멈춤) 그림·정답·해설 모두 주지 않는다 */
    if (!it.units.some(function (u) { return examCan_(who, u); })) return { ok: false, error: EXAM_DENY };
  }
  if (a === 'examAns') {
    return { ok: true, id: id, ans: it.ans, pts: it.pts, aim: it.aim, expl: it.expl, explSrc: it.explSrc,
      explUrl: /^https:\/\/[^\s"'<>]+$/.test(it.explUrl) ? it.explUrl : '' };
  }
  var img = it.ver ? examImgGet_(id, it.ver) : '';
  if (!img) return { ok: false, error: '그림을 아직 받을 수 없습니다. 잠시 뒤 다시 열어 주세요' };
  return { ok: true, id: id, img: 'data:image/webp;base64,' + img };
}

function examImgGet_(id, ver) {
  var CC = CacheService.getScriptCache(), ck = 'exi:' + id + ':' + ver, c = CC.get(ck); if (c) return c;
  var hit = examRow_(examImgSheet_(), id, EXAMIMG_COLS); if (!hit) return '';
  var v = hit.v; if (String(v[1]) !== ver) return '';                       /* 판이 다르면(넣는 중·어긋남) 보내지 않는다 */
  var n = Math.min(EXAM_MAXCHUNK, +v[2] || 0), s = '';
  for (var i = 0; i < n; i++) s += String(v[3 + i] || '').replace(/^x/, '');
  if (!s) return '';
  if (s.length <= 95000) { try { CC.put(ck, s, 21600); } catch (e) {} }
  return s;
}

function examPut_(items) {
  if (!Array.isArray(items) || !items.length || items.length > 40) return { ok: false, error: '한 번에 1~40개씩 보내 주세요' };
  var bad = [], ids = Object.create(null);
  items.forEach(function (it, i) {
    var iid = it && String(it.id || '');
    if (iid && ids[iid]) bad.push(iid + ': 같은 id 가 두 번'); else if (iid) ids[iid] = 1;   /* 한 요청 안의 같은 id 는 받지 않는다(앞의 것이 실패하고 뒤의 것이 공개되는 등 결과가 엇갈리지 않게) */
    var units = it ? examUnitList_(it.unit) : [];
    if (!it || !EXAM_ID.test(String(it.id || ''))) bad.push(i + ': id');
    else if (!units.length || units.length > EXAM_MAXUNITS || !units.every(function (u) { return EXAM_UNIT.test(u); })) bad.push(it.id + ': 단원');
    else if (String(it.expl || '').length > EXAM_EXPL || String(it.aim || '').length > 200) bad.push(it.id + ': 해설 길이');
    else if (it.explUrl && !/^https:\/\/[^\s"'<>]{1,290}$/.test(String(it.explUrl))) bad.push(it.id + ': 해설 주소');
    else if (!/^(?:[A-Za-z0-9+/]{4})+(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(String(it.data || '')) || String(it.data).length > EXAM_CHUNK * EXAM_MAXCHUNK) bad.push(it.id + ': 그림');   /* 바른 base64(4자 묶음, = 는 끝에 2개까지) */
    else if (!examWebp_(String(it.data))) bad.push(it.id + ': 그림이 WebP 가 아님');   /* 다른 파일이 그림으로 나가지 않게 */
  });
  if (bad.length) return { ok: false, error: '형식이 맞지 않습니다(그림은 꼭 함께 보내야 합니다)', bad: bad };
  var lk = LockService.getScriptLock(); if (!lk.tryLock(20000)) return { ok: false, error: '잠시 뒤 다시 보내 주세요' };
  try {
    var sh = examSheet_(), ish = examImgSheet_(), now = new Date(), put = 0, failed = [], unsure = [];
    var flush = function () { if (SpreadsheetApp.flush) SpreadsheetApp.flush(); };
    items.forEach(function (it) {
      var id = String(it.id), units = examUnitList_(it.unit).join(' ');
      var ver = 'v' + now.getTime().toString(36) + Utilities.getUuid().replace(/-/g, '').slice(0, 6);
      try {
        /* 순서 — 중간에 멈춰도 학생에게 옛 것·섞인 것이 나가지 않게:
           1) 이미 있는 문항이면 '기출' 줄의 판(M)부터 비운다(판이 빈 문항은 목록·그림·정답 모두 안 나감)
           2) 그림 줄을 새 판으로 3) 글 칸(A~J, L~Q — 판은 빈칸, 숨김 K 는 쓰지 않음) 4) 마지막에 판을 새 것으로 */
        var r = (examRow_(sh, id, 1) || {}).row || 0;
        if (r) { sh.getRange(r, 13).setValue(''); flush(); }
        var s = String(it.data), parts = [];
        for (var i = 0; i < s.length; i += EXAM_CHUNK) parts.push('x' + s.slice(i, i + EXAM_CHUNK));
        var irow = [id, ver, parts.length].concat(parts); while (irow.length < EXAMIMG_COLS) irow.push('');
        var ih = examRow_(ish, id, 1);
        if (ih) ish.getRange(ih.row, 1, 1, EXAMIMG_COLS).setValues([irow]); else ish.appendRow(irow);
        /* 글 칸은 모두 글자로(앞에 ' ) — 출처·핵심이 = + - @ 로 시작해도 수식이 되지 않게 */
        var row = [id, units, "'" + cut_(it.sec, 4), "'" + cut_(it.src, 80), +it.no || '', it.ans == null ? '' : "'" + cut_(it.ans, 10),
          +it.pts || '', "'" + cut_(it.topic, 40), +it.w || '', +it.h || '', '', now, '',
          "'" + cut_(it.aim, 200), "'" + examText_(it.expl, EXAM_EXPL), "'" + cut_(it.explSrc, 100), "'" + cut_(it.explUrl, 300)];
        /* 이미 있는 줄은 그 줄(r)에서만 쓴다: id 칸(A)과 숨김(K)은 다시 쓰지 않고, 쓰기 전마다 그 줄이 아직 이 id 인지 본다.
           그사이 줄이 밀렸으면(선생님이 시트에서 줄을 지움 등) 멈춘다 — 다른 문항 줄의 id·숨김·판을 물려받아 확정하지 않게.
           (밀린 줄에 이미 쓴 칸이 있으면 그 줄은 봉인이 맞지 않아 학생에게 나가지 않는다 — 그 문항도 다시 넣으면 된다) */
        var same = function () { if (String(sh.getRange(r, 1).getValue()) !== id) throw new Error('줄이 밀림'); };
        if (r) {
          same(); sh.getRange(r, 2, 1, 9).setValues([row.slice(1, 10)]);
          same(); sh.getRange(r, 12, 1, EXAM_COLS - 11).setValues([row.slice(11)]);
        } else { sh.appendRow(row); r = (examRow_(sh, id, 1) || {}).row || 0; if (!r) throw new Error('줄이 없어짐'); }
        flush();
        /* 그림 줄이 정말 새 판·같은 내용으로 남아 있는지(캐시 없이) 다시 읽어 본다 */
        var iv = (examRow_(ish, id, EXAMIMG_COLS) || {}).v;
        if (!iv || String(iv[1]) !== ver || +iv[2] !== parts.length || iv.slice(3, 3 + parts.length).join('') !== parts.join('')) throw new Error('그림 줄 확인 실패');
        /* 시트에 실제로 들어간 줄(같은 줄 r)이 넣으려던 것과 같은지 본 뒤 그 줄로 봉인을 만든다 */
        var want = row.map(function (x) { return typeof x === 'string' && x.charAt(0) === "'" ? x.slice(1) : x; });
        var got = sh.getRange(r, 1, 1, EXAM_COLS).getValues()[0];
        if (String(got[0]) !== id || examSeal_(got) !== examSeal_(want)) throw new Error('글 칸 확인 실패');
        var sealed = ver + ':' + examSeal_(got);
        try {
          sh.getRange(r, 13).setValue(sealed); flush();
          var chk = sh.getRange(r, 1, 1, EXAM_COLS).getValues()[0];
          if (String(chk[0]) !== id || examVer_(chk) !== ver) throw new Error('판 확인 실패');
        } catch (e2) {
          /* 판 적기·확인 중 무엇이든 실패하면 적은 판을 되돌린다(그 id 줄이고 방금 적은 값일 때만), 되돌린 것을 다시 읽어 확인한다.
             확인하지 못하면 '확인 필요'(unsure)로 알린다 */
          var undone = false;
          try {
            var rb = examAt_(sh, id, r);
            if (rb && String(sh.getRange(rb, 13).getValue()) === sealed) sh.getRange(rb, 13).setValue('');
            flush();
            var rc = examAt_(sh, id, r);
            undone = !rc || String(sh.getRange(rc, 13).getValue()) !== sealed;
          } catch (e3) {}
          if (!undone) unsure.push(id);
          throw e2;
        }
        put++;
      } catch (e) {
        failed.push(id);
        /* 판이 빈(봉인이 안 맞는) 채로 남았는지 다시 읽어 본다 — 예전 판이 살아 있거나 확인하지 못하면 '확인 필요'(예전 내용이 계속 보일 수 있음) */
        try { var lv = examRow_(sh, id, EXAM_COLS); if (lv && examItem_(lv.v).ver && unsure.indexOf(id) < 0) unsure.push(id); }
        catch (e4) { if (unsure.indexOf(id) < 0) unsure.push(id); }
      }
    });
    flush();
    if (failed.length) return { ok: false, put: put, failed: failed, unsure: unsure, error: '일부 문항을 쓰지 못했습니다. 다시 넣어 주세요' + (unsure.length ? ' — 확인 필요(예전 내용이 학생에게 계속 보일 수 있음, 시트에서 숨김 칸을 채우거나 지우기를 다시 해 주세요): ' + unsure.join(', ') : '(못 쓴 문항은 학생에게 보이지 않습니다)') };
    return { ok: true, put: put };
  } finally { lk.releaseLock(); }
}

function examDel_(ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 200) return { ok: false, error: '지울 id 를 1~200개 보내 주세요' };
  var lk = LockService.getScriptLock(); if (!lk.tryLock(20000)) return { ok: false, error: '잠시 뒤 다시 보내 주세요' };
  try {
    var sh = examSheet_(), ish = examImgSheet_(), n = 0, unsure = [], missing = [], seen = Object.create(null);   /* 'constructor' 같은 id 도 처음 것으로 보게(상속 속성 없는 빈 객체) */
    var flush = function () { if (SpreadsheetApp.flush) SpreadsheetApp.flush(); };
    /* 줄을 지우기 직전에 그 줄이 정말 이 id 인지 다시 본다(아니면 지우지 않음) — 선생님이 시트에서 줄을 지워 번호가 밀려도 다른 문항을 지우지 않게 */
    var drop = function (s, id) {
      for (var k = 0; k < 2; k++) {
        var h = examRow_(s, id, 1); if (!h) return true;
        if (String(s.getRange(h.row, 1).getValue()) === id) { s.deleteRow(h.row); }
      }
      return !examRow_(s, id, 1);
    };
    ids.forEach(function (id) {
      id = String(id || ''); if (!EXAM_ID.test(id) || seen[id]) return; seen[id] = 1;   /* 같은 id 는 한 번만 */
      try {
        if (!examRow_(sh, id, 1) && !examRow_(ish, id, 1)) { missing.push(id); return; }   /* 원래 없던 문항은 지운 수에 넣지 않는다 */
        /* 1) 먼저 판(M)을 비워 학생에게 안 나가게 하고(줄 번호가 밀렸으면 다시 찾아서), 비었는지 다시 읽어 확인한다 */
        for (var k = 0; k < 2; k++) {
          var h = examRow_(sh, id, 1); if (!h) break;
          if (String(sh.getRange(h.row, 1).getValue()) === id) sh.getRange(h.row, 13).setValue('');
          flush();
        }
        var left = examRow_(sh, id, EXAM_COLS);
        if (left && examItem_(left.v).ver) throw new Error('판을 비우지 못함');
        /* 2) 그다음 줄을 지운다('기출' 먼저, 그다음 그림) */
        var ok1 = drop(sh, id), ok2 = drop(ish, id); flush();
        if (!ok1 || !ok2) throw new Error('줄이 남음');
        n++;
      } catch (e) {
        /* 판이 비어 있으면 학생에게는 안 나간다 — 그래도 지우지 못했으니 알린다 */
        unsure.push(id);
      }
    });
    if (unsure.length) return { ok: false, deleted: n, missing: missing, unsure: unsure, error: '일부 문항을 다 지우지 못했습니다: ' + unsure.join(', ') };
    return { ok: true, deleted: n, missing: missing };
  } finally { lk.releaseLock(); }
}
