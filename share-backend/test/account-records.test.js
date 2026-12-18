/* 로그아웃·늦은 서버 답·다른 탭 로그인 시험 — node share-backend/test/account-records.test.js
   assets/account.js 를 가짜 브라우저(저장소·문서·서버)에서 실제로 돌려, 수업용 기출 화면이 더한 것
   (같이 쓰는 로그아웃, 늦게 온 답 버리기, 다른 탭 로그인·로그아웃 맞추기)이 예전 동작을 깨지 않는지 본다.
   (한 기기를 여러 학생이 번갈아 쓸 때 못 보낸 단원 기록의 주인 문제는 예전부터 있던 것으로 따로 다룬다 — 가지 wip/account-record-owner)
   이름·학번·토큰은 모두 지어낸 것이다. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'assets', 'account.js'), 'utf8')
  .replace('  function acc() {', '  window.__setAcc = function (o, r) { return setAcc(o, r); };\n  function acc() {');   /* 시험 때만 setAcc 를 꺼내 쓴다 */
const vmSet = (T, o, remember) => T.win.__setAcc(o, remember);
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
    location: { search: '', hostname: 'wmfsljy-coder.github.io', reload() { ctx.reloaded = (ctx.reloaded || 0) + 1; if (me.fire) me.fire('pagehide', {}); } },   /* 새로 고침 = 이 문서의 pagehide */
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
  console.log('로그아웃 · 늦은 답 · 다른 탭');
  const later = () => { let r; const pr = new Promise((ok) => { r = ok; }); return { pr, go: (v) => r(v) }; };
  const cnt = (T, act) => T.sent.filter((x) => x.body && x.body.action === act).length;

  await t('로그아웃: 두 번 불러도 한 번만, 서버 답을 받은 뒤 새로 고침, 올라간 기록만 지우고 못 보낸 것은 남김(예전과 같음)', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    L.setItem('sth-eshs-1-1', REC('A')); L.setItem('sth-accsync-eshs-1-1', JSON.stringify({ raw: REC('A'), at: 1 }));
    L.setItem('sth-rv-eshs', REC('A2'));
    const hold = later();
    const A = tab(L, { server: (b) => (b.action === 'accLogout' ? hold.pr : { ok: true }) });
    A.win.sthAccount.logout(); A.win.sthAccount.logout(); await tick();
    assert.strictEqual(cnt(A, 'accLogout'), 1, '한 번만');
    assert.strictEqual(L.getItem('sth-acc'), null, '로그인은 바로 지움');
    assert.ok(!A.ctx.reloaded, '답 전에는 새로 고치지 않음');
    hold.go({ ok: true }); await tick();
    assert.strictEqual(A.ctx.reloaded, 1, '답 뒤 새로 고침');
    assert.strictEqual(L.getItem('sth-eshs-1-1'), null, '올라간 기록은 지움');
    assert.strictEqual(L.getItem('sth-rv-eshs'), REC('A2'), '못 보낸 기록은 그대로(예전과 같음)');
  });

  await t('theme.js 가 없는 화면(기출)에서 로그아웃하면 보내기 줄의 이 학생 것만 지움', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    L.setItem('sth-outbox', JSON.stringify({ k1: { b: { nick: '@2101', t: 'old' } }, k2: { b: { nick: '@2102' } } }));
    const A = tab(L, {});
    A.win.sthAccount.logout(); await tick();
    const Q = JSON.parse(L.getItem('sth-outbox'));
    assert.deepStrictEqual(Object.keys(Q), ['k2']);
  });

  await t('늦게 온 accPull 답이 로그아웃한 학생을 다시 로그인시키지 않음', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    const pull = later();
    const A = tab(L, { unit: 'eshs-1-1', server: (b) => (b.action === 'accPull' ? pull.pr : { ok: true }) });
    await tick();
    assert.strictEqual(cnt(A, 'accPull'), 1);
    A.win.sthAccount.logout(); await tick();
    pull.go({ ok: true, me: { sid: '2101', name: '학생2101' }, units: { 'eshs-1-1': { at: 1, d: { s: { q9: '서버' }, w: {} } } } }); await tick();
    assert.strictEqual(L.getItem('sth-acc'), null, '다시 로그인되지 않음');
    assert.strictEqual(L.getItem('sth-eshs-1-1'), null, '합치지 않음');
  });

  await t('늦게 온 accSync 답(ok·relogin)이 다른 탭에서 로그인한 B 를 건드리지 않음', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    const s1 = later();
    const A = tab(L, { unit: 'eshs-1-1', server: (b) => (b.action === 'accSync' ? s1.pr : { ok: true }) });
    await tick();
    L.setItem('sth-eshs-1-1', REC('A')); A.fire('online', {}); await tick();   /* 보내기(30초·온라인 길) */
    assert.strictEqual(cnt(A, 'accSync'), 1);
    const B = tab(L, { unit: 'eshs-2-1' });
    B.L.setItem('sth-acc', acc('2102', 'tokB')); await tick();
    s1.go({ ok: false, relogin: 1 }); await tick();
    assert.ok(String(L.getItem('sth-acc')).includes('tokB'), 'B 로그인 그대로');
    assert.strictEqual(L.getItem('sth-accsync-eshs-1-1'), null, '보냄으로 적지 않음');
  });

  await t('다른 탭에서 로그인·로그아웃하면 단원 화면은 새로 고치고, 단원이 아닌 화면은 새로 고치지 않음', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    const U = tab(L, { unit: 'eshs-1-1' }), X = tab(L, {});
    const E = tab(L, {}); await tick();
    E.L.removeItem('sth-acc'); await tick();
    assert.strictEqual(U.ctx.reloaded, 1, '로그아웃 → 단원 새로 고침');
    assert.ok(!X.ctx.reloaded, '단원 아닌 화면은 그대로');
    const U2 = tab(L, { unit: 'eshs-1-1' }); await tick();                         // 새로 고친 뒤의 새 문서
    E.L.setItem('sth-acc', acc('2102', 'tokB')); await tick();
    assert.strictEqual(U2.ctx.reloaded, 1, '다른 학생 로그인 → 단원 새로 고침');
    const U3 = tab(L, { unit: 'eshs-1-1' }); await tick();
    E.L.setItem('sth-other', 'x'); await tick();
    assert.ok(!U3.ctx.reloaded, '다른 열쇠 변화는 무시');
  });

  await t('로그아웃 중에는 저장 알림이 보내기를 걸지 않음', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    const A = tab(L, { unit: 'eshs-1-1', server: (b) => (b.action === 'accLogout' ? new Promise(() => {}) : { ok: true }) });
    await tick();
    A.win.sthAccount.logout(); await tick();
    const n = cnt(A, 'accSync');
    L.setItem('sth-eshs-1-1', REC('A')); A.win.sthOnStore('sth-eshs-1-1'); A.fire('online', {}); await tick();
    assert.strictEqual(cnt(A, 'accSync'), n);
  });

  await t('[13차 A-1] 다른 탭에서 B 가 로그인해 단원 화면이 새로 고쳐질 때(pagehide) A 의 못 보낸 기록을 B 토큰으로 보내지 않음', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    const U = tab(L, { unit: 'eshs-1-1' }); await tick();
    L.setItem('sth-eshs-1-1', REC('A'));                                              // 아직 못 보낸 A 기록
    const E = tab(L, {}); E.L.setItem('sth-acc', acc('2102', 'tokB')); await tick(); await tick();
    assert.strictEqual(U.ctx.reloaded, 1, '새로 고침');
    assert.ok(!U.sent.some((x) => x.body && x.body.t === 'tokB' && x.body.action === 'accSync'), 'B 토큰으로 보내지 않음');
    assert.strictEqual(L.getItem('sth-accsync-eshs-1-1'), null, '보냄으로 적지 않음');
    assert.strictEqual(L.getItem('sth-eshs-1-1'), REC('A'), '기록은 지우지 않음(예전과 같이 남김)');
  });

  await t('[13차 A-2] 기출 화면의 로그인 만료(expire): 로그인만 지우고 보내기 줄·못 보낸 기록은 그대로, 만료된 토큰으로 다시 보내지 않음', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    L.setItem('sth-outbox', JSON.stringify({ k1: { b: { nick: '@2101', t: 'old' } } }));
    L.setItem('sth-rv-eshs', REC('A'));
    const X = tab(L, {}); await tick();
    X.win.sthAccount.expire(); X.win.sthAccount.expire(); await tick();
    assert.strictEqual(L.getItem('sth-acc'), null);
    assert.strictEqual(X.ctx.reloaded, 1);
    assert.ok(JSON.parse(L.getItem('sth-outbox')).k1, '보내기 줄 그대로');
    assert.strictEqual(L.getItem('sth-rv-eshs'), REC('A'), '못 보낸 기록 그대로');
    assert.ok(!X.sent.some((x) => x.body && (x.body.t === 'tokA' || x.body.action === 'accLogout')), '만료 토큰으로 보내지 않음');
  });

  await t('[14차 A-2] 로그아웃 답을 기다리는 동안 화면을 가리고 로그인 창을 열지 않음', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    const A = tab(L, { unit: 'eshs-1-1', server: (b) => (b.action === 'accLogout' ? new Promise(() => {}) : { ok: true }) });
    await tick();
    A.win.sthAccount.logout(); await tick();
    assert.ok(A.ctx.document.body.children.some((c) => /로그아웃 중/.test(String(c.textContent))), '가림막');
    const n = A.ctx.document.body.children.length;
    A.win.sthAccount.login(); await tick();
    assert.strictEqual(A.ctx.document.body.children.length, n, '로그인 창 안 엶');
    assert.ok(!A.ctx.reloaded, '아직 답 전');
  });

  await t('[26차] 로그인 유지를 끈(탭 안) 로그인·로그아웃도 기기 공용 바뀜 표시(sth-acc-gen)를 바꿈', async () => {
    const L = Store();
    const A = tab(L, {}); await tick();
    const g0 = L.getItem('sth-acc-gen');
    vmSet(A, { t: 'tokS', me: { sid: '2101', name: '학생2101' } }, false);
    const g1 = L.getItem('sth-acc-gen');
    assert.ok(g1 && g1 !== g0, '로그인 때 바뀜');
    assert.strictEqual(L.getItem('sth-acc'), null, '로그인은 탭 안(sessionStorage)에만');
    A.win.sthAccount.expire(); await tick();
    assert.ok(L.getItem('sth-acc-gen') !== g1, '로그아웃(만료) 때 바뀜');
  });

  await t('[30차] 저장 공간이 없어도 로그인이 바뀌면 교사 보기 표시(sth-exam-teacher-gen)를 지움', async () => {
    const L = Store();
    L.setItem('sth-exam-teacher-gen', 'g1');
    const A = tab(L, {}); await tick();
    L.failAll = true;                                                     // 저장 공간 가득
    vmSet(A, { t: 'tokS', me: { sid: '2101', name: '학생2101' } }, false);   // 로그인 유지 끔
    L.failAll = false;
    assert.strictEqual(L.getItem('sth-exam-teacher-gen'), null);
  });

  await t('[32차] 이 탭은 로그인 유지 끔으로 A, 다른 탭에서 B 로그인 → 이 탭의 A 로그인은 끝나고, B 가 로그아웃해도 A 로 돌아가지 않음', async () => {
    const L = Store();
    const X = tab(L, {}); await tick();
    vmSet(X, { t: 'tokA', me: { sid: '2101', name: '학생2101' } }, false);
    assert.ok(String(X.ctx.sessionStorage.getItem('sth-acc')).includes('tokA'));
    const E = tab(L, {}); E.L.setItem('sth-acc', acc('2102', 'tokB')); await tick();
    assert.strictEqual(X.ctx.sessionStorage.getItem('sth-acc'), null, 'A 탭 로그인 끝');
    E.L.removeItem('sth-acc'); await tick();
    assert.strictEqual(X.win.sthAccount.me(), null, 'A 로 돌아가지 않음');
  });

  await t('[33차] 다른 탭 B 로그인과 로그아웃이 알림 처리 전에 몰려 와도 이 탭의 A(로그인 유지 끔)는 끝남', async () => {
    const L = Store();
    const X = tab(L, {}); await tick();
    vmSet(X, { t: 'tokA', me: { sid: '2101', name: '학생2101' } }, false);
    assert.ok(X.win.sthAccount.me(), 'A 로그인');
    const E = tab(L, {}); await tick(); vmSet(E, { t: 'tokB', me: { sid: '2102', name: '학생2102' } }, true); vmSet(E, null); await tick();   // 사이에 tick 없음
    assert.strictEqual(X.win.sthAccount.me(), null, 'A 로 돌아가지 않음');
    assert.strictEqual(X.ctx.sessionStorage.getItem('sth-acc'), null);
  });

  await t('[33차] 알림을 아예 놓쳐도(다른 탭이 sth-acc-gen 을 바꿈) 이 탭 A 로그인은 끝난 것으로 봄', async () => {
    const L = Store();
    const X = tab(L, {}); await tick();
    vmSet(X, { t: 'tokA', me: { sid: '2101', name: '학생2101' } }, false);
    const E = tab(L, {}); await tick();
    BUS.forEach((b) => { if (b.map === L._m) b.closed = true; });             // 이 탭이 알림을 못 받는 상태(멈춤 등)
    vmSet(E, { t: 'tokB', me: { sid: '2102', name: '학생2102' } }, true); vmSet(E, null);
    assert.strictEqual(X.win.sthAccount.me(), null, '표시가 바뀌어 A 는 끝');
  });

  await t('[33차] 혼자 쓰는 탭 전용 로그인은 그대로 유지(표시와 같음)', async () => {
    const L = Store();
    const X = tab(L, {}); await tick();
    vmSet(X, { t: 'tokA', me: { sid: '2101', name: '학생2101' } }, false);
    await tick();
    assert.strictEqual(X.win.sthAccount.me().sid, '2101');
    vmSet(X, { t: 'tokA', me: { sid: '2101', name: '학생2101', x: 1 } }, false);   // 같은 토큰으로 정보만 고침
    assert.strictEqual(X.win.sthAccount.me().x, 1);
  });

  await t('[34차] 저장 공간 가득 + 다른 탭 B 도 유지 끔 로그인·로그아웃 → 이 탭 A 는 끝나고, B 탭 전용 로그인은 거절', async () => {
    const L = Store();
    const X = tab(L, {}); await tick();
    vmSet(X, { t: 'tokA', me: { sid: '2101', name: '학생2101' } }, false);
    assert.ok(X.win.sthAccount.me());
    const E = tab(L, {}); await tick();
    L.failAll = true;
    assert.strictEqual(vmSet(E, { t: 'tokB', me: { sid: '2102', name: '학생2102' } }, false), false, 'setAcc 가 거절을 알림');
    assert.strictEqual(E.win.sthAccount.me(), null, '표시를 못 쓰면 B 탭 전용 로그인 거절');
    vmSet(E, null); await tick();
    L.failAll = false;
    assert.strictEqual(X.win.sthAccount.me(), null, 'A 는 끝');
  });

  await t('[34차] 다른 탭의 지난 로그인 알림이 늦게 와도 이 탭에서 새로 한 탭 전용 로그인은 유지', async () => {
    const L = Store();
    const X = tab(L, {}); const E = tab(L, {}); await tick();
    vmSet(E, { t: 'tokA', me: { sid: '2101', name: '학생2101' } }, true); vmSet(E, null);   // 알림은 아직 처리 전
    vmSet(X, { t: 'tokB', me: { sid: '2102', name: '학생2102' } }, false);
    await tick(); await tick();
    assert.strictEqual((X.win.sthAccount.me() || {}).sid, '2102', 'B 로그인 유지');
  });

  await t('[35차] 두 탭이 거의 동시에 탭 전용 로그인(표시 쓰기 사이에 다른 탭 로그인) → 앞 탭은 거절, 둘 다 남지 않음', async () => {
    const L = Store();
    const X = tab(L, {}); const E = tab(L, {}); await tick();
    const orig = X.L.setItem; let done = false;
    X.L.setItem = function (k, v) { orig(k, v); if (k === 'sth-acc-gen' && !done) { done = true; vmSet(E, { t: 'tokB', me: { sid: '2102', name: '학생2102' } }, false); } };
    const r = X.win.__setAcc({ t: 'tokA', me: { sid: '2101', name: '학생2101' } }, false);
    X.L.setItem = orig; await tick(); await tick();
    const a1 = X.win.sthAccount.me(), b1 = E.win.sthAccount.me();
    assert.ok(!(a1 && b1), '둘 다 로그인 상태면 안 됨');
    assert.strictEqual(a1, null, 'A 거절');
    assert.strictEqual((b1 || {}).sid, '2102', 'B 유지');
  });

  await t('[36차] 이 탭 유지 끔 로그인 중 다른 탭이 유지 켬으로 로그인 → 이 탭은 거절, 다른 탭의 공용 로그인은 그대로', async () => {
    const L = Store();
    const X = tab(L, {}); const E = tab(L, {}); await tick();
    const orig = X.L.setItem; let done = false;
    X.L.setItem = function (k, v) { orig(k, v); if (k === 'sth-acc-gen' && !done) { done = true; vmSet(E, { t: 'tokB', me: { sid: '2102', name: '학생2102' } }, true); } };
    const r = X.win.__setAcc({ t: 'tokA', me: { sid: '2101', name: '학생2101' } }, false);
    X.L.setItem = orig; await tick(); await tick();
    assert.strictEqual(r, false, 'A 거절');
    assert.ok(String(L.getItem('sth-acc')).includes('tokB'), 'B 공용 로그인 남음');
    assert.strictEqual((E.win.sthAccount.me() || {}).sid, '2102');
  });

  await t('[36차] 탭 전용 로그인 객체 저장이 실패하면 false', async () => {
    const L = Store();
    const X = tab(L, {}); await tick();
    const so = X.ctx.sessionStorage.setItem; X.ctx.sessionStorage.setItem = function (k, v) { if (k === 'sth-acc') throw new Error('QuotaExceededError'); return so(k, v); };
    const r = X.win.__setAcc({ t: 'tokA', me: { sid: '2101', name: '학생2101' } }, false);
    X.ctx.sessionStorage.setItem = so;
    assert.strictEqual(r, false);
    assert.strictEqual(X.win.sthAccount.me(), null);
  });

  await t('[36차] 공용 로그인 저장이 실패해도 false', async () => {
    const L = Store();
    const X = tab(L, {}); await tick();
    L.failPrefix = 'sth-acc';
    const r = X.win.__setAcc({ t: 'tokA', me: { sid: '2101', name: '학생2101' } }, true);
    L.failPrefix = null;
    assert.strictEqual(r, false);
    assert.strictEqual(X.win.sthAccount.me(), null);
  });

  await t('[37차] 두 탭 모두 유지 켬: A 저장 직후 B 로그인 → A 는 false, B 공용 로그인은 그대로', async () => {
    const L = Store();
    const X = tab(L, {}); const E = tab(L, {}); await tick();
    const orig = X.L.setItem; let done = false;
    X.L.setItem = function (k, v) { orig(k, v); if (k === 'sth-acc' && !done) { done = true; vmSet(E, { t: 'tokB', me: { sid: '2102', name: '학생2102' } }, true); } };
    const r = X.win.__setAcc({ t: 'tokA', me: { sid: '2101', name: '학생2101' } }, true);
    X.L.setItem = orig; await tick(); await tick();
    assert.strictEqual(r, false);
    assert.ok(String(L.getItem('sth-acc')).includes('tokB'), 'B 공용 로그인 남음');
    assert.strictEqual((E.win.sthAccount.me() || {}).sid, '2102');
  });

  await t('[38차] 로그아웃 중에는 늦게 온 로그인 답으로 다시 로그인하지 않음', async () => {
    const L = Store();
    L.setItem('sth-acc', acc('2101', 'tokA'));
    const lo = later();
    const X = tab(L, { server: (b) => (b.action === 'accLogout' ? lo.pr : { ok: true }) }); await tick();
    X.win.sthAccount.logout();
    assert.strictEqual(X.win.__setAcc({ t: 'tokA2', me: { sid: '2101', name: '학생2101' } }, true), false, '로그아웃 중 로그인 거절');
    assert.strictEqual(L.getItem('sth-acc'), null);
    lo.go({ ok: true }); await tick();
    assert.strictEqual(L.getItem('sth-acc'), null, '새로 고침 뒤에도 로그인 없음');
  });

  await t('[40차] 옛 단원 사본이 만든 g 없는 탭 전용 로그인은 넘겨받아 유지, 그 뒤 다른 탭 로그인으로는 끝남', async () => {
    const L = Store();
    const X = tab(L, {}); await tick();
    X.ctx.sessionStorage.setItem('sth-acc', acc('2101', 'tokOld'));   // 옛 형식 {t, me, at}
    assert.strictEqual((X.win.sthAccount.me() || {}).sid, '2101', '옛 형식 로그인 유지');
    assert.ok(JSON.parse(X.ctx.sessionStorage.getItem('sth-acc')).g, '표시와 묶임');
    const E = tab(L, {}); await tick();
    vmSet(E, { t: 'tokB', me: { sid: '2102', name: '학생2102' } }, false); vmSet(E, null); await tick();
    assert.strictEqual(X.win.sthAccount.me(), null, '다른 탭 로그인·로그아웃 뒤 끝');
  });

  await t('[41차] 옛 형식 넘겨받기에 실패해도(공용·탭 저장 실패) 로그인은 지우지 않음', async () => {
    const L = Store();
    const X = tab(L, {}); await tick();
    X.ctx.sessionStorage.setItem('sth-acc', acc('2101', 'tokOld'));
    L.failAll = true;
    assert.strictEqual((X.win.sthAccount.me() || {}).sid, '2101', '공용 저장 실패여도 유지');
    L.failAll = false;
    const Y = tab(Store(), {}); await tick();
    Y.ctx.sessionStorage.setItem('sth-acc', acc('2102', 'tokOld2'));
    const so = Y.ctx.sessionStorage.setItem; Y.ctx.sessionStorage.setItem = function (k, v) { if (k === 'sth-acc') throw new Error('QuotaExceededError'); return so(k, v); };
    assert.strictEqual((Y.win.sthAccount.me() || {}).sid, '2102', '탭 저장 실패여도 유지');
    Y.ctx.sessionStorage.setItem = so;
    assert.ok(Y.ctx.sessionStorage.getItem('sth-acc'));
  });

  await t('[42차] 넘겨받지 못한 옛 형식 로그인: 단원 화면 accPull 정상 답 뒤에도 유지', async () => {
    const L = Store();
    const X = tab(L, { unit: 'eshs-2-1', server: (b) => (b.action === 'accPull' ? { ok: true, me: { sid: '2101', name: '학생2101', x: 2 }, data: {} } : { ok: true }) });
    X.ctx.sessionStorage.setItem('sth-acc', acc('2101', 'tokOld'));
    L.failAll = true;
    await tick(); await tick(); await tick();
    X.win.__setAcc({ t: 'tokOld', me: { sid: '2101', name: '학생2101', x: 2 }, at: 1 }, false);   // accPull 성공 뒤의 같은 토큰 정보 고침
    L.failAll = false;
    assert.strictEqual((X.win.sthAccount.me() || {}).sid, '2101', '유지');
    assert.ok(X.ctx.sessionStorage.getItem('sth-acc'));
  });

  console.log(`\n${passed} 통과, ${failed} 실패\n`);
  process.exit(failed ? 1 : 0);
})();
