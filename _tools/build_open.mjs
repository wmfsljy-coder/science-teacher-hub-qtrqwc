#!/usr/bin/env node
/*
 * 배포판(science-hub-open) 만들기 — 수업 내용만 담은 템플릿 저장소 하나를 통째로 다시 만듭니다.
 *   (반 연결·로그인·공유 없음. 다른 선생님은 GitHub 'Use this template' 으로 복사해 각자 고쳐 씀)
 *
 *   node _tools/build_open.mjs                 → ../science-hub-open/ (과학허브 폴더 아래)
 *   node _tools/build_open.mjs --out <폴더>    → 다른 곳에
 *   node _tools/build_open.mjs --from work     → 과목 저장소의 '작업 중 파일'로(기본은 마지막 커밋 HEAD)
 *
 * 하는 일
 *   1) 12과목 저장소(site/lib/courses.json)와 묶음 첫 화면(통합과학·과학탐구실험·지구시스템과학·행성우주과학)을
 *      <배포판>/<과목 폴더>/ 로 복사(.git·README·LICENSE·CLAUDE.md·작업일지 등 뺌). 원본 저장소 파일은 읽기만 함.
 *   2) 허브 저장소에서 단원이 부르는 공용 파일(assets/·data/videos.json·data/sections.js·maps/·phet/)과
 *      자료실 원본 표(resources/index.html)를 <배포판>/ 뿌리로. 반 연결이 필요한 교사 화면(class/·records/)·활동 목록(data/*.tsv)은 뺌.
 *   3) 원본 Pages 주소(https://<계정>.github.io/<저장소-xxxxxx>/…, /<저장소-xxxxxx>/…)를 배포판 안 상대 주소로 바꿈.
 *      HTML·CSS·MD 는 파일 위치 기준 상대 주소, JS 는 그 JS 파일 위치로 계산한 window.STH_ROOT(사이트 뿌리) + 경로.
 *   4) share-config.js 는 공유·로그인 끈 배포판 파일로, 원본 학교 흔적(학교 이름·반 이름·열쇠·웹 앱 주소)을 지움.
 *   5) 허브 화면 소스(site/)를 복사하고 lib/origin.json 을 배포판 값(open:true)으로, courses.json 의 원본 Pages 이름을 뺌.
 *   4-2) 지역 일반화: _tools/open-template/region-rules.json 의 규칙(차례대로)으로 '우리 동네 진해' 같은 이야기를 지역이 드러나지 않게,
 *        관측소·좌표 출처는 사실대로 두되 '예시 자료'로 읽히게 바꿈. 끝에 남은 지역 언급을 갈래별로 셈(배포판에만 적용).
 *   6) README.md·CLAUDE.md·LICENSE·.github/workflows/pages.yml 을 씀.
 *   7) 마지막에 금지 문자열(원본 웹 앱 id·지도 키·학교 이름·원본 주소 등)을 다시 찾아 하나라도 있으면 실패(종료 코드 1).
 * 커밋·푸시는 하지 않습니다(.git 폴더가 있으면 그대로 둠).
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOME = path.resolve(HUB, "..");
const args = process.argv.slice(2);
const opt = (n, d) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : d);
const OUT = path.resolve(opt("--out", path.join(HOME, "science-hub-open")));
const FROM = opt("--from", "head"); /* head | work */
const OWNER_HOST = "wmfsljy-coder.github.io";
const OWNER = "wmfsljy-coder";

const courses = JSON.parse(fs.readFileSync(path.join(HUB, "site", "lib", "courses.json"), "utf8"));
const SUBJECTS = courses.map((c) => c.repo);
const LANDINGS = [...new Set(courses.map((c) => c.landing).filter(Boolean))];
const FOLDERS = [...SUBJECTS, ...LANDINGS];

