/* 공용 기기 학생 기록 시험 — node share-backend/test/account-records.test.js
   assets/account.js 를 가짜 브라우저(저장소·문서·서버)에서 실제로 돌려, 로그아웃·만료·다시 로그인 때
   한 학생의 단원 기록이 다른 학생 이름으로 보내지거나, 다른 학생에게 넘어가거나, 사라지지 않는지 본다.
   이름·학번·토큰은 모두 지어낸 것이다. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

/* 시험 때만 안쪽 함수 restoreHold 를 꺼내 쓴다(화면 코드에는 열어 두지 않는다) */
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'assets', 'account.js'), 'utf8')
  .replace('  function tokHash(t)', '  window.__t = { restoreHold: restoreHold };\n  function tokHash(t)');
let passed = 0, failed = 0;
async function t(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + (e && e.stack)); }
}

function Store(shared) {
  const m = shared || new Map(); const s = {
    _m: m, failPrefix: null, failAll: false,
    get length() { return m.size; }, key(i) { return [...m.keys()][i] ?? null; },
    getItem(k) { return m.has(String(k)) ? m.get(String(k)) : null; },
    setItem(k, v) { k = String(k); if (s.failAll || (s.failPrefix && k.indexOf(s.failPrefix) === 0)) throw new Error('QuotaExceededError'); m.set(k, String(v)); },
    removeItem(k) { m.delete(String(k)); }, clear() { m.clear(); },
  };
  return new Proxy(s, { ownKeys() { return [...m.keys()]; }, getOwnPropertyDescriptor(o, k) { return m.has(k) ? { enumerable: true, configurable: true, value: m.get(k) } : Object.getOwnPropertyDescriptor(o, k); } });
}
function el() {
  const e = { style: {}, classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} }, children: [], childNodes: [], dataset: {},
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; }, insertBefore(c) { return this.appendChild(c); },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); }, remove() {}, setAttribute() {}, getAttribute() { return null; },
    addEventListener() {}, removeEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, focus() {}, click() {} };
  return e;
}

/* 탭 하나: 같은 기기(localStorage 공유), 탭마다 sessionStorage. server(body) 가 서버 답을 정한다 */
function tab(local, opt) {
  opt = opt || {};
  const sent = [], listeners = {};
  const win = {
    STH_SHARE_URL: 'https://script.google.com/macros/s/x/exec', STH_LOGIN: true,
    addEventListener(n, f) { (listeners[n] = listeners[n] || []).push(f); }, removeEventListener() {},
    dispatchEvent(ev) { (listeners[ev.type] || []).forEach((f) => f(ev)); return true; },
    setTimeout: (f, ms) => (ms >= 1000 ? 0 : setTimeout(f, 0)), clearTimeout() {}, setInterval() { return 0; }, alert() {},
  };
  win.window = win;
  win.sthUnitId = opt.unit ? () => opt.unit : undefined;
  const doc = { readyState: 'complete', head: el(), body: el(), documentElement: el(), createElement: el, createTextNode: () => el(),
    getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; }, addEventListener() {} };
  const ctx = {
    window: win, document: doc, localStorage: local, sessionStorage: Store(), console,
    location: { search: '', hostname: 'wmfsljy-coder.github.io', reload() { ctx.reloaded = (ctx.reloaded || 0) + 1; } },
    navigator: { onLine: true, sendBeacon(u, b) { sent.push({ beacon: true, body: JSON.parse(b._s) }); return opt.beacon !== false; } },
    Blob: function (parts) { this._s = parts.join(''); }, CustomEvent: function (type, o) { this.type = type; this.detail = o && o.detail; },
    setTimeout: win.setTimeout, clearTimeout() {}, setInterval() { return 0; }, Promise, JSON, Date, Math, Object, Array, String, Number, RegExp, Error,
    fetch: (u, init) => { const body = JSON.parse(init.body); sent.push({ body }); return Promise.resolve({ json: () => Promise.resolve((opt.server || (() => ({ ok: true })))(body)) }); },
  };
  Object.assign(win, { localStorage: local, sessionStorage: ctx.sessionStorage, location: ctx.location, navigator: ctx.navigator, document: doc, CustomEvent: ctx.CustomEvent, Blob: ctx.Blob, fetch: ctx.fetch });
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return { ctx, win, sent, fire: (n, ev) => (listeners[n] || []).forEach((f) => f(ev)) };
}
const tick = () => new Promise((r) => setTimeout(r, 5));
const acc = (sid, t) => JSON.stringify({ t, me: { sid, name: '학생' + sid, grade: '2', cls: '2-1' }, at: Date.now() });
const REC = (who) => JSON.stringify({ s: { q1: who + '의 답' }, w: { note: who + ' 메모' } });

