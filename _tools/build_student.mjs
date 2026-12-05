#!/usr/bin/env node
/*
 * 학생용 배포판(science-hub-student) 만들기 — 2026-12-05 회장님 "학생용 배포판으로만 따로 경로를 만들어"
 *   배포판(build_open.mjs 결과)에서 학생이 쓰는 화면만 골라 따로 된 공개 사이트를 만듭니다. 교사용 파일은 아예 넣지 않습니다.
 *
 *   node _tools/build_open.mjs --out <임시>                       (먼저 최신 배포판을 임시 폴더로)
 *   node _tools/build_student.mjs --from <임시> [--out ../science-hub-student] [--base https://…/science-hub-student/]
 *
 * 하는 일
 *   1) 넣는 것(허용 목록): 과목·묶음 폴더(지도안 LESSON.md 등 .md 는 뺌), assets/, data/videos.json·sections.js, maps/, phet/,
 *      class-config.js(반 연결 꺼짐), LICENSE, SOURCES.md. 빼는 것: class/ records/ class-kit/ connect/ resources/ changelog/ site/ _tools/,
 *      pwa.js·sw.js·offline-manifest.json(교사 파일 목록이 들어 있음), README·KIT·CLAUDE·CHANGELOG.
 *   2) 모든 화면(.html) 머리에 student-only.js 를 맨 먼저 넣음: 교사 미리 보기·정답 보기 꼬리(open·teacher·key·mode·show·mock·api)를 떼고,
 *      교사 기기 표시(localStorage sth-teacher)를 지우고, 칠판 강의는 학생 복습판(?s=1)으로 열고(선생님 대본 글은 빌드 때 비움), 과목 전체 보기(all=1)로 엶. pwa.js 줄은 뺌.
 *   3) 학생용 첫 화면(index.html), 공유 카드(og.jpg), 검색·AI 안내(robots.txt·sitemap.xml·llms.txt), Cloudflare 머리글(_headers)을 씀.
 *      주소는 Cloudflare Pages(science-hub-student.pages.dev): 수업 허브(wmfsljy-coder.github.io)와 출처가 달라 기기 저장 값(교사 표시·반 연결·학습 기록)이 섞이지 않는다.
 *      화면마다 설명(description)·공유 카드 태그가 없으면 넣음(web-app-stack 스킬 9-7: 공개 앱은 검색·AI 에 잘 읽히게).
 *   4) 마지막 검사: 지도안·교사 폴더·금지 문자열(학교 이름·원본 주소·웹 앱 id·지도 키)이 하나라도 있으면 실패(종료 코드 1).
 * 커밋·푸시는 하지 않습니다(.git 은 그대로 둠).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDictionary } from "./student-dictionary.mjs";

const HUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (n, d) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : d);
const FROM = path.resolve(opt("--from", path.join(HUB, "..", "science-hub-open")));
const FINAL = path.resolve(opt("--out", path.join(HUB, "..", "science-hub-student")));
/* 빌드는 새 임시 폴더(OUT)에서 하고, 검사를 통과한 뒤에만 출력 폴더(FINAL)를 바꾼다(코덱스 검수 2026-12-05) */
fs.mkdirSync(path.dirname(FINAL), { recursive: true });
const OUT = fs.mkdtempSync(path.join(path.dirname(FINAL), ".science-hub-student-build-")); /* 출력과 같은 드라이브(마지막에 이름 바꾸기로 교체) */
globalThis.__shsOut = OUT;
const MARK = ".science-hub-student"; /* 이 도구가 만든 출력 폴더 표식 */
const MARK_TEXT = "science-hub-student build output — _tools/build_student.mjs 가 통째로 다시 만듭니다.\n";
const BASE = opt("--base", "https://science-hub-student.pages.dev/").replace(/\/?$/, "/");
const TPL = path.join(HUB, "_tools", "student-template");
const die = (m) => { console.error("멈춤: " + m); try { if (globalThis.__shsOut) fs.rmSync(globalThis.__shsOut, { recursive: true, force: true }); } catch {} process.exit(1); };