/* ---------- 원본 저장소 파일 읽기(HEAD 또는 작업 중 파일) ---------- */
function gitList(repo, extra = []) {
  return execFileSync("git", ["-C", repo, "ls-files", "-z", ...extra], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(Boolean);
}
function readRepo(repo, filter, from = FROM) {
  const names = gitList(repo).filter(filter);
  const out = new Map();
  if (from === "work") {
    for (const f of names) if (fs.existsSync(path.join(repo, f))) out.set(f, fs.readFileSync(path.join(repo, f)));
    return out;
  }
  /* git cat-file --batch 로 HEAD 의 내용을 한 번에 */
  const buf = execFileSync("git", ["-C", repo, "cat-file", "--batch"], { input: names.map((f) => `HEAD:${f}`).join("\n") + "\n", maxBuffer: 1 << 30 });
  let i = 0;
  for (const f of names) {
    const nl = buf.indexOf(10, i);
    const head = buf.slice(i, nl).toString("utf8");
    if (/ missing$/.test(head)) { i = nl + 1; continue; }
    const size = Number(head.split(" ")[2]);
    out.set(f, buf.slice(nl + 1, nl + 1 + size));
    i = nl + 1 + size + 1;
  }
  return out;
}

/* ---------- 원본 Pages 이름 ↔ 배포판 폴더 ---------- */
/* 저장소 이름(Pages 주소)은 '<폴더>-xxxxxx'(2026-11-09 주소 변경). 허브는 뿌리(""). */
const PAGES = new Map(); /* pages 이름 → 폴더("" = 뿌리) */
for (const c of courses) PAGES.set(c.pages || c.repo, c.repo);
PAGES.set("science-teacher-hub-qtrqwc", "");
const SUFFIXED = new RegExp(`\\b(${FOLDERS.map((f) => f.replace(/-/g, "\\-")).join("|")}|science-teacher-hub)-([a-z0-9]{6})\\b`, "g");

/* ---------- 모으기 ---------- */
const textExt = /\.(html?|js|mjs|cjs|css|json|md|txt|svg|kml|csv|tsv|xml|webmanifest)$/i;
const isSkipped = (f) =>
  /(^|\/)(\.git|\.github|\.claude|_tools|graphify-out|node_modules)(\/|$)/.test(f) ||
  /(^|\/)(CLAUDE(\.local)?\.md|AGENTS\.md|LICENSE|\.gitignore|\.gitattributes)$/.test(f) ||
  /작업일지|worklog/i.test(f) ||
  f === "README.md";

const files = new Map(); /* 배포판 경로 → { buf, src: "subject"|"landing"|"hub" } */
const counts = {};
for (const folder of FOLDERS) {
  const repo = path.join(HOME, folder);
  if (!fs.existsSync(path.join(repo, ".git"))) throw new Error(`과목 저장소가 없습니다: ${repo}`);
  const m = readRepo(repo, (f) => !isSkipped(f));
  /* 원본 저장소 이름을 이 저장소의 origin 에서 읽어 둠(묶음 첫 화면의 Pages 이름 확인용) */
  for (const [f, buf] of m) files.set(`${folder}/${f}`, { buf, kind: SUBJECTS.includes(folder) ? "subject" : "landing" });
  counts[folder] = m.size;
}
/* 묶음 첫 화면의 Pages 이름: 내용에서 '<폴더>-xxxxxx' 로 찾음 */
{
  const seen = new Set();
  for (const { buf } of files.values()) {
    const s = buf.toString("latin1");
    for (const m of s.matchAll(SUFFIXED)) seen.add(m[0]);
  }
  for (const name of seen) {
    const folder = name.replace(/-[a-z0-9]{6}$/, "");
    if (!PAGES.has(name)) PAGES.set(name, folder === "science-teacher-hub" ? "" : folder);
  }
}
/* 허브에서 가져오는 것: 단원이 부르는 공용 파일 + 허브 화면 빌드 재료 */
const HUB_KEEP = (f) =>
  /^assets\//.test(f) || f === "data/videos.json" || f === "data/sections.js" || /^maps\//.test(f) || /^phet\//.test(f) || f === "resources/index.html";
{
  const m = readRepo(HUB, HUB_KEEP);
  for (const [f, buf] of m) files.set(f, { buf, kind: "hub" });
  counts["(허브 공용)"] = m.size;
}

/* ---------- 바꾸기 ---------- */
const log = { links: 0, js: 0, local: [], ungcheon: [], roman: 0, classes: 0, warn: [] };
const outName = (rel) => rel.replace(/ungcheon/gi, "local");
const mapPages = (name) => (PAGES.has(name) ? PAGES.get(name) : FOLDERS.includes(name) ? name : null);
const posix = path.posix;
function relFrom(file, target) {
  const dir = posix.dirname(file) === "." ? "" : posix.dirname(file);
  const clean = target.replace(/^\/+/, "");
  const [p, ...q] = clean.split(/(?=[?#])/);
  let r = posix.relative(dir || ".", p || ".");
  if (p.endsWith("/") || p === "") r = r ? r + "/" : "";
  if (!r) r = "./";
  return r + q.join("");
}
function toRootFromScript(file) {
  const d = file.split("/").length - 1;
  return d ? "../".repeat(d) : "./";
}

/* JS 안 위치의 문맥(문자열/주석)을 파일 처음부터 훑어서 알아냄 */
function jsContext(src, idx) {
  let i = 0, st = null, q = "", lastSig = "";
  while (i < idx) {
    const ch = src[i], nx = src[i + 1];
    if (st === "line") { if (ch === "\n") st = null; i++; continue; }
    if (st === "block") { if (ch === "*" && nx === "/") { st = null; i += 2; continue; } i++; continue; }
    if (st === "str") { if (ch === "\\") { i += 2; continue; } if (ch === q) st = null; i++; continue; }
    if (st === "re") { if (ch === "\\") { i += 2; continue; } if (ch === "[") st = "recls"; else if (ch === "/") { st = null; lastSig = "x"; } i++; continue; }
    if (st === "recls") { if (ch === "\\") { i += 2; continue; } if (ch === "]") st = "re"; i++; continue; }
    if (ch === "/" && nx === "/") { st = "line"; i += 2; continue; }
    if (ch === "/" && nx === "*") { st = "block"; i += 2; continue; }
    if (ch === '"' || ch === "'" || ch === "`") { st = "str"; q = ch; i++; lastSig = "x"; continue; }
    if (ch === "/") {
      if (!lastSig || /[(,=:[!&|?{};+\-*%<>~^]/.test(lastSig) || /\b(return|typeof|case|in|of|delete|void|throw|new)$/.test(src.slice(Math.max(0, i - 8), i).trimEnd())) { st = "re"; i++; continue; }
    }
    if (!/\s/.test(ch)) lastSig = ch;
    i++;
  }
  if (st === "str") return { str: q };
  if (st === "line" || st === "block") return { comment: true };
  return {};
}

const ROOT_EXPR = '(window.STH_ROOT || "/")';
function jsReplaceAt(src, idx, len, target, file) {
  const ctx = jsContext(src, idx);
  let rep;
  if (ctx.comment) rep = `(사이트 뿌리)/${target}`;
  else if (ctx.str === "`") rep = "${" + ROOT_EXPR + "}" + target;
  else if (ctx.str) rep = `${ctx.str} + ${ROOT_EXPR} + ${ctx.str}${target}`;
  else { log.warn.push(`${file}: 문자열 밖 주소 — 손으로 확인`); rep = target; }
  return src.slice(0, idx) + rep + src.slice(idx + len);
}

/* 원본 주소 꼴: 절대 주소 / 뿌리 기준 주소 */
const pagesAlt = () => [...PAGES.keys()].sort((a, b) => b.length - a.length).map((s) => s.replace(/-/g, "\\-")).join("|");
function transform(file, text, kind) {
  const ext = path.extname(file).toLowerCase();
  const isJs = /\.(m?js|cjs)$/.test(ext);
  const isMd = ext === ".md";
  const before = text;

  /* (1) https://<계정>.github.io/<pages>/<나머지>  와  "/<pages>/<나머지>" */
  const ABS = new RegExp(`https?:\\/\\/${OWNER_HOST.replace(/\./g, "\\.")}\\/(?:(${pagesAlt()})(?=[\\/"'\\s<>)\`?#]|$))?(\\/?[^\\s"'<>)\`\\\\]*)`, "g");
  const ROOTED = new RegExp(`(?<=["'(=\\s])\\/(${pagesAlt()})(\\/[^\\s"'<>)\`\\\\]*)?(?=["'\\s<>)\`]|$)`, "g");
  const conv = (re, getName) => {
    let m;
    re.lastIndex = 0;
    const hits = [];
    while ((m = re.exec(text))) hits.push({ i: m.index, len: m[0].length, name: getName(m), rest: m[2] || "" });
    for (const h of hits.reverse()) {
      const folder = h.name == null ? "" : mapPages(h.name);
      if (folder == null) { log.warn.push(`${file}: 모르는 저장소 주소 ${text.slice(h.i, h.i + h.len)}`); continue; }
      let rest = h.rest.replace(/^\//, "");
      const target = (folder ? folder + "/" : "") + rest;
      let rep;
      if (isJs) { text = jsReplaceAt(text, h.i, h.len, target, file); log.js++; continue; }
      if (isMd) {
        const inLink = text.slice(Math.max(0, h.i - 2), h.i) === "](" || text[h.i - 1] === "<";
        rep = inLink ? relFrom(file, target) : `(내 사이트)/${target}`;
      } else rep = relFrom(file, target);
      text = text.slice(0, h.i) + rep + text.slice(h.i + h.len);
      log.links++;
    }
  };
  conv(ABS, (m) => m[1] ?? null);
  conv(ROOTED, (m) => m[1]);

  /* (2) 허브 파일은 허브 폴더가 뿌리로 합쳐지므로 ../../<pages>/ → ../<폴더>/ */
  if (kind === "hub") {
    text = text.replace(new RegExp(`((?:\\.\\.\\/)+)(${pagesAlt()})\\/`, "g"), (a, ups, name) => {
      const folder = mapPages(name);
      const n = ups.length / 3 - 1;
      log.links++;
      return (n > 0 ? "../".repeat(n) : "./") + (folder ? folder + "/" : "");
    });
  }

  /* (3) github.com/<계정>/<pages>/blob/main/<경로> → 배포판 안 상대 경로(없으면 글로만)
   *     원본 GUIDE.md(반 공유 켜기 안내)는 배포판에 없으므로 README.md 의 '반 연결은 선택'을 글로 가리킴(LESSON.md 는 허브 화면에도 보여 상대 링크가 깨짐) */
  text = text.replace(new RegExp(`\\[GUIDE\\.md\\]\\(https:\\/\\/github\\.com\\/${OWNER}\\/[\\w.-]+\\/blob\\/main\\/GUIDE\\.md\\)(\\s*\\d+\\.?)?`, "g"), () => "저장소 README.md 의 '반 연결은 선택'을 보세요.");
  text = text.replace(new RegExp(`\\[([^\\]]*)\\]\\(https:\\/\\/github\\.com\\/${OWNER}\\/([\\w.-]+)\\/blob\\/main\\/([^)\\s]+)\\)`, "g"), (a, label, name, p) => {
    const folder = mapPages(name);
    const t = (folder ? folder + "/" : "") + p;
    if (files.has(t) && !/LESSON\.md$/.test(file)) return `[${label}](${relFrom(file, t)})`;
    return label;
  });
  text = text.replace(new RegExp(`https:\\/\\/github\\.com\\/${OWNER}\\/([\\w.-]+)\\/blob\\/main\\/([^\\s"'<>)]+)`, "g"), (a, name, p) => {
    const folder = mapPages(name);
    const t = (folder ? folder + "/" : "") + p;
    return files.has(t) ? relFrom(file, t) : relFrom(file, "README.md");
  });

  /* (4) JS: 원본 호스트 비교 → 지금 호스트, 주소 첫 칸 = 과목 가정 → 사이트 뿌리 기준 */
  if (isJs) {
    text = text.replace(/(["'])wmfsljy-coder\.github\.io\1/g, "location.host");
    text = text.split('location.pathname.split("/")').join(`location.pathname.slice(new URL(${ROOT_EXPR}, location.href).pathname.length - 1).split("/")`);
    text = text.split("/^\\/[^\\/]+\\//.exec(location.pathname)").join(
      `(function () { var r = new URL(${ROOT_EXPR}, location.href).pathname, m = /^[^\\/]+\\//.exec(location.pathname.slice(r.length)); return m ? [r + m[0]] : null; })()`,
    );
  }

  /* (5) 남은 원본 저장소 이름(자료 속 'pages' 값, 경로 문자열) → 폴더 이름 */
  text = text.replace(new RegExp(`\\b(${pagesAlt()})\\b`, "g"), (a) => (mapPages(a) || "허브"));
  text = text.replace(/wmfsljy-coder\.github\.io/g, "<계정>.github.io").replace(/wmfsljy-coder/g, "<원본 계정>");

  /* (6) 원본 학교 흔적: 학교 이름(지명 '웅천'), 원본 반 이름 */
  text = text.replace(/[^\n]{0,40}웅천[^\n]{0,40}/g, (line) => {
    const fixed = line.replace(/웅천고등학교/g, "우리 학교").replace(/웅천고 일대/g, "진해 일대").replace(/웅천고/g, "우리 학교").replace(/웅천/g, "진해");
    log.ungcheon.push(`${file}: …${line.trim()}… → …${fixed.trim()}…`);
    return fixed;
  });
  /* 학교 위치를 가리키는 좌표 → 진해 부근(학교를 특정할 수 없게) · 실습 안내는 '우리 학교 위도·경도'를 각자 넣게 */
  text = text.replace(/Latitude 35\.11, Longitude 128\.75\(우리 학교\)를 넣고/g, "Latitude·Longitude 에 우리 학교의 위도·경도를 넣고")
    .replace(/우리 학교\(35\.11, 128\.75\)/g, "우리 학교의 위도·경도")
    .replace(/\\"lat\\":35\.1125,\\"lng\\":128\.7495,\\"zoom\\":15/g, '\\"lat\\":35.13,\\"lng\\":128.70,\\"zoom\\":14')
    .replace(/학교 근처\(북위 35\.13°, 동경 128\.70°\)/g, "진해 부근(북위 35.13°, 동경 128.70°)");
  /* 로마자 지명(파일 이름 power-ungcheon-*.js 등) → jinhae (파일 이름도 같이 바꿈) */
  text = text.replace(/ungcheon/gi, (a) => { log.roman++; return a[0] === "U" ? "Local" : "local"; });
  text = text.replace(/2-(행성우주|지구과학|지구시스템|과학사|융합탐구|기후환경)(A|B|20[17])/g, (a, s, k) => { log.classes++; return `2-${k === "201" || k === "207" ? "A" : k}`; });

  /* JS 에 사이트 뿌리 계산을 넣음(그 JS 파일 위치 기준) */
  if (isJs && text.includes("window.STH_ROOT") && !/share-config\.js$/.test(file) && !text.includes("window.STH_ROOT = window.STH_ROOT ||")) {
    const pre = `/* 배포판: 사이트 뿌리 주소(이 파일 위치 기준) — 저장소 이름이 무엇이든 상대 주소로 */\nwindow.STH_ROOT = window.STH_ROOT || (function (s) { try { return new URL("${toRootFromScript(file)}", s.src).href; } catch (e) { return "/"; } })(document.currentScript || {});\n`;
    const m = /^(\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/[^\n]*\n\s*)*)(["']use strict["'];?\s*)?/.exec(text);
    const at = m ? m[0].length : 0;
    text = text.slice(0, at) + pre + text.slice(at);
  }

  if (isJs && text !== before) {
    try { new vm.Script(before, { filename: file }); try { new vm.Script(text, { filename: file }); } catch (e) { throw new Error(`바꾼 뒤 JS 문법 오류: ${file}: ${e.message}`); } }
    catch (e) { if (/바꾼 뒤/.test(e.message)) throw e; }
  }
  return text;
}

/* ---------- 지역 일반화(배포판 전용 규칙 파일) ---------- */
const REGION = JSON.parse(fs.readFileSync(path.join(HUB, "_tools", "open-template", "region-rules.json"), "utf8")).rules.map((r) => ({
  ...r,
  fileRe: r.files ? new RegExp(r.files) : null,
  rx: r.re ? new RegExp(r.re, r.flags || "g") : null,
  hits: 0,
  fileHits: new Set(),
}));
function applyRegion(file, text) {
  const before = text;
  for (const r of REGION) {
    if (r.fileRe && !r.fileRe.test(file)) continue;
    let n = 0;
    if (r.rx) { r.rx.lastIndex = 0; text = text.replace(r.rx, (...a) => { n++; return r.to.replace(/\$(\d)/g, (_, k) => a[+k] ?? ""); }); }
    else if (text.includes(r.find)) { n = text.split(r.find).length - 1; text = text.split(r.find).join(r.to); }
    if (n) { r.hits += n; r.fileHits.add(file); }
  }
  if (text !== before && /\.(m?js|cjs)$/.test(file)) {
    try { new vm.Script(before, { filename: file }); try { new vm.Script(text, { filename: file }); } catch (e) { throw new Error(`지역 규칙 적용 뒤 JS 문법 오류: ${file}: ${e.message}`); } }
    catch (e) { if (/지역 규칙/.test(e.message)) throw e; }
  }
  return text;
}

/* 남은 지역 언급(세기만). '지진해일'·'진해진다/진해야'(색이 진하다) 같은 낱말은 지명이 아니므로 뺌 */
const LOCAL_RE = /(?<!지)진해(?![진야지져])|창원|마산|경남|경상남도|Changwon|Jinhae|jinhae/g;
/* 남은 것의 갈래: data/ 자료 파일 · 출처/관측소 이름(예시 자료 — 실제 자료 카드의 '창원' 은 기상청 창원(155) 관측소 이름) · 실제 사례 본문 */
const SRC_HINT = /창원\(155|창원기상대|기상청|날씨누리|출처|사본은|NASA|POWER|WMM|예시|data-link|자료:|\.js\b|보도|논문|보고서|src|stn|place/;
const localKinds = { data: 0, src: 0, fact: 0 };
const localFacts = [];

/* ---------- 배포판 share-config.js ---------- */
const SHARE_CONFIG = `/* 우리 반 공유·학생 로그인 설정 — 배포판은 모두 꺼 둡니다(개인정보를 모으지 않음).
   꺼져 있어도 수업 내용(이야기·문제·실험실·실제 자료·칠판모드·학습지·형성평가·게임)은 모두 되고, 학생 기록은 학생 기기에만 남습니다.
   반별 결과 모으기·학생 로그인이 필요한 선생님은 직접 만든 뒷단(예: 내 Google Apps Script 웹 앱)을 붙여 아래 값을 채우면 됩니다.
   12과목 <과목>/assets/share-config.js 와 뿌리 assets/share-config.js 는 같은 파일입니다(README.md '반 연결은 선택' 참고). */
window.STH_SHARE_URL = "";     /* 내 뒷단 웹 앱 주소(…/exec). 비우면 공유 없음 */
window.STH_CLASSES = [];       /* 반 목록. 예: [{ v: "1-1", t: "1학년 1반" }] */
window.STH_SHARE_HOSTS = [];   /* 공유를 켤 내 사이트 호스트. 예: ["<내 계정>.github.io"] */
window.STH_MAPS_KEY = "";      /* Google Maps Embed API 키. 비우면 지도는 새 창으로 열림 */
window.STH_LOGIN = false;      /* 학생 로그인(학번·이름·PIN). 뒷단이 있어야 켤 수 있음 */
`;

/* ---------- 쓰기 ---------- */
function cleanOut() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const n of fs.readdirSync(OUT)) if (n !== ".git") fs.rmSync(path.join(OUT, n), { recursive: true, force: true });
}
function write(rel, data) {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, data);
}

cleanOut();
const localHits = {};
for (const [src, { buf, kind }] of files) {
  const rel = outName(src);
  if (/(^|\/)assets\/share-config\.js$/.test(rel)) {
    const depth = rel.split("/").length - 1;
    write(rel, SHARE_CONFIG + `window.STH_ROOT = window.STH_ROOT || (function (s) { try { return new URL("${"../".repeat(depth)}", s.src).href; } catch (e) { return "/"; } })(document.currentScript || {});\n`);
    continue;
  }
  if (!textExt.test(rel)) { write(rel, buf); continue; }
  const t = applyRegion(rel, transform(rel, buf.toString("utf8"), kind));
  for (const m of t.matchAll(LOCAL_RE)) {
    (localHits[rel] = localHits[rel] || {})[m[0]] = ((localHits[rel] || {})[m[0]] || 0) + 1;
    const win = t.slice(Math.max(0, m.index - 60), m.index + 60);
    if (/(^|\/)data\//.test(rel)) localKinds.data++;
    else if (SRC_HINT.test(win) || (m[0] === "창원" && /(real-cases|obs-cases|inquiry-items)\.js$|LESSON\.md$/.test(rel))) localKinds.src++;
    else { localKinds.fact++; localFacts.push(`${rel}: …${win.replace(/\s+/g, " ").replace(/<[^>]*>/g, "").trim()}…`); }
  }
  write(rel, t);
}

/* ---------- 허브 화면 소스(site/) ---------- */
{
  const S = path.join(HUB, "site");
  const list = gitList(S, ["-co", "--exclude-standard"]).filter(
    (f) =>
      !/^(문서|node_modules|\.next|out|\.content|check-report|content|public\/thumbs)\//.test(f) &&
      !/^(CLAUDE\.md|AGENTS\.md|README\.md|tsconfig\.tsbuildinfo|next-env\.d\.ts)$/.test(f) &&
      !/^scripts\/(check-units|assemble-hub|serve-out)\.mjs$/.test(f) &&
      fs.existsSync(path.join(S, f)),
  );
  for (const f of list) {
    let buf = fs.readFileSync(path.join(S, f));
    if (f === "lib/origin.json") {
      buf = Buffer.from(JSON.stringify({ _: "배포판 값. 원본 허브 전용 값이 없고 늘 배포판 모드(open:true)입니다.", open: true, owner: "", basePath: "", github: "" }, null, 2) + "\n");
    } else if (f === "lib/courses.json") {
      const cs = JSON.parse(buf.toString("utf8")).map(({ pages, ...c }) => c);
      buf = Buffer.from("[\n" + cs.map((c) => "  " + JSON.stringify(c).replace(/":/g, '": ').replace(/,"/g, ', "')).join(",\n") + "\n]\n");
    } else if (f === "package.json") {
      const pj = JSON.parse(buf.toString("utf8"));
      pj.name = "science-hub-open";
      pj.scripts.serve = "node scripts/serve-open.mjs";
      pj.scripts.assemble = "node scripts/assemble-open.mjs";
      buf = Buffer.from(JSON.stringify(pj, null, 2) + "\n");
    } else if (textExt.test(f) || /\.(tsx?|mjs)$/.test(f)) {
      let s = buf.toString("utf8");
      s = s
        .replace(/https:\/\/wmfsljy-coder\.github\.io\/science-teacher-hub-qtrqwc\//g, "https://<계정>.github.io/<저장소>/")
        .replace(/science-teacher-hub-qtrqwc/g, "science-teacher-hub")
        .replace(SUFFIXED, (a) => a.replace(/-[a-z0-9]{6}$/, ""))
        .replace(/wmfsljy-coder\.github\.io/g, "<계정>.github.io")
        .replace(/wmfsljy-coder/g, "<계정>");
      buf = Buffer.from(s);
    }
    write(`site/${f}`, buf);
  }
  write("site/README.md", `# site/ — 허브 화면(Next.js) 소스

배포판의 첫 화면·과목·지도안/QR·칠판모드·영상 모음·자료실·QR 모음·판 구조 지도를 만듭니다.
GitHub Actions(.github/workflows/pages.yml)가 저장소에 올릴 때마다 자동으로 빌드하므로, 보통은 손댈 일이 없습니다.

## 내 컴퓨터에서 빌드해 보기(선택)

\`\`\`bash
cd site
npm ci
BASE_PATH=/<저장소 이름> npm run build      # PowerShell: $env:BASE_PATH="/<저장소 이름>"; npm run build
npm run assemble                            # 과목 폴더를 out/ 에 더함
npm run serve -- --base /<저장소 이름>       # http://localhost:4173/<저장소 이름>/
\`\`\`

- 과목·단원 목록은 \`scripts/fetch-content.mjs\` 가 저장소 뿌리의 과목 폴더에서 읽습니다(\`lib/courses.json\` 이 과목 목록).
- 자료실 표는 뿌리 \`resources/index.html\`, 영상 연결은 \`data/videos.json\`, 소단원 목록은 \`data/sections.js\`.
- \`lib/origin.json\` 의 \`open: true\` 가 배포판 모드(반 연결 메뉴 없음)입니다.
`);
}

/* ---------- 뿌리 파일 ---------- */
const UNIT_TOTAL = (() => {
  let n = 0;
  for (const s of SUBJECTS) for (const k of files.keys()) if (new RegExp(`^${s}/[^/]+/index\\.html$`).test(k)) n++;
  return n;
})();
const SUBJECT_TABLE = courses.map((c) => {
  const units = [...files.keys()].filter((k) => new RegExp(`^${c.repo}/[^/]+/index\\.html$`).test(k)).map((k) => k.split("/")[1]).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  return `| ${c.name} | \`${c.repo}/\` | ${units.join(" · ")} |`;
}).join("\n");

write(".github/workflows/pages.yml", fs.readFileSync(path.join(HUB, "_tools", "open-template", "pages.yml"), "utf8"));
write("README.md", fs.readFileSync(path.join(HUB, "_tools", "open-template", "README.md"), "utf8").replace("{{SUBJECT_TABLE}}", SUBJECT_TABLE).replace(/\{\{UNIT_TOTAL\}\}/g, String(UNIT_TOTAL)).replace(/\{\{SUBJECT_TOTAL\}\}/g, String(SUBJECTS.length)));
write("CLAUDE.md", fs.readFileSync(path.join(HUB, "_tools", "open-template", "CLAUDE.md"), "utf8"));
write("_tools/check_ids.mjs", fs.readFileSync(path.join(HUB, "_tools", "open-template", "check_ids.mjs"), "utf8"));
write(".gitignore", "node_modules/\nsite/.next/\nsite/out/\nsite/content/generated.json\nsite/content/resources.json\nsite/public/thumbs/\n.DS_Store\n");
write("LICENSE", fs.readFileSync(path.join(HUB, "LICENSE"), "utf8")
  .replace('- 저작자표시: 다른 곳에 쓸 때 "wmfsljy-coder" 과 이 저장소 주소를 밝혀 주세요.', '- 저작자표시: 다른 곳에 쓸 때 원저작자 "wmfsljy-coder" 와 원본 저장소(github.com/wmfsljy-coder/science-hub-open)를 밝혀 주세요. 고친 사본이면 고친 사람도 함께 적어 주세요.')
  .replace("(*.js, *.css, *.html 의 구조, _tools/ 안의 스크립트)", "(*.js, *.css, *.html 의 구조, site/ 의 소스)")
  + "\n────────────────────────────────────────\n3. 바깥 자료 (각 단원 data/ 폴더의 관측·목록 자료, 인물 카드 사진, PhET·지도 등)\n────────────────────────────────────────\n\n위 두 라이선스의 대상이 아닙니다. 자료마다 원래 기관의 이용 조건을 따릅니다(일부는 비영리 조건: ESA 가이아·히파르코스 CC BY-NC 3.0 IGO, SILSO CC BY-NC 4.0 등).\n자료별 출처와 조건은 SOURCES.md 에 있습니다. 고쳐서 다시 배포할 때도 SOURCES.md 를 함께 두세요.\n※ 단원 그림 가운데 사진처럼 보이는 삽화(img/*.webp)는 AI로 만든 그림입니다.\n");
/* 자료 출처 모음(SOURCES.md) — open-sources.mjs */
{ const { writeSources } = await import("./open-sources.mjs"); const sr = writeSources(OUT); console.log("  SOURCES.md:", sr && (sr.units || sr.count || "") , "확인 필요", sr && sr.todo ? sr.todo.length : ""); }

/* ---------- 마지막 확인: 금지 문자열 ---------- */
const FORBID = [/AKfycbzhH/, /AIzaSy/, /웅천/, /35\.1125/, /128\.7495/, /35\.11, ?(Longitude )?128\.75/, /ungcheon|woongcheon/i, /science-teacher-hub-qtrqwc/, new RegExp(`\\b(${[...PAGES.keys()].filter((k) => /-[a-z0-9]{6}$/.test(k)).map((s) => s.replace(/-/g, "\\-")).join("|")})\\b`), /이정용/, /2-(행성우주|지구과학|지구시스템|과학사|융합탐구|기후환경)/, /script\.google\.com\/macros\/s\/AKfy/];
const bad = [];
let total = 0;
(function walk(d, rel = "") {
  for (const n of fs.readdirSync(d)) {
    if (n === ".git") continue;
    const p = path.join(d, n), r = rel ? `${rel}/${n}` : n;
    if (fs.statSync(p).isDirectory()) { walk(p, r); continue; }
    total++;
    const s = fs.readFileSync(p).toString(textExt.test(n) || /\.(tsx?|ya?ml)$/.test(n) ? "utf8" : "latin1");
    for (const re of FORBID) { const m = s.match(re); if (m && !(r === "LICENSE" && /wmfsljy/.test(m[0]))) bad.push(`${r}: ${m[0]}`); }
    if (/wmfsljy-coder/.test(s) && r !== "LICENSE") bad.push(`${r}: wmfsljy-coder`);
  }
})(OUT);

/* ---------- 보고 ---------- */
console.log(`배포판 → ${OUT}  (과목 파일: ${FROM === "work" ? "작업 중 파일" : "마지막 커밋 HEAD"})`);
for (const [k, v] of Object.entries(counts)) console.log(`  ${k}: ${v}개`);
console.log(`  단원 ${UNIT_TOTAL}개, 파일 모두 ${total}개 · 상대 주소로 바꾼 곳 HTML/CSS/MD ${log.links} · JS ${log.js} · 원본 반 이름 ${log.classes}`);
console.log(`  '웅천' 지명 바꿈 ${log.ungcheon.length}곳(+ 로마자 ungcheon→local ${log.roman}곳, 파일 이름 포함):`);
for (const l of log.ungcheon) console.log("    - " + l);
const localFiles = Object.entries(localHits);
const localTotal = localFiles.reduce((n, [, o]) => n + Object.values(o).reduce((a, b) => a + b, 0), 0);
console.log(`  지역 언급(일반화 뒤 남은 것) ${localTotal}번, ${localFiles.length}개 파일:`);
for (const [f, o] of localFiles) console.log(`    - ${f}: ${Object.entries(o).map(([k, v]) => `${k} ${v}`).join(", ")}`);
for (const w of log.warn) console.log("  ! " + w);
/* 지역 일반화 결과(끝에 모아 보여 줌) */
{
  const used = REGION.filter((r) => r.hits), unused = REGION.filter((r) => !r.hits);
  console.log(`  지역 일반화 규칙 ${REGION.length}개(_tools/open-template/region-rules.json) — 맞은 규칙 ${used.length}개, 바꾼 곳 ${used.reduce((n, r) => n + r.hits, 0)}곳, 파일 ${new Set(used.flatMap((r) => [...r.fileHits])).size}개`);
  for (const r of unused) console.log(`  ! 지역 규칙 '${r.id}' 이 한 곳도 맞지 않음(원본 문장이 바뀌었는지 확인)`);
  console.log(`  남은 지역 언급 ${localTotal}번 = data/ 자료 파일 ${localKinds.data} · 출처·관측소 이름(예시 자료로 표시) ${localKinds.src} · 실제 사례 본문 ${localKinds.fact}`);
  for (const l of localFacts) console.log("    · " + l);
}
if (bad.length) {
  console.error(`✗ 금지 문자열 ${bad.length}곳:`);
  for (const b of bad.slice(0, 40)) console.error("    " + b);
  process.exit(1);
}
console.log("  ✓ 금지 문자열 0곳(원본 웹 앱 id·지도 키·학교 이름·원본 주소·반 이름)");
