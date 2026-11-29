/* =========================================================================
   science-teacher-hub 공용 스크립트 — 정본 (v2)
   저장소 12곳에 흩어져 있던 theme.js 두 버전을 하나로 합침.

   바뀐 것 하나: setupCanvas 가 캔버스를 900px에 고정하지 않고
   컨테이너 폭에 맞춰 줄어들게 한다. 그리기 좌표계는 그대로 900 기준이라
   44개 단원의 그리기 코드는 한 줄도 고치지 않아도 된다.
   ========================================================================= */
/* ---------- 공유 뒷단(Apps Script) 요청 길 — window.sthNet : 학생이 서버 답을 기다리지 않게 ----------
   뒷단이 느리거나(2~10초) 멈춰도 수업 화면은 막히지 않아야 한다. 요청 모양(주소·action·칸)은 예전 그대로다.
   · 올리기 send(열쇠, 본문): 이 기기의 보내기 줄(localStorage 'sth-outbox')에 먼저 넣고 바로 돌아온다 → 화면은 '저장됨 · 보내는 중'.
     같은 열쇠(예: post|반|별명|단원)는 마지막 상태 하나만 남는다 — 뒷단이 학생·단원마다 한 줄을 덮어쓰므로 최신 것만 보내면 된다.
     연결이 안 되면 줄에 남겨 두고 다음에 쪽을 열 때 · 다시 연결될 때 · 잠시 뒤(15초→45초→2분→5분) 다시 보낸다.
     '많습니다/잠시 뒤'(뒷단이 바쁨)는 조금 기다렸다 다시, 그 밖의 거절(반 코드·다시 로그인 등)은 줄에서 빼고 까닭을 알린다.
     로그인 토큰은 줄에 적지 않는다 — 보내는 순간의 로그인에서 붙인다(로그아웃했으면 빈칸 → 뒷단이 거절한다).
   · 받기 read(열쇠, 요청, 받으면, 못 받으면): 마지막으로 받은 것(localStorage 'sth-netc-…')을 먼저 주고(stale), 새로 받으면 다시 준다.
   · 상태는 window 의 'sth-net' 이벤트({ key, st: wait|sending|retry|ok|bad, info })와 status(열쇠)로 알 수 있다. */
(function () {
  "use strict";
  if (window.sthNet) return;
  var QK = "sth-outbox", SK = "sth-outbox-st", CK = "sth-netc-", CIDX = "sth-netc-idx", POST_MS = 25000, GET_MS = 20000, CMAX = 40;
  var BACK = [15e3, 45e3, 12e4, 3e5], BUSY = /많습니다|잠시 뒤/, MEM = null;
  function jget(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function jput(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function url() { var u = String(window.STH_SHARE_URL || "").trim(), h = window.STH_SHARE_HOSTS; if (u && h && h.length && h.indexOf(location.hostname) < 0) u = ""; return u; }
  function tokFor(n) { var A = window.sthAccount; return A && A.tokFor ? A.tokFor(n) || "" : ""; }
  function emit(key, st, info) { try { window.dispatchEvent(new CustomEvent("sth-net", { detail: { key: key, st: st, info: info || {} } })); } catch (e) {} }
  /* 시간 제한이 있는 fetch — 서버가 답을 안 하면 POST 25초·GET 20초 뒤 포기한다(화면은 처음부터 기다리지 않는다) */
  function timed(u, init, ms) {
    var ctl = window.AbortController ? new AbortController() : null;
    if (ctl) init.signal = ctl.signal;
    return new Promise(function (ok, no) {
      var tm = setTimeout(function () { if (ctl) ctl.abort(); no(new Error("응답이 늦습니다")); }, ms);
      fetch(u, init).then(function (r) { if (!r.ok) throw new Error("서버 " + r.status); return r.json(); })
        .then(function (j) { clearTimeout(tm); ok(j); }, function (e) { clearTimeout(tm); no(e && e.name === "AbortError" ? new Error("응답이 늦습니다") : e); });
    });
  }
  function post(b, ms) { var u = url(); if (!u) return Promise.reject(new Error("공유가 꺼져 있습니다")); return timed(u, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(b) }, ms || POST_MS); }
  function getQ(qs) { var u = url(); if (!u) return Promise.reject(new Error("공유가 꺼져 있습니다")); return timed(u + qs, {}, GET_MS); }
  function withTok(b) { b = JSON.parse(JSON.stringify(b)); if ("t" in b) b.t = tokFor(b.nick); return b; }

  /* ---- 보내기 줄 ---- */
  function q() { var o = MEM || jget(QK); return o && typeof o === "object" ? o : {}; }
  function save(Q) { if (jput(QK, Q)) MEM = null; else MEM = Q; }   /* 저장이 막힌 기기: 이 쪽이 열려 있는 동안만 기억 */
  function stAll() { var a = jget(SK); return a && typeof a === "object" ? a : {}; }
  function setSt(key, s) {
    var a = stAll(); if (s) a[key] = s; else delete a[key];
    var ks = Object.keys(a); if (ks.length > 80) ks.sort(function (x, y) { return (a[x].at || 0) - (a[y].at || 0); }).slice(0, ks.length - 80).forEach(function (k) { delete a[k]; });
    jput(SK, a);
  }
  var waiters = {};
  function send(key, body) {
    var b = JSON.parse(JSON.stringify(body)); if ("t" in b) b.t = "";   /* 토큰 자리는 비워 두고 보낼 때 채운다 */
    var Q = q(), now = Date.now(); Q[key] = { b: b, at: now, n: 0, nx: 0, v: ((Q[key] && Q[key].v) || 0) + 1 }; save(Q);
    setSt(key, { s: "wait", at: now }); emit(key, "wait");
    var p = new Promise(function (ok, no) { (waiters[key] = waiters[key] || []).push({ ok: ok, no: no }); });
    p.catch(function () {});
    kick(0);
    return p;
  }
  var running = false, timer = null;
  function kick(ms) { clearTimeout(timer); timer = setTimeout(run, ms || 0); }
  function due() { var Q = q(), now = Date.now(); return Object.keys(Q).filter(function (k) { return (Q[k].nx || 0) <= now; }).sort(function (a, b) { return Q[a].at - Q[b].at; }); }
  function schedule() { var Q = q(), ks = Object.keys(Q); if (!ks.length) return; var nx = Math.min.apply(null, ks.map(function (k) { return Q[k].nx || 0; })); kick(Math.max(1000, nx - Date.now())); }
  function run() {
    if (running || !url()) return;
    if (navigator.onLine === false) return;   /* 'online' 이벤트가 다시 깨운다 */
    var go = function () {
      return new Promise(function (done) {
        (function next() {
          var ks = due(); if (!ks.length || !url()) { done(); return; }
          one(ks[0]).then(next, next);
        })();
      });
    };
    running = true;
    /* 탭 두 개가 같은 줄을 한꺼번에 보내지 않게(되는 브라우저에서만) */
    var p = navigator.locks && navigator.locks.request ? navigator.locks.request("sth-outbox", { ifAvailable: true }, function (lk) { return lk ? go() : null; }) : go();
    Promise.resolve(p).then(function () { running = false; schedule(); }, function () { running = false; schedule(); });
  }
  function one(key) {
    var Q = q(), it = Q[key]; if (!it) return Promise.resolve();
    var b = withTok(it.b), v = it.v;
    emit(key, "sending", { tries: it.n || 0 });
    /* 궁금한 것 남기기(qAdd)만 뒷단이 덮어쓰지 않고 한 줄을 더한다. 앞서 보낸 것의 답을 못 받았으면(연결 끊김)
       다시 보내기 전에 목록(qList)에서 내 같은 글이 이미 있는지 보고, 있으면 보낸 것으로 친다 — 같은 질문이 두 번 생기지 않게 */
    var pre = b.action === "qAdd" && it.n > 0
      ? post({ action: "qList", cls: b.cls, nick: b.nick, t: b.t, unit: b.unit }).then(function (j) {
          var tx = String(b.text || "").replace(/\s+/g, " ").trim().slice(0, 160);
          return j && j.ok && (j.items || []).some(function (x) { return x && x.mine && String(x.text) === tx; }) ? j : null;
        }, function () { return null; })
      : Promise.resolve(null);
    return pre.then(function (hit) { return hit || post(b); }).then(function (j) {
      if (j && j.ok) return finish(key, v, "ok", j);
      var e = (j && j.error) || "오류";
      if (BUSY.test(e)) return later(key, v, (it.busy || 0) < 3 ? 1500 + Math.random() * 3500 : null, e, true);
      return finish(key, v, "bad", j, e);   /* 뒷단이 거절 — 같은 것을 다시 보내도 같은 답이다 */
    }, function (err) { return later(key, v, null, (err && err.message) || "연결 안 됨"); });
  }
  function finish(key, v, s, j, e) {
    var Q = q(), it = Q[key];
    if (it && it.v !== v) return;   /* 그사이 새 상태가 들어왔다 — 그것을 이어서 보낸다 */
    if (it) { delete Q[key]; save(Q); }
    setSt(key, { s: s, at: Date.now(), e: e || "" });
    emit(key, s, { j: j, error: e || "" });
    var w = waiters[key] || []; delete waiters[key];
    w.forEach(function (x) { if (s === "ok") x.ok(j); else { var er = new Error(e || "오류"); er.hard = true; er.j = j; x.no(er); } });
  }
  function later(key, v, ms, e, busy) {
    var Q = q(), it = Q[key]; if (!it) return;
    if (it.v === v) {
      if (busy) it.busy = (it.busy || 0) + 1; else it.n = (it.n || 0) + 1;
      it.nx = Date.now() + (ms != null ? ms : BACK[Math.min(BACK.length - 1, Math.max(0, (it.n || 1) - 1))]); it.e = e; save(Q);
    }
    setSt(key, { s: "wait", at: it.at, e: e });
    emit(key, "retry", { error: e, busy: !!busy });
  }
  function status(key) {
    var it = q()[key], s = stAll()[key];
    if (it) return { s: "wait", at: it.at, e: it.e || "", tries: it.n || 0 };
    return s && s.s !== "wait" ? s : null;
  }
  /* 로그아웃할 때: 그 학생 이름으로 남은 것을 마지막으로 한 번 보내고(sendBeacon, 답은 못 받는다) 줄·받아 둔 것에서 지운다 — 함께 쓰는 기기용 */
  function forgetUser(nick, beacon) {
    if (!nick) return;
    var Q = q(), u = url();
    Object.keys(Q).forEach(function (k) {
      if (!Q[k].b || Q[k].b.nick !== nick) return;
      if (beacon && u && navigator.sendBeacon) { try { navigator.sendBeacon(u, new Blob([JSON.stringify(withTok(Q[k].b))], { type: "text/plain;charset=utf-8" })); } catch (e) {} }
      delete Q[k]; setSt(k, null);
    });
    save(Q);
    var idx = jget(CIDX) || {};
    Object.keys(idx).forEach(function (ck) { if (ck.split("|").indexOf(nick) >= 0) { jput(CK + ck, null); delete idx[ck]; } });
    jput(CIDX, idx);
  }

  /* ---- 받기: 받아 둔 것 먼저, 새로 받으면 바꾸기 ---- */
  var inflight = {};
  function cached(ck) { var c = jget(CK + ck); return c && c.j ? c : null; }
  function keep(ck, j) {
    var idx = jget(CIDX) || {}, now = Date.now(); idx[ck] = now;
    var ks = Object.keys(idx).sort(function (a, b) { return idx[a] - idx[b]; });
    while (ks.length > CMAX) { var o = ks.shift(); jput(CK + o, null); delete idx[o]; }
    if (!jput(CK + ck, { at: now, j: j })) {   /* 자리가 모자라면 오래된 것 절반을 비우고 한 번 더 */
      ks.slice(0, Math.ceil(ks.length / 2)).forEach(function (o) { if (o !== ck) { jput(CK + o, null); delete idx[o]; } });
      if (!jput(CK + ck, { at: now, j: j })) delete idx[ck];
    }
    jput(CIDX, idx);
  }
  /* req = { get: "?action=…" } 또는 { post: 본문(t 는 보낼 때 채움) }. 받으면 onData(j, { at, stale }) — 받아 둔 것이면 stale: true */
  function read(ck, req, onData, onFail) {
    var c = cached(ck);
    if (c && onData) { try { onData(c.j, { at: c.at, stale: true }); } catch (e) { if (window.console) console.error(e); } }
    if (!url()) { if (onFail) onFail(new Error("공유가 꺼져 있습니다"), c); return c; }
    var p = inflight[ck];
    if (!p) {
      p = inflight[ck] = (req.post ? post(withTok(req.post), GET_MS) : getQ(req.get));
      p.then(function () { delete inflight[ck]; }, function () { delete inflight[ck]; });
    }
    p.then(function (j) {
      if (!j || !j.ok) { if (onFail) onFail(new Error((j && j.error) || "오류"), c, j); return; }
      keep(ck, j); if (onData) onData(j, { at: Date.now(), stale: false });
    }, function (e) { if (onFail) onFail(e, c); });
    return c;
  }
  function ago(at) {
    var s = Math.max(0, Math.round((Date.now() - (+at || 0)) / 1000));
    return s < 45 ? "방금" : s < 3600 ? Math.max(1, Math.round(s / 60)) + "분 전" : s < 86400 ? Math.round(s / 3600) + "시간 전" : Math.round(s / 86400) + "일 전";
  }

  /* 보내기 상태 → 학생에게 보일 한 줄 */
  function say(s, okText, d) {
    if (d && d.st === "retry" && d.info && d.info.busy) return "✓ 저장됨 · 친구들이 한꺼번에 올리는 중이라 잠깐 뒤에 보냅니다";
    if (!s) return "";
    if (s.s === "wait") return s.e ? "✓ 이 기기에 저장됨 · 연결되면 저절로 보냅니다" : "✓ 저장됨 · 보내는 중…";
    if (s.s === "ok") return "✓ " + (okText || "보냈습니다") + " (" + ago(s.at) + ")";
    return "보내지 못했습니다 (" + (s.e || "오류") + ")";
  }
  /* 한 열쇠(또는 열쇠를 고르는 함수)의 상태가 바뀔 때마다 fn(상태, 이벤트 내용). 돌려주는 함수를 부르면 그만 듣는다 */
  function watch(key, fn) {
    var h = function (ev) { var d = ev.detail || {}; if (typeof key === "function" ? key(d.key) : d.key === key) fn(status(d.key) || { s: d.st, at: Date.now(), e: (d.info && d.info.error) || "" }, d); };
    window.addEventListener("sth-net", h);
    return function () { window.removeEventListener("sth-net", h); };
  }

  window.sthNet = { send: send, status: status, read: read, cached: cached, ago: ago, url: url, forgetUser: forgetUser, say: say, watch: watch,
    pending: function (pre) { return Object.keys(q()).filter(function (k) { return !pre || k.indexOf(pre) === 0; }).length; },
    /* 아직 보내지 못한 것(토큰 자리는 빈칸) — 화면에 '보내는 중'으로 먼저 보여 주는 데 쓴다 */
    items: function (pre) { var Q = q(); return Object.keys(Q).filter(function (k) { return !pre || k.indexOf(pre) === 0; }).map(function (k) { return { key: k, b: Q[k].b, at: Q[k].at }; }); },
    flush: function () { var Q = q(); Object.keys(Q).forEach(function (k) { Q[k].nx = 0; }); save(Q); kick(0); },
    /* 바로 답이 필요한 요청(로그인 등)도 같은 시간 제한으로 */
    post: post, get: getQ };
  /* 다음에 쪽을 열 때(쪽이 다 그려진 뒤 조금 있다가) · 다시 연결될 때 · 화면에 돌아왔을 때 남은 것을 보낸다 */
  function boot() { setTimeout(function () { if (Object.keys(q()).length) window.sthNet.flush(); }, 1500); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.addEventListener("online", function () { window.sthNet.flush(); });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && Object.keys(q()).length) kick(300); });
})();

