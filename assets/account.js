/* =========================================================================
   학생 로그인(학번 · 이름 · PIN 6자리)과 학습 기록 동기화 — theme.js · share-config.js 다음에 불러온다.
   뒷단은 '우리 반' 공유와 같은 Apps Script(share-backend/accounts.gs).

   · 오른쪽 위 👤 칩: 로그인 / 로그아웃. 처음 로그인하면 PIN 6자리를 정하고, 그 기기에서는 로그인이 유지된다
     ('이 기기에서 로그인 유지'를 끄면 브라우저를 닫을 때 풀린다 — 학교 공용 기기용).
   · 로그인하면 이 단원의 기록(theme.js 의 sthState·답안)이 바뀔 때마다 서버로 간다. 다른 기기에서 로그인하면 이어 한다.
   · 로그인하지 않으면 이야기는 그대로 하되, 문제 풀이 탭(수준별 문제·응용 실험실·실제 자료·정리하기)은 잠긴다.
     선생님 기기(sth-teacher)·공유 주소가 없는 사본에서는 잠그지 않는다.
   · 미리보기: 주소에 ?mock=1 을 붙이면 진짜 시트 대신 이 브라우저 안의 연습용 명단으로 돈다(아무것도 보내지 않음).
   ========================================================================= */
(function () {
  "use strict";
  var KEY = "sth-acc", SYNC = "sth-accsync-", LOCK_TABS = /수준별 문제|응용 실험실|실제 자료|교과서 실험|정리하기/;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  /* 서버에서 온 글은 innerHTML 에 넣기 전에 늘 esc, 숫자는 N. 반 통계의 열쇠(첫 추리·장면·문항·실험 이름)는 형식에 맞는 것만 보인다 */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function N(x) { x = +x; return isFinite(x) ? x : 0; }
  var KEY_OK = /^[A-Za-z0-9_-]{1,40}$/, LAB_OK = /^(lab|real):[A-Za-z0-9_-]{1,40}$/;
  function okKeys(o, re) { return Object.keys(o && typeof o === "object" ? o : {}).filter(function (k) { return (re || KEY_OK).test(k) && o[k] && typeof o[k] === "object"; }); }
  function get(st, k) { try { return JSON.parse(st.getItem(k) || "null"); } catch (e) { return null; } }
  function put(st, k, v) { try { if (v == null) st.removeItem(k); else st.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var TEACHER = false; try { TEACHER = localStorage.getItem("sth-teacher") === "1"; } catch (e) {}

  /* ---- 미리보기용 가짜 뒷단 ---- */
  var MOCK = /[?&]mock=1\b/.test(location.search); try { if (MOCK) sessionStorage.setItem("sth-mock", "1"); else MOCK = sessionStorage.getItem("sth-mock") === "1"; } catch (e) {}
  var URL_ = String(window.STH_SHARE_URL || "").trim(), HOSTS = window.STH_SHARE_HOSTS;
  if (URL_ && HOSTS && HOSTS.length && HOSTS.indexOf(location.hostname) < 0) URL_ = "";
  var ON = MOCK || (!!URL_ && window.STH_LOGIN === true);   /* 뒷단(accounts.gs)·명단이 준비된 뒤 share-config.js 에 STH_LOGIN = true 를 넣어야 켜진다 */
  var Mock = (function () {
    var DB = "sth-mock-db";
    function db() { var d = get(localStorage, DB); if (!d) { d = { roster: [
      ["1101", "김하늘", "1", "1-1", "1-1"], ["1102", "이바다", "1", "1-1", "1-1"], ["1103", "박구름", "1", "1-1", "1-1"], ["1201", "최별", "1", "1-2", "1-2"],
      ["2101", "정지구", "2", "2-1", "2-지구과학A,2-과학사B"], ["2102", "한우주", "2", "2-1", "2-행성우주A,2-기후환경B"]].map(function (r) { return { sid: r[0], name: r[1], grade: r[2], cls: r[3], classes: r[4].split(","), pin: "", fails: 0, until: 0, last: 0 }; }),
      dev: {}, learn: {}, log: [] }; put(localStorage, DB, d); } return d; }
    function save(d) { put(localStorage, DB, d); }
    function prof(s) { return { sid: s.sid, name: s.name, grade: s.grade, cls: s.cls, classes: s.classes, pub: pub(s.sid) }; }
    /* 공개 목록의 가린 이름(새 뒷단의 me.pub 흉내) — 학번마다 고정된 '친구 xxxx' */
    function pub(sid) { var h = 0; String(sid).split("").forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return "친구 " + ("000" + (h % 46656).toString(36)).slice(-4); }
    var BAD = "학번·이름·PIN 중 맞지 않는 것이 있습니다. 학번과 이름이 명단과 똑같은지 확인해 보세요. PIN 을 잊었다면 선생님께 초기화를 부탁하세요.";
    /* 'PIN 정하기' 창 — { 반 코드(또는 *): 닫히는 시각 } */
    function open(d, s) { var w = d.win || {}, now = Date.now(); if ((+w["*"] || 0) > now) return true; return [s.cls].concat(s.classes || []).some(function (c) { return c && (+w[c] || 0) > now; }); }
    function live(w) { var o = {}, now = Date.now(); Object.keys(w || {}).forEach(function (k) { if ((+w[k] || 0) > now) o[k] = +w[k]; }); return o; }
    function bad(p, sid) { if (!/^\d{6}$/.test(p)) return "PIN 은 숫자 6자리입니다"; if (/^(\d)\1{5}$/.test(p)) return "같은 숫자만 반복하는 PIN 은 쓸 수 없습니다"; if ("0123456789012".indexOf(p) >= 0 || "9876543210987".indexOf(p) >= 0) return "연속된 숫자는 쓸 수 없습니다"; if (p.indexOf(sid) >= 0) return "학번이 들어간 PIN 은 쓸 수 없습니다"; return ""; }
    function find(d, sid) { return d.roster.filter(function (s) { return s.sid === String(sid || "").replace(/\D/g, ""); })[0]; }
    function nm(s) { return String(s || "").replace(/\s+/g, ""); }
    function who(d, t) { var sid = d.dev[t]; return sid ? find(d, sid) : null; }
    return function (b) {
      var d = db(), a = b.action, now = Date.now(), s, w;
      /* 새 뒷단(보안 고침)과 같은 규칙: 처음 PIN 은 선생님이 그 반의 'PIN 정하기'(accPinWindow)를 열어 둔 동안만.
         닫혀 있으면 accCheck 는 명단에 있든 없든 늘 { ok: true, need: 'pin' }, 로그인은 늘 같은 거절 문장 */
      if (a === "accCheck") { s = find(d, b.sid); if (!String(b.sid || "").replace(/\D/g, "") || !nm(b.name)) return { ok: false, error: "학번과 이름을 적어 주세요" };
        return { ok: true, need: s && nm(s.name) === nm(b.name) && !s.pin ? "newpin" : "pin" }; }
      if (a === "accLogin") {
        s = find(d, b.sid); var real = !!s && nm(s.name) === nm(b.name);
        if (real && s.until > now) return { ok: false, need: "pin", error: "PIN 을 여러 번 틀려 잠겼습니다. " + Math.ceil((s.until - now) / 60000) + "분 뒤에 다시 하세요." };
        if (real && !s.pin) { if (!b.newPin) return { ok: false, need: "newpin" }; var why = bad(String(b.newPin), s.sid); if (why) return { ok: false, need: "newpin", error: why }; s.pin = "h" + b.newPin; s.fails = 0; }
        else if (!b.pin) return { ok: false, need: "pin" };
        else if (!real || !s.pin || s.pin !== "h" + b.pin) { if (real) { s.fails++; if (s.fails >= 10) s.until = now + 6 * 36e5; else if (s.fails % 5 === 0) s.until = now + 6e5; save(d); } return { ok: false, need: "pin", error: BAD + (real ? " (" + s.fails + "번째)" : "") }; }
        s.fails = 0; s.last = now; var t = "m" + Math.random().toString(36).slice(2) + now.toString(36); d.dev[t] = s.sid; save(d); return { ok: true, t: t, me: prof(s) };
      }
      if (a === "accMe") { s = who(d, b.t); return s ? { ok: true, me: prof(s) } : { ok: false, relogin: 1, error: "다시 로그인해 주세요" }; }
      if (a === "accLogout") { delete d.dev[b.t]; save(d); return { ok: true }; }
      if (a === "accSync") { s = who(d, b.t); if (!s) return { ok: false, relogin: 1 }; var k = s.sid + "|" + b.unit, o = d.learn[k] || { n: 0 };
        d.learn[k] = { sid: s.sid, unit: b.unit, at: now, n: o.n + 1, d: { s: b.s || {}, w: b.w || {} } };
        (b.ch || []).forEach(function (c) { d.log.push([c[2] || now, s.sid, b.unit, c[0], JSON.stringify(c[1])]); }); if (d.log.length > 4000) d.log = d.log.slice(-4000); save(d); return { ok: true, at: now }; }
      if (a === "accPull") { s = who(d, b.t); if (!s) return { ok: false, relogin: 1 }; var out = {}; Object.keys(d.learn).forEach(function (k2) { var L = d.learn[k2]; if (L.sid === s.sid && (!b.units || !b.units.length || b.units.indexOf(L.unit) >= 0)) out[L.unit] = { at: L.at, d: L.d }; }); return { ok: true, me: prof(s), units: out }; }
      if (a !== "accClass" && b.key !== "mock") return { ok: false, error: "열쇠가 맞지 않습니다 (미리보기 열쇠는 mock)" };
      if (a === "accPinWindow") { var pc = String(b.cls || "").slice(0, 16); if (!pc) return { ok: false, error: "반을 골라 주세요" };
        var mins = b.minutes == null || b.minutes === "" ? 20 : Math.max(0, Math.min(60, parseInt(b.minutes, 10) || 0)), wo = live(d.win);
        if (mins) wo[pc] = now + mins * 60e3; else delete wo[pc]; d.win = wo; save(d); return { ok: true, open: live(wo) }; }
      if (a === "accRoster") { var dv = {}; Object.keys(d.dev).forEach(function (t2) { dv[d.dev[t2]] = (dv[d.dev[t2]] || 0) + 1; }); return { ok: true, pinOpen: live(d.win), students: d.roster.map(function (x) { var p = prof(x); p.pin = !!x.pin; p.fails = x.fails; p.locked = x.until > now; p.last = x.last; p.devices = dv[x.sid] || 0; return p; }) }; }
      if (a === "accPinReset") { s = find(d, b.sid); if (!s) return { ok: false }; s.pin = ""; s.fails = 0; s.until = 0; Object.keys(d.dev).forEach(function (t3) { if (d.dev[t3] === s.sid) delete d.dev[t3]; }); save(d); return { ok: true }; }
      if (a === "accRecords") { var st = d.roster.filter(function (x) { return x.cls === b.cls || x.classes.indexOf(b.cls) >= 0; }), ids = st.map(function (x) { return x.sid; });
        return { ok: true, students: st.map(prof), records: Object.keys(d.learn).map(function (k4) { return d.learn[k4]; }).filter(function (L) { return ids.indexOf(L.sid) >= 0 && (!b.unit || L.unit === b.unit); }) }; }
      if (a === "accClass") { s = who(d, b.t); if (!s) return { ok: false, relogin: 1 }; var c3 = classOfUnit(s, b.unit); if (!c3) return { ok: false, error: "이 단원을 함께 듣는 반을 찾지 못했습니다" };
        var mem = d.roster.filter(function (x) { return x.cls === c3 || x.classes.indexOf(c3) >= 0; }).map(function (x) { return x.sid; }), A = { gates: {}, quiz: {}, eps: {}, labs: {}, wrote: 0, n: 0 };
        Object.keys(d.learn).forEach(function (k5) { var L = d.learn[k5]; if (L.unit === b.unit && mem.indexOf(L.sid) >= 0) classAdd(A, L.d.s || {}, L.d.w || {}); });
        return A.n < 3 ? { ok: true, cls: c3, total: mem.length, n: A.n, few: 1 } : { ok: true, cls: c3, total: mem.length, n: A.n, agg: A }; }
      if (a === "accLog") return { ok: true, rows: d.log.filter(function (r) { return r[1] === b.sid && (!b.unit || r[2] === b.unit); }).map(function (r) { return [r[0], r[2], r[3], r[4]]; }).sort(function (x, y) { return x[0] - y[0]; }) };
      return { ok: false, error: "모르는 요청" };
    };
  })();
  function call(body) {
    if (MOCK) return new Promise(function (ok) { setTimeout(function () { ok(Mock(JSON.parse(JSON.stringify(body)))); }, 250); });
    if (!URL_) return Promise.resolve({ ok: false, error: "공유 주소가 꺼져 있습니다" });
    /* 학생 요청은 시간 제한(30초)을 둔다 — 서버가 멈춰도 '확인 중'에 갇히지 않게(theme.js 의 sthNet). 선생님 화면 요청(명단 넣기 등)은 오래 걸려도 기다린다 */
    if (window.sthNet && window.sthNet.url() === URL_ && /^acc(Check|Login|Me|Logout|Sync|Pull|Class)$/.test(String(body.action || ""))) return window.sthNet.post(body, 30000);
    return fetch(URL_, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) }).then(function (r) { return r.json(); });
  }
  window.sthAccCall = call;   /* 선생님 화면도 같은 길로 부른다 */
  window.sthAccMock = MOCK;

  /* ---- 내 로그인 ---- */
  function acc() {
    var l = get(localStorage, KEY); if (l) return l;
    /* '로그인 유지 끔'(이 탭 전용) 로그인은 로그인한 때의 기기 공용 '바뀜 표시'(sth-acc-gen)와 묶는다 — 그 뒤 어느 탭에서든 로그인이 바뀌었으면
       (이 탭이 알림을 놓쳤거나 늦게 받아도) 이 탭 로그인은 끝난 것으로 본다. 앞 학생으로 저절로 돌아가지 않게 */
    var s = get(sessionStorage, KEY); if (!s) return null;
    var g = ""; try { g = localStorage.getItem(GEN) || ""; } catch (e) {}
    if (!s.g && s.t) {
      /* 옛 형식(아직 새 account.js 로 바뀌지 않은 단원 사본이 만든, g 없는 탭 전용 로그인): 지우지 않고 처음 읽을 때 지금 표시와 묶어 넘겨받는다.
         표시가 없으면 새로 만들고, 다시 읽어 확인되면 g 를 넣어 저장한다. 그 뒤로는 새 형식과 똑같이 로그인이 바뀌면 끝난다 */
      try { if (!g) { localStorage.setItem(GEN, Math.random().toString(36).slice(2) + Date.now().toString(36)); g = localStorage.getItem(GEN) || ""; } } catch (e) {}
      if (g) { var c = {}; for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) c[k] = s[k]; c.g = g; put(sessionStorage, KEY, c); var b = get(sessionStorage, KEY); if (b && b.t === c.t && b.g === g) return b; }
      return s;   /* 저장 공간 부족 등으로 넘겨받지 못하면 지우지 않고 예전(origin/main)과 같이 그대로 쓴다 */
    }
    if (!s.g || s.g !== g) { try { sessionStorage.removeItem(KEY); } catch (e) {} return null; }
    return s;
  }
  var GEN = "sth-acc-gen";
  /* 늦게 온 서버 답이 지금 로그인(다른 학생일 수 있음)을 바꾸거나 기록을 '보냄'으로 적지 않게: 보낼 때의 토큰이 지금도 그대로일 때만 답을 쓴다 */
  function still(A) { var c = acc(); return !OUT && !!c && !!A && c.t === A.t; }
  var OUT = false, SEEN = null, SEQ = 0;
  function setAcc(o, remember) {
    if (OUT && o) return false;   /* 로그아웃(또는 로그인 만료) 중에는 늦게 온 로그인 답으로 다시 로그인하지 않는다 */
    var was = acc(), wt = was && was.t, ch = (o && o.t) !== wt;
    /* 로그인이 바뀌면(로그인 유지를 끈 탭 로그인 포함) 기기 공용 '바뀜 표시'를 새 무작위 값으로 — 다른 탭(수업용 기출의 교사 열쇠, 다른 탭의 탭 전용 로그인)이 알아채게. 개인정보 없음.
       수업용 기출의 교사 보기 표시는 지운다(지우기는 저장 공간이 없어도 된다) — 학생이 바뀐 기기에서 앞 선생님 열쇠가 남지 않게 */
    /* 바뀜 표시는 먼저 지우고(지우기는 저장 공간이 없어도 된다 — 다른 탭의 탭 전용 로그인은 이것만으로 끝난다) 새 값을 써서 다시 읽어 확인한다 */
    var mine = "", ok = true;
    if (ch) {
      mine = Math.random().toString(36).slice(2) + Date.now().toString(36);
      try { localStorage.removeItem("sth-exam-teacher-gen"); } catch (e) {}
      try { localStorage.removeItem("sth-exam-tpass"); } catch (e) {}   /* 수업용 기출의 교사 통행증도 — 로그인이 바뀌면 이 기기의 교사 보기를 끝낸다 */
      try { localStorage.removeItem("sth-exam-teacher-end"); } catch (e) {}   /* 끝낸 표시도 지운다 — 로그인 바뀌기 전에 연 교사 열쇠 창의 늦은 답이 맞지 않게(바뀜 표시 쓰기가 실패해도) */
      try { localStorage.removeItem(GEN); } catch (e) {}
      try { localStorage.setItem(GEN, mine); } catch (e) {}
    }
    if (o && !remember && !ch && was && !was.g) {
      /* 넘겨받지 못한 옛 형식 로그인(g 없음)의 같은 토큰 정보 고침: 예전(origin/main)과 같이 그대로 저장한다 */
    } else if (o && !remember) {
      /* 탭 전용 로그인은 '내가 쓴 표시값'이 그대로 남아 있을 때만 인정한다(저장 실패, 그사이 다른 탭이 로그인해 표시를 바꾼 경우는 거절).
         같은 토큰으로 정보만 고칠 때는 원래 로그인의 표시값이 그대로여야 한다 */
      var g = ""; try { g = localStorage.getItem(GEN) || ""; } catch (e) {}
      var want = ch ? mine : (was && was.g) || "";
      if (!want || g !== want) ok = false;
      else { var c = {}; for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) c[k] = o[k]; c.g = g; o = c; }
    }
    if (ok) {
      put(localStorage, KEY, null); put(sessionStorage, KEY, null);
      if (o) {
        /* 실제로 저장됐는지 다시 읽어 확인한다(저장 공간 부족 등) — 안 됐으면 로그인 실패로 알린다 */
        var st = remember ? localStorage : sessionStorage; put(st, KEY, o);
        /* 다시 읽은 값이 다른 토큰이면 그사이 다른 탭이 한 정상 로그인이므로 지우지 않는다(내 값일 때만 지움) */
        var back = get(st, KEY); if (!back || back.t !== o.t || back.g !== o.g) { if (back && back.t === o.t) put(st, KEY, null); ok = false; }
      }
    } else {
      /* 거절: 공용 로그인(다른 탭이 방금 한 정상 로그인일 수 있음)은 건드리지 않고, 이 탭의 탭 전용 로그인만 지운다 */
      put(sessionStorage, KEY, null);
    }
    if (!ok && o && ch) { try { window.alert("이 기기에서 로그인을 마치지 못했습니다(저장 공간 부족이거나 다른 탭에서 로그인이 바뀜). 다시 로그인해 주세요."); } catch (e) {} }
    var now = acc(); SEEN = (now && now.t) || null; paint();
    /* 로그인·로그아웃이 바뀌면 알린다 — 질문 게시판·돌려 읽기가 새로 고침 없이 바로 쓸 수 있게(qboard.js · peer.js) */
    if (SEEN !== (wt || null)) { try { window.dispatchEvent(new CustomEvent("sth-login", { detail: !!now })); } catch (e) {} }
    return ok;   /* 로그인을 저장하지 못했으면(탭 전용 로그인 거절 포함) false */
  }
  window.sthAccount = { me: function () { var a = acc(); return a && a.me; }, on: ON,
    /* 로그인한 학생을 반·이름으로 — 투표·돌려 읽기·질문 게시판이 쓴다. 이름은 '@학번', 서버는 토큰 t 로 확인한다 */
    ident: function (unit) { var a = acc(); if (!a || !a.me || !a.me.sid) return null; var c = classOfUnit(a.me, unit || unitId()); return c ? { cls: c, nick: "@" + a.me.sid, t: a.t } : null; },
    /* 별명이 내 로그인 이름('@학번')이면 로그인 토큰 — 올리기·측정값·투표·돌려 읽기·질문이 본문에 t 로 붙인다(옛·새 뒷단 모두 t 를 확인만 하고 저장하지 않는다) */
    tokFor: function (nick) { var a = acc(); return a && a.me && a.me.sid && String(nick == null ? "" : nick) === "@" + a.me.sid ? (a.t || "") : ""; },
    /* 목록에 보이는 이름이 나인가 — 새 뒷단은 공개 목록에서 '@학번' 을 가린 이름(me.pub, '친구 xxxx')으로 보낸다. pub 이 없으면(옛 뒷단) '@학번' 그대로 견준다 */
    isMine: function (listNick, myNick) {
      listNick = String(listNick == null ? "" : listNick); myNick = String(myNick == null ? "" : myNick);
      if (listNick && listNick === myNick) return true;
      var a = acc(); if (!a || !a.me || !a.me.sid || myNick !== "@" + a.me.sid) return false;
      return !!a.me.pub && listNick === String(a.me.pub);
    },
    /* 소단원 안 카드(교과서 실험·실제 자료)가 쓴다: 열어도 되는지, 안 되면 로그인 창 */
    need: function () { return !ON || TEACHER || !!acc(); },
    login: function (then) { dialog(then); },
    /* 로그아웃 — 단원 메뉴와 수업용 기출 화면이 같이 쓴다 */
    logout: function () { logoutNow(); },
    /* 서버가 로그인이 끝났다고 할 때(기출 화면): 이 기기의 로그인만 지우고 새로 고친다 — 못 보낸 기록·보내기 줄은 그대로 두어 같은 학생이 다시 로그인하면 보낸다 */
    expire: function () { if (OUT) return; OUT = true; clearTimeout(timer); setAcc(null); lockAll(); cover(); location.reload(); } };

  var CSS = false;
  function css() {
    if (CSS) return; CSS = true;
    var s = document.createElement("style");
    s.textContent = ".acc-chip{position:fixed;top:12px;right:118px;z-index:60;border:2px solid var(--line);border-radius:999px;background:var(--card);color:var(--ink);font:inherit;font-size:13px;font-weight:800;padding:6px 12px;cursor:pointer;box-shadow:var(--shadow-card)}"
      + ".acc-chip.in{border-color:var(--teal);}.acc-chip small{color:var(--mist);font-weight:700;margin-left:4px}"
      + ".acc-menu{position:fixed;top:48px;right:118px;z-index:61;background:var(--panel);border:2px solid var(--line);border-radius:14px;padding:12px 14px;min-width:230px;box-shadow:var(--shadow-pop);font-size:13px;color:var(--ink)}"
      + ".acc-menu p{margin:0 0 8px;line-height:1.6}.acc-menu .btn{margin-top:4px}"
      + ".acc-veil{position:fixed;inset:0;z-index:70;background:rgba(10,20,40,.45);display:flex;align-items:center;justify-content:center;padding:16px}"
      + ".acc-dlg{background:var(--panel);border-radius:18px;padding:20px 22px;width:min(380px,100%);box-shadow:var(--shadow-pop);color:var(--ink)}"
      + ".acc-dlg h3{margin:0 0 6px;font-size:18px}.acc-dlg p{margin:0 0 10px;font-size:13.5px;color:var(--mist);line-height:1.6}"
      + ".acc-dlg label{display:block;font-size:12.5px;font-weight:800;color:var(--mist);margin:8px 0 3px}"
      + ".acc-dlg input[type=text],.acc-dlg input[type=password]{width:100%;box-sizing:border-box;border:2px solid var(--line);border-radius:10px;padding:9px 11px;font:inherit;font-size:16px;background:var(--card);color:var(--ink)}"
      + ".acc-dlg .chk{display:flex;gap:6px;align-items:center;font-weight:700;color:var(--ink);margin-top:10px}.acc-dlg .err{color:var(--rose);font-weight:800;font-size:13px;min-height:18px;margin:8px 0 0}"
      + ".acc-dlg .row{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}"
      + ".acc-lock{border:2px dashed var(--brand);border-radius:16px;background:var(--brand-100);padding:16px 18px;margin:14px 0;color:var(--ink)}"
      + ".acc-lock h4{margin:0 0 6px;font-size:16px}.acc-lock p{margin:0 0 10px;font-size:13.5px;line-height:1.7}"
      + ".tab-panel.acc-locked>*:not(.stage-head):not(.acc-lock){display:none!important}"
      + ".acc-class{border:2px solid var(--line);border-radius:16px;background:var(--panel);padding:14px 16px;margin:14px 0;color:var(--ink)}.acc-class:empty{display:none}"
      + ".acc-class .ac-head{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:14px}.acc-class .ac-re{padding:2px 9px;font-size:12px;margin-left:auto}"
      + ".acc-class h4{margin:14px 0 6px;font-size:14.5px}.acc-class .msg{font-size:12.5px;color:var(--mist)}.acc-class .me{color:var(--brand-700)}"
      + ".ac-g{margin:6px 0 10px;padding:8px 10px;background:var(--card-2);border-radius:12px}.ac-q{font-size:13px;margin-bottom:4px;line-height:1.55}"
      + ".ac-o{display:grid;grid-template-columns:minmax(0,1fr) 160px 120px;gap:8px;align-items:center;font-size:12.5px;margin:3px 0}.ac-t{line-height:1.45}.ac-n{color:var(--mist);text-align:right}"
      + ".acb{display:flex;height:12px;background:var(--line);border-radius:6px;overflow:hidden}.acb i{display:block;height:100%;background:var(--brand)}.acb i.lt{background:var(--brand-100)}"
      + ".ac-sc{display:flex;gap:3px;justify-content:flex-end}.ac-sc span{position:relative;width:20px;height:26px;border:1px solid var(--line);border-radius:4px;font-size:10px;text-align:center;line-height:26px;overflow:hidden;color:var(--ink)}.ac-sc span i{position:absolute;left:0;right:0;bottom:0;background:var(--teal);opacity:.45}"
      + ".ac-more summary{cursor:pointer;font-size:12.5px;font-weight:800;color:var(--brand-700);margin:6px 0}"
      + "@media (max-width:640px){.ac-o{grid-template-columns:1fr 90px 64px}}"
      + ".acc-mock{position:fixed;left:12px;bottom:12px;z-index:60;background:var(--amber);color:#000;font-size:12px;font-weight:800;border-radius:10px;padding:5px 10px}"
      + "@media (max-width:760px){.acc-chip{top:auto;bottom:12px;right:12px}.acc-menu{top:auto;bottom:56px;right:12px}}";
    document.head.appendChild(s);
  }

  /* ---- 로그인 창 ---- */
  function dialog(then, preset) {
    if (OUT) return;   /* 로그아웃·만료 정리 중(새로 고칠 때까지)에는 로그인 창을 열지 않는다 */
    css();
    var veil = el("div", "acc-veil"), d = el("div", "acc-dlg"); veil.appendChild(d); document.body.appendChild(veil);
    var step = "id", sid = "", name = "", need = "";
    if (preset) { step = "pin"; sid = preset.sid; name = preset.name; need = preset.need || "pin"; }
    function close() { veil.parentNode && veil.parentNode.removeChild(veil); }
    veil.addEventListener("click", function (e) { if (e.target === veil) close(); });
    function draw(err) {
      d.innerHTML = "";
      d.appendChild(el("h3", null, "👤 로그인"));
      if (step === "id") {
        d.appendChild(el("p", null, "학번과 이름을 적어 주세요. 로그인하면 문제 풀이 기록이 내 이름으로 남고, 다른 기기에서도 이어 할 수 있습니다."));
        d.appendChild(el("label", null, "학번 (예: 1101)")); var i1 = document.createElement("input"); i1.type = "text"; i1.inputMode = "numeric"; i1.maxLength = 6; i1.value = sid; i1.autocomplete = "off"; d.appendChild(i1);
        d.appendChild(el("label", null, "이름")); var i2 = document.createElement("input"); i2.type = "text"; i2.maxLength = 20; i2.value = name; i2.autocomplete = "off"; d.appendChild(i2);
        setTimeout(function () { i1.focus(); }, 30);
        var pre = null, preKey = "", preT = null;
        function prefetch() { var k = i1.value.replace(/\D/g, "") + "|" + i2.value.trim(); if (!/^\d{4,6}\|.+/.test(k) || k === preKey) return; preKey = k; pre = call({ action: "accCheck", sid: k.split("|")[0], name: k.split("|")[1] }); pre.catch(function () {}); }
        [i1, i2].forEach(function (x) { x.addEventListener("input", function () { clearTimeout(preT); preT = setTimeout(prefetch, 350); }); x.addEventListener("blur", prefetch); });
        var next = function () { sid = i1.value.replace(/\D/g, ""); name = i2.value.trim(); if (!sid || !name) return draw("학번과 이름을 모두 적어 주세요");
          var k = sid + "|" + name, p = pre && preKey === k ? pre : call({ action: "accCheck", sid: sid, name: name });
          busy(true, "확인 중…"); p.then(function (j) { busy(false); if (!j.ok) return draw(j.error); need = j.need; step = "pin"; draw(); }, function () { busy(false); draw("연결하지 못했습니다. 잠시 뒤 다시 해 보세요."); }); };
        [i1, i2].forEach(function (x) { x.addEventListener("keydown", function (e) { if (e.key === "Enter") next(); }); });
        buttons("다음", next);
      } else {
        var first = need === "newpin";
        d.appendChild(el("p", null, first ? name + " 학생, 처음이네요. 앞으로 쓸 PIN 숫자 6자리를 정하세요. 잊으면 선생님께 초기화를 부탁하면 됩니다." : name + " 학생, PIN 6자리를 넣어 주세요."));
        d.appendChild(el("label", null, first ? "새 PIN (숫자 6자리)" : "PIN")); var p1 = document.createElement("input"); p1.type = "password"; p1.inputMode = "numeric"; p1.maxLength = 6; p1.autocomplete = first ? "new-password" : "current-password"; d.appendChild(p1);
        var p2 = null; if (first) { d.appendChild(el("label", null, "한 번 더")); p2 = document.createElement("input"); p2.type = "password"; p2.inputMode = "numeric"; p2.maxLength = 6; p2.autocomplete = "new-password"; d.appendChild(p2); }
        var lab = el("label", "chk"); var cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = true; lab.appendChild(cb); lab.appendChild(document.createTextNode(" 이 기기에서 로그인 유지 (함께 쓰는 기기라면 끄세요)")); d.appendChild(lab);
        setTimeout(function () { p1.focus(); }, 30);
        var go = function () {
          var v = p1.value.trim(); if (!/^\d{6}$/.test(v)) return draw("PIN 은 숫자 6자리입니다");
          if (p2 && p2.value.trim() !== v) return draw("두 PIN 이 서로 다릅니다");
          var body = { action: "accLogin", sid: sid, name: name, ua: (navigator.userAgent || "").replace(/^Mozilla\/5\.0 /, "").slice(0, 60) }; if (first) body.newPin = v; else body.pin = v;
          /* 기다리지 않게: 창을 바로 닫고 잠긴 탭을 연다. 서버 확인(PIN 검사, 2~4초)은 뒤에서 하고,
             틀렸으면 다시 잠그고 창을 연다 — 그사이 푼 기록은 이 기기에 남아 있다가 바르게 로그인하면 올라간다. */
          var keep = cb.checked, ns = sid, nn = name, nd = need;
          if (OUT) return;
          var my = ++SEQ;   /* 다시 시도할 수 있게 막지는 않고, 나중 요청이 시작되면 앞 요청의 답은 버린다 */
          close(); unlock(); pendingChip(ns + " " + nn);
          call(body).then(function (j) {
            /* 그사이 로그아웃했거나 더 나중 로그인 요청이 있으면: 받은 토큰은 서버에서 끝내고 아무것도 하지 않는다 */
            if (OUT || my !== SEQ) { if (j && j.ok && j.t) call({ action: "accLogout", t: j.t }).then(null, function () {}); return; }
            if (!j.ok) { pendingChip(null); lockAll(); return dialog(then, { sid: ns, name: nn, need: j.need || nd, err: j.error || "로그인하지 못했습니다" }); }
            /* 로그인을 저장하지 못했으면(탭 전용 로그인 거절) 다시 잠그고, 받은 토큰은 서버에서 끝낸다 */
            if (setAcc({ t: j.t, me: j.me, at: Date.now() }, keep) === false) { pendingChip(null); lockAll(); call({ action: "accLogout", t: j.t }).then(null, function () {}); return; }
            pullNow(true); setTimeout(loadClass, 800); if (then) then();
          }, function () { if (OUT || my !== SEQ) return; pendingChip(null); lockAll(); dialog(then, { sid: ns, name: nn, need: nd, err: "연결하지 못했습니다. 잠시 뒤 다시 해 보세요." }); });
        };
        [p1, p2].forEach(function (x) { if (x) x.addEventListener("keydown", function (e) { if (e.key === "Enter") go(); }); });
        /* 6자리를 다 넣으면 바로 로그인(처음이면 두 번째 칸까지 다 넣었을 때) */
        var auto = function () { if (/^\d{6}$/.test(p1.value) && (!p2 || /^\d{6}$/.test(p2.value))) go(); };
        (p2 || p1).addEventListener("input", auto); if (p2) p1.addEventListener("input", function () { if (/^\d{6}$/.test(p1.value)) p2.focus(); });
        buttons(first ? "PIN 정하고 로그인" : "로그인", go, function () { step = "id"; draw(); });
      }
      d.appendChild(el("p", "err", err || ""));
      if (MOCK) d.appendChild(el("p", null, "미리보기: 1101 김하늘 · 1102 이바다 · 2101 정지구 같은 연습용 명단입니다."));
    }
    function buttons(label, fn, back) {
      var row = el("div", "row");
      var c = el("button", "btn", back ? "← 뒤로" : "닫기"); c.type = "button"; c.addEventListener("click", back || close); row.appendChild(c);
      var b = el("button", "btn primary", label); b.type = "button"; b.addEventListener("click", fn); row.appendChild(b);
      d.appendChild(row);
    }
    function busy(on, label) {   /* 누르자마자 단추 글자가 바뀐다 — 서버 답(1~3초)을 기다리는 동안 눌린 줄 알 수 있게 */
      Array.prototype.forEach.call(d.querySelectorAll("button,input"), function (x) { x.disabled = on; });
      var b = d.querySelector(".btn.primary"); if (!b) return;
      if (on) { b.setAttribute("data-l", b.textContent); b.textContent = "⏳ " + (label || "잠시만요…"); } else if (b.getAttribute("data-l")) b.textContent = b.getAttribute("data-l");
    }
    draw(preset && preset.err);
  }

  /* ---- 오른쪽 위 칩 ---- */
  var chip = null, menu = null;
  function paint() {
    if (!ON || !document.body || !unitId()) return;   /* 단원이 없는 쪽(선생님 화면 등)에는 학생 로그인 칩을 두지 않는다 */
    css();
    if (!chip) { chip = el("button", "acc-chip"); chip.type = "button"; document.body.appendChild(chip); chip.addEventListener("click", toggleMenu); if (MOCK) document.body.appendChild(el("div", "acc-mock", "미리보기 — 연습용 명단(실제 기록 아님)")); }
    var a = acc();
    chip.classList.toggle("in", !!a);
    chip.textContent = a ? "👤 " + a.me.sid + " " + a.me.name : "👤 로그인";
  }
  function pendingChip(label) {   /* 서버 확인을 기다리는 동안 칩 */
    if (!chip) paint();
    if (!chip) return;
    if (label) { chip.classList.add("in"); chip.textContent = "⏳ " + label + " 확인 중"; } else paint();
  }
  function toggleMenu() {
    var a = acc();
    if (!a) return dialog();
    if (menu) { menu.parentNode.removeChild(menu); menu = null; return; }
    menu = el("div", "acc-menu");
    menu.appendChild(el("p", null, a.me.sid + " " + a.me.name + " · " + (a.me.classes || []).join(", ")));
    var sync = get(localStorage, SYNC + unitId()), pend = pending();
    menu.appendChild(el("p", null, pend ? "⏳ 아직 보내지 못한 기록이 있습니다 — 연결되면 저절로 보냅니다." : (sync && sync.at ? "✓ 이 단원 기록 저장됨 (" + new Date(sync.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) + ")" : "이 단원은 아직 기록이 없습니다.")));
    var b = el("button", "btn", "로그아웃"); b.type = "button";
    b.addEventListener("click", function () { logoutNow(); });
    menu.appendChild(b);
    document.body.appendChild(menu);
  }

  /* ---- 로그아웃 ----
     예전 메뉴 로그아웃과 같은 정리(이 단원은 마지막으로 한 번 보내고, 보내기 줄의 이 학생 것은 보내고 지우고, 서버에 다 올라간 단원 기록은 지운다)에
     · 두 번 누르기·두 곳에서 동시에 부르기를 막고(OUT),
     · 서버에 로그아웃을 알린 답을 받은 뒤(최대 8초) 새로 고친다 — 예전에는 바로 새로 고쳐 알림이 끊길 수 있었다.
     theme.js(sthNet)가 없는 화면(수업용 기출)에서는 보내기 줄 정리를 여기서 한다(forgetHere). */
  function forgetHere(nick, tok) {
    try {
      var Q = get(localStorage, "sth-outbox") || {}, S = get(localStorage, "sth-outbox-st") || {}, idx = get(localStorage, "sth-netc-idx") || {};
      Object.keys(Q).forEach(function (k) {
        if (!Q[k] || !Q[k].b || Q[k].b.nick !== nick) return;
        if (URL_ && !MOCK && tok && navigator.sendBeacon) { try { var b = JSON.parse(JSON.stringify(Q[k].b)); if ("t" in b) b.t = tok; navigator.sendBeacon(URL_, new Blob([JSON.stringify(b)], { type: "text/plain;charset=utf-8" })); } catch (e) {} }
        delete Q[k]; delete S[k];
      });
      put(localStorage, "sth-outbox", Q); put(localStorage, "sth-outbox-st", S);
      Object.keys(idx).forEach(function (ck) { if (ck.split("|").indexOf(nick) >= 0) { localStorage.removeItem("sth-netc-" + ck); delete idx[ck]; } });
      put(localStorage, "sth-netc-idx", idx);
    } catch (e) {}
  }
  function cover() {
    try { var c = el("div", "acc-out", "⏳ 로그아웃 중…"); c.setAttribute("role", "alert");
      c.setAttribute("style", "position:fixed;inset:0;z-index:2147483000;background:rgba(255,255,255,.92);display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800;color:#12203a");
      document.body.appendChild(c); } catch (e) {}
  }
  function logoutNow() {
    if (OUT) return;
    var a = acc(); if (!a) { location.reload(); return; }
    var t = a.t; flushAll(true);
    OUT = true;   /* 여기부터 늦게 온 답은 버린다(still) */
    if (a.me && a.me.sid) { if (window.sthNet) window.sthNet.forgetUser("@" + a.me.sid, true); else forgetHere("@" + a.me.sid, t); }
    /* 함께 쓰는 기기: 서버에 다 올라간 단원 기록은 이 기기에서 지운다(다음 사람이 이어받지 않게). 못 보낸 것은 남긴다(예전과 같음) */
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(SYNC) !== 0) return; var u = k.slice(SYNC.length), q = get(localStorage, k); if (q && q.raw === localStorage.getItem("sth-" + u)) { localStorage.removeItem("sth-" + u); localStorage.removeItem(k); } }); } catch (e) {}
    setAcc(null); if (menu && menu.parentNode) menu.parentNode.removeChild(menu); menu = null;
    /* 서버 답을 기다리는 동안(최대 8초) 앞 학생 화면을 더 쓰지 못하게: 문제 풀이 탭을 잠그고 화면 전체를 가린다 */
    lockAll(); cover();
    var fin = false;
    function done() { if (fin) return; fin = true; location.reload(); }
    setTimeout(done, 8000);
    call({ action: "accLogout", t: t }).then(done, done);
  }
  /* 다른 탭에서 로그인·로그아웃하면(같은 기기 localStorage) 이 화면도 맞춘다: 단원 화면은 새로 고치고(화면에 남은 앞 상태로 저장하지 않게), 다른 화면은 칩만 다시 그린다 */
  window.addEventListener("storage", function (e) {
    if (e.key != null && e.key !== KEY && e.key !== GEN) return;
    /* 다른 탭에서 다른 학생이 이 기기에 로그인했으면, 이 탭에 남은 '로그인 유지 끔' 로그인(sessionStorage)은 끝낸다 —
       나중에 그 학생이 로그아웃했을 때 이 탭이 앞 학생으로 저절로 돌아가지 않게.
       알림이 늦게 오거나 놓쳐도: 다른 탭의 로그인·로그아웃은 바뀜 표시를 지우고 바꾸므로 acc() 가 이 탭 로그인을 끝낸다.
       알림에 담긴 지난 값(newValue)으로는 지우지 않는다 — 그 뒤 이 탭에서 새로 한 로그인을 늦은 알림이 지우지 않게 */
    try { var sa = get(sessionStorage, KEY), la = get(localStorage, KEY); if (sa && la && sa.t !== la.t) sessionStorage.removeItem(KEY); } catch (x) {}
    var c = acc(), t = (c && c.t) || null; if (t === SEEN) return; SEEN = t;
    if (OUT) return;
    clearTimeout(timer);
    /* 단원 화면: 새로 고치기 전에 보내기를 멈춘다(OUT) — 바뀐 로그인(다른 학생일 수 있음)의 토큰으로 이 화면 기록을 pagehide 때 보내지 않게.
       못 보낸 기록은 지우지 않는다(예전과 같이 남는다) */
    if (unitId()) { OUT = true; try { location.reload(); } catch (x) {} } else paint();
  });

  /* ---- 문제 풀이 탭 잠금 ---- */
  function tabsToLock() {
    var out = [];
    Array.prototype.forEach.call(document.querySelectorAll(".tab-btn[data-tab]"), function (b) {
      if (!LOCK_TABS.test(b.textContent)) return;
      var p = document.querySelector('.tab-panel[data-panel="' + b.getAttribute("data-tab") + '"]'); if (p) out.push(p);
    });
    return out;
  }
  function lockAll() {
    if (!ON || TEACHER || acc()) return;
    css();
    tabsToLock().forEach(function (p) {
      if (p.classList.contains("acc-locked")) return;
      p.classList.add("acc-locked");
      var box = el("div", "acc-lock");
      box.innerHTML = "<h4>🔒 로그인하면 열립니다</h4><p>문제 풀이와 정리 활동은 <b>내 이름으로 기록</b>이 남는 활동입니다. 학번·이름과 PIN 으로 로그인해 주세요. 이야기 탭은 로그인하지 않아도 할 수 있어요.</p>";
      var b = el("button", "btn primary", "👤 로그인"); b.type = "button"; b.addEventListener("click", function () { dialog(); }); box.appendChild(b);
      var head = p.querySelector(".stage-head"); if (head && head.nextSibling) p.insertBefore(box, head.nextSibling); else p.insertBefore(box, p.firstChild);
    });
  }
  function unlock() {
    Array.prototype.forEach.call(document.querySelectorAll(".tab-panel.acc-locked"), function (p) { p.classList.remove("acc-locked"); var b = p.querySelector(".acc-lock"); if (b) b.parentNode.removeChild(b); });
  }

  /* ---- 동기화: theme.js 가 저장할 때마다 sthOnStore(단원, 상태, 답안) 를 부른다 ---- */
  function unitId() { return window.sthUnitId ? window.sthUnitId() : ""; }
  var timer = null, last = null;
  /* 지금 단원 + 이 과목의 간격 복습 기록('rv-묶음', review.js) + 다른 부품이 맡긴 기록(window.STH_SYNC_EXTRA) */
  function syncUnits() { var a = [], u = unitId(); if (u) { a.push(u); var g = u.replace(/[0-9]*-.*$/, "").replace(/[0-9]+$/, ""); if (g && u !== "unit") a.push("rv-" + g); } (window.STH_SYNC_EXTRA || []).forEach(function (x) { if (/^[\w-]{2,24}$/.test(x) && a.indexOf(x) < 0) a.push(x); }); return a; }
  function pendingU(u) { var q = get(localStorage, SYNC + u); var cur = localStorage.getItem("sth-" + u); return !!(acc() && cur && (!q || q.raw !== cur)); }
  function pending() { return syncUnits().some(pendingU); }
  function flushAll(keep) { syncUnits().forEach(function (u) { flush(keep, u); }); }
  var lastSent = 0;   /* 한 반이 한꺼번에 풀 때 서버가 밀리지 않게 — 바뀐 뒤 2.5초, 그리고 앞 전송에서 15초가 지난 뒤 보낸다 */
  window.sthOnStore = function (unit) { if (OUT || !ON || (!URL_ && !MOCK) || !acc()) return; clearTimeout(timer); timer = setTimeout(flushAll, Math.max(2500, 15000 - (Date.now() - lastSent))); };
  function diff(a, b, pre, out, t) {   /* 바뀐 항목: [항목, 새 값, 시각] — s.키 / w.키, 객체는 한 단계 더 들어간다(문항별 기록 등) */
    a = a || {}; b = b || {};
    Object.keys(b).forEach(function (k) {
      var x = a[k], y = b[k];
      if (JSON.stringify(x) === JSON.stringify(y)) return;
      if (y && typeof y === "object" && !Array.isArray(y) && x && typeof x === "object" && pre.split(".").length < 3) diff(x, y, pre + k + ".", out, t);
      else out.push([pre + k, y, t]);
    });
    Object.keys(a).forEach(function (k) { if (!(k in b)) out.push([pre + k, null, t]); });
    return out;
  }
  function flush(keep, u) {
    clearTimeout(timer);
    if (!URL_ && !MOCK) return;
    var A = acc(); u = u || unitId(); if (OUT || !A || !u) return;
    var raw = null; try { raw = localStorage.getItem("sth-" + u); } catch (e) {}
    if (!raw) return;
    var prev = get(localStorage, SYNC + u) || {}; if (prev.raw === raw) return;
    var cur = {}; try { cur = JSON.parse(raw); } catch (e) { return; }
    var old = {}; try { old = prev.raw ? JSON.parse(prev.raw) : {}; } catch (e) {}
    var now = Date.now(), ch = diff(old.s, cur.s, "s.", [], now).concat(diff(old.w, cur.w, "w.", [], now));
    var body = { action: "accSync", t: A.t, unit: u, s: cur.s || {}, w: cur.w || {}, ch: ch }; lastSent = now;
    if (keep === true && !MOCK && URL_ && navigator.sendBeacon) { try { navigator.sendBeacon(URL_, new Blob([JSON.stringify(body)], { type: "text/plain;charset=utf-8" })); put(localStorage, SYNC + u, { raw: raw, at: now }); } catch (e) {} return; }
    call(body).then(function (j) {
      if (!still(A)) return;   /* 그사이 로그아웃했거나 다른 학생이 로그인했으면 이 답은 쓰지 않는다 */
      if (j && j.ok) put(localStorage, SYNC + u, { raw: raw, at: j.at || now });
      else if (j && j.relogin) { setAcc(null); lockAll(); }
    }, function () { /* 연결 안 됨 — 다음 저장·30초 뒤·다시 연결될 때 보낸다 */ });
  }
  function canSend() { return MOCK || !!URL_; }
  setInterval(function () { if (canSend() && pending()) flushAll(); }, 30000);
  window.addEventListener("online", function () { if (canSend() && pending()) flushAll(); });
  window.addEventListener("pagehide", function () { if (canSend() && pending()) flushAll(true); });

  /* ---- 다른 기기에서 한 기록 불러오기: 이 기기에 없는 항목만 채운다(이 기기의 것이 먼저) ---- */
  function pullNow(fromLogin) {
    var A = acc(), u = unitId(); if (!A || !u) return;
    /* 이번 탭에서 이미 불러왔으면(로그인 확인도 끝남) 안 보낸 기록만 바로 보낸다 — 다음에 쪽을 열 때 못 보낸 것을 보내는 길 */
    var flag = "sth-accpulled-" + u; try { if (!fromLogin && sessionStorage.getItem(flag)) { if (canSend() && pending()) flushAll(); return; } sessionStorage.setItem(flag, "1"); } catch (e) {}
    var list = syncUnits();
    call({ action: "accPull", t: A.t, units: list }).then(function (j) {
      if (!still(A)) return;   /* 늦게 온 답이 로그아웃한 학생을 다시 로그인시키거나 다른 학생 기록에 합치지 않게 */
      if (!j || !j.ok) { if (j && j.relogin) { setAcc(null); lockAll(); } return; }
      if (j.me) { A.me = j.me; setAcc(A, !!get(localStorage, KEY)); }
      var reload = false;
      list.forEach(function (uu) {
        var srv = (j.units || {})[uu]; if (!srv || !srv.d) return;
        var loc = {}; try { loc = JSON.parse(localStorage.getItem("sth-" + uu) || "{}"); } catch (e) {}
        var s = loc.s || {}, w = loc.w || {}, added = 0;
        Object.keys(srv.d.s || {}).forEach(function (k) { if (!(k in s)) { s[k] = srv.d.s[k]; added++; } });
        Object.keys(srv.d.w || {}).forEach(function (k) { if (!(k in w) || !String(w[k] || "").trim()) { if (String(srv.d.w[k] || "").trim()) { w[k] = srv.d.w[k]; added++; } } });
        if (!added) return;
        try { localStorage.setItem("sth-" + uu, JSON.stringify({ s: s, w: w })); } catch (e) {}
        if (uu === u) reload = true;
        else { try { window.dispatchEvent(new CustomEvent("sth-pulled", { detail: uu })); } catch (e) {} }
      });
      if (reload) { try { if (!sessionStorage.getItem("sth-accreload-" + u)) { sessionStorage.setItem("sth-accreload-" + u, "1"); location.reload(); return; } } catch (e) {} }
      flushAll();
    }, function () {});
  }

  /* ---- 서버 accounts.gs 의 classOfUnit_ · classAdd_ 와 같은 규칙(연습용 뒷단이 쓴다) ---- */
  var UNIT_CLASS = { eshs: "지구과학", esys: "지구시스템", psp: "행성우주", cce: "기후환경", cvg: "융합탐구", shc: "과학사" };
  function classOfUnit(who, unit) {
    var pre = String(unit || "").replace(/[0-9]*-.*$/, "").replace(/[0-9]+$/, "");
    if (/^(is|gt)$/.test(pre)) return who.cls || (who.classes || [])[0] || "";
    var code = UNIT_CLASS[pre]; if (!code) return "";
    return (who.classes || []).filter(function (c) { return c.indexOf("2-" + code) === 0; })[0] || "";
  }
  function classAdd(A, s, w) {
    A.n++;
    Object.keys(s).forEach(function (k) {
      var v = s[k];
      if (/I$/.test(k) && typeof v === "number" && !/_2I$/.test(k)) { var g = k.slice(0, -1), G = A.gates[g] || (A.gates[g] = { a: {}, b: {}, ok: 0, n: 0 }); G.n++; G.a[v] = (G.a[v] || 0) + 1; if (typeof s[g + "_2I"] === "number") G.b[s[g + "_2I"]] = (G.b[s[g + "_2I"]] || 0) + 1; if (s[g + "OK"] === "맞음") G.ok++; }
      else if (v && typeof v === "object" && v.c && v.c.length !== undefined) { var E = A.eps[k] || (A.eps[k] = { n: 0, done: 0, sc: [] }); E.n++; if (v.done) E.done++; v.c.forEach(function (x, i) { E.sc[i] = (E.sc[i] || 0) + (x ? 1 : 0); }); }
    });
    var Q = s.quiz || {}; Object.keys(Q).forEach(function (id) { var x = Q[id] || {}; if (!(x.r === 1 || x.n || x.sh)) return; var q = A.quiz[id] || (A.quiz[id] = { n: 0, first: 0, later: 0 }); q.n++; if (x.r === 1 && !x.n && !x.sh) q.first++; else if (x.r === 1) q.later++; });
    ["lab", "real"].forEach(function (lk) { var L = s[lk] || {}; Object.keys(L).forEach(function (c) { var x = L[c] || {}; if (x.p == null) return; var B = A.labs[lk + ":" + c] || (A.labs[lk + ":" + c] = { n: 0, ok: 0 }); B.n++; if (x.ok) B.ok++; }); });
    if (Object.keys(w).some(function (k) { return String(w[k] || "").trim(); })) A.wrote++;
  }

  /* ---- 우리 반 한눈에: '우리 반' 탭 맨 위. 로그인한 같은 반 친구들의 이 단원 기록을 이름 없이 모아 본다 ---- */
  var ITEMS = null;
  function items(cb) {   /* 첫 추리 질문·보기, 문항 글 — 교사용 허브의 unit-items-all.js 를 한 번 받는다 */
    if (ITEMS) return cb(ITEMS);
    var sc = document.createElement("script"); sc.src = "/science-teacher-hub-qtrqwc/assets/unit-items-all.js";
    sc.onload = sc.onerror = function () { ITEMS = (window.STH_UNIT_ITEMS || {}); cb(ITEMS); }; document.head.appendChild(sc);
  }
  function classPanel() {
    var b = Array.prototype.filter.call(document.querySelectorAll(".tab-btn[data-tab]"), function (x) { return /우리 반/.test(x.textContent); })[0];
    if (!b) return null;
    var p = document.querySelector('.tab-panel[data-panel="' + b.getAttribute("data-tab") + '"]'); if (!p) return null;
    var box = p.querySelector(".acc-class");
    if (!box) { box = el("div", "acc-class"); var head = p.querySelector(".stage-head"); if (head && head.nextSibling) p.insertBefore(box, head.nextSibling); else p.insertBefore(box, p.firstChild);
      b.addEventListener("click", function () { if (acc()) loadClass(); }); }
    return box;
  }
  function bar(n, tot, cls) { n = N(n); tot = N(tot); var w = tot ? Math.max(0, Math.min(100, Math.round(n / tot * 100))) : 0; return "<span class='acb'><i class='" + (cls || "") + "' style='width:" + w + "%'></i></span>"; }
  function loadClass() {
    var box = classPanel(), A = acc(), u = unitId(); if (!box) return;
    if (!A) { box.innerHTML = ""; return; }
    css();
    var CK = "sth-accclass-" + u, old = get(localStorage, CK);
    if (old && old.j) items(function (IT) { paintClass(box, old.j, (IT || {})[u] || {}, old.at); });
    else box.innerHTML = "<p class='msg'>📊 우리 반 기록을 모으는 중…</p>";
    flush();
    call({ action: "accClass", t: A.t, unit: u }).then(function (j) {
      if (!j || !j.ok) { if (!old) box.innerHTML = "<p class='msg'>📊 우리 반 한눈에: " + esc((j && j.error) || "불러오지 못했습니다") + "</p>"; return; }
      put(localStorage, CK, { j: j, at: Date.now() });
      items(function (IT) { paintClass(box, j, (IT || {})[u] || {}); });
    }, function () { if (!old) box.innerHTML = "<p class='msg'>📊 지금은 우리 반 기록을 불러올 수 없습니다. 잠시 뒤 다시 열어 보세요.</p>"; });
  }
  function paintClass(box, j, it, staleAt) {
    var my = {}; try { my = (JSON.parse(localStorage.getItem("sth-" + unitId()) || "{}").s) || {}; } catch (e) {}
    var h = "<div class='ac-head'><b>📊 우리 반 한눈에</b> — " + esc(j.cls) + " · 로그인해서 이 단원을 한 친구 <b>" + N(j.n) + "명</b> / " + N(j.total) + "명 <span class='msg'>(이름 없이 센 것" + (staleAt ? " · " + (window.sthNet ? window.sthNet.ago(staleAt) : new Date(staleAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })) + " 결과, 새로 고치는 중…" : "") + ")</span> <button type='button' class='btn ac-re'>↻</button></div>";
    if (j.few) { box.innerHTML = h + "<p class='msg'>아직 이 단원을 한 친구가 3명보다 적어서 모아 보여 줄 수 없어요. 친구들이 더 하면 보입니다.</p>"; box.querySelector(".ac-re").onclick = loadClass; return; }
    var A = j.agg && typeof j.agg === "object" ? j.agg : {}, G = it.g || {}, QT = it.q || {};
    function pct(a, b) { a = N(a); b = N(b); return b ? Math.max(0, Math.min(100, Math.round(a / b * 100))) : 0; }
    var gk = okKeys(A.gates).sort(function (a, b) { var ka = Object.keys(G), x = ka.indexOf(a), y = ka.indexOf(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); });
    if (gk.length) {
      h += "<h4>💡 첫 추리 — 우리 반은 처음에 무엇을 골랐나</h4>";
      gk.forEach(function (g) {
        var S = A.gates[g], q = G[g] || {}, opts = q.o || [], mine = my[g + "I"], seen = typeof mine === "number";
        var Sa = S.a && typeof S.a === "object" ? S.a : {}, Sb = S.b && typeof S.b === "object" ? S.b : {};
        h += "<div class='ac-g'><div class='ac-q'>" + (q.t ? "<b>" + q.t + "</b> " : "") + (q.q || esc(g)) + "</div>";
        var n = Math.min(12, Math.max(opts.length, Object.keys(Sa).filter(function (k) { return /^\d{1,2}$/.test(k); }).reduce(function (m, k) { return Math.max(m, +k + 1); }, 0)));
        for (var i = 0; i < n; i++) {
          var a = N(Sa[i]), b = N(Sb[i]);
          h += "<div class='ac-o'><span class='ac-t'>" + (opts[i] || "보기 " + (i + 1)) + (mine === i ? " <b class='me'>◀ 나</b>" : "") + "</span>" + bar(a, S.n) + "<span class='ac-n'>" + a + "명" + (b ? " · 다시 고른 뒤 " + b + "명" : "") + "</span></div>";
        }
        h += seen ? "<div class='msg'>맞힌 친구 " + N(S.ok) + "명 / " + N(S.n) + "명</div>" : "<div class='msg'>나도 고르고 나면 맞힌 친구 수가 보여요.</div>";
        h += "</div>";
      });
    }
    var ek = okKeys(A.eps);
    if (ek.length) {
      h += "<h4>🧩 이야기 장면 — 몇 명이 어디까지 풀었나</h4>";
      ek.forEach(function (k) { var E = A.eps[k], sc = Array.isArray(E.sc) ? E.sc.slice(0, 30) : []; h += "<div class='ac-o'><span class='ac-t'>" + esc(k) + " · 끝까지 " + N(E.done) + "명</span><span class='ac-sc'>" + sc.map(function (x, i) { return "<span title='장면 " + (i + 1) + "'>" + (i + 1) + "<i style='height:" + pct(x, E.n) + "%'></i></span>"; }).join("") + "</span></div>"; });
    }
    var qk = okKeys(A.quiz);
    if (qk.length) {
      var mq = my.quiz || {};
      qk.sort(function (a, b) { var A1 = A.quiz[a], B1 = A.quiz[b]; return pct(A1.first, A1.n) - pct(B1.first, B1.n); });
      h += "<h4>✏️ 수준별 문제 — 우리 반이 어려워한 순서</h4><div class='msg'>막대 = 한 번에 맞힌 친구 비율(진한 색), 나중에 맞힌 친구(옅은 색)</div>";
      qk.forEach(function (id, qi) {
        if (qi === 5) h += "<details class='ac-more'><summary>나머지 " + (qk.length - 5) + "문항도 보기</summary>";
        var Q = A.quiz[id], t = (QT[id] || [])[2] || esc(id), x = mq[id] || {}, me = x.r === 1 && !x.n && !x.sh ? "✓ 나는 한 번에" : x.r === 1 ? "△ 나는 다시 풀어 맞힘" : (x.n || x.sh) ? "✗ 나는 아직" : "· 나는 아직 안 풂";
        h += "<div class='ac-o'><span class='ac-t'>" + (QT[id] ? "수준 " + QT[id][0] + " · " : "") + String(t).slice(0, 70) + (String(t).length > 70 ? "…" : "") + " <span class='msg'>" + me + "</span></span><span class='acb'><i style='width:" + pct(Q.first, Q.n) + "%'></i><i class='lt' style='width:" + pct(Q.later, Q.n) + "%'></i></span><span class='ac-n'>" + pct(Q.first, Q.n) + "% · " + N(Q.n) + "명</span></div>";
      });
      if (qk.length > 5) h += "</details>";
    }
    var lk = okKeys(A.labs, LAB_OK);   /* 'lab:c1'·'real:r2' 꼴만 — 학생 기록에서 모인 열쇠라 아무 글이나 올 수 있다 */
    if (lk.length) { h += "<h4>🔬 응용 실험실 · 실제 자료 — 해결한 친구</h4>"; lk.forEach(function (k) { var B = A.labs[k]; h += "<div class='ac-o'><span class='ac-t'>" + (k.indexOf("lab:") === 0 ? "응용 " : "실제 자료 ") + esc(k.split(":")[1]) + "</span>" + bar(B.ok, B.n) + "<span class='ac-n'>" + N(B.ok) + "/" + N(B.n) + "명</span></div>"; }); }
    h += "<p class='msg'>📝 정리하기 글을 쓴 친구 " + N(A.wrote) + "명 · 글 내용은 모으지 않습니다.</p>";
    box.innerHTML = h; box.querySelector(".ac-re").onclick = function () { this.textContent = "⏳"; loadClass(); };
  }

  SEEN = (acc() || {}).t || null;
  function boot() { if (!ON || window.STH_ACC_NOUI) return; paint(); lockAll(); setTimeout(function () { pullNow(false); var p = classPanel(); if (acc() && p && !p.closest(".tab-panel").hidden) loadClass(); }, 600); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
