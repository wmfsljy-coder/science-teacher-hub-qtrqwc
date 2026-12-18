/** 새 학기 정리 — 지난 기록을 '보관 YYYY-MM-DD' 탭으로 복사해 두고, 원래 탭은 제목 줄만 남긴다.
 *  원본(share-backend)과 배포 키트(share-backend-open)에 똑같은 파일로 들어간다. 메뉴: 우리 반 공유 → 새 학기 정리.
 *
 *  · 기록 탭(보관 → 제목 줄만 남김): share · 활동 · 투표 · 측정값 · 돌려읽기 · 동료평가 · 질문 · 학습 · 학습기록
 *  · 보기 탭(보관 → 비움. 시트를 열거나 메뉴 '과목별 보기 새로 만들기'로 다시 생김): 생각 점검 · 반별 명단 · 과목·○○
 *  · 명단: PIN 칸을 비운 사본을 보관 → PIN · 틀린 횟수 · 잠금까지 · 등록일 · 최근 접속을 지운다(학번 · 이름 · 반은 남김).
 *          clearRoster 면 명단도 제목 줄만 남긴다.
 *  · 기기(로그인 토큰 해시): 보관하지 않고 비운다 → 모든 학생이 다시 로그인한다.
 *  · 그대로: 반목록 · 설정(열쇠) · 바로가기. newKeys 면 교사 · 관리 · 로그인 비밀 열쇠(설정 B1 · B5 · B3)를 새로 만든다.
 *  · 캐시: 반마다 목록 세대(G|반)를 바꾸고, 로그인 토큰(tok:) · 반 명단(mem:) · 비밀 열쇠 캐시를 지우고, PIN 정하기 창을 닫는다.
 *  보관 탭은 숨겨 두고, '보관 YYYY-MM-DD' 안내 탭에 무엇을 어디로 옮겼는지와 되돌리는 법을 적는다.
 *  복사한 줄 수가 원래와 다르면(칸 한도 등) 만든 사본을 치우고 아무것도 지우지 않은 채 멈춘다.
 *  학생 요청과 겹치지 않게 스크립트 잠금 · 문서 잠금을 모두 잡고 한다.
 */