const courses = JSON.parse(fs.readFileSync(path.join(HUB, "site", "lib", "courses.json"), "utf8"));
const SUBJECTS = courses.map((c) => c.repo);
const LANDINGS = [...new Set(courses.map((c) => c.landing).filter(Boolean))];
if (!fs.existsSync(path.join(FROM, SUBJECTS[0]))) die(`배포판 폴더가 아니에요: ${FROM}`);
/* 출력 폴더 안전장치(코덱스 검수 2026-12-05): 실제 경로(정션·바로 가기를 푼 경로)로 비교해 원본·허브·과목 저장소와 겹치면 거부,
   이미 내용이 있으면 이 도구가 만든 폴더(student-only.js 있음)일 때만 나중에 바꾼다. 검사 전에는 아무것도 지우지 않는다 */
const real = (p) => { let q = path.resolve(p), tail = []; while (!fs.existsSync(q) && path.dirname(q) !== q) { tail.unshift(path.basename(q)); q = path.dirname(q); } try { q = fs.realpathSync.native(q); } catch (e) { die(`실제 경로를 확인할 수 없어요: ${q} (${e.code || e.message})`); } return path.join(q, ...tail); };
const inside = (a, b) => { const r = path.relative(real(b), real(a)); return r === "" || (r.split(path.sep)[0] !== ".." && !path.isAbsolute(r)); };
const HOME = path.resolve(HUB, "..");
function guardFinal() {
  if (inside(FINAL, FROM) || inside(FROM, FINAL) || inside(FINAL, HUB) || inside(HUB, FINAL) || real(FINAL) === real(HOME) || inside(HOME, FINAL)
    || [...SUBJECTS, ...LANDINGS, "science-hub-open", "science-hub-next"].some((d) => inside(FINAL, path.join(HOME, d)))) die(`출력 폴더가 원본·허브·과목 저장소와 겹쳐요: ${FINAL}`);
  if (fs.existsSync(FINAL) && fs.readdirSync(FINAL).some((f) => f !== ".git")) {
    let mark = ""; try { mark = fs.readFileSync(path.join(FINAL, MARK), "utf8"); } catch {}
    if (mark !== MARK_TEXT) die(`출력 폴더에 다른 내용이 있어요(학생판 표식 ${MARK} 없음): ${FINAL}`);
  }
}
guardFinal();