(function () {
  "use strict";
  var root = document.documentElement;

  /* ---------- 학생 화면은 이 단원만 ----------
     학생에게는 단원 밖으로 나가는 길(‘← 과목’ 링크, 과목의 단원 목록, 허브, 교사용 안내)을 보이지 않는다.
     교사 허브를 한 번 연 기기(sth-teacher=1)와 교사 미리 보기 주소(?open=1)에서만 보인다.
     CSS 가 기본으로 숨겨 두고, 교사 기기이면 <html class="sth-teacher"> 로 다시 보이게 한다. */
  var TEACHER = false;
  try { TEACHER = localStorage.getItem("sth-teacher") === "1"; } catch (e) {}
  if (/[?&]open=1/.test(location.search)) TEACHER = true;
  window.STH_TEACHER = TEACHER;
  if (TEACHER) root.classList.add("sth-teacher");
  /* 과목 전체 QR(주소 끝 ?all=1)로 들어온 학생: 그 과목의 단원 목록을 보고, 단원 안에서 ‘← 과목’ 으로 목록에 돌아올 수 있다.
     같은 탭(sessionStorage) 동안만. 단원 QR·소단원 QR 로 들어온 학생은 지금처럼 그 단원만 본다. */
  var SUBJ = (/^\/[^\/]+\//.exec(location.pathname) || ["/"])[0], ALL = /[?&]all=1/.test(location.search);
  try { if (ALL) sessionStorage.setItem("sth-all", SUBJ); ALL = sessionStorage.getItem("sth-all") === SUBJ; } catch (e) {}
  window.STH_ALL = ALL;
  if (ALL && !TEACHER) root.classList.add("sth-all");
  /* 과목 전체 QR 학생은 그 과목 밖으로 나가지 못한다: 과목 밖(다른 과목·상위 과목 모음·허브)으로 가는 링크는 숨기고,
     단원의 ‘← 과목’ 은 이 과목 단원 목록으로 돌린다. 바깥 누리집(자료·시뮬레이션) 링크는 그대로 둔다. */
  if (ALL && !TEACHER) {
    var fence = function () {
      Array.prototype.forEach.call(document.querySelectorAll("a[href]"), function (a) {
        var u; try { u = new URL(a.getAttribute("href"), location.href); } catch (e) { return; }
        var ours = u.host === location.host || u.host === "wmfsljy-coder.github.io";
        if (!ours || u.pathname.indexOf(SUBJ) === 0) return;
        if (a.classList.contains("home") && !a.classList.contains("hub")) { a.href = SUBJ; a.textContent = "← 단원 목록"; return; }
        a.style.display = "none"; a.setAttribute("aria-hidden", "true");
        var box = a.closest(".back-link"); if (box) box.style.display = "none";
      });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fence); else fence();
    window.addEventListener("load", fence);
  }
  /* 과목 첫 화면(단원 카드 목록)은 교사용: 학생에게는 안내만 남긴다 */
  (function () {
    function gate() {
      if (TEACHER || ALL || !document.querySelector("a.unit-card") || document.querySelector(".gate-note")) return;
      Array.prototype.forEach.call(document.body.children, function (c) { if (!c.classList.contains("theme-toggle") && c.tagName !== "SCRIPT") c.style.display = "none"; });
      var n = document.createElement("div"); n.className = "gate-note";
      n.innerHTML = "<div class='gate-card'><div class='eyebrow'>학생 안내</div><h1 class='display'>선생님이 알려 준 단원 주소로 들어가세요</h1>"
        + "<p>이 화면은 선생님이 수업할 단원을 고르는 곳이에요. 수업 시간에 받은 단원 주소(링크)로 들어가면 바로 시작할 수 있어요.</p></div>";
      document.body.insertBefore(n, document.body.firstChild);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", gate); else gate();
  })();

  /* ---------- 테마 ---------- */
  var STORE = "sth-theme";
  function saved() {
    try { return localStorage.getItem(STORE); } catch (e) { return null; }
  }
  function persist(v) {
    try { localStorage.setItem(STORE, v); } catch (e) { /* 시크릿 모드 등 */ }
  }
  function current() {
    var attr = root.getAttribute("data-theme");
    if (attr) return attr;
    return (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
  }
  function label(mode) { return mode === "dark" ? "라이트 모드" : "다크 모드"; }

  var pref = saved();
  if (pref === "dark" || pref === "light") root.setAttribute("data-theme", pref);

  var themeBtn = document.getElementById("themeToggle");
  if (themeBtn) {
    themeBtn.textContent = label(current());
    themeBtn.addEventListener("click", function () {
      var next = current() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      persist(next);
      themeBtn.textContent = label(next);
      redrawAll();
      window.dispatchEvent(new Event("theme-changed"));
    });
  }
  if (window.matchMedia) {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    var onScheme = function () {
      if (root.getAttribute("data-theme")) return;   // 사용자가 직접 고른 값은 건드리지 않는다
      if (themeBtn) themeBtn.textContent = label(current());
      redrawAll();
      window.dispatchEvent(new Event("theme-changed"));
    };
    if (mq.addEventListener) mq.addEventListener("change", onScheme);
    else if (mq.addListener) mq.addListener(onScheme);
  }

  /* ---------- 허브로 돌아가는 길 ----------
     단원 페이지의 .brand 안 '← 과목' 링크 앞에 허브 링크를 하나 넣는다.
     44개 단원이 각자 마크업을 고칠 필요 없이 여기서 한 번에 붙는다. */
  (function () {
    var brand = document.querySelector(".rail .brand");
    if (!brand || brand.querySelector("a.hub")) return;
    /* 학생 기기에서는 과목 밖으로 나가는 길을 만들지 않는다. 교사 허브를 연 적이 있는 기기에서만 보인다. */
    if (!TEACHER) return;
    var a = document.createElement("a");
    a.className = "home hub";
    a.href = "https://wmfsljy-coder.github.io/science-teacher-hub-qtrqwc/";
    a.textContent = "← 허브";
    a.style.marginRight = "10px";
    var home = brand.querySelector("a.home");
    if (home) brand.insertBefore(a, home);
    else brand.insertBefore(a, brand.firstChild);
  })();

  /* ---------- 탭 ---------- */
  var tabBtns = document.querySelectorAll(".tab-btn");
  var panels = document.querySelectorAll(".tab-panel");
  tabBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var idx = btn.getAttribute("data-tab");
      tabBtns.forEach(function (b) { b.classList.toggle("active", b === btn); });
      panels.forEach(function (p) { p.hidden = p.getAttribute("data-panel") !== idx; });
      window.dispatchEvent(new CustomEvent("tab-shown", { detail: idx }));
    });
  });

  /* ---------- 탭 접근성 · 휴대폰 탭 줄 (sth-a11y-v1) ----------
     탭 단추를 .tab-strip(role=tablist) 하나로 묶는다. 넓은 화면에서는 예전처럼 세로로 쌓이고,
     휴대폰(780px 이하)에서는 과목·단원 이름 줄 아래에 탭만 가로로 밀린다(제목·‘← 과목’이 밀려 사라지지 않게).
     role=tab/tabpanel, aria-selected 를 늘 맞추고, 화살표·Home·End 로 탭을 옮길 수 있다.
     다른 부품(precheck·scope·quiz)이 탭을 더하거나 active 를 바꿔도 지켜보다가 다시 맞춘다. */
  (function () {
    var rail = document.querySelector(".rail");
    var first = rail && rail.querySelector(":scope > .tab-btn");
    if (!rail || !first) return;
    var strip = document.createElement("div");
    strip.className = "tab-strip"; strip.setAttribute("role", "tablist"); strip.setAttribute("aria-label", "단원 차례");
    rail.insertBefore(strip, first);
    Array.prototype.forEach.call(rail.querySelectorAll(":scope > .tab-btn"), function (b) { strip.appendChild(b); });
    var mq = window.matchMedia ? window.matchMedia("(max-width: 780px)") : null;
    function orient() { strip.setAttribute("aria-orientation", mq && mq.matches ? "horizontal" : "vertical"); }
    orient(); if (mq) { if (mq.addEventListener) mq.addEventListener("change", orient); else if (mq.addListener) mq.addListener(orient); }
    function reveal(b) {
      if (strip.scrollWidth <= strip.clientWidth + 2) return;
      var sr = strip.getBoundingClientRect(), br = b.getBoundingClientRect();
      if (br.left < sr.left) strip.scrollLeft -= sr.left - br.left + 16;
      else if (br.right > sr.right) strip.scrollLeft += br.right - sr.right + 16;
    }
    var last = null, queued = false;
    function sync() {
      queued = false;
      var btns = strip.querySelectorAll(".tab-btn"), on1 = null;
      Array.prototype.forEach.call(btns, function (b) {
        var k = b.getAttribute("data-tab");
        b.setAttribute("role", "tab");
        if (!b.id && k != null) b.id = "sth-tab-" + k;
        var p = k == null ? null : document.querySelector('.tab-panel[data-panel="' + k + '"]');
        if (p) {
          if (!p.id) p.id = "sth-panel-" + k;
          p.setAttribute("role", "tabpanel"); p.setAttribute("aria-labelledby", b.id);
          b.setAttribute("aria-controls", p.id);
        }
        var on = b.classList.contains("active");
        b.setAttribute("aria-selected", on ? "true" : "false");
        b.tabIndex = on ? 0 : -1;
        if (on && !on1) on1 = b;
      });
      if (!on1 && btns[0]) btns[0].tabIndex = 0;
      if (on1 && on1 !== last) { last = on1; reveal(on1); }
    }
    function later() { if (!queued) { queued = true; Promise.resolve().then(sync); } }
    sync();
    if (window.MutationObserver) new MutationObserver(later).observe(strip, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    strip.addEventListener("keydown", function (e) {
      var b = e.target.closest ? e.target.closest(".tab-btn") : null;
      if (!b || e.altKey || e.ctrlKey || e.metaKey) return;
      var list = Array.prototype.filter.call(strip.querySelectorAll(".tab-btn"), function (x) { return x === b || x.offsetParent !== null; });
      var i = list.indexOf(b), j = -1;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % list.length;
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + list.length) % list.length;
      else if (e.key === "Home") j = 0;
      else if (e.key === "End") j = list.length - 1;
      if (j < 0) return;
      e.preventDefault();
      list[j].focus();
      if (!list[j].classList.contains("scope-off")) list[j].click();   /* 범위 밖 탭은 초점만(누르면 범위를 풀고 그쪽으로 간다) */
    });
  })();

  /* ---------- 슬라이더 이름표 ----------
     단원 페이지의 <div class="ctrl-label">이름<span class="val">값</span></div> 바로 다음 슬라이더를
     aria-labelledby 로 잇고(이름만), 값 글(.val)은 aria-valuetext 로 읽어 준다. 버튼 묶음(.seg)은 role=group 으로 이름을 붙이고
     켜진 단추에 aria-pressed 를 맞춘다. 나중에 생기는 실험실·탐구 슬라이더도 따라 붙인다. */
  (function () {
    var seq = 0;
    function labelEl(r) {
      var p = r.previousElementSibling;
      if (p && p.classList.contains("ctrl-label")) return p;
      var g = r.parentNode;
      if (g && g.querySelector) { var c = g.querySelector(":scope > .ctrl-label"); if (c) return c; }
      return null;
    }
    function nameOf(lab) {
      var val = lab.querySelector(":scope > .val");
      if (!val) { if (!lab.id) lab.id = "sth-lbl-" + (++seq); return { id: lab.id, val: null }; }
      var n = lab.querySelector(":scope > .sth-lbl");
      if (!n) {
        n = document.createElement("span"); n.className = "sth-lbl"; n.id = "sth-lbl-" + (++seq);
        Array.prototype.slice.call(lab.childNodes).forEach(function (x) { if (x !== val) n.appendChild(x); });
        lab.insertBefore(n, val);
      }
      return { id: n.id, val: val };
    }
    function vt(r, val) { var s = (val.textContent || "").trim(); if (s) r.setAttribute("aria-valuetext", s); else r.removeAttribute("aria-valuetext"); }
    function scan() {
      Array.prototype.forEach.call(document.querySelectorAll("input[type=range]:not([data-sth-l])"), function (r) {
        r.setAttribute("data-sth-l", "1");
        if (r.hasAttribute("aria-label") || r.hasAttribute("aria-labelledby") || (r.labels && r.labels.length)) return;
        var lab = labelEl(r);
        if (lab) {
          var nm = nameOf(lab);
          r.setAttribute("aria-labelledby", nm.id);
          if (nm.val) {
            var val = nm.val; vt(r, val);
            r.addEventListener("input", function () { setTimeout(function () { vt(r, val); }, 0); });
            r.addEventListener("change", function () { setTimeout(function () { vt(r, val); }, 0); });
          }
        } else if (r.id) {
          var l2 = document.querySelector('label[for="' + r.id + '"]');
          if (!l2 && r.previousElementSibling && r.previousElementSibling.tagName === "LABEL") { l2 = r.previousElementSibling; }
          if (l2) { if (!l2.id) l2.id = "sth-lbl-" + (++seq); r.setAttribute("aria-labelledby", l2.id); }
        }
      });
      Array.prototype.forEach.call(document.querySelectorAll(".seg:not([data-sth-l])"), function (g) {
        g.setAttribute("data-sth-l", "1");
        if (!g.hasAttribute("role")) g.setAttribute("role", "group");
        var lab = g.previousElementSibling;
        if (lab && lab.classList.contains("ctrl-label") && !g.hasAttribute("aria-labelledby")) { var nm = nameOf(lab); g.setAttribute("aria-labelledby", nm.id); }
        function press() { Array.prototype.forEach.call(g.querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", b.classList.contains("on") ? "true" : "false"); }); }
        press();
        if (window.MutationObserver) new MutationObserver(press).observe(g, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
      });
    }
    var timer = 0;
    function later() { if (!timer) timer = setTimeout(function () { timer = 0; scan(); }, 150); }
    function start() {
      scan();
      if (window.MutationObserver && document.body) new MutationObserver(function (ms) {
        for (var i = 0; i < ms.length; i++) if (ms[i].addedNodes.length) { later(); return; }
      }).observe(document.body, { childList: true, subtree: true });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
    window.addEventListener("load", later);
  })();

  /* ---------- 유틸 ---------- */
  /* 그림 색: 이야기 단원(.episode 가 있는 쪽)의 캔버스는 어두운 '무대' 색(theme.css 의 .sth-stage)으로 그린다.
     화면 글자 색이 필요하면 cssVarPage 를 쓴다. 무대를 끄려면 <html data-stage="off"> */
  var stageEl = null;
  window.cssVarPage = function (name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  };
  var studioEl = null;
  window.cssVarStudio = function (name) {
    if (!studioEl && document.body) { studioEl = document.createElement("div"); studioEl.className = "sth-studio"; studioEl.hidden = true; document.body.appendChild(studioEl); }
    var v = studioEl ? getComputedStyle(studioEl).getPropertyValue(name).trim() : "";
    return v || window.cssVarPage(name);
  };
  window.cssVar = function (name) {
    if (stageEl === null) {
      stageEl = false;
      if (document.body && document.querySelector(".episode") && document.documentElement.getAttribute("data-stage") !== "off") {
        stageEl = document.createElement("div"); stageEl.className = "sth-stage"; stageEl.hidden = true;
        document.body.appendChild(stageEl);
      }
    }
    var v = stageEl ? getComputedStyle(stageEl).getPropertyValue(name).trim() : "";
    return v || window.cssVarPage(name);
  };

  /* ---------- 캔버스 ----------------------------------------------------
     예전 방식은 canvas.style.width 를 900px 로 못박아, 폰에서 그림의 3분의 2가
     화면 밖으로 나갔다. 이제는 표시 크기를 CSS(100%)에 맡기고,
     내부 픽셀 버퍼만 900×H(×화면배율)로 유지한다.
       · 그리기 코드는 계속 가로 900 좌표계를 쓰면 된다
       · 창 크기가 바뀌어도 다시 그릴 필요가 없다 (브라우저가 축소해 준다)
       · 마우스/터치 좌표 변환에 쓰는 canvas._w, canvas._h 도 그대로 유지
     한 번만 그리는 화면에서 테마 전환에도 색을 따라가게 하려면
     canvas._redraw = 그리기함수  로 등록해 두면 된다. --------------------- */
  var canvases = [];

  /* 그림에 쓴 글자를 적어 둔다(휴대폰의 ‘그림 속 글자 크게 읽기’ 칸이 읽는다). 한 번 그릴 때 쓴 글자를 한 묶음으로 본다 */
  function hookText(canvas, ctx) {
    var orig = ctx.fillText, batch = null;
    ctx.fillText = function (t, x, y, m) {
      var s = String(t).trim();
      if (s) {
        if (!batch) { batch = []; var b = batch; Promise.resolve().then(function () { batch = null; canvas._texts = b; if (canvas._onText) canvas._onText(); }); }
        var tr = ctx.getTransform(), k = canvas.width / canvas._w;
        batch.push({ s: s, x: (tr.a * x + tr.c * y + tr.e) / k, y: (tr.b * x + tr.d * y + tr.f) / k });
      }
      return m === undefined ? orig.call(ctx, t, x, y) : orig.call(ctx, t, x, y, m);
    };
  }

  /* 휴대폰 글자 키우기 — 가로 900 좌표 그림이 338px 쯤으로 줄면 12px 글자가 4.5px 가 된다.
     그림이 실제로 보이는 폭(CSS 폭)을 보고, 16px 보다 작은 글자를 최대 1.35배까지 키워 그린다(넓은 화면·크게 보기에서는 그대로).
     그림 좌표는 그대로라 그리기 코드는 고치지 않는다. 글자 폭을 measureText 로 재는 코드는 키운 크기로 잰다.
     끄려면 <html data-cvtext="off"> */
  var FONT_D = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "font");
  var TEXT_MAX = 1.35, TEXT_MIN_CSS = 7.5, TEXT_UNDER = 16;
  function cssWidthOf(canvas) {
    var w = canvas.getBoundingClientRect ? canvas.getBoundingClientRect().width : 0;
    if (!w) { var m = document.querySelector("main"); w = m ? m.clientWidth - 36 : 0; }
    if (!w) w = (window.innerWidth || 900) - 40;
    return w;
  }
  function textK(canvas) {
    if (root.getAttribute("data-cvtext") === "off" || /[?&]cvtext=off/.test(location.search) || !canvas._w) return 1;
    var s = Math.min(1, cssWidthOf(canvas) / canvas._w);        /* 화면에 보이는 배율 */
    if (s >= 0.66) return 1;
    return s;
  }
  function boostText(canvas, ctx) {
    if (!FONT_D || !FONT_D.set || !FONT_D.get) return;
    canvas._tk = textK(canvas);
    try {
      Object.defineProperty(ctx, "font", {
        configurable: true,
        get: function () { return FONT_D.get.call(ctx); },
        set: function (v) {
          var s = canvas._tk || 1;
          if (s < 1) v = String(v).replace(/(\d+(?:\.\d+)?)px/, function (m0, n) {
            n = +n; if (!(n > 0) || n >= TEXT_UNDER) return m0;
            var want = Math.max(n, Math.min(TEXT_MIN_CSS / s, n * TEXT_MAX, TEXT_UNDER + 2));
            return (Math.round(want * 10) / 10) + "px";
          });
          FONT_D.set.call(ctx, v);
        }
      });
    } catch (e) {}
  }
  var tkTimer = 0;
  function retext() {
    tkTimer = 0;
    var any = false;
    for (var i = 0; i < canvases.length; i++) { var c = canvases[i], k = textK(c); if (c.getBoundingClientRect().width && Math.abs(k - (c._tk || 1)) > 0.02) { c._tk = k; any = true; } }
    if (any) redrawAll();
  }
  window.addEventListener("resize", function () { if (!tkTimer) tkTimer = setTimeout(retext, 250); });
  window.addEventListener("tab-shown", function () { setTimeout(retext, 60); });
  window.sthRetext = retext;

  window.setupCanvas = function (canvas) {
    var ctx = canvas.getContext("2d");
    if (canvas._dprSet) return ctx;

    var W = canvas.width, H = canvas.height;          // 논리 좌표계 (지금까지의 900×H)
    var dpr = 2;   // 늘 2배로 그린다 — 크게 보기(교실 화면 1배율 포함)에서도 선명하게. 3배율 휴대폰도 2배로 묶어 메모리를 아낀다

    canvas.style.width = "100%";                      // 표시 크기는 컨테이너가 정한다
    canvas.style.height = "auto";
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.scale(dpr, dpr);

    canvas._dprSet = true;
    /* 화면 읽기 프로그램용: 그림이라는 것과 무엇의 그림인지, 수치는 아래 글에도 나온다는 것을 알린다 */
    if (!canvas.hasAttribute("role")) {
      canvas.setAttribute("role", "img");
      if (!canvas.hasAttribute("aria-label")) {
        var sc = canvas.closest ? canvas.closest("[data-title], .lab-case, .tab-panel") : null, nm = "";
        if (sc) nm = sc.getAttribute("data-title") || ((sc.querySelector("h3, h2") || {}).textContent || "");
        canvas.setAttribute("aria-label", (nm ? nm + " — " : "") + "조작에 따라 바뀌는 그림. 수치와 판정은 그림 아래 글로도 나옵니다.");
      }
    }
    canvas._w = W;
    canvas._h = H;
    canvases.push(canvas);
    boostText(canvas, ctx);
    hookText(canvas, ctx);
    if (window.sthAddBig) setTimeout(function () { window.sthAddBig(canvas); }, 0);
    return ctx;
  };

  /* 판정·안내 칸이 바뀌면 읽어 주도록 */
  function liveRegions() {
    Array.prototype.forEach.call(document.querySelectorAll("[id$='-info'], .mission, .lab-verdict, .why"), function (e) {
      if (!e.hasAttribute("aria-live")) e.setAttribute("aria-live", "polite");
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(liveRegions, 0); });
  else setTimeout(liveRegions, 0);
  window.addEventListener("load", function () { setTimeout(liveRegions, 300); });

  function redrawAll() {
    for (var i = 0; i < canvases.length; i++) {
      if (typeof canvases[i]._redraw === "function") canvases[i]._redraw();
    }
  }
  window.redrawCanvases = redrawAll;

  /* ---------- 그리기 도우미 ---------- */
  window.drawArrow = function (ctx, x1, y1, x2, y2, head) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    var ang = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(ang - 0.45), y2 - head * Math.sin(ang - 0.45));
    ctx.lineTo(x2 - head * Math.cos(ang + 0.45), y2 - head * Math.sin(ang + 0.45));
    ctx.closePath();
    ctx.fill();
  };

  window.roundRect = function (ctx, x, y, w, h, r) {
    if (typeof r === "undefined") r = 6;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  /* =========================================================================
     학습 설계 부품 — 예측 잠금 · 산출물 · 진행 기록
     단원 페이지는 sthUnit() 으로 이름을 정하고 sthGate() / sthWork() 만 부르면 된다.
     ========================================================================= */
  var UNIT = "sth-unit", STATE = {}, FIELDS = {};

  function store() {
    try { localStorage.setItem(UNIT, JSON.stringify({ s: STATE, w: FIELDS })); }
    catch (e) { /* 시크릿 모드 등에서는 저장이 막힌다 */ }
    if (window.sthOnStore) { try { window.sthOnStore(UNIT); } catch (e) {} }   /* account.js — 로그인했으면 서버로 */
    paintRecap();
  }
  function restore() {
    try {
      var o = JSON.parse(localStorage.getItem(UNIT) || "{}");
      if (o.s) STATE = o.s;
      if (o.w) FIELDS = o.w;
    } catch (e) { STATE = {}; FIELDS = {}; }
  }

  /* 단원 이름 정하기. 이걸 불러야 저장이 단원별로 나뉜다. */
  window.sthUnit = function (name) {
    UNIT = "sth-" + name;
    restore();
    return { state: STATE, fields: FIELDS };
  };
  window.sthUnitId = function () { return String(UNIT || "").replace(/^sth-/, ""); };
  window.sthState = function (k, v) {
    if (arguments.length === 1) return STATE[k];
    STATE[k] = v; store(); return v;
  };

  /* ---- 보기 섞기 ----
     정답이 늘 같은 자리에 있지 않도록, 질문 글자로 정한 순서로 보기를 늘어놓는다(다시 열어도 같은 순서).
     보기 앞의 ㉠㉡㉢ 은 보이는 자리대로 다시 붙인다. keep 이 참이면(해설이 번호를 가리키는 문항) 섞지 않는다.
     돌려주는 값: order[보이는 자리] = 원래 번호, text[원래 번호] = 화면에 보이는 글 */
  var MARK_ = "㉠㉡㉢㉣㉤";
  window.sthStripMark = function (t) { return String(t == null ? "" : t).replace(/^[㉠㉡㉢㉣㉤]\s*/, ""); };
  window.sthHasRef = function (x) { return /[①②③④⑤㉠㉡㉢㉣㉤]/.test(Array.isArray(x) ? x.join(" ") : String(x || "")); };
  window.sthShuffle = function (opts, seed, keep, fixMarks) {
    var n = opts.length, ord = [], i, h = 2166136261;
    for (i = 0; i < n; i++) ord.push(i);
    if (!keep && n >= 2) {
      seed = String(seed || "");
      for (i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul ? Math.imul(h, 16777619) >>> 0 : (h * 16777619) >>> 0; }
      for (i = n - 1; i > 0; i--) { h = (Math.imul ? Math.imul(h, 1103515245) : h * 1103515245) + 12345 >>> 0; var j = (h >>> 8) % (i + 1), x = ord[i]; ord[i] = ord[j]; ord[j] = x; }
    }
    var marked = n > 0 && opts.every(function (t) { return /^[㉠㉡㉢㉣㉤]/.test(String(t)); }), text = [];
    ord.forEach(function (o, pos) { text[o] = marked && !fixMarks ? MARK_.charAt(pos) + " " + window.sthStripMark(opts[o]) : opts[o]; });
    return { order: ord, text: text };
  };

  /* ---- 예측 잠금 ----
     opt = { gate:'게이트 요소 id', veil:'덮개 요소 id', key:'저장 이름',
             question:'질문', options:['㉠ …','㉡ …'], onPick:function(i, text){} }   */
  window.sthGate = function (opt) {
    var gate = document.getElementById(opt.gate);
    var veil = opt.veil ? document.getElementById(opt.veil) : null;
    if (!gate) return;
    var html = '<h4>' + (opt.title || "먼저 예상해 봅시다") + '</h4>'
             + '<p>' + opt.question + '</p><div class="opts"></div>';
    gate.innerHTML = html;
    var box = gate.querySelector(".opts");
    var mix = window.sthShuffle(opt.options, opt.key + "|" + opt.question, opt.keepOrder, true), btn = [];   /* 기호는 원래 것 그대로(결말 판정이 원래 기호를 본다) */
    opt.options.forEach(function (t0, i) {
      var t = mix.text[i];
      var b = document.createElement("button");
      b.className = "opt"; b.type = "button"; b.textContent = t; b.setAttribute("data-i", i);
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(box.children, function (o) { o.classList.remove("picked"); });
        b.classList.add("picked");
        gate.classList.add("done");
        if (veil) veil.hidden = true;
        STATE[opt.key || "pred"] = t; STATE[(opt.key || "pred") + "I"] = i;
        store();
        if (typeof opt.onPick === "function") opt.onPick(i, t);
      });
      btn[i] = b;
    });
    mix.order.forEach(function (o) { box.appendChild(btn[o]); });
    /* ---- 짝과 이야기한 뒤 다시 고르기 · 우리 반 투표 ----
       처음 고른 보기(첫 추리 기록·결말 판정에 쓰임)는 그대로 두고, 다시 고른 보기는 따로 적어 둔다(키 + "_2I"). */
    var K = opt.key || "pred", again = false, VSENT = "sth-vsent-" + String(UNIT || "") + "-" + (opt.key || "pred");
    var rv = document.createElement("div"); rv.className = "gate-rv"; gate.appendChild(rv);
    function mark(i) { var t = mix.text[i] || ""; return t.length > 30 ? t.slice(0, 29) + "…" : t; }
    function paintRv() {
      var first = STATE[K + "I"], second = STATE[K + "_2I"];
      Array.prototype.forEach.call(box.children, function (o) {
        var i = +o.getAttribute("data-i");
        o.classList.toggle("picked", !again && i === first);
        o.classList.toggle("again", again && i === second);
        o.classList.toggle("first-ghost", again && i === first);
      });
      if (typeof first !== "number") { rv.hidden = true; return; }
      rv.hidden = false;
      var h = again
        ? "<span class='rv-msg'>💬 짝과 이야기했나요? 지금 생각하는 보기를 다시 고르세요. <b>처음 고른 것(흐린 테두리)은 기록에 그대로 남습니다.</b></span>"
          + "<button type='button' class='btn rv-done'>다 골랐어요</button>"
        : "<span class='rv-msg'>" + (typeof second === "number" ? "처음 <b>" + mark(first) + "</b> → 다시 <b>" + mark(second) + "</b>" : "고른 보기: <b>" + mark(first) + "</b>") + "</span>"
          + "<button type='button' class='btn rv-again'>💬 짝과 이야기한 뒤 다시 고르기</button>";
      var me = {}; try { me = JSON.parse(localStorage.getItem("sth-me") || "{}"); } catch (e) {}
      /* 로그인한 학생은 반·별명을 따로 저장하지 않아도 로그인으로 투표한다 */
      if (!(me.cls && me.nick) && window.sthAccount && window.sthAccount.ident) { var li = window.sthAccount.ident(String(UNIT || "").replace(/^sth-/, "")); if (li) me = li; }
      if (!me.t && me.nick && window.sthAccount && window.sthAccount.tokFor) me.t = window.sthAccount.tokFor(me.nick);   /* 저장한 별명이 '@학번' 이면 로그인 토큰 */
      var url = String(window.STH_SHARE_URL || "").trim(), hosts = window.STH_SHARE_HOSTS;
      if (url && hosts && hosts.length && hosts.indexOf(location.hostname) < 0) url = "";
      if (url && !again) h += me.cls && me.nick ? "<button type='button' class='btn rv-send'>📣 우리 반 투표에 보내기</button><span class='rv-st'></span>"
                                             : "<span class='rv-st'>‘우리 반’ 탭에서 반과 별명을 저장하면 투표를 보낼 수 있어요.</span>";
      rv.innerHTML = h;
      var b1 = rv.querySelector(".rv-again"), b2 = rv.querySelector(".rv-done"), b3 = rv.querySelector(".rv-send");
      if (b1) b1.addEventListener("click", function () { again = true; paintRv(); });
      if (b2) b2.addEventListener("click", function () {
        again = false; paintRv();
        /* 처음 투표를 보냈던 학생은 다시 고른 것도 저절로 보낸다 */
        var sent = false; try { sent = sessionStorage.getItem(VSENT) === "1"; } catch (e) {}
        var b4 = rv.querySelector(".rv-send"); if (sent && b4) b4.click();
      });
      if (b3) b3.addEventListener("click", function () {
        var stx = rv.querySelector(".rv-st"); if (!url) { stx.textContent = "공유가 꺼져 있습니다."; return; }
        /* 기다리지 않게: 이 기기 보내기 줄에 넣고 바로 '저장됨 · 보내는 중'. 같은 반·별명·단원·열쇠는 뒷단이 덮어쓴다 */
        VKEY = "vote|" + me.cls + "|" + me.nick + "|" + String(UNIT || "").replace(/^sth-/, "") + "|" + K;
        window.sthNet.send(VKEY, { action: "vote", cls: me.cls, nick: me.nick, t: me.t || "", unit: String(UNIT || "").replace(/^sth-/, ""), key: K,
                                 a: STATE[K + "I"], b: typeof STATE[K + "_2I"] === "number" ? STATE[K + "_2I"] : "" });
        try { sessionStorage.setItem(VSENT, "1"); } catch (e) {}
        stx.textContent = window.sthNet.say(window.sthNet.status(VKEY));
      });
      /* 전에 보낸 적이 있으면 그 상태를 보인다(보내는 중 · 보냈음 · 못 보냄) */
      if (b3 && me.cls && me.nick) {
        VKEY = "vote|" + me.cls + "|" + me.nick + "|" + String(UNIT || "").replace(/^sth-/, "") + "|" + K;
        var st0 = window.sthNet.status(VKEY); if (st0) rv.querySelector(".rv-st").textContent = window.sthNet.say(st0);
      }
    }
    var VKEY = "";
    window.sthNet.watch(function (k) { return k === VKEY; }, function (st, d) { var stx = rv.querySelector(".rv-st"); if (stx && !again) stx.textContent = window.sthNet.say(st, "보냈습니다", d); });
    /* 다시 고르는 동안에는 처음 고른 보기를 바꾸지 않는다 — 단추의 원래 동작보다 먼저 가로챈다 */
    box.addEventListener("click", function (e) {
      if (!again) return;
      var o = e.target.closest ? e.target.closest(".opt") : null; if (!o) return;
      e.stopPropagation(); e.preventDefault();
      STATE[K + "_2I"] = +o.getAttribute("data-i"); store(); paintRv();
    }, true);
    box.addEventListener("click", function () { if (!again) setTimeout(paintRv, 0); });
    /* 이미 고른 적이 있으면 그대로 복원한다 */
    var prev = STATE[opt.key || "pred"];
    if (prev) {
      var idx = -1;
      opt.options.forEach(function (t, i) { if (idx < 0 && window.sthStripMark(t) === window.sthStripMark(prev)) idx = i; });
      if (idx >= 0) {
        btn[idx].classList.add("picked"); STATE[(opt.key || "pred")] = opt.options[idx]; STATE[(opt.key || "pred") + "I"] = idx; store();
        gate.classList.add("done");
        if (veil) veil.hidden = true;
        if (typeof opt.onPick === "function") opt.onPick(idx, prev);
      }
    }
    paintRv();
  };

  /* ---- 산출물 ----
     opt = { mount:'붙일 요소 id', unitLabel:'제목줄에 넣을 단원 이름',
             items:[{ id, label, hint, ph }] , recap:[{key,label}] }   */
  var RECAP = null;
  window.sthWork = function (opt) {
    var mount = document.getElementById(opt.mount);
    if (!mount) return;
    var h = "";
    if (opt.recap && opt.recap.length) {
      h += '<div class="recap" id="' + opt.mount + '-recap"></div>';
      RECAP = { id: opt.mount + "-recap", rows: opt.recap };
    }
    h += '<div class="work">';
    opt.items.forEach(function (it, i) {
      h += '<label for="' + it.id + '">' + (i + 1) + ". " + it.label
         + ' <span class="saved" id="' + it.id + '-s"></span></label>';
      if (it.hint) h += '<p class="hint" style="margin:0 0 6px">' + it.hint + '</p>';
      h += '<textarea id="' + it.id + '" placeholder="' + (it.ph || "") + '"></textarea>';
      if (it.after) h += '<p class="hint">' + it.after + '</p>';
    });
    h += '<div class="btn-row" style="margin-top:18px">'
       + '<button class="btn primary" type="button" id="' + opt.mount + '-copy">답안 복사</button>'
       + '<button class="btn" type="button" id="' + opt.mount + '-wipe">모두 지우기</button>'
       + '<span class="saved" id="' + opt.mount + '-msg"></span></div></div>';
    mount.innerHTML = h;

    opt.items.forEach(function (it) {
      var el = document.getElementById(it.id);
      if (FIELDS[it.id]) el.value = FIELDS[it.id];
      var tag = document.getElementById(it.id + "-s"), timer = null;
      el.addEventListener("input", function () {
        FIELDS[it.id] = el.value;
        if (timer) clearTimeout(timer);
        timer = setTimeout(function () {
          store();
          if (tag) { tag.textContent = "저장됨"; setTimeout(function () { tag.textContent = ""; }, 1200); }
        }, 400);
      });
    });

    var msg = document.getElementById(opt.mount + "-msg");
    document.getElementById(opt.mount + "-copy").addEventListener("click", function () {
      var lines = [opt.unitLabel || document.title, "이름: ______________", ""];
      (opt.recap || []).forEach(function (r) {
        lines.push("· " + r.label + ": " + (STATE[r.key] || "-"));
      });
      if (opt.recap && opt.recap.length) lines.push("");
      opt.items.forEach(function (it, i) {
        lines.push((i + 1) + ") " + it.label.replace(/<[^>]+>/g, ""));
        lines.push(document.getElementById(it.id).value || "-");
        lines.push("");
      });
      var txt = lines.join("\n");
      function ok() { msg.textContent = "복사했습니다. 붙여넣어 제출하세요."; setTimeout(function () { msg.textContent = ""; }, 2600); }
      function fallback() {
        var ta = document.createElement("textarea");
        ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); ok(); }
        catch (e) { msg.textContent = "복사가 막혀 있습니다. 직접 선택해 복사해 주세요."; }
        document.body.removeChild(ta);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(ok, fallback);
      } else fallback();
    });
    document.getElementById(opt.mount + "-wipe").addEventListener("click", function () {
      opt.items.forEach(function (it) { var e = document.getElementById(it.id); if (e) e.value = ""; FIELDS[it.id] = ""; });
      store();
    });
    paintRecap();
  };

  function paintRecap() {
    if (!RECAP) return;
    var el = document.getElementById(RECAP.id);
    if (!el) return;
    el.innerHTML = RECAP.rows.map(function (r) {
      var v = STATE[r.key];
      return "<div>" + r.label + " : "
        + (v ? "<b>" + v + "</b>" : "<span class='none'>아직 하지 않음</span>") + "</div>";
    }).join("");
  }

  /* 구형 기기(크롬 98 이하 등)에는 ctx.roundRect 가 없다 */
  if (window.CanvasRenderingContext2D && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      if (typeof r === "undefined") r = 6;
      if (Array.isArray(r)) r = r.length ? r[0] : 6;
      window.roundRect(this, x, y, w, h, r);
      return this;
    };
  }
  /* ---------- 한글 줄바꿈 ----------
     word-break: keep-all 은 어절 가운데를 끊지 않지만, 괄호·가운뎃점·빗금 앞뒤에서는 줄을 바꿀 수 있어
     ‘궤도선(Mars’ ‘수온·염분·밀도가’ 같은 한 덩어리가 두 줄로 갈린다. 이런 짧은 어절을 <span class="nw"> 로
     묶어 한 줄에 둔다. 나중에 바뀌는 글(설명 칸·판정 글)도 따라가며 묶는다. 글자 내용(textContent)은 그대로다. */
  (function () {
    if (!window.MutationObserver || !document.createTreeWalker) return;
    var SKIP = /^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|OPTION|CANVAS|SVG|CODE|PRE|TITLE)$/i;
    var WORD = /\S*[가-힣]\S*/g, MARK = /[()（）·∙\/℃°%‰–\-~…]/;
    var PROSE = "p, li, dd, .say, .info-card, .detail-panel, .why, .hint, .q, .msg, .lab-task-t, .lab-hint, .pc-ans, .pc-s, .std-note, .miscon, .stage-head p, .qz-q, .qz-fb, .qz-ans, .case-file";
    function skip(p) {
      for (var a = p; a && a !== document.body; a = a.parentNode) {
        if (a.nodeType !== 1) continue;
        if (SKIP.test(a.tagName) || a.isContentEditable) return true;
        if (a.classList && (a.classList.contains("nw") || a.classList.contains("tok"))) return true;
      }
      return false;
    }
    function wrap(n) {
      var t = n.nodeValue, p = n.parentNode;
      if (!t || !p || p.nodeType !== 1 || !MARK.test(t) || !/[가-힣]/.test(t) || skip(p)) return;
      var out = [], last = 0, m, any = false, lim = p.closest && p.closest("td, th") && !p.closest(".pc-tbl") ? 10 : 18;   /* 표 칸은 좁아 짧은 것만 */
      WORD.lastIndex = 0;
      while ((m = WORD.exec(t))) {
        if (!MARK.test(m[0]) || m[0].length > lim) continue;
        if (m[0].length > 12 && !/[()（）\/℃°%‰–\-~…]/.test(m[0])) continue;   /* 가운뎃점만 있는 긴 덩어리는 · 뒤에서 줄을 바꿔도 자연스럽다(좁은 칸에서 넘치지 않게) */
        any = true; out.push(t.slice(last, m.index), [m[0]]); last = m.index + m[0].length;
      }
      if (!any) return;
      out.push(t.slice(last));
      var f = document.createDocumentFragment();
      out.forEach(function (x) {
        if (typeof x === "string") { if (x) f.appendChild(document.createTextNode(x)); return; }
        var s = document.createElement("span"); s.className = "nw"; s.textContent = x[0]; f.appendChild(s);
      });
      p.replaceChild(f, n);
    }
    function scan(root) {
      if (!root) return;
      if (root.nodeType === 3) { wrap(root); return; }
      if (root.nodeType !== 1 || skip(root)) return;
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [], x;
      while ((x = w.nextNode())) list.push(x);
      list.forEach(wrap);
      /* 문단 끝 외톨이 줄 막기: 마지막 낱말이 짧으면 그 앞 낱말과 묶는다(책에서 끝줄에 한 낱말만 남기지 않는 것처럼) */
      var blocks = root.matches && root.matches(PROSE) ? [root] : [];
      if (root.querySelectorAll) blocks = blocks.concat(Array.prototype.slice.call(root.querySelectorAll(PROSE)));
      blocks.forEach(tail);
      glue(root);
    }
    /* 강조 태그와 뒤에 붙은 조사가 다른 마디에 있을 때(<b>45°</b>로 · <b>감람석·운모·석영</b>은): 둘을 함께 묶는다 */
    function glue(root) {
      if (!root.querySelectorAll) return;
      Array.prototype.forEach.call(root.querySelectorAll("b, strong, em, i, sub, sup"), function (e) {
        var nx = e.nextSibling, tx = e.textContent;
        if (!nx || nx.nodeType !== 3 || !tx || /\s$/.test(tx) || !MARK.test(tx) || skip(e)) return;
        var m = /^[^\s]+/.exec(nx.nodeValue); if (!m || !/[가-힣]/.test(m[0] + tx) || tx.length + m[0].length > 20) return;
        var s = document.createElement("span"); s.className = "nw";
        e.parentNode.insertBefore(s, e); s.appendChild(e);
        s.appendChild(document.createTextNode(m[0])); nx.nodeValue = nx.nodeValue.slice(m[0].length);
      });
    }
    function tail(el) {
      if (skip(el) || el.closest && el.closest("td, th") && !el.closest(".pc-tbl")) return;
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n = null, x;
      while ((x = w.nextNode())) if (x.nodeValue.trim()) n = x;
      if (!n) return;
      var p = n.parentNode, t = n.nodeValue, m;
      function short(a, b) { return b.replace(/[^가-힣A-Za-z0-9]/g, "").length <= 4 && (a + b).length <= 20 && /[가-힣0-9]/.test(a + b); }
      /* 끝 낱말이 이미 묶음(.nw) 안이면 그 앞 낱말을 묶음 안으로 들인다 — ‘일까요? (정수로)’ */
      if (p.nodeType === 1 && p.classList.contains("nw")) {
        var pv = p.previousSibling, pe = pv && pv.previousSibling;
        if (p.classList.contains("nwt") || p.lastChild !== n || !pv || pv.nodeType !== 3 || !p.parentNode || skip(p.parentNode)) return;
        /* 앞 낱말도 묶음이면(‘(지수만 쓰세요)’) 두 묶음을 하나로 */
        if (!pv.nodeValue.trim() && pe && pe.nodeType === 1 && /^(SPAN|B|STRONG|EM|I|SUB|SUP)$/.test(pe.tagName) && !/\s/.test(pe.textContent) && short(pe.textContent, p.textContent)) {
          var g2 = document.createElement("span"); g2.className = "nw nwt"; p.parentNode.insertBefore(g2, pe); g2.appendChild(pe); g2.appendChild(pv); g2.appendChild(p);
          return;
        }
        m = /(\S+)(\s+)$/.exec(pv.nodeValue); if (!m || !short(m[1], p.textContent)) return;
        pv.nodeValue = pv.nodeValue.slice(0, m.index); p.insertBefore(document.createTextNode(m[1] + m[2]), p.firstChild); p.classList.add("nwt");
        return;
      }
      if (skip(p)) return;
      m = /(\S+)(\s+)(\S+)(\s*)$/.exec(t);
      if (!m) {
        /* 끝 낱말만 글자 마디에 남고 앞 낱말이 강조·묶음 태그 안이면 둘을 함께 묶는다 — ‘<b>(이)라고</b> 한다.’ */
        var e = n.previousSibling, mm = /^(\s+)(\S+)(\s*)$/.exec(t);
        if (!mm || !e || e.nodeType !== 1 || !/^(SPAN|B|STRONG|EM|I|SUB|SUP)$/.test(e.tagName) || /\s/.test(e.textContent) || !short(e.textContent, mm[2])) return;
        var g = document.createElement("span"); g.className = "nw nwt"; p.insertBefore(g, e); g.appendChild(e); g.appendChild(document.createTextNode(mm[1] + mm[2]));
        if (mm[3]) n.nodeValue = mm[3]; else p.removeChild(n);
        return;
      }
      if (!short(m[1], m[3])) return;
      var s = document.createElement("span"); s.className = "nw nwt"; s.textContent = m[1] + m[2] + m[3];
      var f = document.createDocumentFragment(), head = t.slice(0, m.index);
      if (head) f.appendChild(document.createTextNode(head));
      f.appendChild(s); if (m[4]) f.appendChild(document.createTextNode(m[4]));
      n.parentNode.replaceChild(f, n);
    }
    var queue = [], busy = false;
    function flush() { busy = false; var q = queue; queue = []; q.forEach(scan); }
    function start() {
      scan(document.body);
      new MutationObserver(function (ms) {
        ms.forEach(function (m) {
          if (m.type === "characterData") queue.push(m.target);
          else for (var i = 0; i < m.addedNodes.length; i++) queue.push(m.addedNodes[i]);
        });
        if (!busy && queue.length) { busy = true; (window.requestAnimationFrame || setTimeout)(flush); }
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  })();
  /* ---------- 입장 QR: 🎒 학생 QR 과 🧑‍🏫 교사 QR (버튼은 교사 기기에서만) ----------
     두 갈래를 색·꼬리표·말로 확실히 나눈다. 화면 가득 띄우는 창 맨 위에 늘 [갈래 꼬리표 · 과목 · 단원 · 소단원].
     · 🎒 학생 QR(초록): 단원 = 단원 주소 · 소단원 = 단원 주소?sec=02 · 과목 = 과목 첫 화면?all=1.
       교사용 꼬리(open·mode·key·show·teacher …)는 늘 뺀다 — 주소를 처음부터 다시 만들고 sec·all 만 남긴다.
       배포판에서 반 연결(class-config.js 또는 이 기기의 sth-class-conn)이 있으면 pwa.js 규칙대로 ?c=(연결)·&cls=(반)을 붙인다.
       학생 QR 창에는 교사용 정보(교사 안내·답·열쇠 주소)를 보이지 않는다.
     · 🧑‍🏫 교사 QR(남색·주황): 단원 = 단원 주소?open=1(교사 미리 보기) · 허브 지도안(u/<과목>/<단원>/plan/)
       과목 = 허브 과목 화면(c/<과목>/) · 과목 첫 화면?open=1. 교사 휴대폰으로 열 때만 — 학생 기기에서는 만들지 않는다.
     QR 도구(qrcode.js)는 이 파일과 같은 폴더에서 처음 누를 때만 불러온다.
     · 단원 페이지: 왼쪽 메뉴에 ‘🎒 학생 QR’·‘🧑‍🏫 교사 QR’(precheck.js 는 00 들어가기 탭에도 같은 두 개)
     · 소단원: 이야기 탭 머리에 ‘🎒 이 소단원 학생 QR’·‘🧑‍🏫 교사 QR’(scope.js)
     · 과목 첫 화면: 단원 카드마다 두 버튼, 머리에 과목 전체 학생 QR 과 교사 QR 버튼
     window.sthQR(주소, 제목, 작은 제목) — 예전 꼴(늘 학생 QR) · window.sthQRSet({ kind, subj, unit, sec, student:{url}, teacher:[{label,url,hint}] })
     window.sthUnitQR("teacher"?) · window.sthSecQR(소단원, 이름, "teacher"?) · window.sthStudentUrl(주소) */
  (function () {
    var SELF = (document.currentScript && document.currentScript.src) || "";
    var HUB = "https://wmfsljy-coder.github.io/science-teacher-hub-qtrqwc/";
    function load(cb) {
      if (window.qrcode) { cb(); return; }
      var s = document.createElement("script");
      s.src = SELF ? SELF.replace(/theme\.js(\?.*)?$/, "qrcode.js") : "assets/qrcode.js";
      s.onload = cb; s.onerror = function () { window.alert("QR 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요."); };
      document.head.appendChild(s);
    }
    function esc(s) { return String(s || "").replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function parse(u) { var a = document.createElement("a"); a.href = u || location.href; return a; }
    function baseOf(a) { return a.protocol + "//" + a.host + a.pathname.replace(/index\.html$/, ""); }
    /* 주소 첫 칸 = 과목 폴더(원본 Pages 이름은 끝에 -xxxxxx 가 붙음) */
    function repoOf(name) { return String(name || "").replace(/-(?=[a-z]*\d)[a-z0-9]{6}$/, ""); }
    function here() {
      var p = location.pathname.split("/");
      return { repo: repoOf(p[1]), slug: p[2] && !/\.html?$/.test(p[2]) ? p[2] : "" };
    }
    /* 배포판의 반 연결(share-config.js 가 STH_CONN_FROM 을 "config"·"device" 로 정함). 원본은 늘 없음 */
    function conn() {
      if (typeof window.STH_CONN_FROM !== "string" || !window.STH_CONN_FROM) return null;
      var m = /^https:\/\/script\.google\.com\/macros\/s\/(AKfy[0-9A-Za-z_-]{20,200})\/exec$/.exec(String(window.STH_SHARE_URL || "").trim());
      if (!m) return null;
      return { id: m[1], from: window.STH_CONN_FROM, classes: (window.STH_CLASSES || []).map(function (c) { return typeof c === "string" ? { v: c, t: c } : { v: String(c.v || ""), t: String(c.t || c.v || "") }; }).filter(function (c) { return c.v; }) };
    }
    /* 학생 주소: 단원(또는 과목) 주소 + sec·all 만, 그리고 반 연결 꼬리 */
    function studentUrl(u, cls) {
      var a = parse(u), q = [], m = /[?&]sec=([0-9,]+)/.exec(a.search), c = conn();
      if (m) q.push("sec=" + m[1]); else if (/[?&]all=1(&|$)/.test(a.search)) q.push("all=1");
      if (c && (c.from === "device" || cls)) { q.push("c=" + encodeURIComponent(c.id)); if (cls) q.push("cls=" + encodeURIComponent(cls)); }
      return baseOf(a) + (q.length ? "?" + q.join("&") : "");
    }
    window.sthStudentUrl = function (u) { return studentUrl(u, ""); };
    var TEACH_HINT = "교사 미리 보기(교사 안내·시연 모드)가 열립니다. 교사 휴대폰으로만 찍으세요.";
    function teacherUnit(base, repo, slug, sec) {
      var t = [{ label: sec ? "소단원 교사 미리 보기" : "단원 교사 미리 보기", url: base + (sec ? "?sec=" + sec + "&open=1" : "?open=1"), hint: TEACH_HINT }];
      if (repo && slug) t.push({ label: "지도안·QR (허브)", url: HUB + "u/" + repo + "/" + slug + "/plan/", hint: "허브의 이 단원 지도안·QR 화면이 열립니다. 교사 휴대폰으로만 찍으세요." });
      return t;
    }
    function teacherSubject(front, repo) {
      var t = [];
      if (repo) t.push({ label: "허브 과목 화면", url: HUB + "c/" + repo + "/", hint: "허브의 이 과목 화면(단원별 지도안·QR)이 열립니다. 교사 휴대폰으로만 찍으세요." });
      t.push({ label: "과목 첫 화면(교사 보기)", url: front + "?open=1", hint: "과목 첫 화면이 교사 보기로 열립니다(단원 QR 버튼이 보임). 교사 휴대폰으로만 찍으세요." });
      return t;
    }
    function studentHint(url) {
      return /[?&]all=1/.test(url) ? "휴대폰 카메라로 찍으면 이 과목의 단원 목록이 열립니다. 학생은 목록에서 단원을 골라 들어가고, 단원 안의 ‘← 과목’으로 목록에 돌아옵니다."
        : /[?&]sec=/.test(url) ? "휴대폰 카메라로 찍으면 이 소단원이 바로 열립니다. 다른 소단원으로도 옮겨 갈 수 있습니다."
        : "휴대폰 카메라로 찍으면 이 단원으로 바로 들어갑니다. 학생 화면에는 이 단원만 보입니다.";
    }
    var pickCls = "";   /* 학생 QR 에 넣을 반(이 화면을 닫을 때까지 기억) */
    /* 화면 가득 QR 창 — set.kind 가 "teacher" 라도 교사 기기가 아니면 학생 QR 만 */
    window.sthQRSet = function (set) {
      var canT = !!(TEACHER && set.teacher && set.teacher.length);
      var kind = set.kind === "teacher" && canT ? "teacher" : "student", ti = 0;
      load(function () {
        var o = document.createElement("div"); o.className = "qr-full"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true");
        function render(focusSel) {
          var stu = kind === "student", t = stu ? null : set.teacher[ti], c = stu ? conn() : null;
          var url = stu ? studentUrl(set.student.url, pickCls) : t.url;
          var qr = window.qrcode(0, "M"); qr.addData(url); qr.make();
          var label = stu ? "학생 입장 QR" : "교사용 QR";
          o.setAttribute("aria-label", label); o.setAttribute("data-kind", kind);
          var h = "<div class='qf-box " + (stu ? "qk-student" : "qk-teacher") + "' data-url='" + esc(url) + "'>";
          if (canT) h += "<div class='qf-tabs' role='tablist' aria-label='QR 갈래'>"
            + "<button type='button' role='tab' class='qf-tab qf-tab-s' aria-selected='" + stu + "'>🎒 학생 QR</button>"
            + "<button type='button' role='tab' class='qf-tab qf-tab-t' aria-selected='" + !stu + "'>🧑‍🏫 교사 QR</button></div>";
          h += "<div class='qf-kind'>" + (stu ? "🎒 학생용" : "🧑‍🏫 교사용 · 학생에게 보여 주지 마세요") + "</div>"
            + "<div class='qf-sub'>" + esc(set.subj) + "</div><div class='qf-title'>" + esc(set.unit) + "</div>"
            + (set.sec ? "<div class='qf-sec'>" + esc(set.sec) + "</div>" : "");
          if (!stu && set.teacher.length > 1) h += "<div class='qf-targets' role='group' aria-label='교사 QR 고르기'>" + set.teacher.map(function (x, i) { return "<button type='button' class='qf-target' data-i='" + i + "' aria-pressed='" + (i === ti) + "'>" + esc(x.label) + "</button>"; }).join("") + "</div>";
          if (!stu && set.teacher.length === 1) h += "<div class='qf-what'>" + esc(t.label) + "</div>";
          h += "<div class='qf-code'>" + qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true, alt: label }) + "</div>"
            + "<div class='qf-url'>" + esc(url.replace(/^https?:\/\//, "")) + "</div>"
            + "<p class='qf-hint'>" + esc(stu ? studentHint(url) : t.hint) + "</p>";
          if (c) h += "<label class='qf-cls'>반 연결 <select>"
            + "<option value=''>" + (c.from === "device" ? "연결만 (반은 학생이 고름)" : "넣지 않음") + "</option>"
            + c.classes.map(function (k) { return "<option value='" + esc(k.v) + "'" + (k.v === pickCls ? " selected" : "") + ">" + esc(k.t) + "</option>"; }).join("") + "</select></label>";
          h += "<button type='button' class='btn qf-close'>닫기 (Esc)</button></div>";
          o.innerHTML = h;
          var f = focusSel && o.querySelector(focusSel); (f || o.querySelector(".qf-close")).focus();
        }
        function close() { o.remove(); document.removeEventListener("keydown", key); }
        function key(e) { if (e.key === "Escape") close(); }
        o.addEventListener("click", function (e) {
          var el = e.target.closest ? e.target.closest("button") : null;
          if (e.target === o || (el && el.classList.contains("qf-close"))) { close(); return; }
          if (!el) return;
          if (el.classList.contains("qf-tab-s") && kind !== "student") { kind = "student"; render(".qf-tab-s"); }
          else if (el.classList.contains("qf-tab-t") && kind !== "teacher") { kind = "teacher"; ti = 0; render(".qf-tab-t"); }
          else if (el.classList.contains("qf-target")) { ti = +el.getAttribute("data-i") || 0; render(".qf-target[data-i='" + ti + "']"); }
        });
        o.addEventListener("change", function (e) { if (e.target.tagName === "SELECT") { pickCls = e.target.value; render(".qf-cls select"); } });
        document.addEventListener("keydown", key);
        document.body.appendChild(o);
        render();
      });
    };
    window.sthQR = function (url, title, sub) {
      window.sthQRSet({ kind: "student", subj: sub, unit: title, student: { url: url || location.href } });
    };
    function unitTitle() {
      var b = document.querySelector(".rail .brand"); if (!b) return { subj: "", unit: document.title };
      var h = b.querySelector("h1"), ey = b.querySelector(".eyebrow"), home = b.querySelector("a.home:not(.hub)");
      var t = h ? (h.innerText || h.textContent).replace(/\s+/g, " ").trim() : document.title;
      return { subj: home ? home.textContent.replace(/^←\s*/, "").trim() : "", unit: (ey ? ey.textContent.trim() + " · " : "") + t };
    }
    function unitBase() { return location.protocol + "//" + location.host + location.pathname.replace(/index\.html$/, ""); }
    /* 단원 QR — 지금 주소(?open=1·?mode=demo·?sec= …)와 상관없이 단원 주소에서 새로 만든다 */
    window.sthUnitQR = function (kind) {
      var t = unitTitle(), w = here(), base = unitBase();
      window.sthQRSet({ kind: kind === "teacher" ? "teacher" : "student", subj: t.subj, unit: t.unit, sec: "단원 전체 · 00 들어가기부터", student: { url: base }, teacher: teacherUnit(base, w.repo, w.slug, "") });
    };
    /* 소단원 QR — sec 은 "02" 또는 "01,03", 이름은 큰 제목. 찍으면 scope.js 가 그 소단원을 바로 연다 */
    window.sthSecQR = function (sec, name, kind) {
      var t = unitTitle(), w = here(), base = unitBase();
      window.sthQRSet({ kind: kind === "teacher" ? "teacher" : "student", subj: t.subj, unit: t.unit, sec: "소단원 " + name, student: { url: base + "?sec=" + sec }, teacher: teacherUnit(base, w.repo, w.slug, sec) });
    };
    function pair(stuText, tchText, onStu, onTch) {
      var g = document.createElement("span"); g.className = "qr-pair";
      [[stuText, "qr-stu", onStu], [tchText, "qr-tch", onTch]].forEach(function (x) {
        var b = document.createElement("button"); b.type = "button"; b.className = "qr-btn " + x[1]; b.textContent = x[0];
        b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); x[2](); });
        g.appendChild(b);
      });
      return g;
    }
    window.sthQRPair = pair;
    function start() {
      if (!TEACHER) return;
      var brand = document.querySelector(".rail .brand");
      if (brand && !brand.querySelector(".qr-btn")) brand.appendChild(pair("🎒 학생 QR", "🧑‍🏫 교사 QR", function () { window.sthUnitQR("student"); }, function () { window.sthUnitQR("teacher"); }));
      var subj = document.title.split("—")[0].trim(), w = here();
      Array.prototype.forEach.call(document.querySelectorAll("a.unit-card"), function (c) {
        if (c.querySelector(".qr-btn")) return;
        var h = c.querySelector("h3"), a = parse(c.href), base = baseOf(a), slug = (a.pathname.split("/").filter(Boolean).pop() || "").replace(/\.html?$/, "");
        var ey = c.querySelector(".chapter, .eyebrow");
        var set = function (k) { return { kind: k, subj: subj, unit: (ey ? ey.textContent.trim() + " · " : "") + (h ? h.textContent.trim() : c.textContent.trim().slice(0, 40)), sec: "단원 전체 · 00 들어가기부터", student: { url: base }, teacher: teacherUnit(base, w.repo, slug, "") }; };
        c.appendChild(pair("🎒 학생 QR", "🧑‍🏫 교사", function () { window.sthQRSet(set("student")); }, function () { window.sthQRSet(set("teacher")); }));
      });
      /* 과목 첫 화면: 과목 전체 학생 QR 을 머리에 늘 보이게 두고, 교사 QR 은 버튼으로(교사 기기) */
      var hero = document.querySelector(".hero");
      if (hero && document.querySelector("a.unit-card") && !hero.querySelector(".subj-qr")) {
        var front = location.protocol + "//" + location.host + SUBJ, surl = studentUrl(front + "?all=1", "");
        var sset = function (k) { return { kind: k, subj: subj, unit: "과목 전체 · 단원 목록", student: { url: front + "?all=1" }, teacher: teacherSubject(front, w.repo) }; };
        var box = document.createElement("div"); box.className = "subj-qr";
        box.innerHTML = "<div class='sq-code'></div><div class='sq-txt'><span class='sq-kind'>🎒 학생용</span><b>" + esc(subj) + " 전체 QR</b>"
          + "<span>학생이 찍으면 " + esc(subj) + "의 모든 단원 목록이 열리고, 골라서 들어갑니다. 한 단원만 열려면 단원 카드의 ‘🎒 학생 QR’을 쓰세요.</span>"
          + "<div class='sq-row'><button type='button' class='btn primary sq-big'>🎒 학생 QR 크게 띄우기</button>"
          + "<button type='button' class='btn sq-teacher'>🧑‍🏫 교사 QR</button>"
          + "<a class='btn' href='https://wmfsljy-coder.github.io/science-teacher-hub-qtrqwc/qr/?s=" + encodeURIComponent(subj) + "'>🖨 과목 QR 모음·인쇄</a></div>"
          + "<div class='sq-url'>" + esc(surl.replace(/^https?:\/\//, "")) + "</div></div>";
        hero.appendChild(box);
        box.querySelector(".sq-big").addEventListener("click", function () { window.sthQRSet(sset("student")); });
        box.querySelector(".sq-teacher").addEventListener("click", function () { window.sthQRSet(sset("teacher")); });
        load(function () { var q = window.qrcode(0, "M"); q.addData(surl); q.make(); box.querySelector(".sq-code").innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true, alt: subj + " 전체 학생 QR" }); });
      }
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  })();
  /* ---------- 크게 보기 ----------
     휴대폰에서는 가로 900 기준 그림이 3분의 1로 줄어 그림 속 글자를 읽기 어렵다.
     · 그림 칸마다 ‘🔍 크게 보기’: 그림과 조작 칸을 그 자리에서 화면 가득 펼친다(요소를 옮기지 않아 조작·움직임이 그대로 이어진다).
       휴대폰에서는 되는 기기면 가로로 돌리고, 안 되면 돌리라고 알린다. 넓은 화면에서는 세로에 맞춘다.
     · 대표 그림(.hero-art): 누르면 그림과 설명을 크게.
     · 휴대폰에서는 그림 아래에 ‘그림 속 글자 크게 읽기’(그림에 그려진 글자를 글로 다시 보여 준다).
     닫기: ✕ · Esc · 휴대폰 뒤로 가기. */
  (function () {
    var cur = null, skipPop = false;
    function make(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    function backAware(close) {          /* 뒤로 가기는 단원을 떠나지 않고 닫기만 */
      var pushed = false;
      try { history.pushState({ sthBig: 1 }, ""); pushed = true; } catch (e) {}
      cur = { close: close, pushed: pushed, y: window.pageYOffset };
      root.classList.add("sth-big-on");
      document.addEventListener("keydown", onKey);
    }
    function finish(fromPop) {
      if (!cur) return;
      var c = cur; cur = null;
      document.removeEventListener("keydown", onKey);
      root.classList.remove("sth-big-on");
      c.close();
      window.scrollTo(0, c.y);
      if (c.pushed && !fromPop) { skipPop = true; try { history.back(); } catch (e) { skipPop = false; } }
    }
    function onKey(e) { if (e.key === "Escape") finish(false); }
    window.addEventListener("popstate", function () { if (skipPop) { skipPop = false; return; } finish(true); });

    function goFull() {
      var fs = root.requestFullscreen;
      if (!fs) return;
      try {
        var p = fs.call(root);
        if (p && p.then) p.then(function () {
          if (window.innerWidth < window.innerHeight && screen.orientation && screen.orientation.lock) { var q = screen.orientation.lock("landscape"); if (q && q.catch) q.catch(function () {}); }
        }).catch(function () {});
      } catch (e) {}
    }
    function leaveFull() {
      try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
      if (document.fullscreenElement && document.exitFullscreen) { var p = document.exitFullscreen(); if (p && p.catch) p.catch(function () {}); }
    }
    function openBig(host) {
      if (cur) return;
      var bar = make("div", "big-bar"), hint = make("span", "big-hint"), x = make("button", "btn big-close", "✕ 닫기");
      x.type = "button"; bar.appendChild(hint); bar.appendChild(x);
      function fit() {
        var w = window.innerWidth, h = window.innerHeight;
        hint.textContent = w < 600 && w < h ? "휴대폰을 가로로 돌리면 글자가 더 커집니다. 두 손가락으로 확대해도 됩니다." : "";
        Array.prototype.forEach.call(host.querySelectorAll(".canvas-wrap"), function (wrap) {
          var c = wrap.querySelector("canvas");
          /* 넓은 화면은 그림이 한눈에 들어오게 세로에 맞추고, 낮은 화면(가로 휴대폰)은 폭을 다 쓴다 */
          wrap.style.maxWidth = c && c._w && h >= 600 ? Math.floor((h - 64) * c._w / c._h) + "px" : "";
        });
      }
      function onFs() { if (!document.fullscreenElement && cur) finish(false); }
      host.classList.add("sth-big");
      host.insertBefore(bar, host.firstChild);
      backAware(function () {
        host.classList.remove("sth-big");
        Array.prototype.forEach.call(host.querySelectorAll(".canvas-wrap"), function (wrap) { wrap.style.maxWidth = ""; });
        bar.remove();
        window.removeEventListener("resize", fit);
        document.removeEventListener("fullscreenchange", onFs);
        leaveFull();
        setTimeout(function () { if (window.sthRetext) window.sthRetext(); }, 120);
        if (host._bigBtn) host._bigBtn.focus();
      });
      x.addEventListener("click", function () { finish(false); });
      fit();
      setTimeout(function () { if (window.sthRetext) window.sthRetext(); }, 120);
      window.addEventListener("resize", fit);
      goFull();
      setTimeout(function () { if (cur) document.addEventListener("fullscreenchange", onFs); }, 400);
      host.scrollTop = 0;
      x.focus();
    }
    /* 그림 칸에 단추 붙이기 — setupCanvas 가 부른다. 조그만 그림은 뺀다 */
    window.sthAddBig = function (canvas) {
      if (!canvas.closest || canvas._w < 500) return;
      var wrap = canvas.closest(".canvas-wrap"), host = canvas.closest(".stage-card") || wrap;
      if (!host || !wrap) return;
      if (host._bigBtn) { if (host._readAdd) host._readAdd(canvas); return; }
      var row = make("div", "cv-big-row"), b = make("button", "cv-big-btn", "🔍 크게 보기");
      b.type = "button"; b.addEventListener("click", function () { openBig(host); });
      row.appendChild(make("span", "cv-big-tip", "글자가 작으면 크게 보기 → 휴대폰을 가로로"));
      row.appendChild(b);
      host._bigBtn = b;
      if (wrap === host) host.parentNode.insertBefore(row, host.nextSibling);
      else wrap.parentNode.insertBefore(row, wrap.nextSibling);
      addReader(host, row, canvas);
    };
    /* 휴대폰(세로)에서는 그림 속 글자가 너무 작다 — 같은 글자를 그림 아래에 큰 글씨로. 펼쳤을 때만 따라 바뀐다 */
    function addReader(host, row, first) {
      var list = [first], d = make("details", "cv-read"), sum = make("summary", null, "🔤 그림 속 글자 크게 읽기"), body = make("div", "cv-read-body"), timer = 0;
      d.appendChild(sum); d.appendChild(body);
      row.parentNode.insertBefore(d, row.nextSibling);
      function paint() {
        timer = 0;
        if (!d.open) return;
        var seen = {}, lines = [];
        list.forEach(function (c) {
          var rows = [];
          (c._texts || []).forEach(function (t) {
            if (seen[t.s] || /^[-−+]?[\d.,]+$/.test(t.s)) return;   /* 눈금 숫자만 있는 것은 뺀다 */
            seen[t.s] = 1;
            for (var i = 0; i < rows.length; i++) if (Math.abs(rows[i].y - t.y) < 9) { rows[i].a.push(t); return; }
            rows.push({ y: t.y, a: [t] });
          });
          rows.sort(function (p, q) { return p.y - q.y; }).forEach(function (r) { lines.push(r.a.sort(function (p, q) { return p.x - q.x; }).map(function (t) { return t.s; }).join("  ·  ")); });
        });
        var next = lines.join("|");
        if (body._last !== next) { body._last = next; body.textContent = ""; lines.forEach(function (l) { body.appendChild(make("p", null, l)); }); }
      }
      function later() { if (d.open && !timer) timer = setTimeout(paint, 300); }
      function watch(c) { c._onText = later; }
      watch(first);
      host._readAdd = function (c) { if (c._w >= 500 && list.indexOf(c) < 0) { list.push(c); watch(c); } };
      d.addEventListener("toggle", paint);
    }

    function openArt(fig) {
      if (cur) return;
      var img = fig.querySelector("img"), cap = fig.querySelector("figcaption");
      var o = make("div", "art-full"), bar = make("div", "art-bar"), x = make("button", "btn", "✕ 닫기"), big = document.createElement("img");
      o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "그림 크게 보기");
      x.type = "button"; bar.appendChild(x); o.appendChild(bar);
      big.src = img.getAttribute("src"); big.alt = img.alt; o.appendChild(big);
      if (cap) { var c = make("div", "art-cap"); c.innerHTML = cap.innerHTML; o.appendChild(c); }
      document.body.appendChild(o);
      backAware(function () { o.remove(); if (fig._zoom) fig._zoom.focus(); });
      x.addEventListener("click", function () { finish(false); });
      o.addEventListener("click", function (e) { if (e.target === o) finish(false); });
      x.focus();
    }
    function addArt() {
      Array.prototype.forEach.call(document.querySelectorAll(".hero-art"), function (fig) {
        var img = fig.querySelector("img");
        if (!img || fig._zoom) return;
        var b = make("button", "hero-zoom", "🔍 크게");
        b.type = "button"; b.setAttribute("aria-label", "그림 크게 보기");
        b.addEventListener("click", function () { openArt(fig); });
        img.addEventListener("click", function () { openArt(fig); });
        fig.appendChild(b); fig._zoom = b;
      });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addArt); else addArt();
  })();
  /* ---------- 움직이는 그림 ----------
     window.sthAnimate(canvas, frame) — 캔버스가 화면에 보이는 동안만 frame(초) 을 계속 부른다.
     탭을 옮기거나 화면 밖으로 나가면 멈추고(배터리), ‘동작 줄이기’를 켠 기기에서는 처음 한 장만 그린다.
     판의 이동·맨틀 대류처럼 ‘흐르는’ 현상을 정지 그림 대신 움직임으로 보여 줄 때 쓴다. */
  window.sthAnimate = function (canvas, frame) {
    var raf = 0, vis = !("IntersectionObserver" in window), last = 0, t = 0;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function loop(now) {
      raf = 0;
      if (!vis || document.hidden) { last = 0; return; }
      if (last) t += Math.min(0.1, (now - last) / 1000);
      last = now; frame(t);
      raf = window.requestAnimationFrame(loop);
    }
    function kick() { if (!raf && vis && !reduce && !document.hidden) raf = window.requestAnimationFrame(loop); }
    if (!vis) new IntersectionObserver(function (es) { vis = es[es.length - 1].isIntersecting; kick(); }).observe(canvas);
    document.addEventListener("visibilitychange", kick);
    kick();
    return { now: function () { return t; } };
  };
})();

