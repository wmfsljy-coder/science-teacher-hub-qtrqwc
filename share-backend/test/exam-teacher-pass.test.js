/* 수업용 기출 화면(exam/index.html)의 교사 통행증 함수만 떼어 여러 탭 경합을 흉내 낸다 — node share-backend/test/exam-teacher-pass.test.js
   기기 공용 localStorage 하나 + 탭마다 다른 로그인 토큰. 진짜 화면 코드를 그대로 읽어 쓴다. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'exam', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const a = html.indexOf('  var PASS = "sth-exam-tpass";'), b = html.indexOf('  function token()');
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
function tab(dev, tok) {
  const ctx = { localStorage: dev.ls, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, JSON, Math, Date, String, Array, Object, RegExp, Error };
  ctx.__tok = tok || '';
  vm.createContext(ctx);
  vm.runInContext(core + ng[0] + '\n  function token() { return __tok; }\n this.api = { tKey: tKey, setPass: setPass, dropKey: dropKey, tokMark: tokMark };', ctx);
  return ctx.api;
}
const P1 = 'xp1.' + 'A'.repeat(43), P2 = 'xp1.' + 'B'.repeat(43);
const studentLoginOnDevice = (dev) => { dev.ls.setItem('sth-acc-gen', 'g' + Math.random()); dev.ls.removeItem('sth-exam-teacher-gen'); dev.ls.removeItem('sth-exam-tpass'); };   // account.js 가 하는 일

console.log('교사 통행증 — 화면 경합');
t('기본: 저장하면 다른 탭(같은 로그인 없음)에서도 교사 보기, 끝내면 모두 풀림', () => {
  const d = device(), A = tab(d), B = tab(d);
  assert.strictEqual(A.setPass(P1, A.tokMark()), true);
  assert.strictEqual(A.tKey(), P1); assert.strictEqual(B.tKey(), P1);
  B.dropKey(); assert.strictEqual(A.tKey(), ''); assert.strictEqual(B.tKey(), '');
});
t('[54차 A-1] 두 탭이 열쇠를 보냄 → A 답으로 켜짐 → 끝내기 → B 의 늦은 답은 다시 켜지 못한다', () => {
  const d = device(), A = tab(d), B = tab(d);
  const mA = A.tokMark(), mB = B.tokMark();
  assert.strictEqual(A.setPass(P1, mA), true);
  A.dropKey();
  assert.strictEqual(B.setPass(P2, mB), 'stale');
  assert.strictEqual(A.tKey(), ''); assert.strictEqual(B.tKey(), ''); assert.strictEqual(d.ls.getItem('sth-exam-tpass'), null);
});
t('[54차 A-2] 저장하는 도중(표시 만든 직후) 다른 탭에서 학생이 로그인하면 교사 보기가 켜지지 않는다', () => {
  const d = device(), A = tab(d);
  const m0 = A.tokMark();
  const realSet = d.ls.setItem; let once = true;
  d.ls.setItem = (k, v) => { realSet(k, v); if (once && k === 'sth-exam-teacher-gen') { once = false; studentLoginOnDevice(d); } };
  const r = A.setPass(P1, m0); d.ls.setItem = realSet;
  assert.notStrictEqual(r, true); assert.strictEqual(A.tKey(), ''); assert.strictEqual(d.ls.getItem('sth-exam-tpass'), null);
});
t('[54차 A-2] 통행증을 쓴 직후 로그인이 바뀌어도 교사 보기로 쓰이지 않는다', () => {
  const d = device(), A = tab(d);
  const m0 = A.tokMark();
  const realSet = d.ls.setItem; let once = true;
  d.ls.setItem = (k, v) => { realSet(k, v); if (once && k === 'sth-exam-tpass') { once = false; studentLoginOnDevice(d); } };
  const r = A.setPass(P1, m0); d.ls.setItem = realSet;
  assert.notStrictEqual(r, true); assert.strictEqual(A.tKey(), '');
});
t('[53차] 열쇠 창을 여는 것(상태 읽기)만으로는 다른 탭 교사 보기가 그대로', () => {
  const d = device(), A = tab(d), B = tab(d, 'student-token-tab-only-xxxxxxxxxxxx');
  assert.strictEqual(A.setPass(P1, A.tokMark()), true);
  B.tokMark();                                                       // 창 열기 = mark0 읽기뿐
  assert.strictEqual(A.tKey(), P1);
});
t('[52차] 탭 전용 학생 로그인 탭은 교사 보기를 쓰지 않되 공용 통행증을 지우지 않는다', () => {
  const d = device(), A = tab(d), B = tab(d, 'student-token-tab-only-xxxxxxxxxxxx');
  assert.strictEqual(A.setPass(P1, A.tokMark()), true);
  assert.strictEqual(B.tKey(), ''); assert.strictEqual(A.tKey(), P1, 'A 는 그대로');
});
t('창을 연 뒤 다른 탭에서 새 통행증을 켠 경우 늦은 답은 쓰지 않고 그 통행증도 안 지운다', () => {
  const d = device(), A = tab(d), B = tab(d);
  const mA = A.tokMark();
  assert.strictEqual(B.setPass(P2, B.tokMark()), true);
  assert.strictEqual(A.setPass(P1, mA), 'stale');
  assert.strictEqual(A.tKey(), P2); assert.strictEqual(B.tKey(), P2);
});
t('기기 로그인이 바뀌면(학생 로그인) 통행증은 버려진다', () => {
  const d = device(), A = tab(d);
  assert.strictEqual(A.setPass(P1, A.tokMark()), true);
  d.ls.setItem('sth-acc-gen', 'changed');                           // account.js 가 통행증을 못 지운 경우에도
  assert.strictEqual(A.tKey(), ''); assert.strictEqual(d.ls.getItem('sth-exam-tpass'), null);
});
t('모양이 틀린 통행증은 저장하지 않는다', () => {
  const d = device(), A = tab(d);
  for (const bad of ['', 'xp1.short', 'xx1.' + 'A'.repeat(43), 'xp1.' + 'A'.repeat(43) + '"', null, 5]) assert.notStrictEqual(A.setPass(bad, A.tokMark()), true);
  assert.strictEqual(A.tKey(), '');
});
console.log(`\n${passed} 통과, ${failed} 실패`);
process.exit(failed ? 1 : 0);
