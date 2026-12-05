#!/usr/bin/env node
/*
 * 배포판(science-hub-open) 만들기 — 수업 내용만 담은 템플릿 저장소 하나를 통째로 다시 만듭니다.
 *   (반 연결·로그인·공유 없음. 다른 선생님은 GitHub 'Use this template' 으로 복사해 각자 고쳐 씀)
 *
 *   node _tools/build_open.mjs                 → ../science-hub-open/ (과학허브 폴더 아래)
 *   node _tools/build_open.mjs --out <폴더>    → 다른 곳에
 *   node _tools/build_open.mjs --from work     → 과목 저장소의 '작업 중 파일'로(기본은 마지막 커밋 HEAD)
 *   node _tools/build_open.mjs --home <폴더>   → 과목·묶음 저장소들이 나란히 있는 폴더(기본: 이 허브 저장소의 부모 폴더).
 *        GitHub Actions(sync-upstream.yml)는 원본 저장소를 src/<폴더 이름>/ 으로 받아 --home src --out open 으로 부름(리눅스 경로).
 *   node _tools/build_open.mjs --check-only --out <폴더> [--also <파일>]
 *        → 빌드하지 않고 금지 문자열 검사만(배포판 폴더 + --also 로 준 파일, 예: 업데이트 요청 본문). 하나라도 있으면 종료 코드 1.
 *   배포판 폴더에 이미 있던 upstream.json(마지막으로 반영한 원본 커밋)은 그대로 두고, CHANGELOG.md 는 틀과 합침(자동 업데이트 항목을 남김, open-changelog.mjs).
 *
 * 하는 일
 *   1) 12과목 저장소(site/lib/courses.json)와 묶음 첫 화면(통합과학·과학탐구실험·지구시스템과학·행성우주과학)을
 *      <배포판>/<과목 폴더>/ 로 복사(.git·README·LICENSE·CLAUDE.md·작업일지 등 뺌). 원본 저장소 파일은 읽기만 함.
 *   2) 허브 저장소에서 단원이 부르는 공용 파일(assets/·data/videos.json·data/sections.js·maps/·phet/)과
 *      자료실 원본 표(resources/index.html), 교사 화면(class/·records/)을 <배포판>/ 뿌리로. 활동 목록(data/*.tsv)은 뺌.
 *   2-2) 우리 학교 연결 키트(선택): 뿌리 class-config.js(기본 꺼짐) 하나를 모든 단원·교사 화면이 share-config.js 앞에서 읽고(<script> 삽입),
 *        허브 화면은 브라우저에서 읽음. 교사 화면은 주소가 비면 '아직 연결하지 않았습니다 — 연결 키트 안내(KIT.md)'.
 *        share-backend-open/(시험·.clasp.json 빼고) → class-kit/backend/, 안내 KIT.md 를 씀(뽕단 폴더가 아직 없으면 경고만).
 *   3) 원본 Pages 주소(https://<계정>.github.io/<저장소-xxxxxx>/…, /<저장소-xxxxxx>/…)를 배포판 안 상대 주소로 바꿈.
 *      HTML·CSS·MD 는 파일 위치 기준 상대 주소, JS 는 그 JS 파일 위치로 계산한 window.STH_ROOT(사이트 뿌리) + 경로.
 *   4) share-config.js 는 공유·로그인 끈 배포판 파일로, 원본 학교 흔적(학교 이름·반 이름·열쇠·웹 앱 주소)을 지움.
 *   5) 허브 화면 소스(site/)를 복사하고 lib/origin.json 을 배포판 값(open:true)으로, courses.json 의 원본 Pages 이름을 뺌.
 *   4-2) 지역 일반화: _tools/open-template/region-rules.json 의 규칙(차례대로)으로 '우리 동네 진해' 같은 이야기를 지역이 드러나지 않게,
 *        관측소·좌표 출처는 사실대로 두되 '예시 자료'로 읽히게 바꿈. 끝에 남은 지역 언급을 갈래별로 셈(배포판에만 적용).
 *   6) README.md·CLAUDE.md·LICENSE·.github/workflows/pages.yml·sync-upstream.yml(원본 업데이트 승인 요청, 원본 배포판 저장소에서만 돎) 을 씀.
 *      + update-from-original.yml·_tools/original-update.mjs(복사본에 원본 업데이트 승인 요청, 복사본에서만 돎).
 *   6-2) 앱으로 쓰기(PWA): 뿌리 pwa.js(설치 단추·새 버전 알림·인터넷 없이 쓰기·?c= 연결 확인 창)를 모든 화면(.html)이 부르고(<script defer> 삽입),
 *        sw.js(서비스 워커, 캐시 이름에 버전) · version.json(시각 + 허브 git 짧은 sha) · offline-manifest.json(shell + 과목별 파일 목록·크기)
 *        · connect/(우리 반 연결하기) · changelog/(CHANGELOG.md 를 화면으로) · CHANGELOG.md 를 씀. 원본은 open-template/pwa/ 와 open-template/CHANGELOG.md.
 *        허브 화면(Next) 파일은 빌드 뒤에야 생기므로 site/scripts/assemble-open.mjs 가 목록에 더하고, Actions·Cloudflare 에서는 저장소 커밋으로 버전을 다시 찍음.
 *        --version <값> 으로 버전을 정할 수 있음(새 버전 알림 시험용).
 *   6-3) 뒷단 한 파일: share-backend-open/*.gs 를 Apps Script 와 같은 차례로 이어 class-kit/backend/과학허브_반연결.gs 하나로(붙여 넣기 한 번).
 *   7) 마지막에 금지 문자열(원본 웹 앱 id·지도 키·학교 이름·원본 주소 등)을 다시 찾아 하나라도 있으면 실패(종료 코드 1).
 * 커밋·푸시는 하지 않습니다(.git 폴더가 있으면 그대로 둠).
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { changelogPage, mergeChangelog } from "./open-changelog.mjs";

const HUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (n, d) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : d);
const HOME = path.resolve(opt("--home", path.resolve(HUB, "..")));
const CHECK_ONLY = args.includes("--check-only");
const OUT = path.resolve(opt("--out", path.join(HOME, "science-hub-open")));
const FROM = opt("--from", "head"); /* head | work */
const OWNER_HOST = "wmfsljy-coder.github.io";
const OWNER = "wmfsljy-coder";
const PWA_DIR = path.join(HUB, "_tools", "open-template", "pwa");
/* 버전(앱 새 버전 판단): KST 시각 + 허브 저장소 짧은 sha. --version <값> 으로 정할 수 있음(시험용) */
const BUILT = new Date();
const HUB_SHA = (() => { try { return execFileSync("git", ["-C", HUB, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(); } catch { return "nogit"; } })();
const KST = new Date(BUILT.getTime() + 9 * 3600e3).toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 13);
const VERSION = opt("--version", `${KST}-${HUB_SHA}`);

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

const textExt = /\.(html?|js|mjs|cjs|css|json|md|txt|svg|kml|csv|tsv|xml|webmanifest)$/i;

/* ---------- 금지 문자열(마지막 확인·--check-only 가 함께 씀) ---------- */
function forbiddenScan(dir, extra = []) {
  const FORBID = [/AKfycbzhH/, /AIzaSy/, /웅천/, /35\.1125/, /128\.7495/, /35\.11, ?(Longitude )?128\.75/, /ungcheon|woongcheon/i, /science-teacher-hub-qtrqwc/, new RegExp(`\\b(${[...PAGES.keys()].filter((k) => /-[a-z0-9]{6}$/.test(k)).map((s) => s.replace(/-/g, "\\-")).join("|")})\\b`), /이정용/, /2-(행성우주|지구과학|지구시스템|과학사|융합탐구|기후환경)/, /script\.google\.com\/macros\/s\/AKfy/];
  const bad = [];
  let total = 0;
  const check = (p, r, n) => {
    total++;
    let s = fs.readFileSync(p).toString(textExt.test(n) || /\.(tsx?|ya?ml)$/.test(n) ? "utf8" : "latin1");
    /* 예외 하나: 업데이트 작업 흐름의 지킴 조건(원본 배포판 저장소 이름 — LICENSE 에도 있는 공개 주소). 그 밖의 원본 계정·저장소 이름은 그대로 금지 */
    /* (복사본용 update-from-original.yml 도 같은 이름을 지킴 조건·원본 받을 곳으로 씀 — 따옴표 안 그 이름만 예외) */
    if (r === ".github/workflows/sync-upstream.yml" || r === ".github/workflows/update-from-original.yml") s = s.split("'wmfsljy-coder/science-hub-open'").join("''");
    for (const re of FORBID) { const m = s.match(re); if (m && !(r === "LICENSE" && /wmfsljy/.test(m[0]))) bad.push(`${r}: ${m[0]}`); }
    if (/wmfsljy-coder/.test(s) && r !== "LICENSE") bad.push(`${r}: wmfsljy-coder`);
  };
  (function walk(d, rel = "") {
    for (const n of fs.readdirSync(d)) {
      if (n === ".git") continue;
      const p = path.join(d, n), r = rel ? `${rel}/${n}` : n;
      if (fs.statSync(p).isDirectory()) { walk(p, r); continue; }
      check(p, r, n);
    }
  })(dir);
  for (const f of extra) check(path.resolve(f), `(따로 검사) ${path.basename(f)}`, path.basename(f));
  return { bad, total };
}
if (CHECK_ONLY) {
  const also = args.flatMap((a, i) => (a === "--also" && args[i + 1] ? [args[i + 1]] : []));
  const { bad, total } = forbiddenScan(OUT, also);
  if (bad.length) {
    console.error(`✗ 금지 문자열 ${bad.length}곳(파일 ${total}개 검사):`);
    for (const b of bad.slice(0, 40)) console.error("    " + b);
    process.exit(1);
  }
  console.log(`✓ 금지 문자열 0곳(파일 ${total}개 검사: ${OUT}${also.length ? " + " + also.join(", ") : ""})`);
  process.exit(0);
}

/* ---------- 모으기 ---------- */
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
const TEACHER_PAGES = ["class/index.html", "records/index.html"]; /* 교사 화면(assemble-hub.mjs 가 원본 허브에 그대로 더하는 정적 파일) */
const HUB_KEEP = (f) =>
  /^assets\//.test(f) || f === "data/videos.json" || f === "data/sections.js" || /^maps\//.test(f) || /^phet\//.test(f) || f === "resources/index.html" || TEACHER_PAGES.includes(f);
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

/* ---------- 이 기기의 반 연결(connect/ 에서 저장한 sth-class-conn) — class-config.js 꼬리와 share-config.js 가 같이 씀 ---------- */
/* 웹 앱 주소 검사 정규식은 원본 id 가 드러나지 않게 글자 그대로 둠(금지 문자열 검사와 겹치지 않음) */
const CONN_FALLBACK = `(function () {
  if (window.STH_CONN_FROM) return;
  window.STH_CONN_FROM = window.STH_SHARE_URL ? "config" : "";
  if (window.STH_SHARE_URL) return;
  try {
    var c = JSON.parse(localStorage.getItem("sth-class-conn") || "null");
    if (!c || !/^https:\\/\\/script\\.google\\.com\\/macros\\/s\\/AKfy[0-9A-Za-z_-]{20,200}\\/exec$/.test(c.url || "")) return;
    window.STH_SHARE_URL = c.url;
    window.STH_CLASSES = (c.classes || []).filter(function (k) { return k && k.v; }).map(function (k) { return { v: String(k.v), t: String(k.t || k.v) }; });
    window.STH_LOGIN = c.login === true;
    window.STH_CONN_FROM = "device";
  } catch (e) {}
})();
`;

/* ---------- 우리 학교 연결 키트: 뿌리 class-config.js(선생님이 고치는 단 하나의 파일) ---------- */
const CLASS_CONFIG = `/* =====================================================================
   우리 학교 연결 설정(선택) — 반 연결을 켤 때 고치는 파일은 이것 하나뿐입니다.
   =====================================================================
   ▸ 지금은 "꺼짐"입니다. 꺼져 있어도 수업 내용은 모두 되고, 학생 기록은 학생 기기에만 남습니다.
   ▸ 켜려면: 내 구글 계정에 뒷단(시트 + Apps Script 웹 앱)을 만든 뒤, 아래 세 값을 채워 저장(commit)합니다.
     만드는 차례는 저장소 뿌리의 KIT.md(우리 학교 연결 키트 안내)에 있습니다.
     GitHub 저장소 화면에서 이 파일을 열고 연필(✏) 단추 → 고치기 → Commit changes. 몇 분 뒤 사이트에 반영됩니다.
   ▸ 끄려면: STH_SHARE_URL 을 다시 "" 로 비우고 저장합니다.
   ▸ 주의: 따옴표(" ")·쉼표·대괄호를 지우지 마세요. 이 파일은 누구나 볼 수 있으므로
     교사 열쇠·관리 열쇠·학생 이름 같은 비밀은 절대 적지 마세요(웹 앱 주소와 반 이름만).
   ===================================================================== */

/* ① 내 뒷단 웹 앱 주소 — Apps Script '배포 → 웹 앱'에서 받은 주소(https://script.google.com/macros/s/…/exec)를
     따옴표 안에 붙여 넣습니다. 비워 두면("") 연결 없음. */
window.STH_SHARE_URL = "";

/* ② 반 목록 — 학생이 고를 반. v 는 반 코드(시트 '반목록' 탭 A열과 똑같이), t 는 화면에 보일 이름.
     예: window.STH_CLASSES = [{ v: "1-1", t: "1학년 1반" }, { v: "1-2", t: "1학년 2반" }];
     비워 두면 학생이 반 코드를 직접 입력합니다. */
window.STH_CLASSES = [];

/* ③ 학생 로그인(학번·이름·PIN 6자리) — 시트에 명단을 넣은 뒤 true 로 바꿉니다.
     켜면 문제 풀이 탭은 로그인해야 열리고, 교사 화면 records/(학생 기록)가 열립니다. 명단 없이 켜지 마세요. */
window.STH_LOGIN = false;

/* ───────── 여기부터는 고치지 마세요 ─────────
   위 ① 주소가 비어 있으면, 사이트의 '우리 반 연결하기'(connect/)에서 이 기기에 저장한 연결을 씁니다.
   ① 에 주소를 넣으면 그 주소가 늘 먼저입니다(모든 기기). */
${CONN_FALLBACK}`;

/* ---------- 배포판 share-config.js(고치지 않는 파일 — class-config.js 값을 엔진이 쓰는 꼴로 정리) ---------- */
const SHARE_CONFIG = `/* 우리 반 공유·학생 로그인 설정 — 이 파일은 고치지 마세요. 선생님이 고치는 파일은 저장소 뿌리의 class-config.js 하나입니다(KIT.md).
   화면(index.html)이 class-config.js 를 이 파일보다 먼저 부르고, 여기서는 그 값을 검사해 엔진(share.js·account.js …)이 쓰는 꼴로 정리합니다.
   class-config.js 가 없거나 비어 있으면 모두 꺼짐 — 수업 내용은 모두 되고 학생 기록은 학생 기기에만 남습니다.
   12과목 <과목>/assets/share-config.js 와 뿌리 assets/share-config.js 는 같은 파일입니다. */
window.STH_SHARE_URL = typeof window.STH_SHARE_URL === "string" ? window.STH_SHARE_URL.trim() : "";
window.STH_CLASSES = Array.isArray(window.STH_CLASSES) ? window.STH_CLASSES : [];
/* class-config.js 주소가 비었으면 이 기기의 '우리 반 연결하기'(connect/, localStorage sth-class-conn) — class-config.js 가 먼저 */
${CONN_FALLBACK}
window.STH_LOGIN = window.STH_LOGIN === true && !!window.STH_SHARE_URL;
window.STH_SHARE_HOSTS = [location.hostname];   /* 내 사이트 주소에서만(저장소를 복사해도 그 사이트의 class-config.js 를 따름) */
window.STH_MAPS_KEY = "";                      /* 지도는 새 창으로 열림 */
`;

/* ---------- 교사 화면(class/·records/) 배포판 고침 ---------- */
/* 연결 키트 안내 주소: <계정>.github.io/<저장소>/ 에서 열리면 GitHub 의 KIT.md 화면, 아니면 사이트 안 ../KIT.md */
const KIT_SNIPPET = `<script>
/* 배포판: 우리 학교 연결 키트 — class-config.js 에 웹 앱 주소가 없으면 위에 안내를 띄움 */
window.STH_KIT_URL = (function () { var m = /^([^.]+)\\.github\\.io$/i.exec(location.hostname); if (!m) return "../KIT.md"; var seg = location.pathname.split("/")[1] || ""; var repo = seg && !/^(class|records)$/.test(seg) ? seg : m[1] + ".github.io"; return "https://github.com/" + m[1] + "/" + repo + "/blob/HEAD/KIT.md"; })();
window.STH_KIT_NOTE = '아직 연결하지 않았습니다 — <a href="../connect/">우리 반 연결하기</a> 또는 <a href="' + window.STH_KIT_URL + '">연결 키트 안내(KIT.md)</a>';
(function () { if (window.STH_SHARE_URL) return; var h = document.querySelector(".hero h1"), p = document.createElement("p"); p.className = "kit-note"; p.setAttribute("role", "note"); p.setAttribute("data-kit", "off"); p.style.cssText = "border:2px solid var(--amber);border-radius:12px;padding:10px 14px;font-weight:800;margin:10px 0;color:var(--ink)"; p.innerHTML = window.STH_KIT_NOTE + '<br><span style="font-weight:600;font-size:13px">이 기기에서 <a href="../connect/">우리 반 연결하기</a>로 연결 시험을 하거나, 저장소 뿌리의 <code>class-config.js</code> 에 내 웹 앱 주소(STH_SHARE_URL)를 넣으면 이 화면이 열립니다.</span>'; if (h && h.parentNode) h.parentNode.insertBefore(p, h.nextSibling); })();
</script>`;
function mustReplace(file, text, from, to) {
  if (!text.includes(from)) throw new Error(`교사 화면 고침 자리를 못 찾음(원본이 바뀜?): ${file}: ${from.slice(0, 60)}`);
  return text.split(from).join(to);
}
function teacherPage(file, text) {
  /* class-config.js → share-config.js 다음에 안내 조각 */
  text = text.replace(/(<script src="[^"]*assets\/share-config\.js[^"]*"><\/script>)/, `$1\n${KIT_SNIPPET}`);
  if (file === "class/index.html") {
    text = mustReplace(file, text,
      `note('<h2 class="display">아직 공유가 켜지지 않았습니다</h2>'\n       + '<p class="sub">이 저장소의 <code>assets/share-config.js</code>에 웹 앱 주소가 비어 있습니다.</p>');`,
      `note('<h2 class="display">' + window.STH_KIT_NOTE + '</h2>'\n       + '<p class="sub">저장소 뿌리의 <code>class-config.js</code> 에 내 웹 앱 주소(STH_SHARE_URL)를 넣고 저장하면 이 화면이 열립니다.</p>');`);
    text = mustReplace(file, text, `msg.textContent = "공유 주소가 없습니다.";`, `msg.textContent = "아직 연결하지 않았습니다(class-config.js).";`);
  } else if (file === "records/index.html") {
    text = mustReplace(file, text,
      `if (!window.sthAccount || !window.sthAccount.on) { $("msg").textContent = "공유 주소가 설정되지 않아 쓸 수 없습니다."; return; }`,
      `if (!window.sthAccount || !window.sthAccount.on) { if (!window.STH_SHARE_URL) $("msg").innerHTML = window.STH_KIT_NOTE; else $("msg").textContent = "학생 로그인이 꺼져 있습니다 — 명단을 넣은 뒤 class-config.js 의 STH_LOGIN 을 true 로 바꾸세요."; return; }`);
    /* 반 코드 → 과목: 원본 학교의 반 이름 꼴(2-<과목><반>) 대신, 반 코드에 과목 이름이 들어 있으면 그 과목, 아니면 모든 단원 */
    text = mustReplace(file, text,
      `    var m = /^2-(.+?)(?:[AB]|\\d{3})?$/.exec(c), s = m && SUBJ[m[1]];`,
      `    var m = Object.keys(SUBJ).filter(function (k) { return String(c).indexOf(k) >= 0; })[0], s = m && SUBJ[m];`);
  }
  return text;
}

/* ---------- 쓰기 ---------- */
/* 지우지 않고 둘 것: .git, upstream.json(자동 업데이트가 마지막으로 반영한 원본 커밋 기록) */
const KEEP_IN_OUT = new Set([".git", "upstream.json"]);
/* 배포판에 이미 있던 바뀐 점(자동 업데이트 항목 포함) — 지우기 전에 읽어 두고 틀과 합침 */
const PREV_CHANGELOG = (() => { try { return fs.readFileSync(path.join(OUT, "CHANGELOG.md"), "utf8"); } catch { return null; } })();
/* 출력 폴더 안전장치(2026-12-05 코덱스 검수): 실제 경로로 비교해 허브·과목 저장소·과학허브 폴더와 겹치면 거부, 내용이 있는데 배포판(KIT.md)이 아니면 거부 */
function guardOut() {
  const real = (p) => { let q = path.resolve(p), tail = []; while (!fs.existsSync(q) && path.dirname(q) !== q) { tail.unshift(path.basename(q)); q = path.dirname(q); } try { q = fs.realpathSync.native(q); } catch (e) { console.error(`멈춤: 실제 경로를 확인할 수 없어요: ${q}`); process.exit(1); } return path.join(q, ...tail); };
  const inside = (a, b) => { const r = path.relative(real(b), real(a)); return r === "" || (r.split(path.sep)[0] !== ".." && !path.isAbsolute(r)); };
  if (inside(OUT, HUB) || inside(HUB, OUT) || inside(HOME, OUT) || FOLDERS.some((d) => inside(OUT, path.join(HOME, d)))) { console.error(`멈춤: 출력 폴더가 허브·과목 저장소와 겹쳐요: ${OUT}`); process.exit(1); }
  /* 배포판 알아보기: KIT.md(연결 키트 안내 제목) + class-config.js(반 연결 설정 안내) + site/ 가 모두 있어야 지운다 */
  const isOpen = (() => { try { return /우리 학교 연결 키트/.test(fs.readFileSync(path.join(OUT, "KIT.md"), "utf8")) && /우리 학교 연결 설정/.test(fs.readFileSync(path.join(OUT, "class-config.js"), "utf8")) && fs.existsSync(path.join(OUT, "site", "package.json")); } catch { return false; } })();
  if (fs.existsSync(OUT) && fs.readdirSync(OUT).some((n) => !KEEP_IN_OUT.has(n)) && !isOpen) { console.error(`멈춤: 출력 폴더에 다른 내용이 있어요(배포판이 아님): ${OUT}`); process.exit(1); }
}
function cleanOut() {
  guardOut();
  fs.mkdirSync(OUT, { recursive: true });
  for (const n of fs.readdirSync(OUT)) if (!KEEP_IN_OUT.has(n)) fs.rmSync(path.join(OUT, n), { recursive: true, force: true });
}
function write(rel, data) {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, data);
}

