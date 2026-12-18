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
  function acc() { return get(localStorage, KEY) || get(sessionStorage, KEY); }
  /* 이 탭이 마지막으로 보던 로그인(토큰·학번) — 다른 탭의 변화와 견준다.
     한 브라우저에는 한 번에 한 학생만: 로그인하면 'sth-acc-live' 에 토큰 지문을 적고, 다른 탭에서 다른 학생이 로그인하면
     이 탭의 로그인은 끝낸다(endHere — 기록 정리 후 잠그고 새로 고침). DEAD 인 탭은 더 저장 표시·보내기를 하지 않는다. */
  var SEEN = null, SEENSID = null, DEAD = false, LIVE = "sth-acc-live";
  function setAcc(o, remember) {
    var was = acc(), wt = was && was.t; SEEN = (o && o.t) || null; SEENSID = (o && o.me && o.me.sid) ? String(o.me.sid) : null;
    if (o) DEAD = false; if ((o && o.t) !== wt) STORED = {};
    put(localStorage, KEY, null); put(sessionStorage, KEY, null); if (o) put(remember ? localStorage : sessionStorage, KEY, o); paint();
    if (o && o.t !== wt) { try { localStorage.setItem(LIVE, JSON.stringify({ h: tokHash(o.t), at: Date.now() })); } catch (e) {} }
    /* 로그인·로그아웃이 바뀌면 알린다 — 질문 게시판·돌려 읽기가 새로 고침 없이 바로 쓸 수 있게(qboard.js · peer.js) */
    if ((o && o.t) !== wt) { try { window.dispatchEvent(new CustomEvent("sth-login", { detail: !!o })); } catch (e) {} }
  }
  SEEN = (acc() || {}).t || null; SEENSID = mySid(acc()) || null;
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
    logout: function () { logoutNow(); },
    login: function (then) { dialog(then); } };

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

  /* 로그인 성공: ① 이 기기에 남은 다른 학생 기록(주인 표시가 다른 것)을 그 학생 몫으로 치우고 ② 로그인 ③ 내 몫을 되돌린다.
     ①·③으로 화면에 보이던 기록이 바뀌었으면 단원 화면은 새로 고친다(화면의 옛 상태가 다음 저장 때 덮어쓰지 않게) */
  function loggedIn(j, keep, then) {
    var sid = (j.me && j.me.sid) ? String(j.me.sid) : "", moved = 0;
    localUnits().forEach(function (u) {
      var ow = ownerOf(u);
      if (ow && ow !== sid) { park(ow, [u]); moved++; }
      else if (!ow) { if (PRE[u] && sid) claim(u, sid); else if (orphan(u)) moved++; }
    });
    PRE = {};
    setAcc({ t: j.t, me: j.me, at: Date.now() }, keep);
    var back = restoreHold(sid);
    if ((moved || back) && unitId()) { try { location.reload(); } catch (x) {} return; }
    pullNow(true); setTimeout(loadClass, 800); if (then) then();
  }

  /* ---- 로그인 창 ---- */
  function dialog(then, preset) {
    if (OUT || (DEAD && unitId())) return;   /* 로그아웃이 끝날 때까지(새로 고침 전) 새 로그인은 받지 않는다 */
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
          close(); unlock(); pendingChip(ns + " " + nn);
          call(body).then(function (j) {
            if (OUT) return;
            if (!j.ok) { pendingChip(null); lockAll(); return dialog(then, { sid: ns, name: nn, need: j.need || nd, err: j.error || "로그인하지 못했습니다" }); }
            loggedIn(j, keep, then);
          }, function () { pendingChip(null); lockAll(); dialog(then, { sid: ns, name: nn, need: nd, err: "연결하지 못했습니다. 잠시 뒤 다시 해 보세요." }); });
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
    if (OUT) return;   /* 로그아웃 중에는 메뉴·로그인 창을 열지 않는다 */
    var a = acc();
    if (!a) return dialog();
    if (menu) { menu.parentNode.removeChild(menu); menu = null; return; }
    menu = el("div", "acc-menu");
    menu.appendChild(el("p", null, a.me.sid + " " + a.me.name + " · " + (a.me.classes || []).join(", ")));
    var sync = get(localStorage, SYNC + unitId()), pend = pending();
    menu.appendChild(el("p", null, pend ? "⏳ 아직 보내지 못한 기록이 있습니다 — 연결되면 저절로 보냅니다." : (sync && sync.at ? "✓ 이 단원 기록 저장됨 (" + new Date(sync.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) + ")" : "이 단원은 아직 기록이 없습니다.")));
    var b = el("button", "btn", "로그아웃"); b.type = "button";
    b.addEventListener("click", function () { b.disabled = true; b.textContent = "⏳ 로그아웃 중…"; logoutNow(); });
    menu.appendChild(b);
    document.body.appendChild(menu);
  }

  /* ---- 로그아웃(단원 화면 메뉴 · 수업용 기출 화면이 함께 쓴다) ----
     함께 쓰는 기기에서 다음 학생이 앞 학생 기록을 이어받지 않게 정리한다. 순서:
     ① 못 보낸 기록·보내기 줄을 지금 로그인으로 마지막 한 번 보내고 ② 이 기기 로그인을 바로 지운 뒤(다른 탭도 storage 이벤트로 안다)
     ③ 서버에 다 올라간 단원 기록을 지우고 ④ 서버 로그아웃 답을 기다려(최대 8초) 새로 고친다.
     OUT 이 켜진 동안 늦게 온 accPull·accSync 답은 버린다(지운 기록을 되살리거나 로그인을 되돌리지 않게). 두 번 눌러도 한 번만 돈다. */
  var OUT = false, OUTK = "sth-acc-out", HOLD = "sth-hold-", OWN = "sth-own-";
  /* 단원 기록의 주인(학번) — 로그인한 채 저장하면 적힌다. 주인이 다른 기록은 보내지도·따로 두지도·지우지도 않는다 */
  function ownerOf(u) { try { return localStorage.getItem(OWN + u) || ""; } catch (e) { return ""; } }
  function setOwner(u, sid) { try { if (sid) localStorage.setItem(OWN + u, String(sid)); else localStorage.removeItem(OWN + u); } catch (e) {} }
  function mySid(A) { return (A && A.me && A.me.sid) ? String(A.me.sid) : ""; }
  var TOUCHED = {}, STORED = {}, PRE = {};   /* STORED: 지금 로그인으로 이 탭이 저장한 단원 · PRE: 이 탭에서 로그인 전에 저장한 단원(로그인 확인 중 미리 푼 것) */
  var ORPH = HOLD + "~";   /* 주인을 알 수 없는 기록 보관(누구 이름으로도 보내지 않고 60일 뒤 버린다) */
  /* 주인 없는 기록을 치운다: 서버에 올라간 그대로면 지우고, 아니면 주인 모름 보관에 옮긴 뒤(쓰기 확인) 지운다. 옮기지 못하면 그대로 둔다 */
  function orphan(u) {
    try {
      var raw = localStorage.getItem("sth-" + u), q = get(localStorage, SYNC + u);
      if (raw && !(q && q.raw === raw && !q.b)) {
        var H = get(localStorage, ORPH) || { u: {} }; if (!H.u) H.u = {}; H.u[u + "@" + Date.now().toString(36)] = raw; H.at = Date.now();
        var hs = JSON.stringify(H); localStorage.setItem(ORPH, hs); if (localStorage.getItem(ORPH) !== hs) return false;
      }
      localStorage.removeItem("sth-" + u); localStorage.removeItem(SYNC + u); localStorage.removeItem(OWN + u); return true;
    } catch (e) { return false; }
  }
  /* 주인 표시를 적고 읽어 확인한다. 실패하면 이 탭의 메모리에 '내가 쓴 단원'으로 기억해 정리(park) 때 내 것으로 본다 */
  function claim(u, sid) {
    var ok = false; try { localStorage.setItem(OWN + u, sid); ok = localStorage.getItem(OWN + u) === sid; } catch (e) { ok = false; }
    if (!ok) TOUCHED[u] = sid; else delete TOUCHED[u];
    return ok;
  }
  /* 이 기기에 있는 단원 기록 열쇠('sth-단원', 내용이 {s, w} 꼴 — theme.js store()·review.js 가 쓰는 모양) */
  function localUnits() {
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i); if (!k || k.indexOf("sth-") !== 0 || k.indexOf(SYNC) === 0 || k.indexOf(HOLD) === 0) continue;
        var u = k.slice(4); if (!/^[\w-]{2,24}$/.test(u) || u === "acc" || u === "unit") continue;
        var v = localStorage.getItem(k); if (!v || v.charAt(0) !== "{") continue;
        var o = null; try { o = JSON.parse(v); } catch (x) { continue; }
        if (o && typeof o === "object" && !Array.isArray(o) && ("s" in o || "w" in o)) out.push(u);
      }
    } catch (e) {}
    return out;
  }
  /* 로그인할 때: 이 학번이 전에 못 보내고 따로 둔 기록을 되돌린다(이 기기에 그 단원 기록이 없을 때만). 60일 지난 몫은 버린다 */
  function restoreHold(sid) {
    try {
      var now = Date.now();
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf(HOLD) !== 0) return; var h = get(localStorage, k); if (!h || !h.at || now - h.at > 60 * 864e5) localStorage.removeItem(k); });
      if (!sid) return 0;
      var H = get(localStorage, HOLD + sid), n0; if (!H || !H.u) return 0; n0 = Object.keys(H.u).length;
      Object.keys(H.u).forEach(function (u) {
        if (!/^[\w-]{2,24}$/.test(u)) { delete H.u[u]; return; }
        var cur = localStorage.getItem("sth-" + u), ow = ownerOf(u);
        if (cur && ow && ow !== String(sid)) return;   /* 다른 학생 기록이 있는 단원은 건드리지 않고 몫에 남긴다 */
        var nv = H.u[u];
        /* 그사이 이 기기에 그 단원 기록(처음 상태 등)이 생겼으면 합친다 — 이 기기 것이 먼저, 따로 둔 것은 빈 칸만 채운다(pullNow 와 같은 규칙) */
        if (cur) { try { var c = JSON.parse(cur), h = JSON.parse(H.u[u]); c.s = c.s || {}; c.w = c.w || {};
          ["s", "w"].forEach(function (f) { Object.keys((h && h[f]) || {}).forEach(function (k) { if (!(k in c[f])) c[f][k] = h[f][k]; }); });
          nv = JSON.stringify(c); } catch (x) { return; } }
        /* 기록과 주인 표시를 쓰고 둘 다 읽어 확인한 뒤에만 몫에서 뺀다. 하나라도 실패하면 이 단원은 쓰기 전으로 돌리고 몫에 남긴다 */
        var ok = false;
        try { localStorage.setItem("sth-" + u, nv); localStorage.setItem(OWN + u, String(sid));
          ok = localStorage.getItem("sth-" + u) === nv && localStorage.getItem(OWN + u) === String(sid); } catch (x) { ok = false; }
        if (!ok) { try { if (cur) localStorage.setItem("sth-" + u, cur); else localStorage.removeItem("sth-" + u); if (ow) localStorage.setItem(OWN + u, ow); else localStorage.removeItem(OWN + u); } catch (x) {} return; }
        localStorage.removeItem(SYNC + u); delete H.u[u];
      });
      if (Object.keys(H.u).length) put(localStorage, HOLD + sid, H); else localStorage.removeItem(HOLD + sid);
      return n0 - Object.keys(H.u).length;
    } catch (e) { return 0; }
  }
  function tokHash(t) { var h = 2166136261; t = String(t || ""); for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
  /* 다른 탭에서 로그아웃(알림 sth-acc-out)하거나 공용 로그인(sth-acc)이 지워지거나 바뀌면, 이 탭이 보던 로그인(SEEN)을 기준으로 판단한다.
     알림보다 공용 로그인 삭제가 먼저 와도(acc() 가 이미 비어도) 이 탭은 잠그고 정리한다. 다른 학생의 새 로그인은 지우지 않는다. */
  window.addEventListener("storage", function (e) {
    /* 지금 화면의 단원 기록이 다른 탭에서 치워졌으면(앞 학생 기록 정리) 화면의 옛 상태가 다시 저장되지 않게 새로 고친다 */
    var cu = unitId(); if (cu && e.key === "sth-" + cu && e.newValue == null && !OUT) { try { location.reload(); } catch (x) {} return; }
    if (e.key !== OUTK && e.key !== KEY && e.key !== LIVE && e.key !== null) return;
    if (DEAD) { var ad = acc(); if (ad) { DEAD = false; SEEN = ad.t; SEENSID = mySid(ad) || null; } return; }   /* 끝난 탭: 이 브라우저에 새 로그인이 생기면 그것을 본다 */
    if (!SEEN) { var a0 = acc(); SEEN = a0 ? a0.t : null; SEENSID = mySid(a0) || null; return; }
    var m = null;
    if (e.key === OUTK || e.key === LIVE) { try { m = JSON.parse(e.newValue || "null"); } catch (x) {} if (!m) return; }
    if (e.key === OUTK) { if (m.h === tokHash(SEEN)) endHere(); return; }       /* 다른 탭에서 같은 로그인이 로그아웃 */
    if (e.key === LIVE) { if (m.h !== tokHash(SEEN)) endHere(); return; }       /* 다른 탭에서 다른 로그인이 시작됨 */
    var a = acc(); if (a && a.t === SEEN) return; endHere();                    /* 공용 로그인이 지워지거나 바뀜 */
  });
  /* 이 탭의 로그인을 끝낸다(다른 탭의 로그아웃·다른 학생 로그인): 이 학생 기록을 정리하고(내 것은 몫으로), 이 탭이 가진 그 로그인만 지우고
     (다른 학생의 새 로그인은 건드리지 않는다), 잠그고, 단원 화면은 새로 고친다. 기출 화면은 sth-login·storage 로 스스로 지운다 */
  function endHere() {
    if (DEAD) return; DEAD = true;
    var t = SEEN, sid = SEENSID; park(sid);
    try { var s1 = get(sessionStorage, KEY); if (s1 && s1.t === t) sessionStorage.removeItem(KEY); } catch (x) {}
    try { var l1 = get(localStorage, KEY); if (l1 && l1.t === t) localStorage.removeItem(KEY); } catch (x) {}
    SEEN = null; SEENSID = null;
    if (menu && menu.parentNode) menu.parentNode.removeChild(menu); menu = null;
    lockAll(); paint();
    try { window.dispatchEvent(new CustomEvent("sth-login", { detail: false })); } catch (x) {}
    if (unitId()) { try { location.reload(); } catch (x) {} }
  }
  /* theme.js(sthNet)를 싣지 않는 화면(수업용 기출 등)에서 로그아웃할 때도 sthNet.forgetUser 와 똑같이 정리한다:
     이 학생 이름으로 보내기 줄(sth-outbox)에 남은 것은 마지막으로 한 번 보내고(sendBeacon) 줄·상태·받아 둔 목록에서 지운다. */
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
  function logoutNow() {
    if (OUT) return;
    var a = acc(); if (!a) { location.reload(); return; }
    OUT = true;
    var t = a.t, sid = mySid(a), units = localUnits();
    syncUnits().forEach(function (u) { if (units.indexOf(u) < 0) units.push(u); });
    flushAll(true);   /* 지금 단원은 예전처럼 마지막으로 한 번 보낸다(답을 못 받으므로 '보냄'으로 치지 않는다 — 아래에서 따로 둔다) */
    try { localStorage.setItem(OUTK, JSON.stringify({ h: tokHash(t), at: Date.now() })); } catch (e) {}
    if (a.me && a.me.sid) { if (window.sthNet) window.sthNet.forgetUser("@" + a.me.sid, true); else forgetHere("@" + a.me.sid, t); }
    /* 이 기기의 단원 기록 정리 — 다음 학생이 앞 학생 기록을 이어받지 않게:
       · 주인이 다른 학생인 기록(다른 탭의 다른 로그인)은 건드리지 않는다
       · 서버가 ok 로 답한 그대로인 기록은 지운다(sendBeacon 으로만 보낸 것은 서버가 받았는지 모르므로 '보냄'이 아니다)
       · 아직 서버에 없는 내 기록은 이 학번 몫(sth-hold-학번)으로 옮긴다 — 몫 쓰기가 성공한 것을 확인한 뒤에만 원본을 지운다.
         같은 학번이 다시 로그인하면 되돌려 다시 보낸다. 쓰기에 실패하면 원본(주인 표시 포함)을 그대로 두어 다른 학생 이름으로는 보내지 않는다
       · 주인 표시가 없는 기록(로그인 없이 만든 것·이 판 이전 기록)은 서버에 올라간 것만 지우고, 나머지는 다음 로그인 때 '주인 모름 보관'으로 옮긴다 */
    park(sid, units);   /* 로그인을 지우기 전에(이 탭이 저장한 단원을 알아보게) */
    setAcc(null); if (menu && menu.parentNode) menu.parentNode.removeChild(menu); menu = null;
    var fin = false;
    function done(ok) { if (fin) return; fin = true;
      if (!ok && !MOCK) { try { window.alert("이 기기에서는 로그아웃했지만 서버에 알리지 못했습니다. 인터넷이 연결된 뒤 선생님께 알려 주세요."); } catch (e) {} }
      location.reload(); }
    setTimeout(function () { done(false); }, 8000);
    call({ action: "accLogout", t: t }).then(function (j) { done(!!(j && j.ok)); }, function () { done(false); });
  }
  /* 로그인이 끝날 때(로그아웃·서버가 '다시 로그인'이라고 한 만료) 이 기기의 단원 기록을 정리한다 — 위 설명 그대로 */
  function park(sid, units) {
    sid = sid ? String(sid) : "";
    if (!units) { units = localUnits(); syncUnits().forEach(function (u) { if (units.indexOf(u) < 0) units.push(u); }); }
    try {
      var hold = (sid && get(localStorage, HOLD + sid)) || { u: {} }; if (!hold.u) hold.u = {};
      var gone = [], moved = [];
      units.forEach(function (u) {
        var raw = localStorage.getItem("sth-" + u), q = get(localStorage, SYNC + u), ow = ownerOf(u) || TOUCHED[u] || "";
        if (!ow && sid && SEENSID === sid && (STORED[u] === SEEN || (u !== unitId() && syncUnits().indexOf(u) >= 0))) ow = sid;
        if (ow && ow !== sid) return;
        var sent = !!(raw && q && q.raw === raw && !q.b);
        if (!raw || sent) { gone.push(u); return; }
        if (ow && sid) { hold.u[u] = raw; moved.push(u); }
      });
      if (moved.length) {
        hold.at = Date.now(); var hs = JSON.stringify(hold), okw = false;
        try { localStorage.setItem(HOLD + sid, hs); okw = localStorage.getItem(HOLD + sid) === hs; } catch (x) { okw = false; }
        if (okw) gone = gone.concat(moved);
      }
      gone.forEach(function (u) { localStorage.removeItem("sth-" + u); localStorage.removeItem(SYNC + u); localStorage.removeItem(OWN + u); delete TOUCHED[u]; });
    } catch (e) {}
  }
  /* 서버가 '다시 로그인'(토큰 만료·폐기)이라고 하면: 기록을 정리하고(내 것은 몫으로) 로그인을 지운 뒤 잠근다 */
  function expired() {
    var a = acc(); park(mySid(a)); setAcc(null); lockAll();
    if (unitId()) { DEAD = true; try { location.reload(); } catch (x) {} }   /* 새로 고침 전까지 이 탭은 저장 표시·보내기를 하지 않는다 */
  }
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
  function pendingU(u) { var A = acc(), ow = ownerOf(u); if (DEAD || !A || (ow && ow !== mySid(A))) return false; var q = get(localStorage, SYNC + u); var cur = localStorage.getItem("sth-" + u); return !!(cur && (!q || q.raw !== cur)); }
  function pending() { return syncUnits().some(pendingU); }
  function flushAll(keep) { syncUnits().forEach(function (u) { flush(keep, u); }); }
  var lastSent = 0;   /* 한 반이 한꺼번에 풀 때 서버가 밀리지 않게 — 바뀐 뒤 2.5초, 그리고 앞 전송에서 15초가 지난 뒤 보낸다 */
  window.sthOnStore = function (unit) {
    if (DEAD) return;
    var A0 = acc(); if (A0 && SEEN && A0.t !== SEEN) return;   /* 이 탭이 보던 로그인이 아니면(다른 탭에서 바뀜) 아무것도 안 한다 */
    /* 이 기록의 주인 = 지금 로그인한 학생. 단 주인이 이미 다른 학생이면 바꾸지 않는다 — 저장이 실패해 남은 앞 학생 기록을
       내 이름으로 보내지 않게(그 단원은 주인 학생이 다시 로그인할 때까지 보내지 않는다) */
    if (/^sth-[\w-]{2,24}$/.test(String(unit || ""))) {
      var uo = String(unit).slice(4);
      if (A0 && mySid(A0)) { STORED[uo] = A0.t; if (!ownerOf(uo)) claim(uo, mySid(A0)); }
      else if (!A0) PRE[uo] = 1;
    }
    if (!ON || (!URL_ && !MOCK) || !A0) return; clearTimeout(timer); timer = setTimeout(flushAll, Math.max(2500, 15000 - (Date.now() - lastSent))); };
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
    if (DEAD) return;
    var A = acc(); u = u || unitId(); if (!A || !u || (SEEN && A.t !== SEEN)) return;
    /* 주인이 나인 기록만 보낸다. 주인 표시가 없는 기록은 이 탭이 지금 로그인으로 저장한 단원(STORED)이거나 단원 화면 밖 기록(rv-·STH_SYNC_EXTRA)일 때만
       먼저 내 것으로 적고, 적은 것이 확인될 때만 보낸다 — 앞 학생이 남긴 주인 없는 기록을 로그인하자마자 내 이름으로 보내지 않게 */
    var ow = ownerOf(u), mine = STORED[u] === A.t || u !== unitId();
    if (!ow && mine && localStorage.getItem("sth-" + u) && claim(u, mySid(A))) ow = mySid(A);
    if (ow !== mySid(A)) return;
    var raw = null; try { raw = localStorage.getItem("sth-" + u); } catch (e) {}
    if (!raw) return;
    var prev = get(localStorage, SYNC + u) || {}; if (prev.raw === raw) return;
    var cur = {}; try { cur = JSON.parse(raw); } catch (e) { return; }
    var old = {}; try { old = prev.raw ? JSON.parse(prev.raw) : {}; } catch (e) {}
    var now = Date.now(), ch = diff(old.s, cur.s, "s.", [], now).concat(diff(old.w, cur.w, "w.", [], now));
    var body = { action: "accSync", t: A.t, unit: u, s: cur.s || {}, w: cur.w || {}, ch: ch }; lastSent = now;
    if (keep === true && !MOCK && URL_ && navigator.sendBeacon) { try { if (navigator.sendBeacon(URL_, new Blob([JSON.stringify(body)], { type: "text/plain;charset=utf-8" }))) put(localStorage, SYNC + u, { raw: raw, at: now, b: 1 }); } catch (e) {} return; }
    call(body).then(function (j) {
      var C = acc(); if (OUT || !C || C.t !== A.t) return;   /* 로그아웃 중이거나 그사이 로그인이 바뀌었으면(다른 탭 포함) 이 답은 버린다 */
      if (j && j.ok) put(localStorage, SYNC + u, { raw: raw, at: j.at || now });
      else if (j && j.relogin) expired();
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
      var C = acc(); if (OUT || !C || C.t !== A.t) return;   /* 그사이 로그아웃했거나 다른 학생이 로그인했으면(다른 탭 포함) 받은 기록을 쓰지 않는다 */
      if (!j || !j.ok) { if (j && j.relogin) expired(); return; }
      if (j.me) { A.me = j.me; setAcc(A, !!get(localStorage, KEY)); }
      var reload = false;
      list.forEach(function (uu) {
        var srv = (j.units || {})[uu]; if (!srv || !srv.d) return;
        var ow = ownerOf(uu); if (ow && ow !== mySid(C)) return;   /* 다른 학생 기록에는 합치지 않는다 */
        if (!ow && localStorage.getItem("sth-" + uu) && STORED[uu] !== C.t) return;   /* 주인 모를 기록에는 합치지 않는다(앞 학생 기록일 수 있음) */
        var loc = {}; try { loc = JSON.parse(localStorage.getItem("sth-" + uu) || "{}"); } catch (e) {}
        var s = loc.s || {}, w = loc.w || {}, added = 0;
        Object.keys(srv.d.s || {}).forEach(function (k) { if (!(k in s)) { s[k] = srv.d.s[k]; added++; } });
        Object.keys(srv.d.w || {}).forEach(function (k) { if (!(k in w) || !String(w[k] || "").trim()) { if (String(srv.d.w[k] || "").trim()) { w[k] = srv.d.w[k]; added++; } } });
        if (!added) return;
        try { localStorage.setItem("sth-" + uu, JSON.stringify({ s: s, w: w })); claim(uu, mySid(C)); } catch (e) {}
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

  function boot() { if (!ON || window.STH_ACC_NOUI) return; paint(); lockAll(); setTimeout(function () { pullNow(false); var p = classPanel(); if (acc() && p && !p.closest(".tab-panel").hidden) loadClass(); }, 600); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
