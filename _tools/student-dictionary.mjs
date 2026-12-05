/*
 * 학생용 배포판 '과학 인물·개념 사전' (2026-12-05 회장님 "과학용어사전 진행해")
 *   build_student.mjs 가 부른다: buildDictionary({ OUT, courses, BASE, SITE, esc }) → dictionary/index.html 을 쓰고 { count, people, laws } 를 돌려준다.
 * 재료: 각 과목 <과목>/assets/people-data.js (window.STH_PEOPLE, _tools/make_people.py 가 위키백과·위키데이터에서 받아 검토한 인물·법칙 카드).
 *   같은 이름은 한 항목으로 합치고, 그 이름을 data-view="who:이름"·"law:이름" 으로 부르는 단원을 찾아 '나오는 단원' 링크를 단다(못 찾으면 과목 첫 화면).
 * 화면: HTML 한 장. 카드는 미리 그려 두고(검색엔진이 읽음), 인라인 스크립트는 검색·탭·과목 거르기만. 외부 스크립트 없음.
 */
import fs from "node:fs";
import path from "node:path";
const NORM = (s) => String(s || "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const SAFE_URL = (u) => /^https:\/\/([a-z-]+\.)?wikipedia\.org\//.test(String(u || "")) ? u : "";

const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const MERGE = { "ㄲ": "ㄱ", "ㄸ": "ㄷ", "ㅃ": "ㅂ", "ㅆ": "ㅅ", "ㅉ": "ㅈ" };
function initial(s) {
  const c = String(s).trim().charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) { const j = CHO[Math.floor((c - 0xac00) / 588)]; return MERGE[j] || j; }
  if (/[A-Za-z]/.test(String(s).trim()[0] || "")) return "A–Z";
  return "기타";
}
const ORDER = ["ㄱ", "ㄴ", "ㄷ", "ㄹ", "ㅁ", "ㅂ", "ㅅ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ", "A–Z", "기타"];
const yn = (y) => (y < 0 ? "기원전 " + -y : String(y));
function yt(o) { if (!o) return ""; return o[1] >= 9 ? yn(o[0]) : o[1] === 8 ? yn(o[0]) + "년대" : o[0] < 0 ? "기원전 " + (Math.floor((-o[0] - 1) / 100) + 1) + "세기" : Math.ceil(o[0] / 100) + "세기"; }
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const idOf = (k) => k.replace(/[\s"'<>&#%?/\\]+/g, "_");
function firstSentence(x) { const m = /^(.{8,90}?[다요]\.)/.exec(String(x || "")); return m ? m[1] : String(x || "").slice(0, 80) + (String(x || "").length > 80 ? "…" : ""); }

export function buildDictionary({ OUT, courses, BASE, SITE, esc }) {
  const items = new Map(); /* 이름 → { e, subjects:Set, units: Map(href → label) } */
  for (const c of courses) {
    const f = path.join(OUT, c.repo, "assets", "people-data.js");
    if (!fs.existsSync(f)) continue;
    /* 코드로 실행하지 않고 JSON 부분만 읽는다(make_people.py 가 쓰는 "window.STH_PEOPLE = {…};" 꼴) */
    const src = fs.readFileSync(f, "utf8"), at = src.indexOf("window.STH_PEOPLE");
    if (at < 0) continue;
    const json = src.slice(src.indexOf("=", at) + 1).trim().replace(/;\s*$/, "");
    let P; try { P = JSON.parse(json); } catch (err) { throw new Error(`${c.repo}/assets/people-data.js 를 JSON 으로 읽지 못함: ${err.message}`); }
    if (!P || typeof P !== "object") continue;
    /* 이 과목 단원 파일들(한 번만 읽음) */
    const units = fs.readdirSync(path.join(OUT, c.repo), { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== "assets" && fs.existsSync(path.join(OUT, c.repo, d.name, "index.html")))
      .map((d) => {
        const dir = path.join(OUT, c.repo, d.name);
        const text = fs.readdirSync(dir).filter((n) => /\.(html|js)$/i.test(n)).map((n) => fs.readFileSync(path.join(dir, n), "utf8")).join("\n");
        const title = ((/<title>([^<]*)<\/title>/.exec(fs.readFileSync(path.join(dir, "index.html"), "utf8")) || [])[1] || d.name).replace(/\s*—\s*관측 스테이션\s*$/, "");
        return { slug: d.name, text, title };
      });
    for (const [k, e] of Object.entries(P)) {
      if (!e || typeof e !== "object" || !e.t) continue;
      if (!items.has(k)) items.set(k, { e, subjects: new Set(), units: new Map() });
      const it = items.get(k);
      it.subjects.add(c.repo);
      const re = new RegExp(`(?:who|law):${reEsc(k)}(?=["'\\\\|<])`);
      let hit = false;
      for (const u of units) if (re.test(u.text)) { hit = true; it.units.set(`../${c.repo}/${u.slug}/`, `${c.name} · ${u.slug} ${u.title}`); }
      if (!hit) it.units.set(`../${c.repo}/`, `${c.name} (과목 첫 화면)`);
    }
  }
  const list = [...items.entries()].sort((a, b) => a[1].e.t.localeCompare(b[1].e.t, "ko"));
  const people = list.filter(([, v]) => v.e.k === "p").length, laws = list.length - people;
  const used = courses.filter((c) => list.some(([, v]) => v.subjects.has(c.repo)));

  const card = ([k, v]) => {
    const e = v.e, isP = e.k === "p";
    const years = isP && (e.b || e.e) ? `${yt(e.b) || "?"} ~ ${e.e ? yt(e.e) : ""}` : "";
    const meta = [years, (e.c || []).join("·"), e.nobel ? "노벨상" : ""].filter(Boolean).join(" · ");
    const d = e.d ? String(e.d) : firstSentence(e.x);
    const txt = NORM([e.t, k, e.d || "", e.x || "", (e.c || []).join(" ")].join(" "));
    const img = isP && /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(e.img || "")
      ? `<img class="ph" src="${esc(e.img)}" alt="${esc(e.t)} 사진(위키미디어 공용)" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="56" height="56">`
      : `<span class="ph ic" aria-hidden="true">${isP ? "👤" : "📐"}</span>`;
    return `<article class="term" id="${esc(idOf(k))}" data-k="${isP ? "p" : "l"}" data-s="${[...v.subjects].join(" ")}" data-txt="${esc(txt)}">
<details><summary>${img}<span class="hd"><b class="nm">${esc(e.t)}</b><span class="kd ${isP ? "kp" : "kl"}">${isP ? "인물" : "법칙·개념"}</span>${meta ? `<small class="mt">${esc(meta)}</small>` : ""}<span class="d">${esc(d)}</span></span><span class="chev" aria-hidden="true">＋</span></summary>
<div class="bd"><p>${esc(e.x || "")}</p>
<div class="un"><b>나오는 단원</b>${[...v.units].map(([h, l]) => `<a href="${esc(h)}">${esc(l)}</a>`).join("")}</div>
<p class="src">출처: ${SAFE_URL(e.url) ? `<a href="${esc(SAFE_URL(e.url))}" rel="noopener" target="_blank">위키백과 「${esc(e.t)}」</a>` : `위키백과 「${esc(e.t)}」`} (CC BY-SA 4.0), 받은 날 ${esc(e.at || "")} · <a href="#${esc(idOf(k))}" class="perma">이 항목 주소</a></p></div></details></article>`;
  };
  const groups = {};
  for (const it of list) (groups[initial(it[1].e.t)] ||= []).push(it);
  const body = ORDER.filter((g) => groups[g]).map((g) => `<section class="grp" data-g="${esc(g)}"><h2>${esc(g)}</h2>\n${groups[g].map(card).join("\n")}</section>`).join("\n");

  const ld = { "@context": "https://schema.org", "@type": "DefinedTermSet", name: "과학 인물·개념 사전", url: BASE + "dictionary/", inLanguage: "ko",
    description: `고등학교 과학 수업에 나오는 과학자 ${people}명과 법칙·개념 ${laws}개`,
    hasDefinedTerm: list.map(([k, v]) => ({ "@type": "DefinedTerm", name: v.e.t, description: v.e.d || firstSentence(v.e.x), url: `${BASE}dictionary/#${encodeURIComponent(idOf(k))}`, inDefinedTermSet: BASE + "dictionary/" })) };
  const desc = `고등학교 과학 12과목에 나오는 과학자 ${people}명과 법칙·개념 ${laws}개를 한곳에. 이름으로 찾고, 한 줄 뜻과 요약을 보고, 그 낱말이 나오는 단원으로 바로 갑니다.`;
  const btn = (cls, val, label, n, on) => `<button type="button" class="${cls}" data-v="${val}" aria-pressed="${on ? "true" : "false"}">${label}${n != null ? ` <span class="n">${n}</span>` : ""}</button>`;

  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<script src="../student-only.js" data-noall="1"></script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>과학 인물·개념 사전 — ${esc(SITE)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${BASE}dictionary/">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(SITE)}"><meta property="og:title" content="과학 인물·개념 사전"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${BASE}og.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../assets/hub-icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="../assets/hub-icon-192.png">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
<style>
:root{--bg:#F7F8F5;--card:#fff;--ink:#17201D;--muted:#5E6A66;--teal:#0F7A70;--teal-soft:#E4F2EF;--warm:#A3562B;--line:rgba(23,32,29,.10);--r:18px}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:960px;margin:0 auto;padding:44px 20px 80px}
a{color:var(--teal)}
.back{display:inline-block;margin-bottom:22px;font-weight:700;text-decoration:none}
.eyebrow{color:var(--teal);font-weight:800;letter-spacing:.14em;font-size:13px}
h1{font-size:clamp(32px,7vw,52px);line-height:1.15;margin:10px 0 14px;font-weight:900;letter-spacing:-.02em;word-break:keep-all}
.lead{font-size:18px;color:var(--muted);margin:0 0 30px;max-width:640px;word-break:keep-all}
.bar{position:sticky;top:0;z-index:5;background:linear-gradient(var(--bg) 85%,rgba(247,248,245,0));padding:12px 0 14px;margin:0 -4px}
.search{display:flex;align-items:center;gap:10px;background:#fff;border:1.5px solid var(--line);border-radius:999px;padding:0 18px;min-height:56px;box-shadow:0 2px 10px rgba(0,0,0,.04)}
.search:focus-within{border-color:var(--teal)}
.search input{flex:1;border:0;outline:0;font:inherit;font-size:18px;background:transparent;min-width:0;color:inherit}
.row{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.row button{font:inherit;font-size:15px;font-weight:700;min-height:44px;padding:8px 16px;border-radius:999px;border:1.5px solid var(--line);background:#fff;color:var(--ink);cursor:pointer}
.row button .n{font-weight:500;color:var(--muted);font-size:13px}
.row button[aria-pressed=true]{background:var(--teal);border-color:var(--teal);color:#fff}.row button[aria-pressed=true] .n{color:#D4EEE9}
.row.subj button{font-size:14px;min-height:40px;padding:6px 14px;font-weight:600}
.count{margin:6px 2px 0;color:var(--muted);font-size:14px}
.grp h2{font-size:22px;margin:34px 0 12px;color:var(--warm);font-weight:900}
.term{background:var(--card);border:1px solid var(--line);border-radius:var(--r);margin:0 0 10px;box-shadow:0 1px 2px rgba(0,0,0,.03);scroll-margin-top:150px}
.term:target{border-color:var(--teal);box-shadow:0 0 0 3px var(--teal-soft)}
summary{list-style:none;display:flex;gap:14px;align-items:flex-start;padding:16px 18px;cursor:pointer;min-height:64px}
summary::-webkit-details-marker{display:none}
.ph{width:56px;height:56px;border-radius:50%;object-fit:cover;flex:none;background:var(--teal-soft)}
.ph.ic{display:grid;place-items:center;font-size:24px}
.hd{flex:1;min-width:0}
.nm{font-size:19px;margin-right:8px;word-break:keep-all}
.kd{display:inline-block;font-size:12px;font-weight:800;padding:2px 9px;border-radius:999px;vertical-align:2px}
.kp{background:#FBEDE4;color:var(--warm)}.kl{background:var(--teal-soft);color:var(--teal)}
.mt{display:block;color:var(--muted);font-size:13px;margin-top:2px}
.d{display:block;margin-top:4px;color:#33403C;word-break:keep-all}
.chev{flex:none;font-size:20px;color:var(--muted);line-height:56px;transition:transform .2s}
details[open] .chev{transform:rotate(45deg)}
.bd{padding:0 18px 18px 88px;color:#2C3632}
.bd p{margin:0 0 12px;word-break:keep-all}
.un{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
.un b{font-size:13px;color:var(--muted);margin-right:2px}
.un a{display:inline-block;font-size:14px;padding:6px 12px;border-radius:999px;background:var(--teal-soft);text-decoration:none;font-weight:600}
.src{font-size:13px;color:var(--muted)}
.empty{display:none;text-align:center;color:var(--muted);padding:40px 0;font-size:17px}
.foot{margin-top:40px;font-size:14px;color:var(--muted);border-top:1px solid var(--line);padding-top:18px;word-break:keep-all}
[hidden]{display:none!important}
@media (max-width:560px){main{padding:28px 16px 60px}.bd{padding:0 16px 16px}.ph{width:48px;height:48px}.chev{line-height:48px}summary{padding:14px 14px;gap:12px}.lead{font-size:16px}.search input{font-size:17px}.row.kind{flex-wrap:nowrap}.row.kind button{padding:8px 12px;font-size:14px;white-space:nowrap}.search{min-height:50px}}
</style>
</head>
<body>
<main>
<a class="back" href="../">← 모든 과목</a>
<div class="eyebrow">고등학교 과학 · 학생용</div>
<h1>과학 인물·개념 사전</h1>
<p class="lead">수업 이야기에 나온 과학자 <b>${people}명</b>과 법칙·개념 <b>${laws}개</b>. 이름을 찾고, 뜻을 읽고, 그 낱말이 나온 단원으로 바로 가 보세요.</p>
<div class="bar">
<label class="search"><span aria-hidden="true">🔎</span><input id="q" type="search" placeholder="이름이나 뜻으로 찾기 (예: 뉴턴, 판 구조론)" autocomplete="off" aria-label="사전 검색"></label>
<div class="row kind" role="group" aria-label="갈래">${btn("", "all", "전체", list.length, true)}${btn("", "p", "👤 인물", people)}${btn("", "l", "📐 법칙·개념", laws)}</div>
</div>
<div class="row subj" role="group" aria-label="과목">${btn("", "all", "모든 과목", null, true)}${used.map((c) => btn("", c.repo, esc(c.name), list.filter(([, v]) => v.subjects.has(c.repo)).length)).join("")}</div>
<p class="count" id="cnt" aria-live="polite">${list.length}개</p>
${body}
<p class="empty" id="none">찾는 항목이 없어요. 다른 낱말로 찾아보세요.</p>
<p class="foot">설명은 한국어 위키백과 요약(CC BY-SA 4.0)과 위키데이터(CC0)에서 받아 선생님이 검토한 것이고, 사진은 위키미디어 공용 자료입니다. 각 항목의 '출처'에서 원문을 볼 수 있어요. 수업 자료는 비영리로만 쓸 수 있어요(CC BY-NC-SA).</p>
</main>
<script>
(function () {
  var q = document.getElementById("q"), cnt = document.getElementById("cnt"), none = document.getElementById("none");
  var terms = [].slice.call(document.querySelectorAll(".term")), grps = [].slice.call(document.querySelectorAll(".grp"));
  var kind = "all", subj = "all";
  function norm(s) { s = String(s || ""); if (s.normalize) s = s.normalize("NFC"); return s.toLowerCase().replace(/\\s+/g, " ").trim(); }
  function apply() {
    var w = norm(q.value), n = 0;
    terms.forEach(function (t) {
      var ok = (kind === "all" || t.getAttribute("data-k") === kind) && (subj === "all" || (" " + t.getAttribute("data-s") + " ").indexOf(" " + subj + " ") >= 0) && (!w || t.getAttribute("data-txt").indexOf(w) >= 0);
      t.hidden = !ok; if (ok) n++;
    });
    grps.forEach(function (g) { g.hidden = !g.querySelector(".term:not([hidden])"); });
    cnt.textContent = n + "개"; none.style.display = n ? "none" : "block";
  }
  function group(sel, set) {
    [].forEach.call(document.querySelectorAll(sel + " button"), function (b) {
      b.addEventListener("click", function () {
        [].forEach.call(document.querySelectorAll(sel + " button"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        set(b.getAttribute("data-v")); apply();
      });
    });
  }
  group(".row.kind", function (v) { kind = v; });
  group(".row.subj", function (v) { subj = v; });
  q.addEventListener("input", apply);
  function openHash() {
    var id; try { id = decodeURIComponent(location.hash.slice(1)); } catch (err) { return; } if (!id) return;
    var t = document.getElementById(id); if (!t || !t.classList.contains("term")) return;
    q.value = ""; kind = "all"; subj = "all";
    [].forEach.call(document.querySelectorAll(".row button"), function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-v") === "all" ? "true" : "false"); });
    apply(); var d = t.querySelector("details"); if (d) d.open = true; t.scrollIntoView();
  }
  window.addEventListener("hashchange", openHash); openHash();
})();
</script>
</body>
</html>
`;
  fs.mkdirSync(path.join(OUT, "dictionary"), { recursive: true });
  fs.writeFileSync(path.join(OUT, "dictionary", "index.html"), html);
  return { count: list.length, people, laws };
}