function ntDataTabs_() { return [SHEET, LOG, VOTE, MEASURE, PEER, PEER_RATE, QBOARD, LEARN, LEARNLOG]; }
var NT_VIEWS_ = ['생각 점검', '반별 명단'];
var NT_CONFIRM_ = '정리';
var NT_RESTORE_ = [
  '1) 화면 아래 탭 줄 왼쪽의 ≡(모든 시트) 또는 메뉴 보기 › 숨겨진 시트 에서 되돌릴 보관 탭(예: "보관 … · share")을 눌러 보이게 합니다.',
  '2) 새 학기 기록이 아직 없으면: 원래 탭(예: share)을 지우고, 보관 탭의 이름을 원래 이름(share)으로 바꿉니다. 그대로 돌아옵니다.',
  '3) 새 기록이 이미 쌓였으면: 보관 탭의 2번째 줄부터 끝까지 골라 복사하고, 원래 탭의 맨 아래 빈 줄 A칸에 붙여 넣습니다(제목 줄은 빼고).',
  '4) 명단의 PIN 은 보관하지 않았습니다. 되돌려도 학생은 처음 로그인 때 PIN 을 다시 정합니다. 열쇠를 새로 만들었다면 예전 열쇠는 돌아오지 않습니다.',
  '5) 되돌린 뒤 메뉴 우리 반 공유 → 과목별 보기 새로 만들기 를 누르면 보기 탭(반별 명단 · 과목·○○)이 다시 만들어집니다.',
  '6) 보관 탭이 많아지면 탭을 오른쪽 클릭 › 복사 대상 › 기존 스프레드시트 로 다른 파일에 옮긴 뒤 지워도 됩니다(한 파일은 칸 1000만 개까지).'
];
function ntDay_(d, withTime) { return Utilities.formatDate(d, 'Asia/Seoul', withTime ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd'); }
/** 제목 줄(1줄)만 남기고 내용을 지운다(서식 · 글자 칸 설정은 그대로). */
function ntClearBody_(sh) {
  var n = sh.getLastRow();
  if (n > 1) sh.getRange(2, 1, n - 1, Math.max(1, sh.getLastColumn())).clearContent();
}
/** 교사 · 관리 · 로그인 비밀 열쇠를 새로 만든다(준비하기와 같은 모양). */
function ntNewKeys_() {
  teacherKey_(); adminKey_(); accSecretRead_();              /* 칸 이름표가 없으면 먼저 만든다 */
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONF);
  var t = 'sth-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
  var a = 'adm-' + Utilities.getUuid().replace(/-/g, '').slice(0, 14);
  sh.getRange('B1').setValue(t);
  sh.getRange('B5').setValue(a);
  sh.getRange('B3').setValue(Utilities.getUuid() + Utilities.getUuid());
  try { CacheService.getScriptCache().remove('accSecret'); } catch (e) {}
  try { if (typeof examPassRevoke_ === 'function') examPassRevoke_(); } catch (e) {}   /* 수업용 기출 교사 통행증도 모두 끝 */
  return { key: t, admin: a };
}
/** 새 학기 정리 본체 — opt { confirm:'정리', clearRoster, newKeys, now }. 결과 요약을 돌려준다.
 *  confirm 이 없으면 아무것도 하지 않고 멈춘다(편집기에서 잘못 실행해도 지워지지 않게). */
function newTerm_(opt) {
  opt = opt || {};
  if (opt.confirm !== NT_CONFIRM_) throw new Error("확인 글자 '" + NT_CONFIRM_ + "' 가 없어 아무것도 하지 않았습니다");
  var ss = SpreadsheetApp.getActiveSpreadsheet(), now = opt.now || new Date();
  var lk = LockService.getScriptLock(), dl = LockService.getDocumentLock(), dlHeld = false;
  if (!lk.tryLock(30000)) throw new Error('지금 학생 기록이 올라오는 중입니다. 잠시 뒤 다시 해 주세요');
  try {
    if (dl) { if (!dl.tryLock(30000)) throw new Error('지금 학생 기록이 올라오는 중입니다. 잠시 뒤 다시 해 주세요'); dlHeld = true; }
    return ntRun_(ss, now, opt);
  } finally {
    if (dlHeld) dl.releaseLock();
    lk.releaseLock();
  }
}
function ntRun_(ss, now, opt) {
  var base = '보관 ' + ntDay_(now), k = 1;
  while (ss.getSheetByName(k === 1 ? base : base + ' (' + k + ')')) k++;
  var tag = k === 1 ? base : base + ' (' + k + ')';

  /* 1) 무엇을 보관할지 — 기록이 있는 탭만 */
  var jobs = [];
  ntDataTabs_().forEach(function (nm) { var sh = ss.getSheetByName(nm); if (sh && sh.getLastRow() > 1) jobs.push({ name: nm, sh: sh, kind: 'data' }); });
  var rs = ss.getSheetByName(ROSTER), rosterN = rs && rs.getLastRow() > 1 ? rs.getLastRow() - 1 : 0;
  if (rosterN) jobs.push({ name: ROSTER, sh: rs, kind: 'roster' });
  ss.getSheets().forEach(function (sh) {
    var nm = sh.getName();
    if ((NT_VIEWS_.indexOf(nm) >= 0 || nm.indexOf(VIEW_PREFIX) === 0) && sh.getLastRow() > 0) jobs.push({ name: nm, sh: sh, kind: 'view' });
  });

  /* 반 코드 모으기(목록 캐시 세대를 바꾸려고) — 지우기 전에 */
  var classes = {}, addC = function (v) { v = clsv_(v); if (v) classes[v] = 1; };
  var cl = ss.getSheetByName('반목록');
  if (cl && cl.getLastRow()) cl.getRange(1, 1, cl.getLastRow(), 1).getValues().forEach(function (r) { addC(r[0]); });
  jobs.forEach(function (j) {                                /* 반이 2번째 칸인 탭(학습 · 학습기록은 2번째 칸이 학번) */
    if (j.kind === 'data' && j.name !== LEARN && j.name !== LEARNLOG) j.sh.getRange(2, 2, j.sh.getLastRow() - 1, 1).getValues().forEach(function (r) { addC(r[0]); });
  });
  if (rosterN) rs.getRange(2, 4, rosterN, 2).getValues().forEach(function (r) {
    addC(r[0]); (r[1] instanceof Date ? clsv_(r[1]) : String(r[1] || '')).split(/[,\s]+/).forEach(addC);
  });

  /* 2) 복사 — 하나라도 줄 수가 다르면 만든 사본을 치우고 멈춘다(아직 아무것도 지우지 않음) */
  var made = [];
  try {
    jobs.forEach(function (j) {
      var cp = j.sh.copyTo(ss);
      made.push(cp);
      cp.setName(tag + ' · ' + j.name);
      if (cp.getLastRow() !== j.sh.getLastRow()) throw new Error(j.name + ' 탭의 사본 줄 수가 원래와 다릅니다');
      j.copy = cp; j.rows = j.kind === 'view' ? j.sh.getLastRow() : j.sh.getLastRow() - 1;
      if (j.kind === 'roster') cp.getRange(2, 6, rosterN, 1).clearContent();   /* PIN(해시)은 보관하지 않는다 */
    });
  } catch (e) {
    made.forEach(function (cp) { try { ss.deleteSheet(cp); } catch (e2) {} });
    throw new Error('보관 복사에 실패해 아무것도 지우지 않았습니다: ' + (e && e.message ? e.message : e));
  }

  /* 3) 비우기 */
  jobs.forEach(function (j) {
    if (j.kind === 'data') ntClearBody_(j.sh);
    else if (j.kind === 'view') freshTab_(j.name).getRange(1, 1).setValue('새 학기 정리(' + ntDay_(now) + ')로 비웠습니다. 지난 내용은 "' + j.copy.getName() + '" 탭에 있습니다. 메뉴 과목별 보기 새로 만들기 · 생각 점검 표 새로 만들기 로 다시 만들어집니다.');
  });
  if (rosterN) {
    if (opt.clearRoster) ntClearBody_(rs);
    else rs.getRange(2, 6, rosterN, 5).clearContent();        /* PIN | 실패 | 잠금까지 | 등록일 | 최근 접속 */
  }
  var CC = CacheService.getScriptCache(), dv = ss.getSheetByName(DEVICE), devN = dv && dv.getLastRow() > 1 ? dv.getLastRow() - 1 : 0;
  if (devN) {                                                 /* 로그인 끊기 — 토큰 캐시(tok:해시)도 지워야 바로 끊긴다 */
    var toks = dv.getRange(2, 1, devN, 1).getValues().map(function (r) { return 'tok:' + String(r[0]); });
    for (var i = 0; i < toks.length; i += 500) { try { CC.removeAll(toks.slice(i, i + 500)); } catch (e) {} }
    ntClearBody_(dv);
  }

  /* 4) 설정 — PIN 정하기 창은 닫고, 열쇠는 고른 대로 */
  teacherKey_();
  try { pinWinWrite_({}); } catch (e) {}
  var keys = opt.newKeys ? ntNewKeys_() : null;

  /* 5) 캐시 — 반마다 세대를 바꿔 옛 목록이 나가지 않게, 반 명단 캐시도 지운다 */
  var cls = Object.keys(classes);
  cls.forEach(function (c) { bump_(c); });
  try { if (cls.length) CC.removeAll(cls.map(function (c) { return 'mem:' + c; })); } catch (e) {}

  /* 6) 안내 탭 — 무엇을 어디로 옮겼는지와 되돌리는 법 */
  var rows = [['새 학기 정리 보관 — ' + ntDay_(now, true), '', ''], ['', '', ''], ['원래 탭', '보관 탭(숨김)', '보관한 줄 수(제목 줄 빼고)']];
  jobs.forEach(function (j) { rows.push([j.name, j.copy.getName(), j.kind === 'view' ? '(보기 탭 ' + j.rows + '줄)' : j.rows]); });
  if (!jobs.length) rows.push(['(보관할 기록이 없었습니다)', '', '']);
  rows.push(['', '', '']);
  rows.push(['명단', opt.clearRoster ? '명단도 비웠습니다(학번 · 이름 포함, ' + rosterN + '명). 새 명단을 넣으세요.' : '학번 · 이름 · 반은 남기고 PIN · 틀린 횟수 · 잠금 · 등록일 · 최근 접속만 지웠습니다(' + rosterN + '명).', '']);
  rows.push(['로그인(기기)', devN + '개 로그인을 끊었습니다(보관하지 않음). 학생은 다시 로그인하고 PIN 을 새로 정합니다.', '']);
  rows.push(['열쇠', keys ? '교사 · 관리 · 로그인 비밀 열쇠를 새로 만들었습니다(설정 탭 B1 · B5 · B3).' : '그대로 두었습니다(설정 탭).', '']);
  rows.push(['반목록 · 설정 · 바로가기', '그대로 두었습니다.', '']);
  rows.push(['', '', '']);
  rows.push(['되돌리는 법', '', '']);
  NT_RESTORE_.forEach(function (s) { rows.push([s, '', '']); });
  var idx = ss.insertSheet(tag);
  idx.getRange(1, 1, rows.length, 3).setValues(rows.map(function (r) { return r.map(function (v) { return typeof v === 'number' ? v : safe_(v); }); }));
  try {
    idx.getRange(1, 1).setFontWeight('bold'); idx.getRange(3, 1, 1, 3).setFontWeight('bold');
    idx.getRange(rows.length - NT_RESTORE_.length, 1).setFontWeight('bold');
    idx.setColumnWidth(1, 200); idx.setColumnWidth(2, 360); idx.setColumnWidth(3, 170);
  } catch (e) {}
  jobs.forEach(function (j) { try { j.copy.hideSheet(); } catch (e) {} });
  try { ss.setActiveSheet(idx); } catch (e) {}

  return { tag: tag, archived: jobs.map(function (j) { return { from: j.name, to: j.copy.getName(), rows: j.rows, kind: j.kind }; }),
           roster: opt.clearRoster ? 'cleared' : 'kept', rosterRows: rosterN, devices: devN, classes: cls.length, keys: keys };
}
/** 시트 메뉴 '새 학기 정리' — 묻고, 정리하고, 결과를 보여 준다. */
function 새학기정리() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('새 학기 정리',
    "지난 기록을 보관하고 비웁니다. 계속하려면 '" + NT_CONFIRM_ + "'를 입력하세요.\n\n" +
    "· 기록 탭(share · 활동 · 투표 · 측정값 · 돌려읽기 · 동료평가 · 질문 · 학습 · 학습기록)과 보기 탭은 '보관 날짜' 탭으로 복사한 뒤 제목 줄만 남깁니다.\n" +
    '· 모든 학생의 PIN · 로그인 · 잠금이 풀립니다(학생은 다음 로그인 때 PIN 을 새로 정함).\n' +
    '· 반목록과 설정은 그대로입니다. 다음 두 질문에서 명단 · 열쇠를 어떻게 할지 고릅니다.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK || String(r.getResponseText()).trim() !== NT_CONFIRM_) { ui.alert('취소했습니다. 아무것도 바뀌지 않았습니다.'); return; }
  var a = ui.alert('명단도 비울까요?',
    '예: 명단 탭의 학생을 모두 지웁니다(새 학년 명단을 새로 넣을 때).\n아니요: 학번 · 이름 · 반은 남기고 PIN · 틀린 횟수 · 잠금 · 로그인 기록만 지웁니다.', ui.ButtonSet.YES_NO_CANCEL);
  if (a !== ui.Button.YES && a !== ui.Button.NO) { ui.alert('취소했습니다. 아무것도 바뀌지 않았습니다.'); return; }
  var b = ui.alert('열쇠도 새로 만들까요?',
    '예: 교사 열쇠 · 관리 열쇠 · 로그인 비밀 열쇠를 새로 만듭니다(지난 학기 열쇠를 아는 사람이 있을 때). 선생님 화면에 새 교사 열쇠를 다시 넣어야 합니다.\n아니요: 지금 열쇠를 그대로 씁니다.', ui.ButtonSet.YES_NO_CANCEL);
  if (b !== ui.Button.YES && b !== ui.Button.NO) { ui.alert('취소했습니다. 아무것도 바뀌지 않았습니다.'); return; }
  var res;
  try { res = newTerm_({ confirm: NT_CONFIRM_, clearRoster: a === ui.Button.YES, newKeys: b === ui.Button.YES }); }
  catch (e) { ui.alert('새 학기 정리를 하지 못했습니다.\n\n' + (e && e.message ? e.message : e)); return; }
  ui.alert('새 학기 정리를 마쳤습니다.\n\n' +
    '보관: "' + res.tag + '" 탭(안내)과 숨긴 보관 탭 ' + res.archived.length + '개\n' +
    '비운 탭: ' + (res.archived.filter(function (x) { return x.kind !== 'roster'; }).map(function (x) { return x.from; }).join(', ') || '없음') + '\n' +
    '명단: ' + (res.roster === 'cleared' ? '모두 비움' : '학번 · 이름은 남기고 PIN · 잠금만 지움') + ' (' + res.rosterRows + '명)\n' +
    '로그인 끊음: ' + res.devices + '개\n' +
    (res.keys ? '\n새 교사 열쇠: ' + res.keys.key + '\n새 관리 열쇠: ' + res.keys.admin + '\n선생님 화면에 새 교사 열쇠를 다시 넣으세요.\n' : '열쇠: 그대로\n') +
    '\n되돌리는 법은 "' + res.tag + '" 탭 아래쪽에 있습니다.');
}
