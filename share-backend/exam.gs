/** 수업용 기출 — 학교 수업 목적(저작권법 제25조 제3항)으로, 로그인한 '그 과목 수업을 듣는 학생'에게만 문항 그림을 보낸다.
 *
 *  법이 요구하는 조치(시행령 제9조)와 이 파일의 대응:
 *   · 접근제한  : 문항 그림은 공개 저장소·Pages 에 두지 않고 이 시트에만 둔다. 학생 토큰(accounts.gs whoAmI_)이 맞고
 *                 그 단원 과목의 수업 반에 들어 있어야(examCan_) 보낸다. 선생님은 교사 열쇠로 본다.
 *   · 복제방지  : 화면(exam/index.html)이 그림을 캔버스에 학번 워터마크와 함께 그리고, 오른쪽 클릭·끌기·인쇄를 막는다.
 *   · 경고문구  : 화면 맨 위와 문항마다 표시한다.
 *
 *  시트 '기출'     : id | 단원(공백으로 여러 개) | 소단원 | 출처 | 번호 | 정답 | 배점 | 핵심 | 너비 | 높이 | 숨김 | 넣은 날
 *                    '숨김' 칸에 아무 글자나 적으면 학생에게 보이지 않는다(선생님은 보임).
 *  시트 '기출그림' : id | 조각 수 | 조각1 … 조각8   (webp 를 base64 로 4만 자씩 나눠 담는다. 수식으로 읽히지 않게 앞에 'x')
 *
 *  요청(POST, action 이 exam 으로 시작 — Code.gs doPost 가 넘긴다):
 *   examList {t | key, unit}          → 그 단원 문항 목록(그림 없이)
 *   examImg  {t | key, id}            → 그림 한 장(data URL)
 *   examPut  {key, admin, items:[…]}  → 넣기·덮어쓰기(관리 열쇠). 항목: {id, unit, sec, src, no, ans, pts, topic, w, h, data(base64 webp)}
 *   examDel  {key, admin, ids:[…]}    → 지우기(관리 열쇠)
 */
var EXAM = '기출', EXAMIMG = '기출그림', EXAM_CHUNK = 40000, EXAM_MAXCHUNK = 8;
var EXAM_ID = /^[a-z0-9][a-z0-9-]{2,39}$/, EXAM_UNIT = /^[a-z]{2,5}[0-9]?-[0-9]{1,2}(-[0-9]{1,2})?$/;
var EXAM_DENY = '이 단원 기출은 이 과목 수업을 듣는 학생만 볼 수 있습니다.';

function examSheet_() { return accSheet_(EXAM, ['id', '단원', '소단원', '출처', '번호', '정답', '배점', '핵심', '너비', '높이', '숨김', '넣은 날']); }
function examImgSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(EXAMIMG);
  if (!sh) {
    sh = ss.insertSheet(EXAMIMG);
    sh.appendRow(['id', '조각 수', '조각1', '조각2', '조각3', '조각4', '조각5', '조각6', '조각7', '조각8']);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1000, 2 + EXAM_MAXCHUNK).setNumberFormat('@');
  }
  return sh;
}
function examPre_(unit) { return String(unit || '').replace(/[0-9]*-.*$/, '').replace(/[0-9]+$/, ''); }
/** 이 학생이 이 단원 수업을 듣는가 — 통합과학(is)은 1학년, 선택 과목은 수업 반(classOfUnit_)으로 본다. */
function examCan_(who, unit) {
  if (!who || !EXAM_UNIT.test(String(unit || ''))) return false;
  var pre = examPre_(unit);
  if (pre === 'is') return String(who.grade) === '1' || /^1-/.test(String(who.cls || ''));
  return !!classOfUnit_(who, unit);
}
/** 누가 묻는가 — 교사 열쇠면 { teacher: true }, 학생 토큰이면 학생, 아니면 null */
function examWho_(d) {
  if (d && d.key && isTeacher_(d)) return { teacher: true };
  var who = whoAmI_(d && d.t);
  return who ? who : null;
}
function examRows_() {
  var sh = examSheet_(), n = sh.getLastRow();
  return n < 2 ? [] : sh.getRange(2, 1, n - 1, 12).getValues();
}
function examUnits_(r) { return String(r[1] || '').split(/[\s,]+/).filter(function (u) { return EXAM_UNIT.test(u); }); }
function examItem_(r) {
  return { id: String(r[0]), units: examUnits_(r), sec: cut_(r[2], 4), src: cut_(r[3], 80), no: +r[4] || 0,
    ans: r[5] === '' || r[5] == null ? null : cut_(r[5], 10), pts: +r[6] || null, topic: cut_(r[7], 40), w: +r[8] || 0, h: +r[9] || 0, hidden: !!String(r[10] || '').trim() };
}