cleanOut();
const localHits = {};
const kit = { tags: 0, files: new Set(), miss: [] }; /* class-config.js 를 넣은 화면 */
const pwaTags = []; /* pwa.js 를 넣은 화면 */
for (const [src, { buf, kind }] of files) {
  const rel = outName(src);
  if (/(^|\/)assets\/share-config\.js$/.test(rel)) {
    const depth = rel.split("/").length - 1;
    write(rel, SHARE_CONFIG + `window.STH_ROOT = window.STH_ROOT || (function (s) { try { return new URL("${"../".repeat(depth)}", s.src).href; } catch (e) { return "/"; } })(document.currentScript || {});\n`);
    continue;
  }
  if (!textExt.test(rel)) { write(rel, buf); continue; }
  let t = applyRegion(rel, transform(rel, buf.toString("utf8"), kind));
  if (/\.html?$/i.test(rel)) {
    if (TEACHER_PAGES.includes(rel)) t = teacherPage(rel, t);
    /* 우리 학교 연결 키트: share-config.js 바로 앞에 뿌리 class-config.js(동기 불러오기 — 엔진보다 먼저) */
    t = t.replace(/^([ \t]*)(<script src="[^"]*assets\/share-config\.js[^"]*"><\/script>)/gm, (a, ind, tag) => {
      kit.tags++;
      kit.files.add(rel);
      return `${ind}<script src="${relFrom(rel, "class-config.js")}"></script>\n${ind}${tag}`;
    });
    if (/<script[^>]*share-config\.js/.test(t) && !kit.files.has(rel)) kit.miss.push(rel);
    /* 앱으로 쓰기: 모든 화면이 뿌리 pwa.js 를 부름(서비스 워커 등록·새 버전 알림·?c= 연결). 자료실 원본 표(resources/)는 사이트에 안 올라가므로 뺌 */
    if (!/^resources\//.test(rel) && !/pwa\.js/.test(t)) {
      const tag = `<script src="${relFrom(rel, "pwa.js")}" defer></script>`;
      if (/<\/head>/i.test(t)) t = t.replace(/<\/head>/i, `${tag}\n</head>`);
      else if (/<\/body>/i.test(t)) t = t.replace(/<\/body>/i, `${tag}\n</body>`);
      else t += `\n${tag}\n`;
      pwaTags.push(rel);
    }
  }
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
- \`lib/origin.json\` 의 \`open: true\` 가 배포판 모드입니다(교사 화면 메뉴는 뿌리 \`class-config.js\` 에 웹 앱 주소가 있을 때만 브라우저에서 보임).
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
/* 원본이 바뀌면 배포판 업데이트 승인 요청(PR)을 만드는 작업 흐름 — 원본 배포판 저장소에서만 돎(복사본에서는 건너뜀) */
write(".github/workflows/sync-upstream.yml", fs.readFileSync(path.join(HUB, "_tools", "open-template", "sync-upstream.yml"), "utf8"));
/* 복사본이 원본 배포판의 새 내용을 받는 작업 흐름(원본 업데이트 승인 요청) — 복사본에서만 돎(원본 배포판 저장소에서는 건너뜀). 실제 일은 _tools/original-update.mjs */
write(".github/workflows/update-from-original.yml", fs.readFileSync(path.join(HUB, "_tools", "open-template", "update-from-original.yml"), "utf8"));
write("_tools/original-update.mjs", fs.readFileSync(path.join(HUB, "_tools", "open-template", "original-update.mjs"), "utf8"));
write("README.md", fs.readFileSync(path.join(HUB, "_tools", "open-template", "README.md"), "utf8").replace("{{SUBJECT_TABLE}}", SUBJECT_TABLE).replace(/\{\{UNIT_TOTAL\}\}/g, String(UNIT_TOTAL)).replace(/\{\{SUBJECT_TOTAL\}\}/g, String(SUBJECTS.length)));
write("CLAUDE.md", fs.readFileSync(path.join(HUB, "_tools", "open-template", "CLAUDE.md"), "utf8"));
/* 우리 학교 연결 키트: 설정 파일 · 안내 · 뒷단 코드(K1 의 share-backend-open/ 에서 시험·.clasp.json 빼고) */
write("class-config.js", CLASS_CONFIG);
write("KIT.md", fs.readFileSync(path.join(HUB, "_tools", "open-template", "KIT.md"), "utf8"));
const kitBackend = { files: 0, skipped: [] };
{
  const SRC = path.join(HUB, "share-backend-open");
  if (!fs.existsSync(SRC)) log.warn.push("share-backend-open/ 이 아직 없어 class-kit/backend/ 를 비워 둠(KIT.md 의 뒷단 안내 링크는 다음 빌드에서 채워짐)");
  else {
    const skip = (rel) => /(^|\/)(test|tests|__tests__|node_modules|\.git)(\/|$)/.test(rel) || /(^|\/)\.clasp\.json$/.test(rel) || /\.test\.[cm]?js$/.test(rel);
    (function walk(d, rel) {
      for (const n of fs.readdirSync(d)) {
        const p = path.join(d, n), r = rel ? `${rel}/${n}` : n;
        if (skip(r)) { kitBackend.skipped.push(r); continue; }
        if (fs.statSync(p).isDirectory()) { walk(p, r); continue; }
        write(`class-kit/backend/${r}`, fs.readFileSync(p));
        kitBackend.files++;
      }
    })(SRC, "");
    if (!fs.existsSync(path.join(OUT, "class-kit", "backend", "README.md"))) log.warn.push("class-kit/backend/README.md 가 없음(KIT.md 가 가리킴)");
  }
}
write("_tools/check_ids.mjs", fs.readFileSync(path.join(HUB, "_tools", "open-template", "check_ids.mjs"), "utf8"));
write(".gitignore", "node_modules/\nsite/.next/\nsite/out/\nsite/content/generated.json\nsite/content/resources.json\nsite/public/thumbs/\n.DS_Store\n");
write("LICENSE", fs.readFileSync(path.join(HUB, "LICENSE"), "utf8")
  .replace('- 저작자표시: 다른 곳에 쓸 때 "wmfsljy-coder" 과 이 저장소 주소를 밝혀 주세요.', '- 저작자표시: 다른 곳에 쓸 때 원저작자 "wmfsljy-coder" 와 원본 저장소(github.com/wmfsljy-coder/science-hub-open)를 밝혀 주세요. 고친 사본이면 고친 사람도 함께 적어 주세요.')
  .replace("(*.js, *.css, *.html 의 구조, _tools/ 안의 스크립트)", "(*.js, *.css, *.html 의 구조, site/ 의 소스)")
  + "\n────────────────────────────────────────\n3. 바깥 자료 (각 단원 data/ 폴더의 관측·목록 자료, 인물 카드 사진, PhET·지도 등)\n────────────────────────────────────────\n\n위 두 라이선스의 대상이 아닙니다. 자료마다 원래 기관의 이용 조건을 따릅니다(일부는 비영리 조건: ESA 가이아·히파르코스 CC BY-NC 3.0 IGO, SILSO CC BY-NC 4.0 등).\n자료별 출처와 조건은 SOURCES.md 에 있습니다. 고쳐서 다시 배포할 때도 SOURCES.md 를 함께 두세요.\n※ 단원 그림 가운데 사진처럼 보이는 삽화(img/*.webp)는 AI로 만든 그림입니다.\n");
/* 자료 출처 모음(SOURCES.md) — open-sources.mjs */
{ const { writeSources } = await import("./open-sources.mjs"); const sr = writeSources(OUT); console.log("  SOURCES.md:", sr && (sr.units || sr.count || "") , "확인 필요", sr && sr.todo ? sr.todo.length : ""); }

/* ---------- 뒷단 한 파일: class-kit/backend/과학허브_반연결.gs ---------- */
/* Apps Script 는 파일 목록 차례로 불러 한 맥락에 둔다. 시험(test/fake-gas.js)·.claspignore 와 같은 차례로 잇는다. 목록에 없는 .gs 는 끝에 이름순으로(경고). */
const GS_NAME = "과학허브_반연결.gs";
const GS_ORDER = ["Code.gs", "links.gs", "precheck.gs", "accounts.gs", "community.gs", "newterm.gs"];
const gsBundle = { parts: [], bytes: 0, dup: [] };
{
  const SRC = path.join(HUB, "share-backend-open");
  if (fs.existsSync(SRC)) {
    const all = fs.readdirSync(SRC).filter((n) => /\.gs$/.test(n));
    const extra = all.filter((n) => !GS_ORDER.includes(n)).sort();
    for (const n of extra) log.warn.push(`뒷단 한 파일: 차례가 정해지지 않은 ${n} 을 끝에 붙임(GS_ORDER 확인)`);
    gsBundle.parts = [...GS_ORDER.filter((n) => all.includes(n)), ...extra];
    for (const n of GS_ORDER) if (!all.includes(n)) log.warn.push(`뒷단 한 파일: ${n} 이 없음`);
    const head = `/* =====================================================================
   ${GS_NAME} — 우리 학교 연결 키트 뒷단(구글 시트 + Apps Script) 한 파일본
   ▸ 쓰는 법: 시트 → 확장 프로그램 → Apps Script → 처음 보이는 Code.gs 의 내용을 모두 지우고
     이 파일 내용 전체를 붙여 넣은 뒤 저장(Ctrl+S). 다른 파일은 만들지 않아도 됩니다.
   ▸ 안에 든 것(차례대로): ${gsBundle.parts.join(" · ")}
   ▸ 이 파일은 배포판 빌드가 만듭니다. 고칠 때는 같은 폴더의 나눌 파일을 보면 읽기 쉽습니다(clasp 는 나눌 파일을 올림).
   ===================================================================== */
`;
    const body = gsBundle.parts.map((n) => `\n/* ════════════════════ ${n} ════════════════════ */\n` + fs.readFileSync(path.join(SRC, n), "utf8").replace(/^\uFEFF/, "").replace(/\s*$/, "\n")).join("");
    const text = head + body;
    try { new vm.Script(text, { filename: GS_NAME }); } catch (e) { throw new Error(`뒷단 한 파일 문법 오류: ${e.message}`); }
    /* 같은 이름의 함수가 두 파일에 있으면(Apps Script 에서도 나중 것이 이김) 알려 줌 */
    const seen = new Map();
    for (const n of gsBundle.parts) for (const m of fs.readFileSync(path.join(SRC, n), "utf8").matchAll(/^function\s+([\w$]+)/gm)) { if (seen.has(m[1]) && seen.get(m[1]) !== n) gsBundle.dup.push(`${m[1]}(${seen.get(m[1])}·${n})`); else seen.set(m[1], n); }
    write(`class-kit/backend/${GS_NAME}`, text);
    gsBundle.bytes = Buffer.byteLength(text);
  }
}

/* ---------- 앱으로 쓰기(PWA): pwa.js · sw.js · version.json · connect/ · changelog/ · CHANGELOG.md · offline-manifest.json ---------- */
/* CHANGELOG.md → 화면(changelog/index.html)은 open-changelog.mjs 의 changelogPage */
const pwa = { shell: 0, shellBytes: 0, subjects: 0 };
{
  const tpl = (n) => fs.readFileSync(path.join(PWA_DIR, n), "utf8");
  write("pwa.js", tpl("pwa.js"));
  const sw = tpl("sw.js");
  if (!/const VERSION = "[^"]*";/.test(sw)) throw new Error("open-template/pwa/sw.js 에 const VERSION = \"…\"; 줄이 없음");
  write("sw.js", sw.replace(/const VERSION = "[^"]*";/, `const VERSION = ${JSON.stringify(VERSION)};`));
  write("version.json", JSON.stringify({ version: VERSION, built: BUILT.toISOString(), sha: HUB_SHA, by: "build_open" }, null, 2) + "\n");
  write("connect/index.html", tpl("connect.html"));
  /* 틀(open-template/CHANGELOG.md) + 배포판에 이미 있던 자동 업데이트 항목(open-sync-summary.mjs 가 넣은 것) */
  const cl = mergeChangelog(fs.readFileSync(path.join(HUB, "_tools", "open-template", "CHANGELOG.md"), "utf8"), PREV_CHANGELOG);
  write("CHANGELOG.md", cl);
  write("changelog/index.html", changelogPage(cl, VERSION));

  /* 목록: 쓴 파일을 그대로 훑어 크기까지(경로는 사이트 뿌리 기준, 앞에 / 없음 — 어느 basePath 에서도 같음) */
  const walk = (rel) => {
    const p = path.join(OUT, rel);
    if (!fs.existsSync(p)) return [];
    if (fs.statSync(p).isFile()) return [{ p: rel, s: fs.statSync(p).size }];
    return fs.readdirSync(p).flatMap((n) => walk(`${rel}/${n}`));
  };
  const noDoc = (f) => !/\.md$/i.test(f.p);
  const ENGINES = ["theme.css", "theme.js", "kit.js", "story.js", "story.css", "lab.js"];
  const shell = [
    ...["pwa.js", "class-config.js", "connect/index.html", "changelog/index.html"].flatMap(walk),
    ...["assets", "data", "maps", "phet"].flatMap(walk),
    ...FOLDERS.flatMap((f) => ENGINES.flatMap((e) => walk(`${f}/assets/${e}`))),
  ].filter(noDoc);
  const subjects = {};
  for (const c of courses) {
    const list = [...walk(c.repo), ...(c.landing ? walk(c.landing) : [])].filter(noDoc);
    subjects[c.repo] = { name: c.name, files: list, bytes: list.reduce((n, f) => n + f.s, 0) };
  }
  write("offline-manifest.json", JSON.stringify({
    _: "인터넷 없이 쓰기 목록(build_open.mjs 가 만듦, 고치지 마세요). shell = 앱을 설치할 때 미리 받는 것, subjects = 과목별 '내려받기'. 허브 화면(Next) 파일은 site/scripts/assemble-open.mjs 가 더함.",
    version: VERSION, shell, subjects,
  }) + "\n");
  pwa.shell = shell.length;
  pwa.shellBytes = shell.reduce((n, f) => n + f.s, 0);
  pwa.subjects = Object.keys(subjects).length;
  pwa.subjectMB = Object.entries(subjects).map(([k, v]) => `${k} ${(v.bytes / 1048576).toFixed(1)}MB`).join(", ");
}

/* ---------- 마지막 확인: 금지 문자열 ---------- */
const { bad, total } = forbiddenScan(OUT);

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
/* 우리 학교 연결 키트 확인: share-config.js 를 부르는 화면은 모두 그 앞에 class-config.js 를 부름 */
{
  const units = [...files.keys()].filter((k) => SUBJECTS.some((s) => new RegExp(`^${s}/[^/]+/index\\.html$`).test(k))).map(outName);
  const noKit = units.filter((u) => !kit.files.has(u)).concat(TEACHER_PAGES.filter((p) => !kit.files.has(p)));
  console.log(`  연결 키트: class-config.js 를 부르는 화면 ${kit.files.size}개(단원 ${units.length - units.filter((u) => !kit.files.has(u)).length}/${units.length} · 교사 화면 ${TEACHER_PAGES.filter((p) => kit.files.has(p)).length}/${TEACHER_PAGES.length}), 뒷단 class-kit/backend/ 파일 ${kitBackend.files}개${kitBackend.skipped.length ? ` (뺀 것: ${kitBackend.skipped.join(", ")})` : ""}`);
  for (const m of kit.miss) bad.push(`${m}: share-config.js 를 부르는데 class-config.js 를 못 넣음`);
  for (const m of noKit) bad.push(`${m}: class-config.js 없음`);
}
console.log(`  앱(PWA): pwa.js 넣은 화면 ${pwaTags.length}개 · 버전 ${VERSION} · 미리 받기(shell) ${pwa.shell}개 ${(pwa.shellBytes / 1048576).toFixed(1)}MB(+허브 화면은 assemble-open) · 과목별 내려받기 ${pwa.subjects}개`);
console.log(`    ${pwa.subjectMB}`);
console.log(`  뒷단 한 파일: class-kit/backend/${GS_NAME} ${(gsBundle.bytes / 1024).toFixed(0)}KB = ${gsBundle.parts.join(" + ")}${gsBundle.dup.length ? ` · 같은 이름 함수 ${gsBundle.dup.join(", ")}` : " · 같은 이름 함수 없음"}`);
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
