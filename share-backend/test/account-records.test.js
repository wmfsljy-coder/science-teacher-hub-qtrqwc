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
  .replace('  function tokHash(t)', '  window.__t = { restoreHold: restoreHold, loggedIn: loggedIn };\n  function tokHash(t)');
let passed = 0, failed = 0;
async function t(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + (e && e.stack)); }
}

const BUS = [];
function Store(shared, self) {
  const m = shared || new Map();
  const tell = (k, v) => { if (!self) return; BUS.forEach((tb) => { if (tb !== self && tb.map === m && !tb.closed) setTimeout(() => tb.fire('storage', { key: k, newValue: v }), 0); }); };
  const s = {
    _m: m, get failPrefix() { return m.failPrefix || null; }, set failPrefix(v) { m.failPrefix = v; }, get failAll() { return !!m.failAll; }, set failAll(v) { m.failAll = v; },
    get length() { return m.size; }, key(i) { return [...m.keys()][i] ?? null; },
    getItem(k) { return m.has(String(k)) ? m.get(String(k)) : null; },
    setItem(k, v) { k = String(k); if (s.failAll || (s.failPrefix && k.indexOf(s.failPrefix) === 0)) throw new Error('QuotaExceededError'); m.set(k, String(v)); tell(k, String(v)); },
    removeItem(k) { m.delete(String(k)); tell(String(k), null); }, clear() { m.clear(); },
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
  const me = { map: local._m };
  if (local._m) local = Store(local._m, me);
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
  me.fire = (n, ev) => (listeners[n] || []).forEach((f) => f(ev)); BUS.push(me);
  return { ctx, win, sent, L: local, fire: me.fire };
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

  const J = (sid, t) => ({ ok: true, t, me: { sid, name: '학생' + sid, grade: '2', cls: '2-1' } });
  const store = (T, who) => { T.L.setItem('sth-eshs-1-1', REC(who)); T.win.sthOnStore('sth-eshs-1-1'); };
  const tokSent = (T, tok) => T.sent.filter((x) => x.body.action === 'accSync' && x.body.t === tok).map((x) => JSON.stringify(x.body.w));

  await t('[10차 A-1] 탭마다 다른 학생: B 가 로그인하면 A 탭 로그인은 끝나고 A 기록은 A 몫으로, B 기록은 A 이름으로 보내지거나 A 몫이 되지 않음', async () => {
    const L = Store();
    const A = tab(L, { unit: 'eshs-1-1' }); A.win.__t.loggedIn(J('2101', 'tokA'), false); await tick();
    store(A, 'A'); assert.strictEqual(L.getItem('sth-own-eshs-1-1'), '2101');
    const B = tab(L, { unit: 'eshs-1-1' }); B.win.__t.loggedIn(J('2102', 'tokB'), false); await tick(); await tick();
    assert.ok(JSON.parse(L.getItem('sth-hold-2101')).u['eshs-1-1'].includes('A의 답'), 'A 기록은 A 몫');
    assert.strictEqual(A.ctx.sessionStorage.getItem('sth-acc'), null, 'A 탭 로그인 끝남');
    store(B, 'B'); assert.strictEqual(L.getItem('sth-own-eshs-1-1'), '2102');
    A.win.sthOnStore('sth-eshs-1-1'); A.fire('pagehide', {}); await tick();          // 끝난 A 탭이 뒤늦게 저장·보내기
    assert.strictEqual(L.getItem('sth-own-eshs-1-1'), '2102', '주인 그대로 B');
    assert.ok(!tokSent(A, 'tokA').some((w) => w.includes('B 메모')), 'B 기록을 A 토큰으로 보내지 않음');
    B.win.sthAccount.logout(); await tick(); await tick();
    assert.ok(!JSON.parse(L.getItem('sth-hold-2101')).u['eshs-1-1'].includes('B'), 'A 몫에 B 기록 없음');
  });

  await t('[10차 A-2] 주인 표시 쓰기만 실패해도 B 로그인 때 B 것이 되지 않고(A 몫 또는 주인 모름 보관), B 이름으로 보내지 않음', async () => {
    const L = Store();
    const A = tab(L, { unit: 'eshs-1-1' }); A.win.__t.loggedIn(J('2101', 'tokA'), false); await tick();
    L.failPrefix = 'sth-own-'; store(A, 'A'); L.failPrefix = null;
    assert.strictEqual(L.getItem('sth-own-eshs-1-1'), null, '주인 표시 실패');
    const B = tab(L, { unit: 'eshs-1-1' }); B.win.__t.loggedIn(J('2102', 'tokB'), false); await tick(); await tick();
    /* B 로그인이 먼저 치우면 '주인 모름 보관', A 탭이 먼저 정리하면 A 몫 — 어느 쪽이든 B 것이 되지 않는다 */
    const kept = (L.getItem('sth-hold-2101') || '') + (L.getItem('sth-hold-~') || '');
    assert.ok(kept.includes('A의 답'), 'A 몫 또는 주인 모름 보관');
    assert.strictEqual(L.getItem('sth-eshs-1-1'), null);
    B.fire('pagehide', {}); B.win.sthAccount.logout(); await tick(); await tick();
    assert.ok(!tokSent(B, 'tokB').some((w) => w.includes('A 메모')), 'A 기록을 B 토큰으로 보내지 않음');
  });

  await t('같은 탭에서 A 로그아웃 → B 로그인 → B 저장·로그아웃 → A 로그인: 각자 기록만', async () => {
    const L = Store();
    const T = tab(L, { unit: 'eshs-1-1' });
    T.win.__t.loggedIn(J('2101', 'tokA'), true); await tick(); store(T, 'A');
    T.win.sthAccount.logout(); await tick(); await tick();
    const T2 = tab(L, { unit: 'eshs-1-1' });                                        // 새로 고친 화면
    T2.win.__t.loggedIn(J('2102', 'tokB'), true); await tick();
    assert.strictEqual(L.getItem('sth-eshs-1-1'), null, 'B 에게 A 기록 없음');
    store(T2, 'B'); T2.win.sthAccount.logout(); await tick(); await tick();
    const T3 = tab(L, { unit: 'eshs-1-1' }); T3.win.__t.loggedIn(J('2101', 'tokA2'), true); await tick();
    assert.ok(L.getItem('sth-eshs-1-1').includes('A의 답'), 'A 기록 되돌아옴'); assert.strictEqual(L.getItem('sth-own-eshs-1-1'), '2101');
    assert.ok(JSON.parse(L.getItem('sth-hold-2102')).u['eshs-1-1'].includes('B의 답'), 'B 기록은 B 몫');
  });

  await t('[11차 A-1] 주인 표시 실패 → A 탭 닫힘 → B 로그인·서버 기록 받기: A 기록에 합치지도 B 이름으로 보내지도 않고 주인 모름 보관으로', async () => {
    const L = Store();
    const A = tab(L, { unit: 'eshs-1-1' }); A.win.__t.loggedIn(J('2101', 'tokA'), true); await tick();
    L.failPrefix = 'sth-own-'; store(A, 'A'); L.failPrefix = null;
    BUS.find((x) => x.fire === A.fire).closed = true;                                // 탭을 닫음(메모리 TOUCHED 도 사라짐)
    L.removeItem('sth-acc');
    const srv = (b) => (b.action === 'accPull' ? { ok: true, me: J('2102').me, units: { 'eshs-1-1': { at: 1, d: { s: { q9: 'B 서버' }, w: {} } } } } : { ok: true });
    const B = tab(L, { unit: 'eshs-1-1', server: srv }); B.win.__t.loggedIn(J('2102', 'tokB'), true); await tick(); await tick();
    const cur = L.getItem('sth-eshs-1-1') || '';
    assert.ok(!cur.includes('A의 답'), 'A 기록이 B 화면 기록에 없음');
    assert.ok(JSON.stringify(JSON.parse(L.getItem('sth-hold-~')).u).includes('A의 답'), '주인 모름 보관');
    B.win.sthOnStore('sth-eshs-1-1'); B.fire('pagehide', {}); B.win.sthAccount.logout(); await tick(); await tick();
    assert.ok(!tokSent(B, 'tokB').some((w) => w.includes('A 메모')), 'A 기록을 B 토큰으로 보내지 않음');
  });

  await t('[11차 A-2] 만료되면 단원 화면을 새로 고치고, 그 전까지 저장·보내기·로그인 창을 막음', async () => {
    const L = Store();
    const A = tab(L, { unit: 'eshs-1-1', server: (b) => (b.action === 'accSync' ? { ok: false, relogin: 1 } : { ok: true }) });
    A.win.__t.loggedIn(J('2101', 'tokA'), true); await tick();
    store(A, 'A'); A.fire('online', {}); await tick(); await tick();
    assert.ok(A.ctx.reloaded >= 1, '새로 고침');
    assert.ok(JSON.parse(L.getItem('sth-hold-2101')).u['eshs-1-1'], 'A 몫');
    const n = A.sent.length;
    L.setItem('sth-acc', acc('2102', 'tokB'));                                       // 새로 고침 전 같은 화면에 B 로그인이 생겨도
    store(A, 'A'); A.fire('pagehide', {}); await tick();
    assert.strictEqual(A.sent.filter((x) => x.body.action === 'accSync').length, A.sent.slice(0, n).filter((x) => x.body.action === 'accSync').length, '더 보내지 않음');
  });

  console.log(`\n${passed} 통과, ${failed} 실패`);
  process.exit(failed ? 1 : 0);
})();