/* 1. 임시 폴더에 허용 목록만 복사 */
const SKIP_FILE = /\.md$/i;
function copy(rel) {
  const s = path.join(FROM, rel), t = path.join(OUT, rel);
  if (!fs.existsSync(s)) return;
  const st = fs.statSync(s);
  if (st.isDirectory()) { for (const f of fs.readdirSync(s)) copy(path.join(rel, f)); return; }
  if (SKIP_FILE.test(rel) && !/^(SOURCES\.md)$/.test(rel)) return;
  fs.mkdirSync(path.dirname(t), { recursive: true });
  fs.copyFileSync(s, t);
}
for (const d of [...SUBJECTS, ...LANDINGS, "assets", "maps"]) copy(d); /* phet/ 는 교사 자료실로 넘기는 쪽 하나뿐이라 뺌 */
for (const f of ["data/videos.json", "data/sections.js", "LICENSE", "SOURCES.md"]) copy(f);
/* 반 연결은 학생판에서 늘 꺼짐: class-config.js 를 고정 파일로(이 기기 저장 연결 sth-class-conn 을 읽지 않음, STH_CONN_FROM 을 채워 share-config.js 의 복원도 막음) */
fs.writeFileSync(path.join(OUT, "class-config.js"), `/* 학생용 배포판: 반 연결·로그인·공유는 늘 꺼짐(고치지 마세요). 학습 기록은 이 기기에만 남습니다. */\nwindow.STH_SHARE_URL = "";\nwindow.STH_CLASSES = [];\nwindow.STH_LOGIN = false;\nwindow.STH_CONN_FROM = "student-off";\n`);
/* 교사 모드·반 연결 복원 코드를 학생판 사본에서 끈다(같은 주소 wmfsljy-coder.github.io 를 쓰는 수업 허브의 기기 값은 건드리지 않고, 읽지만 않게) */
const PATCH = [
  [/localStorage\.getItem\(("|')sth-teacher\1\)/g, "null"],   /* 교사 기기 표시: 늘 없음 */
  [/\/\[\?&\]open=1\/\.test\(location\.search\)/g, "false"],
  [/localStorage\.getItem\(("|')sth-class-conn\1\)/g, "null"], /* 이 기기 반 연결: 늘 없음 */
  [/var STUDENT = Q\.get\("s"\) === "1";/g, "var STUDENT = true;"], /* 칠판(board.js): 주소와 상관없이 늘 학생 복습판(클라우드플레어가 .html 을 떼도) */
  [/function teacherUnit\(base, repo, slug, sec\) \{[\s\S]*?\n    \}/g, "function teacherUnit() { return []; }"],   /* 교사 QR(미리 보기·지도안) 만드는 코드 빼기 */
  [/function teacherSubject\(front, repo\) \{[\s\S]*?\n    \}/g, "function teacherSubject() { return []; }"],
  [/(["'][^"'\n]*[?&])open=1/g, "$1open=0"], /* 남은 교사 미리 보기 주소 글자(시연 단추 등)는 학생 주소로 */
];
const patchCount = PATCH.map(() => 0);
function patchText(s) { PATCH.forEach(([re, to], i) => { s = s.replace(re, (...a) => { patchCount[i]++; return to.replace(/\$(\d)/g, (_, n) => a[+n] ?? ""); }); }); return s; }
(function pjs(dir) { for (const f of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, f.name); if (f.isDirectory()) { if (f.name !== ".git") pjs(p); } else if (/\.js$/i.test(f.name)) fs.writeFileSync(p, patchText(fs.readFileSync(p, "utf8"))); } })(OUT);

const esc = (s) => String(s).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]);
/* 1-2. 묶음 첫 화면(통합과학·과학탐구실험 …)은 원래 '선생님이 고르는 곳'이라 학생을 막는다 → 학생판에서는 그 묶음의 과목 목록으로 바꾼다 */
const STYLE = `:root{--bg:#F4F9FB;--card:#fff;--ink:#16302B;--muted:#5B6F6A;--teal:#0F8A7E;--line:rgba(22,48,43,.12)}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}main{max-width:960px;margin:0 auto;padding:40px 20px 56px}.eyebrow{color:var(--teal);font-weight:800;letter-spacing:.12em;font-size:13px}h1{font-size:clamp(30px,6vw,46px);line-height:1.2;margin:8px 0 12px;font-weight:900}.lead{font-size:18px;color:var(--muted);margin:0 0 28px}h2{font-size:20px;margin:28px 0 12px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}.card{display:flex;align-items:center;gap:12px;min-height:64px;padding:14px 16px;background:var(--card);border:1px solid var(--line);border-radius:16px;color:inherit;text-decoration:none;box-shadow:0 1px 2px rgba(0,0,0,.04)}.card:hover,.card:focus-visible{border-color:var(--teal);outline:none}.card b{font-size:18px;word-break:keep-all}.card small{margin-left:auto;color:var(--muted);white-space:nowrap}.emo{font-size:26px}.back{display:inline-block;margin-bottom:18px;color:var(--teal);font-weight:700;text-decoration:none}.note{margin-top:36px;padding:16px 18px;border-radius:16px;background:#fff;border:1px solid var(--line);color:var(--muted);font-size:15px}.note b{color:var(--ink)}`;
for (const land of LANDINGS) {
  const list = courses.filter((c) => c.landing === land);
  const fam = list[0]?.family || land;
  fs.mkdirSync(path.join(OUT, land), { recursive: true });
  fs.writeFileSync(path.join(OUT, land, "index.html"), `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fam)} — 과학 수업 허브 · 학생용</title>
<meta name="description" content="${esc(fam)}(${list.map((c) => esc(c.name)).join("·")}) 학생용 수업 화면 — 이야기·수준별 문제·응용 실험·실제 자료">
<link rel="icon" href="../assets/hub-icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="../assets/hub-icon-192.png">
<style>${STYLE}</style>
</head>
<body><main>
<a class="back" href="../">← 모든 과목</a>
<div class="eyebrow">고등학교 과학 · 학생용</div>
<h1>${esc(fam)}</h1>
<p class="lead">공부할 과목을 고르세요.</p>
<div class="grid">${list.map((c) => `<a class="card" href="../${c.repo}/?all=1"><span class="emo" aria-hidden="true">${c.emoji || "📘"}</span><b>${esc(c.name)}</b><small>${esc(c.grade || "")}</small></a>`).join("")}</div>
</main></body>
</html>
`);
}
/* 2. 화면 고치기 */
const SITE = "과학 수업 허브 · 학생용";
const DESC = "고등학교 과학(통합과학·과학탐구실험·지구과학 등 12과목) 학생용 수업 자료. 이야기·수준별 문제·응용 실험·실제 자료로 혼자 공부하고, 기록은 내 기기에만 남아요.";
const urls = [];
let htmlCount = 0;
/* 칠판 선생님 대본 = class 목록에 "script" 가 있는 <aside>. 정규식 대신 태그를 한 글자씩 읽는다(따옴표 안의 >, data-class 같은 다른 속성, 주석·<script>·<style> 안은 건너뜀, aside 안의 aside 깊이).
   scriptAsides(html) → [{ open: 여는 태그 끝 위치, close: 닫는 태그 시작 위치 }] */
function readTag(s, i) { /* s[i] === "<" → { name, attrs, end(> 다음), closing } 또는 null */
  const m = /^<(\/?)([A-Za-z][A-Za-z0-9-]*)/.exec(s.slice(i, i + 40)); if (!m) return null;
  let j = i + m[0].length; const attrs = {};
  while (j < s.length) {
    while (/\s/.test(s[j])) j++;
    if (s[j] === ">") return { name: m[2].toLowerCase(), attrs, end: j + 1, closing: !!m[1] };
    if (s[j] === "/" && s[j + 1] === ">") return { name: m[2].toLowerCase(), attrs, end: j + 2, closing: !!m[1] };
    const n = /^[^\s"'>\/=]+/.exec(s.slice(j, j + 200)); if (!n) { j++; continue; }
    j += n[0].length; while (/\s/.test(s[j])) j++;
    let v = "";
    if (s[j] === "=") { j++; while (/\s/.test(s[j])) j++; const q = s[j];
      if (q === '"' || q === "'") { const k = s.indexOf(q, j + 1); if (k < 0) return null; v = s.slice(j + 1, k); j = k + 1; }
      else { const u = /^[^\s>]*/.exec(s.slice(j))[0]; v = u; j += u.length; } }
    attrs[n[0].toLowerCase()] = v;
  }
  return null;
}
function endOfRaw(s, name, from) { const re = new RegExp("</" + name + "(?=[\\s/>])", "ig"); re.lastIndex = from; const m = re.exec(s); return m ? m.index : -1; } /* </script> 의 끝(</scripture> 는 아님) */
function scriptAsides(s) {
  const out = []; let i = 0;
  while ((i = s.indexOf("<", i)) >= 0) {
    if (s.startsWith("<!--", i)) { const k = s.indexOf("-->", i + 4); i = k < 0 ? s.length : k + 3; continue; }
    const t = readTag(s, i); if (!t) { i++; continue; }
    if (!t.closing && (t.name === "script" || t.name === "style")) { const k = endOfRaw(s, t.name, t.end); i = k < 0 ? s.length : k; continue; }
    if (!t.closing && t.name === "aside" && (t.attrs.class || "").split(/\s+/).includes("script")) {
      /* 안쪽도 같은 방식으로 태그를 읽는다(주석·script·style 안, 따옴표 속 </aside> 는 닫는 태그가 아님) */
      let depth = 1, k = t.end, close = -1;
      while (depth > 0 && (k = s.indexOf("<", k)) >= 0) {
        if (s.startsWith("<!--", k)) { const e = s.indexOf("-->", k + 4); k = e < 0 ? s.length : e + 3; continue; }
        const u = readTag(s, k); if (!u) { k++; continue; }
        if (!u.closing && (u.name === "script" || u.name === "style")) { const e = endOfRaw(s, u.name, u.end); k = e < 0 ? s.length : e; continue; }
        if (u.name === "aside") { if (u.closing) { depth--; if (depth === 0) close = k; } else depth++; }
        k = u.end;
      }
      if (close < 0) die("칠판 대본 <aside> 가 닫히지 않았어요");
      out.push({ open: t.end, close }); i = close; continue;
    }
    i = t.end;
  }
  return out;
}
function stripScripts(s) { for (const a of scriptAsides(s).reverse()) s = s.slice(0, a.open) + s.slice(a.close); return s; }
function walk(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (f.name === ".git") continue;
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { walk(p); continue; }
    if (!/\.html$/i.test(f.name)) continue;
    const rel = path.relative(OUT, p).split(path.sep).join("/");
    const up = "../".repeat(rel.split("/").length - 1);
    let s = fs.readFileSync(p, "utf8");
    s = s.replace(/<script src="[^"]*pwa\.js"[^>]*><\/script>\s*/g, "");
    s = patchText(s.replace(/<p class="teacher-note">[\s\S]*?<\/p>\s*/g, "")); /* 교사용 안내 줄(교사 미리 보기·칠판·정답 링크)은 학생판에 넣지 않음 */
    s = stripScripts(s); /* 칠판 선생님 대본 글은 학생판에 넣지 않음 */
    const title = (s.match(/<title>([^<]*)<\/title>/) || [])[1] || SITE;
    let head = `<script src="${up}student-only.js"></script>`;
    if (!/name="description"/.test(s)) head += `<meta name="description" content="${esc(title.replace(/\s*—\s*관측 스테이션$/, "") + " — 고등학교 과학 학생용 수업 자료(이야기·문제·실험)")}">`;
    if (!/property="og:/.test(s)) head += `<meta property="og:type" content="website"><meta property="og:site_name" content="${SITE}"><meta property="og:title" content="${esc(title)}"><meta property="og:image" content="${BASE}og.jpg"><meta name="twitter:card" content="summary_large_image">`;
    if (!/<meta charset="utf-8">/i.test(s)) die(`${rel}: <meta charset="utf-8"> 자리가 없어요`);
    s = s.replace(/<meta charset="utf-8">/i, (m) => m + "\n" + head);
    fs.writeFileSync(p, s);
    htmlCount++;
    if (/^[^/]+\/(?:[^/]+\/)?index\.html$/.test(rel) && !/^(assets|maps|phet)\//.test(rel)) urls.push(rel.replace(/index\.html$/, ""));
  }
}
walk(OUT);

/* 2-2. 과학 인물·개념 사전(dictionary/) — student-dictionary.mjs. 화면 고치기(walk) 뒤에 써서 student-only.js 가 두 번 붙지 않게 */
const DICT = buildDictionary({ OUT, courses, BASE, SITE, esc });
htmlCount++; urls.push("dictionary/");
if (DICT.count < 100) die(`사전 항목이 너무 적어요(${DICT.count}) — people-data.js 를 못 읽었는지 확인`);

/* 3. 학생용 첫 화면·공유 카드·검색 안내·Pages */
for (const f of fs.readdirSync(TPL)) fs.copyFileSync(path.join(TPL, f), path.join(OUT, f));
const groups = {};
for (const c of courses) (groups[c.category || "과목"] ||= []).push(c);
const cards = Object.entries(groups).map(([cat, list]) =>
  `<section><h2>${esc(cat)}</h2><div class="grid">` +
  list.map((c) => `<a class="card" href="${c.repo}/?all=1"><span class="emo" aria-hidden="true">${c.emoji || "📘"}</span><b>${esc(c.name)}</b><small>${esc(c.grade || "")}</small></a>`).join("") +
  `</div></section>`).join("\n");
const ld = { "@context": "https://schema.org", "@graph": [
  { "@type": "WebSite", name: SITE, url: BASE, inLanguage: "ko", description: DESC },
  ...courses.map((c) => ({ "@type": "Course", name: c.name, url: `${BASE}${c.repo}/`, inLanguage: "ko", educationalLevel: `고등학교 ${c.grade || ""}`.trim(), isAccessibleForFree: true, provider: { "@type": "Organization", name: "과학 수업 허브" } })),
] };
const index = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<script src="student-only.js" data-noall="1"></script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${SITE} — 고등학교 과학 12과목</title>
<meta name="description" content="${esc(DESC)}">
<link rel="canonical" href="${BASE}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${SITE}"><meta property="og:title" content="${SITE}"><meta property="og:description" content="${esc(DESC)}"><meta property="og:image" content="${BASE}og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="ko_KR"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="assets/hub-icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="assets/hub-icon-192.png">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<style>
${STYLE}
</style>
</head>
<body>
<main>
<div class="eyebrow">고등학교 과학 · 학생용</div>
<h1>과학 수업 허브</h1>
<p class="lead">공부할 과목을 고르세요. 이야기로 들어가서, 수준별 문제·응용 실험·실제 자료로 혼자 끝까지 공부할 수 있어요.</p>
${cards}
<section><h2>찾아보기</h2><div class="grid"><a class="card" href="dictionary/"><span class="emo" aria-hidden="true">📖</span><b>과학 인물·개념 사전</b><small>${DICT.people + DICT.laws}개</small></a></div></section>
<p class="note"><b>알아 둘 점</b> · 공부 기록은 이 기기(브라우저)에만 남고 서버로 보내지 않아요. · 선생님이 QR로 알려 준 단원이 있으면 그 QR로 들어가면 바로 그 단원이 열려요. · 자료는 비영리로만 쓸 수 있어요(CC BY-NC-SA). 출처는 <a href="SOURCES.md">출처 목록</a>.</p>
</main>
</body>
</html>
`;
fs.writeFileSync(path.join(OUT, "index.html"), index);
htmlCount++;
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
fs.writeFileSync(path.join(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  ["", ...urls.sort()].map((u) => `<url><loc>${BASE}${u}</loc><lastmod>${today}</lastmod></url>`).join("\n") + `\n</urlset>\n`);
fs.writeFileSync(path.join(OUT, "robots.txt"), `# 학생용 공개 자료: 검색·AI 모두 허용\nUser-agent: *\nAllow: /\n\nSitemap: ${BASE}sitemap.xml\n`);
fs.writeFileSync(path.join(OUT, "llms.txt"), `# ${SITE}\n\n> ${DESC}\n\n## 무엇인가\n- 고등학교 과학 12과목(${courses.map((c) => c.name).join(", ")})의 학생용 수업 화면 모음입니다.\n- 단원마다 이야기(들어가기)·수준별 문제·응용 실험실·실제 자료·정리하기·혼자 복습하기·개념정리 학습지·형성평가가 있습니다.\n- 기준 교과서: 2022 개정 교육과정 고등학교 과학 교과서. 모델은 단순화되어 있으니 수업 보조 자료로 씁니다.\n- 로그인·개인정보 수집 없음. 공부 기록은 학생 기기에만 남습니다.\n- 이용 조건: CC BY-NC-SA(비영리, 출처 표시, 같은 조건).\n\n## 어디서부터 보면 되나\n- 첫 화면: ${BASE}\n- 과학 인물·개념 사전(과학자 ${DICT.people}명, 법칙·개념 ${DICT.laws}개, 나오는 단원 링크): ${BASE}dictionary/\n${courses.map((c) => `- ${c.name}: ${BASE}${c.repo}/`).join("\n")}\n- 전체 주소 목록: ${BASE}sitemap.xml\n`);
fs.writeFileSync(path.join(OUT, ".nojekyll"), "");
fs.writeFileSync(path.join(OUT, "README.md"), `# ${SITE}\n\n고등학교 과학 12과목의 **학생용 화면만** 모은 공개 사이트입니다: ${BASE}\n\n- 이 저장소는 자동으로 만들어집니다(원본: 과학 수업 허브 \`_tools/build_student.mjs\`). 여기서 직접 고치지 마세요.\n- 교사용 자료(지도안·교사 화면·반 연결)는 들어 있지 않습니다.\n- 이용 조건: LICENSE (CC BY-NC-SA)\n`);
if (/\.github\.io\//.test(BASE)) { /* GitHub Pages 로 올릴 때: 저장소를 그대로 올리는 작업 흐름(빌드 없음) */
  fs.mkdirSync(path.join(OUT, ".github", "workflows"), { recursive: true });
  fs.writeFileSync(path.join(OUT, ".github", "workflows", "pages.yml"), "# 학생용 배포판: 저장소를 그대로 GitHub Pages 에 올립니다(빌드 없음)\nname: 학생용 사이트 배포\non:\n  push:\n    branches: [main]\n  workflow_dispatch:\npermissions:\n  contents: read\n  pages: write\n  id-token: write\nconcurrency:\n  group: pages\n  cancel-in-progress: false\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n    environment:\n      name: github-pages\n      url: ${{ steps.deployment.outputs.page_url }}\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/upload-pages-artifact@v3\n        with:\n          path: .\n      - id: deployment\n        uses: actions/deploy-pages@v4\n");
}
fs.writeFileSync(path.join(OUT, "_headers"), `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n`); /* Cloudflare Pages 머리글 */

/* 4. 검사(알 수 없는 파일 종류·교사용 흔적이 하나라도 있으면 실패) */
const bad = [];
if (patchCount.some((n) => n < 1)) bad.push(`교사 모드 끄기 패치가 맞지 않음(${patchCount.join("/")}) — theme.js 가 바뀌었으면 PATCH 를 고칠 것`);
/* LICENSE 의 github.com/wmfsljy-coder/science-hub-open 은 CC BY-NC-SA 저작자 표시(누구나 복사하는 공개 템플릿)라 허용. 금지는 비공개 원본(-xxxxxx 붙은 과목 저장소·수업 허브) */
const FORBID = [/웅천/, /ungcheon|woongcheon/i, /science-teacher-hub-qtrqwc/i, /AKfycb[0-9A-Za-z_-]{10,}/, /AIzaSy/, /-(m5s9xt|yt735f|ha7iz5|wc25wp|vm2vds|n87d3q|yd8mc7|89nvyr|v7c45w|unsp9m|t8ryq8|ux3gtk)\b/i];
const NOT_ALLOWED = /(^|\/)(lesson\.md|class|records|class-kit|connect|resources|changelog|site|_tools|share-backend[^/]*)(\/|$)|^(pwa\.js|sw\.js|offline-manifest\.json|kit\.md|claude\.md|changelog\.md|agents\.md)$/i;
const OK_EXT = /\.(html|js|css|json|webp|png|jpe?g|svg|gif|kml|txt|xml|yml)$/i;
const OK_ROOT = new Set(["LICENSE", "SOURCES.md", "README.md", ".nojekyll", "_headers", MARK]);
let files = 0, bytes = 0;
(function scan(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (f.name === ".git") continue;
    const p = path.join(dir, f.name), rel = path.relative(OUT, p).split(path.sep).join("/");
    if (f.isDirectory()) { if (NOT_ALLOWED.test(rel)) bad.push(rel + "/ (교사 폴더)"); scan(p); continue; }
    files++; bytes += fs.statSync(p).size;
    if (NOT_ALLOWED.test(rel)) bad.push(rel + " (교사·앱 파일)");
    if (!OK_EXT.test(f.name) && !OK_ROOT.has(rel)) { bad.push(rel + " (알 수 없는 파일 종류)"); continue; }
    if (/\.(html|js|json|css|txt|xml|md|kml|svg|yml)$/i.test(f.name) || OK_ROOT.has(rel)) {
      const s = fs.readFileSync(p, "utf8");
      for (const re of FORBID) { const m = s.match(re); if (m) bad.push(`${rel}: ${m[0]}`); }
      if (/\.html$/i.test(f.name)) {
        if (!/<script src="(\.\.\/)*student-only\.js"/.test(s.slice(0, 2000))) bad.push(`${rel}: student-only.js 가 머리 맨 앞에 없음`);
        if (/teacher-note|[?&]open=1/i.test(s)) bad.push(`${rel}: 교사 안내·교사 미리 보기 링크`);
        if (scriptAsides(s).some((a) => a.close > a.open)) bad.push(`${rel}: 칠판 선생님 대본(비어 있지 않음)`);
      }
      if (/\.(js|html)$/i.test(f.name) && /getItem\(["']sth-(teacher|class-conn)["']\)|\[\?&\]open=1\/\.test|get\(["']open["']\)/.test(s)) bad.push(`${rel}: 교사 표시·반 연결·교사 미리 보기를 읽는 코드`);
      if (/\.js$/i.test(f.name)) { const m = s.match(/["'][^"'\n]*[?&]open=1[^"'\n]*["']|HUB \+ "(u|c)\/"/); if (m) bad.push(`${rel}: 교사 미리 보기·지도안 주소를 만드는 코드 ${m[0].slice(0, 60)}`); }
    }
  }
})(OUT);
if (bad.length) { console.error(bad.slice(0, 40).join("\n")); fs.rmSync(OUT, { recursive: true, force: true }); die(`검사에 걸린 곳 ${bad.length}개(출력 폴더는 그대로 둠)`); }

/* 5. 검사를 통과했을 때만 출력 폴더 바꾸기(.git 은 남김). 옛 내용은 지우지 않고 옆 폴더로 옮겨 두었다가, 새 내용이 다 들어간 뒤에 지운다. 중간에 실패하면 되돌린다 */
fs.writeFileSync(path.join(OUT, MARK), MARK_TEXT);
guardFinal();
fs.mkdirSync(FINAL, { recursive: true });
const OLD = fs.mkdtempSync(path.join(path.dirname(FINAL), ".science-hub-student-old-"));
const movedOld = [], movedNew = [];
try {
  for (const f of fs.readdirSync(FINAL)) if (f !== ".git") { fs.renameSync(path.join(FINAL, f), path.join(OLD, f)); movedOld.push(f); }
  for (const f of fs.readdirSync(OUT)) { fs.renameSync(path.join(OUT, f), path.join(FINAL, f)); movedNew.push(f); }
} catch (e) {
  /* 되돌리기: 항목마다 따로 시도하고 실패를 모은다. 다 되돌리지 못하면 예전 내용(OLD)을 지우지 않고 위치를 알려 준다 */
  const fail = [];
  for (const f of movedNew) { try { fs.rmSync(path.join(FINAL, f), { recursive: true, force: true }); } catch (x) { fail.push(`새 항목 ${f} 빼기: ${x.message}`); } }
  for (const f of movedOld) { try { fs.renameSync(path.join(OLD, f), path.join(FINAL, f)); } catch (x) { fail.push(`예전 항목 ${f} 돌려놓기: ${x.message}`); } }
  globalThis.__shsOut = null;
  if (fail.length) { console.error(fail.join("\n")); console.error(`멈춤: 교체 실패(${e.message}) 뒤 되돌리기도 일부 실패. 예전 내용은 ${OLD}, 새 내용은 ${OUT} 에 남겨 두었어요. 손으로 옮겨 주세요.`); process.exit(1); }
  fs.rmSync(OLD, { recursive: true, force: true }); fs.rmSync(OUT, { recursive: true, force: true });
  die(`출력 폴더 교체에 실패해 예전 내용으로 되돌렸어요: ${e.message}`);
}
fs.rmSync(OLD, { recursive: true, force: true });
fs.rmSync(OUT, { recursive: true, force: true });
console.log(`학생용 배포판 완성: ${FINAL}\n화면 ${htmlCount}개 · 파일 ${files}개 · ${(bytes / 1048576).toFixed(1)}MB · 사이트 지도 주소 ${urls.length + 1}개 · 검사 0건`);