/* ---------- 짧게 보기(data-compact) — 2026-11-08 ----------
   <html data-compact> 인 단원에서만 켠다(과목별로 차례로 켬). 페이지가 너무 길어지지 않게:
   ① 이야기 탭: 장면 아래 늘 붙던 '처음 생각 다시 보기·궁금한 것·소단원 확인 문제'를 접이식 한 줄로 모으고,
      결말(마지막) 장면에 오면 '지금 풀어 보세요'로 눈에 띄게 한다(펼치는 것은 학생이).
   ② 응용 실험실: 사례를 한 번에 하나만 보이고, 위쪽 번호 단추와 아래 '이전·다음 사례'로 바꾼다.
   ③ 수준별 문제: 고른 단계 안에서 4문제씩 쪽으로 나눈다.
   ④ 글자 크기 가가가가(본문만, 기본 0.92배).
   숨기기만 하므로 문제·사례 카드 수, 판정, 저장은 그대로다(검사 도구가 세는 수도 같다). */
(function () {
  var R = document.documentElement;
  if (!R.hasAttribute("data-compact")) return;
  var PER = 4, timer = 0;
  function el(t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
  function arr(x) { return Array.prototype.slice.call(x || []); }
  if (!document.getElementById("cp-css")) {
    var s = el("style"); s.id = "cp-css";
    s.textContent = ".cp-hide{display:none!important}" +
      ".cp-after{margin:18px 0 10px;border:2px solid var(--line);border-radius:18px;background:var(--card,#fff)}" +
      ".cp-after>summary{cursor:pointer;list-style:none;display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;padding:14px 18px;font-size:15px}" +
      ".cp-after>summary::-webkit-details-marker{display:none}" +
      ".cp-after>summary b{font-family:'Jua',sans-serif;font-weight:400;font-size:17px;color:var(--ink)}" +
      ".cp-after>summary .cp-sum{color:var(--mist);font-weight:700;font-size:13.5px}" +
      ".cp-after>summary::after{content:'펼치기 ▾';margin-left:auto;font-weight:800;font-size:13px;color:var(--brand-700,#0369a1)}" +
      ".cp-after[open]>summary::after{content:'접기 ▴'}" +
      ".cp-after.cp-ready{border-color:var(--brand,#0ea5e9);box-shadow:0 0 0 4px rgba(14,165,233,.15)}.cp-after.cp-ready>summary b::after{content:'지금 풀어 보세요';font-family:inherit;font-size:12px;font-weight:800;color:#fff;background:var(--brand,#0ea5e9);border-radius:999px;padding:2px 9px;margin-left:8px;vertical-align:2px}" +
      ".cp-after>.cp-in{padding:0 14px 14px}.cp-after>.cp-in>*:first-child{margin-top:0}" +
      ".cp-nav{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:12px 0 18px;font-size:13px;color:var(--mist)}" +
      ".cp-nav button{font:inherit;font-size:13.5px;font-weight:800;border:1px solid var(--line);border-radius:999px;background:var(--panel,#fff);color:var(--ink);padding:6px 14px;cursor:pointer;min-height:36px}" +
      ".cp-nav button.on{background:var(--brand,#0ea5e9);border-color:var(--brand,#0ea5e9);color:#fff}" +
      ".cp-nav button:disabled{opacity:.45;cursor:default}.cp-nav .cp-gap{flex:1}" +
      ".lab-chip.cp-cur{outline:3px solid var(--brand,#0ea5e9);outline-offset:1px}" +
      ".cp-fs{position:fixed;top:20px;right:150px;z-index:60;display:flex;gap:2px;padding:3px;border:1px solid var(--line);border-radius:999px;background:var(--panel,#fff);box-shadow:var(--shadow-card,0 2px 8px rgba(0,0,0,.08))}" +
      ".cp-fs button{font-family:inherit;font-weight:800;line-height:1;min-width:34px;height:34px;border:0;border-radius:999px;background:transparent;color:var(--mist);cursor:pointer;padding:0 6px}" +
      ".cp-fs button.on{background:var(--brand,#0ea5e9);color:#fff}" +
      "@media print{.cp-fs{display:none}}" +
      "@media(max-width:780px){html[data-compact] .acc-chip{right:auto!important;left:12px}}" +
      "html[data-compact] figure.hero-art{grid-template-columns:minmax(0,300px) minmax(0,1fr)!important}html[data-compact] figure.hero-art img{max-width:300px;max-height:300px;object-fit:cover}" +
      "@media(max-width:760px){html[data-compact] figure.hero-art{grid-template-columns:1fr!important}html[data-compact] figure.hero-art img{max-width:260px;max-height:260px;margin:12px auto 0;border-radius:14px}}" +
      ".cp-try{margin:10px 0 14px;border:2px dashed var(--teal-dim,#99f6e4);border-radius:16px;background:var(--card,#fff)}" +
      ".cp-try>summary{cursor:pointer;list-style:none;padding:10px 16px;font-weight:800;font-size:14px;display:flex;gap:8px;align-items:center}.cp-try>summary::-webkit-details-marker{display:none}" +
      ".cp-try>summary::after{content:'펼치기 ▾';margin-left:auto;font-size:12.5px;color:var(--brand-700,#0369a1)}.cp-try[open]>summary::after{content:'접기 ▴'}" +
      ".cp-try>.try-box{margin:0 10px 10px;border:0}";
    document.head.appendChild(s);
  }
  /* ① 이야기 탭 */
  function story() {
    arr(document.querySelectorAll(".tab-panel")).forEach(function (p) {
      var eps = p.querySelectorAll(".episode"); if (!eps.length) return;
      var box = null;
      arr(p.children).forEach(function (c) { if (c.classList.contains("cp-after") && !c.classList.contains("cp-more")) box = c; });
      var move = arr(p.children).filter(function (c) { return c.matches && c.matches(".pc-card.re, .qb, .sec-quiz"); });
      if (!box) {
        if (!move.length) return;
        box = el("details", "cp-after", "<summary><b>이야기를 마친 뒤</b><span class='cp-sum'></span></summary><div class='cp-in'></div>");
        var last = eps[eps.length - 1]; last.parentNode.insertBefore(box, last.nextSibling);
      }
      var inn = box.querySelector(".cp-in");
      move.forEach(function (c) { inn.appendChild(c); });
      var parts = [], nq = inn.querySelectorAll(".sec-quiz .qz-card").length;
      if (nq) parts.push("📝 소단원 확인 문제 " + nq);
      if (inn.querySelector(".pc-card.re")) parts.push("🔁 처음 생각 다시 보기");
      if (inn.querySelector(".qb")) parts.push("❓ 궁금한 것");
      var sum = box.querySelector(".cp-sum"), txt = parts.join(" · ");
      if (sum.textContent !== txt) sum.textContent = txt;
      more(p, eps[eps.length - 1]);
      arr(p.querySelectorAll(".try-box")).forEach(function (tb) {
        if (tb.classList.contains("mini") || (tb.parentNode && tb.parentNode.classList.contains("cp-try"))) return;
        var hd = tb.querySelector("b, strong, h4, .try-h"), name = (hd ? hd.textContent : tb.textContent).replace(/\s+/g, " ").trim().slice(0, 48);
        var d = el("details", "cp-try"), sm = el("summary"); sm.textContent = "🧪 더 해 보기 — " + name.replace(/^🧪\s*(더 해 보기\s*·?\s*)?/, "");
        d.appendChild(sm); tb.parentNode.insertBefore(d, tb); d.appendChild(tb);
      });      var dots = p.querySelectorAll(".ep-dot"), atEnd = dots.length && dots[dots.length - 1].classList.contains("now");
      box.classList.toggle("cp-ready", !!atEnd);
    });
  }
  /* ①-2 이야기 뒤에 붙는 덧붙임(우리 동네·궁금했다면·교과서 실험·실제 자료·한평생 살아 보기)을 '더 알아보기' 한 줄로 */
  var MORE = [[".real-sec", "📊 실제 자료"], [".inq-sec", "📘 교과서 실험"], [".info-card", "📍 우리 동네"], [".scale-box", "❓ 이런 게 궁금했다면"], ["#lifesim", "🌍 한평생 살아 보기"]];
  function more(p, lastEp) {
    var box = null, after = false, move = [];
    arr(p.children).forEach(function (c) {
      if (c === lastEp) { after = true; return; }
      if (c.classList.contains("cp-more")) { box = c; return; }
      if (!after || c.classList.contains("cp-after")) return;
      for (var i = 0; i < MORE.length; i++) if (c.matches(MORE[i][0])) { move.push(c); break; }
    });
    if (!box) {
      if (!move.length) return;
      box = el("details", "cp-after cp-more", "<summary><b>더 알아보기</b><span class='cp-sum'></span></summary><div class='cp-in'></div>");
      var ref = arr(p.children).filter(function (c) { return c.classList.contains("cp-after") && !c.classList.contains("cp-more"); })[0] || lastEp;
      ref.parentNode.insertBefore(box, ref.nextSibling);
    }
    var inn = box.querySelector(".cp-in");
    move.forEach(function (c) { inn.appendChild(c); });
    var parts = [];
    MORE.forEach(function (m) { if (inn.querySelector(":scope > " + m[0])) parts.push(m[1]); });
    var sum = box.querySelector(".cp-sum"), txt = parts.join(" · ");
    if (sum.textContent !== txt) sum.textContent = txt;
  }
  /* ② 응용 실험실 */  function lab() {
    var L = document.getElementById("lab"); if (!L) return;
    var cases = arr(L.querySelectorAll(".lab-case")).filter(function (c) { return !c.closest(".real-one"); });
    if (cases.length < 2) return;
    var chips = arr(L.querySelectorAll(".lab-chip"));
    if (L._cp == null) {
      L._cp = 0;
      for (var i = 0; i < chips.length; i++) if (!chips[i].classList.contains("ok")) { L._cp = i; break; }
      L.addEventListener("click", function (e) {
        var ch = e.target.closest && e.target.closest(".lab-chip"); if (!ch) return;
        var k = arr(L.querySelectorAll(".lab-chip")).indexOf(ch); if (k < 0) return;
        e.preventDefault(); e.stopPropagation(); go(k);
      }, true);
    }
    if (L._cp >= cases.length) L._cp = cases.length - 1;
    cases.forEach(function (c, i) { c.classList.toggle("cp-hide", i !== L._cp); });
    chips.forEach(function (c, i) { c.classList.toggle("cp-cur", i === L._cp); });
    var nav = L.querySelector(":scope > .cp-nav");
    if (!nav) {
      nav = el("div", "cp-nav");
      nav.innerHTML = "<button type='button' class='cp-prev'>← 이전 사례</button><span class='cp-gap'></span><span class='cp-at'></span><span class='cp-gap'></span><button type='button' class='cp-next'>다음 사례 →</button>";
      nav.querySelector(".cp-prev").addEventListener("click", function () { go(L._cp - 1); });
      nav.querySelector(".cp-next").addEventListener("click", function () { go(L._cp + 1); });
      L.appendChild(nav);
    }
    nav.querySelector(".cp-prev").disabled = L._cp <= 0;
    nav.querySelector(".cp-next").disabled = L._cp >= cases.length - 1;
    var at = "사례 " + (L._cp + 1) + " / " + cases.length;
    if (nav.querySelector(".cp-at").textContent !== at) nav.querySelector(".cp-at").textContent = at;
    function go(k) {
      if (k < 0 || k >= cases.length) return;
      L._cp = k; lab();
      var top = L.getBoundingClientRect().top + window.pageYOffset - 70;
      if (window.pageYOffset > top) window.scrollTo(0, top);
    }
  }
  /* ③ 수준별 문제 */
  function quiz() {
    var Q = document.getElementById("quiz"); if (!Q) return;
    var list = Q.querySelector(".qz-list"); if (!list) return;
    var vis = arr(list.children).filter(function (c) { return c.classList.contains("qz-card") && !c.hidden; });
    var key = vis.map(function (c) { return c.id; }).join(",");
    if (Q._cpKey !== key) { Q._cpKey = key; Q._cpPage = 0; }
    var pages = Math.ceil(vis.length / PER);
    arr(list.children).forEach(function (c) { if (c.classList.contains("qz-card") && c.hidden) c.classList.remove("cp-hide"); });
    vis.forEach(function (c, i) { c.classList.toggle("cp-hide", Math.floor(i / PER) !== Q._cpPage); });
    var nav = Q.querySelector(".cp-nav");
    if (!nav) { nav = el("div", "cp-nav cp-qnav"); list.parentNode.insertBefore(nav, list.nextSibling); }
    if (pages < 2) { nav.hidden = true; return; }
    nav.hidden = false;
    if (nav._pages !== pages || nav._page !== Q._cpPage) {
      nav._pages = pages; nav._page = Q._cpPage; nav.innerHTML = "";
      var lab0 = el("span", "", "문제 쪽"); nav.appendChild(lab0);
      for (var i = 0; i < pages; i++) (function (k) {
        var a = Math.min(vis.length, k * PER + 1), b = Math.min(vis.length, (k + 1) * PER);
        var bt = el("button", k === Q._cpPage ? "on" : "", a === b ? String(a) : a + "–" + b); bt.type = "button";
        bt.addEventListener("click", function () { page(k); }); nav.appendChild(bt);
      })(i);
      nav.appendChild(el("span", "cp-gap"));
      var nx = el("button", "", "다음 문제 →"); nx.type = "button"; nx.disabled = Q._cpPage >= pages - 1;
      nx.addEventListener("click", function () { page(Q._cpPage + 1); }); nav.appendChild(nx);
    }
    function page(k) {
      if (k < 0 || k >= pages) return;
      Q._cpPage = k; quiz();
      var top = list.getBoundingClientRect().top + window.pageYOffset - 90;
      window.scrollTo(0, Math.max(0, top));
    }
  }
  /* ④ 글자 크기 가가가가 — 본문(main)만 확대·축소, 기본은 조금 작게(0.92). 기기마다 기억(localStorage). */
  var FS = [0.85, 0.92, 1, 1.12], FSK = "sth-fs";
  function fsGet() { var v = 0.92; try { var s = parseFloat(localStorage.getItem(FSK)); if (FS.indexOf(s) >= 0) v = s; } catch (e) {} return v; }
  function fsSet(v) { try { localStorage.setItem(FSK, String(v)); } catch (e) {} fsApply(); }
  function fsApply() {
    var m = document.querySelector("main"); if (!m) return;
    var v = fsGet(); m.style.zoom = v === 1 ? "" : String(v);
    var g = document.getElementById("cp-fs"); if (!g) return;
    arr(g.querySelectorAll("button")).forEach(function (b) { var on = parseFloat(b.getAttribute("data-v")) === v; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
    /* 오른쪽 위(휴대폰은 오른쪽 아래)에 고정된 단추들(다크 모드·로그인 등) 가운데 가장 왼쪽 것 바로 왼쪽에 놓는다 */
    var tg = document.querySelector(".theme-toggle");
    if (tg) {
      var cs = getComputedStyle(tg), tr = tg.getBoundingClientRect(), minL = tr.left;
      arr(document.body.children).forEach(function (e) {
        if (e === g) return;
        var ps = getComputedStyle(e).position; if (ps !== "fixed" && ps !== "sticky") return;
        var r = e.getBoundingClientRect(); if (!r.width || r.width > 260) return;
        if (r.bottom < tr.top - 4 || r.top > tr.bottom + 4) return;
        if (r.left > window.innerWidth / 2 && r.left < minL) minL = r.left;
      });
      g.style.top = cs.top === "auto" ? "auto" : cs.top; g.style.bottom = cs.bottom === "auto" ? "auto" : cs.bottom;
      g.style.right = (window.innerWidth - minL + 8) + "px";
    }
  }
  function fsBuild() {
    if (document.getElementById("cp-fs")) return;
    var g = el("div", "cp-fs"); g.id = "cp-fs"; g.setAttribute("role", "group"); g.setAttribute("aria-label", "글자 크기");
    FS.forEach(function (v, i) {
      var b = el("button", "", "가"); b.type = "button"; b.setAttribute("data-v", v); b.title = ["아주 작게", "작게(기본)", "보통", "크게"][i];
      b.style.fontSize = [12, 14, 16, 18][i] + "px";
      b.addEventListener("click", function () { fsSet(v); }); g.appendChild(b);
    });
    document.body.appendChild(g);
    window.addEventListener("resize", fsApply);
  }
  function apply() { timer = 0; try { story(); lab(); quiz(); fsBuild(); fsApply(); } catch (e) { if (window.console) console.warn("compact", e); } }
  function soon() { if (!timer) timer = setTimeout(apply, 80); }
  function start() {
    apply();
    new MutationObserver(soon).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    document.addEventListener("click", function () { setTimeout(apply, 60); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

/* ---------- 자료 종류 배지 · '이 모형이 실제와 다른 점' 카드 — 2026-11-27 ----------
   그림마다 그것이 무엇인지 작은 배지로 밝힌다(ESS Lab 검토에서 얻은 설계 아이디어, 코드는 새로 씀).
     · 대상: .canvas-wrap(이야기·실험실·실제 자료의 그림), figure.hero-art(이야기 첫 삽화), 그 밖에 [data-kind] 를 단 요소
     · 종류: data-kind="model calc" 처럼 공백으로 여러 개. 그 요소에 없으면 가장 가까운 조상의 data-kind,
             그것도 없으면 실제 자료 칸(.real-sec) 안은 obs, 삽화는 sketch, 나머지 그림은 model.
         sketch 모식도 · model 모형 · obs 실제 관측값 · text 교과서 수록값 · calc 계산값
     · 자리: 기본은 오른쪽 위(실제 자료 칸 안은 왼쪽 아래, 삽화는 늘 그림의 오른쪽 위). 그림과 겹치면 data-kind-pos="tl|tr|bl|br"
             를 그림 틀이나 조상(실제 자료 카드 = 사례의 kindPos)에 단다. data-kind="none" 이면 달지 않는다.
     · 배지를 누르면 그 종류의 뜻이 한 줄로 나온다(터치 기기에서도 읽히게).
   '실제와 다른 점'은 단원 HTML 의 <details class="model-gap"> 에 쓰고, 모양만 여기서 맞춘다(지침: _tools/STUDIO_GUIDE.md). */
(function () {
  "use strict";
  var KINDS = {
    sketch: ["모식도", "실제 모습을 이해하기 쉽게 단순하게 그린 그림입니다. 사진이 아니며 크기·색은 실제와 다를 수 있습니다."],
    model: ["모형", "몇 가지 규칙(식)만 넣어 움직이게 만든 모형입니다. 실제 현상의 일부만 담고 있습니다."],
    obs: ["실제 관측값", "실제로 재거나 관측한 자료입니다. 출처는 그림 아래나 '실제와 다른 점' 카드에 있습니다."],
    text: ["교과서 수록값", "교과서와 참고 자료에 실린 대표값입니다. 측정 방법과 자료에 따라 조금씩 다를 수 있습니다."],
    calc: ["계산값", "식에 값을 넣어 계산한 결과입니다. 넣은 값이 바뀌면 결과도 바뀝니다."]
  };
  function css() {
    if (document.getElementById("kind-css")) return;
    var s = document.createElement("style"); s.id = "kind-css";
    s.textContent =
      "figure.hero-art{position:relative}" +
      ".kind-badges{position:absolute;z-index:3;display:flex;gap:4px;flex-wrap:wrap;max-width:60%;pointer-events:none}" +
      ".kind-badges.tr{top:6px;right:6px;justify-content:flex-end}.kind-badges.tl{top:6px;left:6px}.kind-badges.br{bottom:6px;right:6px;justify-content:flex-end}.kind-badges.bl{bottom:6px;left:6px}" +
      ".kind-b{pointer-events:auto;font:800 10.5px/1 'Gothic A1','Segoe UI',sans-serif;padding:3px 6px;border-radius:999px;border:1.5px solid;background:rgba(255,255,255,.86);cursor:help;letter-spacing:-.01em;box-shadow:0 1px 2px rgba(0,0,0,.12)}" +
      ".kind-b[data-k=sketch]{color:#6d28d9;border-color:#a78bfa}.kind-b[data-k=model]{color:#1d4ed8;border-color:#93c5fd}.kind-b[data-k=obs]{color:#047857;border-color:#6ee7b7}.kind-b[data-k=text]{color:#b45309;border-color:#fcd34d}.kind-b[data-k=calc]{color:#334155;border-color:#94a3b8}" +
      ".kind-tip{position:absolute;z-index:4;max-width:min(320px,80%);background:#fff;color:#1e293b;border:1.5px solid #cbd5e1;border-radius:10px;padding:8px 10px;font:600 12.5px/1.45 'Gothic A1','Segoe UI',sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.15)}" +
      ".kind-tip.tr{top:30px;right:6px}.kind-tip.tl{top:30px;left:6px}.kind-tip.br{bottom:30px;right:6px}.kind-tip.bl{bottom:30px;left:6px}" +
      "details.model-gap{margin:14px 0 6px;border:2px solid var(--line,#d6dde6);border-radius:14px;background:var(--card,#fff);padding:0 14px}" +
      "details.model-gap>summary{cursor:pointer;list-style:none;padding:11px 0;font-weight:800;font-size:15px;display:flex;align-items:center;gap:8px}" +
      "details.model-gap>summary::-webkit-details-marker{display:none}" +
      "details.model-gap>summary::after{content:'▾ 열어 보기';margin-left:auto;font-size:12.5px;font-weight:700;color:var(--mute,#64748b)}" +
      "details.model-gap[open]>summary::after{content:'▴ 접기'}" +
      "details.model-gap ul{margin:0 0 8px;padding-left:20px;line-height:1.6}details.model-gap li{margin:3px 0}" +
      "details.model-gap li b{font-weight:800}details.model-gap .gap-src{margin:6px 0 12px;font-size:13px;color:var(--mute,#64748b);line-height:1.55}" +
      "@media print{.kind-tip{display:none}}";
    document.head.appendChild(s);
  }
  function kindsOf(el) {
    var own = el.getAttribute("data-kind");
    if (!own) { var a = el.parentElement && el.parentElement.closest("[data-kind]"); if (a) own = a.getAttribute("data-kind"); }
    if (!own) own = el.closest(".real-sec") ? "obs" : (el.matches("figure.hero-art") ? "sketch" : "model");
    return own.split(/\s+/).filter(function (k) { return KINDS[k]; });
  }
  function badge(el) {
    if (el._kindDone) return;
    el._kindDone = true;
    var ks = kindsOf(el); if (!ks.length) return;
    var hero = el.matches("figure.hero-art");
    var pa = el.closest("[data-kind-pos]");
    var pos = hero ? "tr" : ((pa && pa.getAttribute("data-kind-pos")) || (el.closest(".real-sec") ? "bl" : "tr"));
    var box = document.createElement("div"); box.className = "kind-badges " + pos;
    box.setAttribute("role", "note");
    var tip = null;
    ks.forEach(function (k) {
      var b = document.createElement("button"); b.type = "button"; b.className = "kind-b"; b.setAttribute("data-k", k);
      b.textContent = KINDS[k][0]; b.title = KINDS[k][1]; b.setAttribute("aria-label", "자료 종류: " + KINDS[k][0] + ". " + KINDS[k][1]);
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        if (tip && tip._k === k) { tip.remove(); tip = null; return; }
        if (tip) tip.remove();
        tip = document.createElement("div"); tip.className = "kind-tip " + pos; tip._k = k;
        tip.innerHTML = "<b>" + KINDS[k][0] + "</b> · " + KINDS[k][1];
        el.appendChild(tip);
      });
      box.appendChild(b);
    });
    el.appendChild(box);
    if (hero) { box._hero = el; heroes.push(box); place(box); }
  }
  /* 삽화는 그림(img) 오른쪽 위에 — 설명 글·'크게' 단추와 겹치지 않게 그림 자리를 재서 놓는다 */
  var heroes = [];
  function place(box) {
    var f = box._hero, im = f.querySelector("img"); if (!im) return;
    box.style.top = (im.offsetTop + 6) + "px";
    box.style.right = Math.max(6, f.clientWidth - (im.offsetLeft + im.offsetWidth) + 6) + "px";
  }
  function placeAll() { heroes.forEach(place); }
  function scan() {
    timer = 0;
    var list = document.querySelectorAll(".canvas-wrap, figure.hero-art, [data-kind]:not(.canvas-wrap):not(figure):not(details):not(section):not(.real-one):not(.lab-case)");
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.closest(".kind-badges")) continue;
      if (el.getAttribute("data-kind") === "none") { el._kindDone = true; continue; }
      if (!el.matches(".canvas-wrap, figure.hero-art") && getComputedStyle(el).position === "static") el.style.position = "relative";
      badge(el);
    }
    placeAll();
  }
  var timer = 0;
  function soon() { if (!timer) timer = setTimeout(scan, 120); }
  function start() {
    css(); scan();
    window.addEventListener("resize", placeAll); window.addEventListener("load", placeAll);
    document.addEventListener("load", function (e) { if (e.target && e.target.tagName === "IMG") placeAll(); }, true);
    new MutationObserver(soon).observe(document.body, { childList: true, subtree: true });
    document.addEventListener("click", function () { var t = document.querySelectorAll(".kind-tip"); for (var i = 0; i < t.length; i++) t[i].remove(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
/* ---------- 예측 → 확인 · 탐구 모드 / 시연 모드 — 2026-11-27 (ESS Lab 검토에서 얻은 설계 아이디어, 코드는 새로 씀) ----------
   시뮬레이션 장면에서 먼저 예측을 고르고, 실험한 뒤 확인한다. 틀린 보기마다 왜 틀렸는지(오개념)를 보여 준다.
     <div class="pv" data-key="p1-3" data-form="3">          ← key: 단원 안에서 겹치지 않는 이름, data-form: 같은 소단원 형성평가 문항 번호(없어도 됨)
       <p class="pv-q">가지를 위로 올리면 잎 두께는?</p>
       <button class="pv-o" data-ok>두꺼워진다</button>
       <button class="pv-o" data-why="빛이 적은 곳 잎이 넓고 얇습니다 …">얇아진다</button>
       <button class="pv-o" data-why="…">그대로다</button>
       <p class="pv-a">빛이 센 곳 잎은 울타리 조직이 여러 겹이라 두껍습니다.</p>
     </div>
   · 탐구 모드(학생 기본): 예측을 고르기 전에는 바로 뒤 실험판(.stage-card)이 잠긴다. 고른 뒤 실험하고, 본 것을 한 줄 기록하면(또는
     그 장면 미션을 끝내면) '예측 확인하기'가 열린다. 이야기의 마지막 장면(결말)은 그 이야기의 예측 확인을 모두 마쳐야 열린다.
     미션이 어려워도 기록만 쓰면 확인할 수 있으므로 막혀서 못 나가는 일은 없다.
   · 시연 모드(교사 기본: 교사 기기·?open=1): 잠금 없음, '정답 보기' 바로 가능. 이야기 막대에 모드 전환 단추(교사에게만).
     칠판모드 탭의 '🧪 시뮬레이션 시연'·칠판 강의 화면의 '🧪 시연' 은 ?open=1&mode=demo&sec=NN 으로 연다.
     ?mode=inquiry 로 교사도 학생 화면을 미리 볼 수 있다. 학생 기기는 늘 탐구 모드. */
(function () {
  "use strict";
  var T = !!window.STH_TEACHER, MODE = null;
  try { MODE = localStorage.getItem("sth-mode"); } catch (e) {}
  if (!T) MODE = "inquiry";
  else { var mm = /[?&]mode=(demo|inquiry)/.exec(location.search); if (mm) MODE = mm[1]; if (MODE !== "inquiry") MODE = "demo"; }
  window.STH_MODE = MODE;
  document.documentElement.classList.add(MODE === "demo" ? "sth-demo" : "sth-inquiry");
  var BASE = "sth-pv-" + location.pathname + "-";
  function get(k) { try { return JSON.parse(localStorage.getItem(BASE + k) || "null") || {}; } catch (e) { return {}; } }
  function put(k, v) { try { localStorage.setItem(BASE + k, JSON.stringify(v)); } catch (e) {} }
  function el(t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
  function css() {
    if (document.getElementById("pv-css")) return;
    var s = el("style"); s.id = "pv-css";
    s.textContent =
      ".pv{margin:14px 0;padding:14px 16px;border:2px solid #c7d2fe;border-radius:16px;background:linear-gradient(180deg,#f5f7ff,#fff);color:#1e293b}" +
      ".pv-h{display:flex;align-items:center;gap:8px;font-weight:900;font-size:13px;color:#4338ca;letter-spacing:.02em;margin-bottom:6px}" +
      ".pv-h .pv-mode{margin-left:auto;font-weight:700;font-size:12px;color:#64748b}" +
      ".pv-q{margin:0 0 10px;font-weight:800;font-size:16px;line-height:1.5}" +
      ".pv-os{display:grid;gap:8px}.pv-o{display:block;width:100%;text-align:left;padding:10px 14px;border:2px solid #cbd5e1;border-radius:12px;background:#fff;color:#1e293b;font:inherit;font-weight:700;cursor:pointer;line-height:1.45}" +
      ".pv-o:hover:not([disabled]){border-color:#6366f1}.pv-o.picked{border-color:#4f46e5;background:#eef2ff}.pv-o[disabled]{cursor:default;opacity:.75}" +
      ".pv-o .pv-w{display:none;margin-top:6px;font-weight:600;font-size:13.5px;color:#9f1239}" +
      ".pv.shown .pv-o{opacity:1}.pv.shown .pv-o.ok{border-color:#16a34a;background:#f0fdf4}.pv.shown .pv-o.ok::after{content:' ✓ 맞는 예측';color:#15803d;font-weight:900}" +
      ".pv.shown .pv-o.bad .pv-w{display:block}.pv.shown .pv-o.bad.picked{border-color:#e11d48;background:#fff1f2}.pv.shown .pv-o.bad.picked::before{content:'내 예측 ✗ ';color:#be123c;font-weight:900}" +
      ".pv-a{display:none;margin:10px 0 0;padding:10px 12px;border-radius:12px;background:#ecfdf5;font-weight:600;line-height:1.55}.pv.shown .pv-a{display:block}" +
      ".pv-rec{display:none;margin-top:10px}.pv.picked-one .pv-rec,.pv.shown .pv-rec{display:block}" +
      ".pv-rec label{display:block;font-weight:800;font-size:13.5px;margin-bottom:4px}.pv-rec textarea{width:100%;min-height:44px;border:2px solid #cbd5e1;border-radius:10px;padding:8px 10px;font:inherit;resize:vertical;box-sizing:border-box}" +
      ".pv-go{margin-top:8px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}.pv-go .pv-note{font-size:13px;color:#64748b}" +
      ".pv-form{display:none;margin-top:8px;font-weight:800;font-size:13.5px}.pv.shown .pv-form{display:inline-block}" +
      ".sth-demo .pv-rec{display:none!important}" +
      ".pv-veil{position:relative}.pv-veil>*:not(.pv-veil-msg){filter:blur(2px) grayscale(.4);opacity:.45;pointer-events:none;user-select:none}" +
      ".pv-veil-msg{position:absolute;z-index:5;left:50%;top:40px;transform:translateX(-50%);background:#fff;border:2px solid #6366f1;border-radius:999px;padding:9px 18px;font-weight:900;color:#3730a3;box-shadow:0 6px 18px rgba(0,0,0,.12);white-space:nowrap}" +
      ".pv-endlock>*:not(.scene-head):not(.pv-endmsg){display:none!important}" +
      ".pv-endmsg{margin:12px 0;padding:16px;border:2px dashed #6366f1;border-radius:16px;background:#f5f7ff;color:#1e293b;font-weight:700;line-height:1.6}.pv-endmsg button{margin:6px 6px 0 0}" +
      ".pv-mode-sw{margin-left:8px;font-weight:700;font-size:12.5px;padding:6px 10px;border-radius:999px;border:2px solid #6366f1;background:#fff;color:#3730a3;cursor:pointer}" +
      ".pv-mode-tag{margin-left:8px;font-size:12.5px;font-weight:800;color:#4338ca}" +
      "@media print{.pv-veil-msg,.pv-mode-sw{display:none}}";
    document.head.appendChild(s);
  }
  function secOf(n) { var p = n.closest(".tab-panel"); if (!p) return ""; var b = document.querySelector('.tab-btn[data-tab="' + p.getAttribute("data-panel") + '"]'); return b ? (b.getAttribute("data-sec") || "") : ""; }
  function stageAfter(box) { var n = box.nextElementSibling; while (n && !n.classList.contains("stage-card") && !n.classList.contains("mission") && !n.classList.contains("pv")) n = n.nextElementSibling; return n && n.classList.contains("stage-card") ? n : null; }
  function missionDone(box) { var sc = box.closest(".scene"); if (!sc) return false; var ms = sc.querySelectorAll(".mission"); if (!ms.length) return false; for (var i = 0; i < ms.length; i++) if (!ms[i].classList.contains("ok")) return false; return true; }
  var all = [];
  function build(box) {
    if (box._pv) return; box._pv = true; all.push(box);
    var key = box.getAttribute("data-key") || ("pv" + all.length), st = get(key);
    var opts = Array.prototype.slice.call(box.querySelectorAll(".pv-o")), qEl = box.querySelector(".pv-q"), aEl = box.querySelector(".pv-a");
    box.insertBefore(el("div", "pv-h", "🔮 먼저 예측하기<span class='pv-mode'>" + (MODE === "demo" ? "시연 모드 · 바로 정답을 볼 수 있음" : "고르기 → 실험 → 본 것 기록 → 확인") + "</span>"), box.firstChild);
    var os = el("div", "pv-os");
    if (qEl && qEl.nextSibling) box.insertBefore(os, qEl.nextSibling); else box.appendChild(os);
    opts.forEach(function (o, i) {
      os.appendChild(o); o.type = "button";
      o.classList.add(o.hasAttribute("data-ok") ? "ok" : "bad");
      var w = o.getAttribute("data-why"); if (w && !o.hasAttribute("data-ok")) o.appendChild(el("span", "pv-w", "왜 아닐까? " + w));
      o.addEventListener("click", function () {
        if (MODE !== "demo" && typeof st.i === "number") return;     /* 탐구 모드: 처음 고른 예측은 바꾸지 않는다 */
        st.i = i; put(key, st); update();
      });
    });
    var rec = el("div", "pv-rec", "<label>✏️ 실험해 보고 본 것을 한 줄로 적어 보세요</label><textarea maxlength='300' placeholder='예: ○○을 바꿨더니 …'></textarea><div class='pv-go'><button type='button' class='btn primary pv-check'>예측 확인하기</button><span class='pv-note'></span></div>");
    if (aEl) box.insertBefore(rec, aEl); else box.appendChild(rec);
    var ta = rec.querySelector("textarea"), chk = rec.querySelector(".pv-check"), note = rec.querySelector(".pv-note");
    ta.value = st.r || "";
    ta.addEventListener("input", function () { st.r = ta.value; put(key, st); paint(); });
    chk.addEventListener("click", function () { st.s = 1; put(key, st); update(); });
    if (MODE === "demo") {
      var db = el("button", "btn pv-show", "정답 보기"); db.type = "button";
      var g = el("div", "pv-go"); g.appendChild(db);
      if (aEl) box.insertBefore(g, aEl); else box.appendChild(g);
      db.addEventListener("click", function () { box.classList.toggle("shown"); db.textContent = box.classList.contains("shown") ? "정답 가리기" : "정답 보기"; });
    }
    var fq = box.getAttribute("data-form"), sec = secOf(box);
    if (fq && sec) { var a = el("a", "pv-form", "📝 형성평가 " + fq + "번에서 다시 확인하기 →"); a.href = "form-" + sec + ".html"; a.target = "_blank"; a.rel = "noopener"; box.appendChild(a); }
    var stage = stageAfter(box), veilMsg = null;
    function paint() {
      var picked = typeof st.i === "number";
      opts.forEach(function (o, i) { o.classList.toggle("picked", st.i === i); o.disabled = MODE !== "demo" && picked && st.i !== i && !st.s; });
      box.classList.toggle("picked-one", picked);
      if (MODE === "demo") return;
      box.classList.toggle("shown", !!st.s);
      var md = missionDone(box), recOK = (st.r || "").replace(/\s/g, "").length >= 5;
      chk.disabled = !(picked && (md || recOK)); chk.hidden = !!st.s; ta.readOnly = !!st.s;
      note.textContent = st.s || !picked ? "" : md ? "미션을 끝냈어요. 한 줄 기록을 남기고 확인해 보세요." : (recOK ? "미션까지 끝내고 확인하면 더 좋아요." : "본 것을 5글자 넘게 적으면 확인할 수 있어요.");
      if (stage) {
        stage.classList.toggle("pv-veil", !picked);
        if (!picked && !veilMsg) { veilMsg = el("div", "pv-veil-msg", "🔒 위에서 예측을 하나 고르면 실험판이 열립니다"); stage.appendChild(veilMsg); }
        if (picked && veilMsg) { veilMsg.remove(); veilMsg = null; if (window.redrawCanvases) window.redrawCanvases(); }
      }
    }
    box._done = function () { return MODE === "demo" || !!get(key).s; };
    box._paint = paint;
  }
  /* 이야기 마지막 장면(결말) 잠금 — 탐구 모드에서만 */
  function update() {
    all.forEach(function (b) { b._paint(); });
    if (MODE === "demo") return;
    Array.prototype.forEach.call(document.querySelectorAll(".episode"), function (ep) {
      var sc = ep.querySelectorAll(":scope > .scene"); if (sc.length < 2) return;
      var last = sc[sc.length - 1];
      var boxes = Array.prototype.slice.call(ep.querySelectorAll(".pv")).filter(function (b) { return b._pv && !last.contains(b); });
      if (!boxes.length) return;
      var left = boxes.filter(function (b) { return !b._done(); });
      last.classList.toggle("pv-endlock", left.length > 0);
      var msg = last.querySelector(".pv-endmsg");
      if (!left.length) { if (msg) msg.remove(); return; }
      if (!msg) { msg = el("div", "pv-endmsg"); var hd = last.querySelector(".scene-head"); last.insertBefore(msg, hd ? hd.nextSibling : last.firstChild); }
      var sig = left.map(function (b) { return Array.prototype.indexOf.call(sc, b.closest(".scene")); }).join(",");
      if (msg._sig === sig) return; msg._sig = sig;
      var dots = ep.querySelectorAll(".ep-dot");
      msg.innerHTML = "🔒 <b>탐구 모드</b> · 이 이야기의 예측 확인을 모두 마치면 결말이 열립니다. 남은 것 " + left.length + "개<br>";
      sig.split(",").forEach(function (s) {
        var idx = +s, go = el("button", "btn", "장면 " + (idx + 1) + "(으)로 가기"); go.type = "button";
        go.addEventListener("click", function () { if (dots[idx]) dots[idx].click(); });
        msg.appendChild(go);
      });
    });
  }
  /* 이야기 막대에 모드 표시 · 교사 전환 단추, 칠판모드 탭 줄마다 '🧪 시뮬레이션 시연'(교사에게만) */
  function bars() {
    Array.prototype.forEach.call(document.querySelectorAll(".ep-bar"), function (bar) {
      var ep = bar.closest(".episode");
      if (bar._pcm || !ep || !ep.querySelector(".pv")) return; bar._pcm = true;
      var rs = bar.querySelector(".ep-reset");
      if (T) {
        var b = el("button", "pv-mode-sw", MODE === "demo" ? "📺 시연 모드 ▸ 학생 탐구 모드로 보기" : "🔬 탐구 모드 ▸ 시연 모드로");
        b.type = "button"; b.title = "교사에게만 보입니다. 학생 기기는 늘 탐구 모드입니다.";
        b.addEventListener("click", function () {
          try { localStorage.setItem("sth-mode", MODE === "demo" ? "inquiry" : "demo"); } catch (e) {}
          location.href = location.href.replace(/([?&])mode=(demo|inquiry)(&|$)/, "$1").replace(/[?&]$/, "");
        });
        bar.insertBefore(b, rs);
      } else bar.insertBefore(el("span", "pv-mode-tag", "🔬 탐구 모드"), rs);
    });
    if (T) Array.prototype.forEach.call(document.querySelectorAll(".board-row"), function (row) {
      if (row._pcm) return; var a0 = row.querySelector('a[href^="board-"]'); if (!a0) return; row._pcm = true;
      var m = /board-(\d+)\.html/.exec(a0.getAttribute("href")); if (!m) return;
      var a = el("a", "btn", "🧪 시뮬레이션 시연"); a.href = "?open=1&mode=demo&sec=" + m[1]; a.style.textDecoration = "none";
      a.title = "이 소단원 이야기를 잠금 없는 시연 모드로 엽니다(교사에게만 보임)";
      a0.parentNode.appendChild(a);
    });
  }
  var timer = 0;
  function scan() { timer = 0; var bx = document.querySelectorAll(".pv"); for (var i = 0; i < bx.length; i++) build(bx[i]); bars(); update(); }
  function soon() { if (!timer) timer = setTimeout(scan, 150); }
  function start() {
    css(); scan();
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) { var t = ms[i].target; if (ms[i].type === "childList" ? !(t.closest && t.closest(".pv-endmsg,.kind-badges,.kind-tip")) : (t.classList && t.classList.contains("mission"))) { soon(); return; } }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