function exam_(d) {
  var a = String(d.action || '');
  if (a === 'examPut' || a === 'examDel') {
    if (!isAdmin_(d)) return { ok: false, error: ADMIN_ERR };
    return a === 'examPut' ? examPut_(d.items) : examDel_(d.ids);
  }
  var who = examWho_(d);
  if (!who) return { ok: false, need: 'login', error: '로그인해야 볼 수 있습니다' };
  if (!who.teacher && !hit_('exq:' + who.sid, 600, 3600)) return { ok: false, error: '잠시 뒤 다시 열어 주세요' };

  if (a === 'examList') {
    var unit = String(d.unit || '');
    if (!EXAM_UNIT.test(unit)) return { ok: false, error: '단원이 맞지 않습니다' };
    if (!who.teacher && !examCan_(who, unit)) return { ok: false, error: EXAM_DENY };
    var items = examRows_().map(examItem_).filter(function (it) {
      return EXAM_ID.test(it.id) && it.units.indexOf(unit) >= 0 && (who.teacher || !it.hidden);
    }).map(function (it) {
      var o = { id: it.id, sec: it.sec, src: it.src, no: it.no, ans: it.ans, pts: it.pts, topic: it.topic, w: it.w, h: it.h };
      if (who.teacher) o.hidden = it.hidden;
      return o;
    });
    items.sort(function (x, y) { return x.sec < y.sec ? -1 : x.sec > y.sec ? 1 : x.src < y.src ? -1 : x.src > y.src ? 1 : x.no - y.no; });
    return { ok: true, unit: unit, items: items, mark: who.teacher ? '선생님' : who.sid };
  }

  if (a === 'examImg') {
    var id = String(d.id || '');
    if (!EXAM_ID.test(id)) return { ok: false, error: '문항이 없습니다' };
    var sh = examSheet_(), row = findRow_(sh, 1, id);
    if (!row) return { ok: false, error: '문항이 없습니다' };
    var it = examItem_(sh.getRange(row, 1, 1, 12).getValues()[0]);
    if (!who.teacher) {
      if (it.hidden) return { ok: false, error: '문항이 없습니다' };
      if (!it.units.some(function (u) { return examCan_(who, u); })) return { ok: false, error: EXAM_DENY };
    }
    var img = examImgGet_(id);
    if (!img) return { ok: false, error: '그림이 아직 없습니다' };
    return { ok: true, id: id, img: 'data:image/webp;base64,' + img };
  }
  return { ok: false, error: '모르는 요청' };
}

function examImgGet_(id) {
  var CC = CacheService.getScriptCache(), hit = CC.get('exi:' + id); if (hit) return hit;
  var sh = examImgSheet_(), row = findRow_(sh, 1, id); if (!row) return '';
  var v = sh.getRange(row, 1, 1, 2 + EXAM_MAXCHUNK).getValues()[0], n = Math.min(EXAM_MAXCHUNK, +v[1] || 0), s = '';
  for (var i = 0; i < n; i++) s += String(v[2 + i] || '').replace(/^x/, '');
  if (s.length <= 95000) { try { CC.put('exi:' + id, s, 21600); } catch (e) {} }
  return s;
}

function examPut_(items) {
  if (!Array.isArray(items) || !items.length || items.length > 40) return { ok: false, error: '한 번에 1~40개씩 보내 주세요' };
  var bad = [];
  items.forEach(function (it, i) {
    if (!it || !EXAM_ID.test(String(it.id || ''))) bad.push(i + ': id');
    else if (!String(it.unit || '').split(/[\s,]+/).filter(String).every(function (u) { return EXAM_UNIT.test(u); })) bad.push(it.id + ': 단원');
    else if (it.data != null && (!/^[A-Za-z0-9+/]+=*$/.test(String(it.data)) || String(it.data).length > EXAM_CHUNK * EXAM_MAXCHUNK)) bad.push(it.id + ': 그림');
  });
  if (bad.length) return { ok: false, error: '형식이 맞지 않습니다', bad: bad };
  var lk = LockService.getScriptLock(); if (!lk.tryLock(20000)) return { ok: false, error: '잠시 뒤 다시 보내 주세요' };
  try {
    var sh = examSheet_(), ish = examImgSheet_(), now = new Date(), put = 0;
    items.forEach(function (it) {
      var id = String(it.id), units = String(it.unit || '').split(/[\s,]+/).filter(String).join(' ');
      /* 글 칸은 모두 글자로(앞에 ' ) — 출처·핵심이 = + - @ 로 시작해도 수식이 되지 않게 */
      var row = [id, units, "'" + cut_(it.sec, 4), "'" + cut_(it.src, 80), +it.no || '', it.ans == null ? '' : "'" + cut_(it.ans, 10),
        +it.pts || '', "'" + cut_(it.topic, 40), +it.w || '', +it.h || '', '', now];
      var r = findRow_(sh, 1, id);
      if (r) { row[10] = sh.getRange(r, 11).getValue(); sh.getRange(r, 1, 1, 12).setValues([row]); }   /* 숨김은 선생님이 정한 대로 둔다 */
      else sh.appendRow(row);
      if (it.data != null) {
        var s = String(it.data), parts = [];
        for (var i = 0; i < s.length; i += EXAM_CHUNK) parts.push('x' + s.slice(i, i + EXAM_CHUNK));
        var irow = [id, parts.length].concat(parts); while (irow.length < 2 + EXAM_MAXCHUNK) irow.push('');
        var ir = findRow_(ish, 1, id);
        if (ir) ish.getRange(ir, 1, 1, 2 + EXAM_MAXCHUNK).setValues([irow]); else ish.appendRow(irow);
        CacheService.getScriptCache().remove('exi:' + id);
      }
      put++;
    });
    return { ok: true, put: put };
  } finally { lk.releaseLock(); }
}

function examDel_(ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 200) return { ok: false, error: '지울 id 를 1~200개 보내 주세요' };
  var lk = LockService.getScriptLock(); if (!lk.tryLock(20000)) return { ok: false, error: '잠시 뒤 다시 보내 주세요' };
  try {
    var n = 0;
    ids.forEach(function (id) {
      id = String(id || ''); if (!EXAM_ID.test(id)) return;
      [examSheet_(), examImgSheet_()].forEach(function (sh) { var r = findRow_(sh, 1, id); if (r) { sh.deleteRow(r); n++; } });
      CacheService.getScriptCache().remove('exi:' + id);
    });
    return { ok: true, deleted: n };
  } finally { lk.releaseLock(); }
}