(async () => {
  console.log('공용 기기 학생 기록');

  await t('기출 화면에서 로그아웃: 내 못 보낸 기록은 내 몫으로, 다른 학생 기록은 그대로, 다른 학생 토큰으로 보내지 않음', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    L.setItem('sth-eshs-1-1', REC('A')); L.setItem('sth-own-eshs-1-1', '2101');
    L.setItem('sth-eshs-3-1', REC('B')); L.setItem('sth-own-eshs-3-1', '2102');
    const X = tab(L);                        // 단원 없는 기출 화면
    X.win.sthAccount.logout(); await tick();
    assert.strictEqual(L.getItem('sth-eshs-1-1'), null, 'A 기록은 기기에서 빠짐');
    assert.ok(JSON.parse(L.getItem('sth-hold-2101')).u['eshs-1-1'].includes('A의 답'), 'A 몫');
    assert.strictEqual(L.getItem('sth-eshs-3-1'), REC('B'), 'B 기록 그대로'); assert.strictEqual(L.getItem('sth-own-eshs-3-1'), '2102');
    assert.ok(!X.sent.some((x) => x.body.action === 'accSync'), '로그아웃 때 다른 단원을 보내지 않음');
  });

  await t('탭마다 다른 학생(로그인 유지 끔): B 가 로그아웃해도 A 기록은 B 이름으로 보내지거나 B 몫이 되지 않음', async () => {
    const L = Store();
    L.setItem('sth-eshs-1-1', REC('A')); L.setItem('sth-own-eshs-1-1', '2101');
    const B = tab(L, { unit: 'eshs-1-1', beacon: true });
    B.ctx.sessionStorage.setItem('sth-acc', acc('2102', 'tokB'));
    B.win.sthAccount.logout(); await tick();
    assert.strictEqual(L.getItem('sth-eshs-1-1'), REC('A')); assert.strictEqual(L.getItem('sth-own-eshs-1-1'), '2101');
    assert.strictEqual(L.getItem('sth-hold-2102'), null);
    assert.ok(!B.sent.some((x) => x.body.action === 'accSync'), 'A 기록을 B 토큰으로 보내지 않음');
  });

  await t('sendBeacon 으로만 보낸 기록은 로그아웃 때 지우지 않고 내 몫으로 둠(서버가 받았는지 모름)', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    L.setItem('sth-eshs-1-1', REC('A')); L.setItem('sth-own-eshs-1-1', '2101');
    const U = tab(L, { unit: 'eshs-1-1', beacon: true });
    U.win.sthAccount.logout(); await tick();
    assert.ok(U.sent.some((x) => x.beacon && x.body.action === 'accSync'), '마지막 한 번은 보냄');
    assert.strictEqual(L.getItem('sth-eshs-1-1'), null);
    assert.ok(JSON.parse(L.getItem('sth-hold-2101')).u['eshs-1-1'], '몫에 남음');
  });

  await t('몫 쓰기가 실패하면 원본과 주인 표시를 그대로 두고, 다음 학생이 저장해도 주인이 바뀌지 않아 보내지 않음', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    L.setItem('sth-eshs-1-1', REC('A')); L.setItem('sth-own-eshs-1-1', '2101');
    L.failPrefix = 'sth-hold-';
    tab(L).win.sthAccount.logout(); await tick();
    L.failPrefix = null;
    assert.strictEqual(L.getItem('sth-eshs-1-1'), REC('A')); assert.strictEqual(L.getItem('sth-own-eshs-1-1'), '2101');
    // B 로그인, 그 단원 저장이 실패(기록은 A 것 그대로) → sthOnStore → flush
    const B = tab(L, { unit: 'eshs-1-1' });
    L.setItem('sth-acc', acc('2102', 'tokB'));
    B.win.sthOnStore('sth-eshs-1-1');
    assert.strictEqual(L.getItem('sth-own-eshs-1-1'), '2101', '주인 그대로');
    // 30초 주기·저장 뒤 보내기 대신 바로 마지막 보내기 길(pagehide)을 부른다
    B.fire('pagehide', {}); await tick();
    assert.ok(!B.sent.some((x) => x.body.action === 'accSync' && x.body.t === 'tokB'), 'A 기록을 B 토큰으로 보내지 않음');
  });

  await t('서버가 만료(relogin)라고 하면 로그아웃과 같이 정리: 못 보낸 내 기록은 내 몫으로', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    L.setItem('sth-eshs-1-1', REC('A')); L.setItem('sth-own-eshs-1-1', '2101');
    const U = tab(L, { unit: 'eshs-1-1', server: (b) => (b.action === 'accSync' ? { ok: false, relogin: 1 } : { ok: true }) });
    U.win.sthOnStore('sth-eshs-1-1');
    U.fire('online', {}); await tick(); await tick();
    assert.strictEqual(L.getItem('sth-acc'), null, '로그인 지움');
    assert.strictEqual(L.getItem('sth-eshs-1-1'), null);
    assert.ok(JSON.parse(L.getItem('sth-hold-2101')).u['eshs-1-1'], '몫에 남음');
  });

  await t('같은 학번이 다시 로그인하면 몫을 되돌리고(주인 표시 포함), 되돌리기 쓰기가 실패하면 몫을 지우지 않음', async () => {
    const L = Store();
    L.setItem('sth-hold-2101', JSON.stringify({ u: { 'eshs-1-1': REC('A') }, at: Date.now() }));
    const srv = (b) => (b.action === 'accLogin' ? { ok: true, t: 'tokA2', me: { sid: '2101', name: '학생2101', grade: '2', cls: '2-1' } } : { ok: true, units: {} });
    const R = tab(L, { server: srv });
    L.failPrefix = 'sth-own-';
    assert.strictEqual(R.win.__t.restoreHold('2101'), 0, '실패하면 되돌린 것 없음');
    L.failPrefix = null;
    assert.strictEqual(L.getItem('sth-eshs-1-1'), null, '반쯤 쓴 기록은 치움');
    assert.ok(JSON.parse(L.getItem('sth-hold-2101')).u['eshs-1-1'], '몫 그대로');
    assert.strictEqual(R.win.__t.restoreHold('2101'), 1);
    assert.strictEqual(L.getItem('sth-eshs-1-1'), REC('A')); assert.strictEqual(L.getItem('sth-own-eshs-1-1'), '2101');
    assert.strictEqual(L.getItem('sth-hold-2101'), null, '다 되돌리면 몫 지움');
    // 다른 학생 기록이 있는 단원에는 되돌리지 않는다
    L.setItem('sth-hold-2101', JSON.stringify({ u: { 'eshs-3-1': REC('A') }, at: Date.now() }));
    L.setItem('sth-eshs-3-1', REC('B')); L.setItem('sth-own-eshs-3-1', '2102');
    assert.strictEqual(R.win.__t.restoreHold('2101'), 0);
    assert.strictEqual(L.getItem('sth-eshs-3-1'), REC('B'));  });

  console.log(`\n${passed} 통과, ${failed} 실패`);
  process.exit(failed ? 1 : 0);
})();
