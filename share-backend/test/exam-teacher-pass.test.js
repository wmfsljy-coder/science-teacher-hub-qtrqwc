/* 수업용 기출 화면(exam/index.html)의 교사 통행증 함수만 떼어 여러 탭 경합을 흉내 낸다 — node share-backend/test/exam-teacher-pass.test.js
   기기 공용 localStorage 하나 + 탭마다 다른 로그인 토큰. 진짜 화면 코드를 그대로 읽어 쓴다. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'exam', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const a = html.indexOf('  /* 연습 모드(?mock=1)는 실제와 다른 이름에 둔다'), b = html.indexOf('  function token()');
if (a < 0 || b < a) throw new Error('화면 코드에서 통행증 부분을 못 찾음');
const core = html.slice(a, b);
const ng = /  function newGen\(\) \{[\s\S]*?\n  \}\n/.exec(html); if (!ng) throw new Error('newGen 못 찾음');
let passed = 0, failed = 0;
function t(name, fn) { try { fn(); passed++; console.log('  ok  ' + name); } catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + (e && e.stack)); } }
function device() {
  const m = new Map();
  const ls = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
  return { ls, m };
}
function tab(dev, tok, mock) {
  const ctx = { MOCK: !!mock, localStorage: dev.ls, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, JSON, Math, Date, String, Array, Object, RegExp, Error };
  ctx.__tok = tok || '';
  vm.createContext(ctx);
  vm.runInContext(core + ng[0] + '\n  function token() { return __tok; }\n this.api = { tKey: tKey, setPass: setPass, dropKey: dropKey, tokMark: tokMark, ensureEnd: ensureEnd };', ctx);
  const api = ctx.api; api.open = () => { assert.strictEqual(api.ensureEnd(), true); return api.tokMark(); }; return api;
}
const P1 = 'xp1.' + 'A'.repeat(43), P2 = 'xp1.' + 'B'.repeat(43);
const studentLoginOnDevice = (dev) => { dev.ls.setItem('sth-acc-gen', 'g' + Math.random()); dev.ls.removeItem('sth-exam-teacher-gen'); dev.ls.removeItem('sth-exam-tpass'); };   // account.js 가 하는 일

console.log('교사 통행증 — 화면 경합');
t('기본: 저장하면 다른 탭(같은 로그인 없음)에서도 교사 보기, 끝내면 모두 풀림', () => {
  const d = device(), A = tab(d), B = tab(d);
  assert.strictEqual(A.setPass(P1, A.open()), true);
  assert.strictEqual(A.tKey(), P1); assert.strictEqual(B.tKey(), P1);
  B.dropKey(); assert.strictEqual(A.tKey(), ''); assert.strictEqual(B.tKey(), '');
});
t('[54차 A-1] 두 탭이 열쇠를 보냄 → A 답으로 켜짐 → 끝내기 → B 의 늦은 답은 다시 켜지 못한다', () => {
  const d = device(), A = tab(d), B = tab(d);
  const mA = A.open(), mB = B.open();
  assert.strictEqual(A.setPass(P1, mA), true);
  A.dropKey();
  assert.strictEqual(B.setPass(P2, mB), 'stale');
  assert.strictEqual(A.tKey(), ''); assert.strictEqual(B.tKey(), ''); assert.strictEqual(d.ls.getItem('sth-exam-tpass'), null);
});
t('[54차 A-2] 저장하는 도중(표시 만든 직후) 다른 탭에서 학생이 로그인하면 교사 보기가 켜지지 않는다', () => {
  const d = device(), A = tab(d);
  const m0 = A.open();
  const realSet = d.ls.setItem; let once = true;
  d.ls.setItem = (k, v) => { realSet(k, v); if (once && k === 'sth-exam-teacher-gen') { once = false; studentLoginOnDevice(d); } };
  const r = A.setPass(P1, m0); d.ls.setItem = realSet;
  assert.notStrictEqual(r, true); assert.strictEqual(A.tKey(), ''); assert.strictEqual(d.ls.getItem('sth-exam-tpass'), null);
});
t('[54차 A-2] 통행증을 쓴 직후 로그인이 바뀌어도 교사 보기로 쓰이지 않는다', () => {
  const d = device(), A = tab(d);
  const m0 = A.open();
  const realSet = d.ls.setItem; let once = true;
  d.ls.setItem = (k, v) => { realSet(k, v); if (once && k === 'sth-exam-tpass') { once = false; studentLoginOnDevice(d); } };
  const r = A.setPass(P1, m0); d.ls.setItem = realSet;
  assert.notStrictEqual(r, true); assert.strictEqual(A.tKey(), '');
});
t('[53차] 열쇠 창을 여는 것(상태 읽기)만으로는 다른 탭 교사 보기가 그대로', () => {
  const d = device(), A = tab(d), B = tab(d, 'student-token-tab-only-xxxxxxxxxxxx');
  assert.strictEqual(A.setPass(P1, A.open()), true);
  B.open();                                                       // 창 열기 = mark0 읽기뿐
  assert.strictEqual(A.tKey(), P1);
});
t('[52차] 탭 전용 학생 로그인 탭은 교사 보기를 쓰지 않되 공용 통행증을 지우지 않는다', () => {
  const d = device(), A = tab(d), B = tab(d, 'student-token-tab-only-xxxxxxxxxxxx');
  assert.strictEqual(A.setPass(P1, A.open()), true);
  assert.strictEqual(B.tKey(), ''); assert.strictEqual(A.tKey(), P1, 'A 는 그대로');
});
t('창을 연 뒤 다른 탭에서 새 통행증을 켠 경우 늦은 답은 쓰지 않고 그 통행증도 안 지운다', () => {
  const d = device(), A = tab(d), B = tab(d);
  const mA = A.open();
  assert.strictEqual(B.setPass(P2, B.open()), true);
  assert.strictEqual(A.setPass(P1, mA), 'stale');
  assert.strictEqual(A.tKey(), P2); assert.strictEqual(B.tKey(), P2);
});
t('기기 로그인이 바뀌면(학생 로그인) 통행증은 버려진다', () => {
  const d = device(), A = tab(d);
  assert.strictEqual(A.setPass(P1, A.open()), true);
  d.ls.setItem('sth-acc-gen', 'changed');                           // account.js 가 통행증을 못 지운 경우에도
  assert.strictEqual(A.tKey(), ''); assert.strictEqual(d.ls.getItem('sth-exam-tpass'), null);
});
t('모양이 틀린 통행증은 저장하지 않는다', () => {
  const d = device(), A = tab(d);
  for (const bad of ['', 'xp1.short', 'xx1.' + 'A'.repeat(43), 'xp1.' + 'A'.repeat(43) + '"', null, 5]) assert.notStrictEqual(A.setPass(bad, A.open()), true);
  assert.strictEqual(A.tKey(), '');
});
t('[55차 A-1] 끝낼 때 끝낸 표시를 새로 못 써도 늦은 답은 다시 켜지 못한다', () => {
  const d = device(), A = tab(d), B = tab(d);
  const mA = A.open(), mB = B.open();
  assert.strictEqual(A.setPass(P1, mA), true);
  const realSet = d.ls.setItem; d.ls.setItem = (k, v) => { if (k === 'sth-exam-teacher-end') throw new Error('가득 참'); return realSet(k, v); };
  A.dropKey(); d.ls.setItem = realSet;
  assert.strictEqual(B.setPass(P2, mB), 'stale'); assert.strictEqual(A.tKey(), ''); assert.strictEqual(B.tKey(), '');
});
t('[55차] 끝낸 표시를 만들 수 없으면 창을 열지 않고(ensureEnd false), 표시 없이 받은 답은 저장하지 않는다', () => {
  const d = device(), A = tab(d);
  const m0 = A.tokMark(); assert.strictEqual(m0.split('|')[3], '');
  assert.strictEqual(A.setPass(P1, m0), false);
  const realSet = d.ls.setItem; d.ls.setItem = () => { throw new Error('가득 참'); };
  assert.strictEqual(A.ensureEnd(), false); d.ls.setItem = realSet;
});
t('[55차] 다른 탭이 열쇠 창을 열며 끝낸 표시를 만들어도 켜진 교사 보기는 그대로', () => {
  const d = device(), A = tab(d), B = tab(d);
  assert.strictEqual(A.setPass(P1, A.open()), true);
  d.ls.removeItem('sth-exam-teacher-end');                           // 표시가 없던 기기라고 치고
  B.open();
  assert.strictEqual(A.tKey(), P1);
});
t('[56차 A-1] 열쇠 창을 연 뒤 다른 탭 로그인·로그아웃(바뀜 표시 쓰기 실패) → 늦은 답은 교사 보기를 켜지 못한다', () => {
  const acc = fs.readFileSync(path.join(__dirname, '..', '..', 'assets', 'account.js'), 'utf8');
  for (const k of ['sth-exam-teacher-gen', 'sth-exam-tpass', 'sth-exam-teacher-end']) assert.ok(acc.includes('localStorage.removeItem("' + k + '")'), 'account.js 가 로그인 바뀔 때 ' + k + ' 를 지움');
  const d = device(), A = tab(d);
  const m0 = A.open();
  const loginChange = () => { const realSet = d.ls.setItem; d.ls.setItem = (k, v) => { if (k === 'sth-acc-gen') throw new Error('가득 참'); return realSet(k, v); };
    for (const k of ['sth-exam-teacher-gen', 'sth-exam-tpass', 'sth-exam-teacher-end']) d.ls.removeItem(k);   // account.js 의 if (ch) 와 같은 지우기
    try { d.ls.setItem('sth-acc-gen', 'x'); } catch (e) {} d.ls.setItem = realSet; };
  loginChange(); loginChange();                                       // 로그인 → 로그아웃(둘 다 바뀜 표시 쓰기 실패)
  assert.strictEqual(A.setPass(P1, m0), 'stale');
  const C = tab(d); assert.strictEqual(C.tKey(), ''); assert.strictEqual(d.ls.getItem('sth-exam-tpass'), null);
});
t('[57차 A-1] 예전 account.js(교사 보기 표시만 지움)가 남은 탭에서 로그인·로그아웃(바뀜 표시 쓰기 실패) → 늦은 답은 안 켜진다', () => {
  const d = device(), A = tab(d);
  const m0 = A.open();
  assert.ok(m0.split('|')[2], '창을 열면 교사 보기 표시가 있다');
  const oldLoginChange = () => { const realSet = d.ls.setItem; d.ls.setItem = (k, v) => { if (k === 'sth-acc-gen') throw new Error('가득 참'); return realSet(k, v); };
    d.ls.removeItem('sth-exam-teacher-gen'); d.ls.removeItem('sth-acc-gen'); try { d.ls.setItem('sth-acc-gen', 'x'); } catch (e) {} d.ls.setItem = realSet; };   // origin/main 의 setAcc 가 하는 일
  oldLoginChange(); oldLoginChange();
  assert.strictEqual(A.setPass(P1, m0), 'stale');
  assert.strictEqual(tab(d).tKey(), ''); assert.strictEqual(d.ls.getItem('sth-exam-tpass'), null);
});
t('[57차] 이미 켜진 교사 보기가 있으면 다른 탭이 창을 열어도 표시를 바꾸지 않는다', () => {
  const d = device(), A = tab(d), B = tab(d);
  assert.strictEqual(A.setPass(P1, A.open()), true);
  const g = d.ls.getItem('sth-exam-teacher-gen'), e = d.ls.getItem('sth-exam-teacher-end');
  B.open(); assert.strictEqual(d.ls.getItem('sth-exam-teacher-gen'), g); assert.strictEqual(d.ls.getItem('sth-exam-teacher-end'), e);
  assert.strictEqual(A.tKey(), P1);
});
t('[58차 A-1] 연습 모드 통행증은 실제 탭에서 교사로 쓰이지 않고, 실제 교사 보기도 흔들지 않는다', () => {
  const d = device(), R = tab(d), M = tab(d, '', true);
  assert.strictEqual(M.setPass('xp1.mock-teacher-pass-0000000000', M.open()), true);
  assert.strictEqual(M.tKey(), 'xp1.mock-teacher-pass-0000000000'); assert.strictEqual(R.tKey(), '', '실제 탭은 교사 아님');
  assert.strictEqual(d.ls.getItem('sth-exam-tpass'), null);
  assert.strictEqual(R.setPass(P1, R.open()), true);
  M.open(); M.dropKey();                                              // 연습 탭에서 창 열기·끝내기
  assert.strictEqual(R.tKey(), P1, '실제 교사 보기 그대로');
});
console.log(`\n${passed} 통과, ${failed} 실패`);
process.exit(failed ? 1 : 0);
