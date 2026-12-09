#!/usr/bin/env node
/*
 * 단원 내용 모으기 (빌드 전에 한 번 실행)
 *
 * 이 사이트는 science-teacher-hub 저장소의 site/ 폴더이고, 빌드 결과가 https://wmfsljy-coder.github.io/science-teacher-hub-qtrqwc/ 에 올라갑니다.
 * 단원 수업 화면은 각 과목 저장소 주소(https://wmfsljy-coder.github.io/<저장소>/<단원>/)가 정식이고, 이 사이트는 목록·지도안·QR·자료실만 만듭니다.
 *
 * - 과목 저장소 폴더: 환경 변수 CONTENT_DIR. 없으면 허브 저장소의 상위 폴더(과학허브)를 씁니다.
 * - 허브 자료(자료실 표·소단원 목록): 이 폴더의 상위(허브 저장소 뿌리). HUB_DIR 로 바꿀 수 있습니다.
 * - `--clone` 을 붙이면 공개 과목 저장소를 CONTENT_DIR 안에 얕게(--depth 1) 받아 옵니다. (GitHub Actions 에서 사용)
 * - 결과: content/generated.json (단원 정보 + 지도안 원문), content/resources.json (자료실), public/thumbs/*.webp (작은 대표 그림)
 *
 * 과목 저장소의 파일은 읽기만 하고 절대 고치지 않습니다.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildResources } from "./resources.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/* 원본 허브 전용 값(lib/origin.json). 배포판(science-hub-open)은 owner 가 비고 open:true */
const ORIGIN = JSON.parse(fs.readFileSync(path.join(ROOT, "lib", "origin.json"), "utf8"));
const OWNER = ORIGIN.owner;
const PAGES = `https://${OWNER}.github.io`;
/* 배포판 모드(NEXT_PUBLIC_OPEN=1 또는 origin.json open:true): 과목 폴더가 같은 사이트 안 <basePath>/<과목>/ 에 있음.
 * basePath 는 next.config.ts 와 같은 규칙(BASE_PATH, 빈칸 허용). 학생 QR 은 절대 주소가 필요하므로
 * NEXT_PUBLIC_SITE_URL(Actions 의 configure-pages base_url) → 없으면 GITHUB_REPOSITORY 로 https://<계정>.github.io<basePath> 를 만듦. */
const OPEN = process.env.NEXT_PUBLIC_OPEN === "1" || ORIGIN.open === true;
const OPEN_BASE = (process.env.BASE_PATH ?? "").replace(/\/+$/, "");
const OPEN_SITE = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.GITHUB_REPOSITORY ? `https://${process.env.GITHUB_REPOSITORY.split("/")[0].toLowerCase()}.github.io${OPEN_BASE}` : OPEN_BASE)
).replace(/\/+$/, "");
const HUB_DIR = path.resolve(ROOT, process.env.HUB_DIR || "..");
/* 유튜브 「교실 너머 과학」(옛 와이랩) 영상 ↔ 소단원 연결(허브 data/videos.json). 단원 화면은 assets/video-links.js 가 같은 목록을 읽음 */
const VIDEOS = (() => { try { return JSON.parse(fs.readFileSync(path.join(HUB_DIR, "data", "videos.json"), "utf8")).videos || []; } catch { return []; } })();
/* 소단원별 시뮬레이션(허브 data/sims.json — _tools/make_sims.mjs). 칠판모드 '🧪 시뮬레이션' 단추·자료실 단원 바로가기 */
const SIMS = (() => { try { return JSON.parse(fs.readFileSync(path.join(HUB_DIR, "data", "sims.json"), "utf8")).sims || []; } catch { return []; } })();
const simsOf = (repo, unit, n) => SIMS.filter((s) => (s.targets || []).some((t) => t.repo === repo && t.unit === unit && (!n || t.n === n) && !t.hide));
/* 칠판에 띄울 것: make_sims.mjs 가 소단원마다 고른 최대 3개(board 순서) */
const boardSimsOf = (repo, unit, n) =>
  SIMS.map((s) => ({ s, t: (s.targets || []).find((t) => t.repo === repo && t.unit === unit && t.n === n && t.board) }))
    .filter((x) => x.t)
    .sort((a, b) => a.t.board - b.t.board)
    .map(({ s }) => ({ title: s.title, site: s.site, url: s.url, open: s.open || s.url, note: s.note || "", ...(s.crop ? { crop: s.crop } : {}) }));
/* 저장소 이름(=GitHub Pages 주소)은 pages, 폴더 이름은 repo (2026-11-09 주소 변경) */
const pg = (c) => c.pages || c.repo;
const courses = JSON.parse(fs.readFileSync(path.join(ROOT, "lib", "courses.json"), "utf8"));

/* 배포판 저장소는 과목 폴더가 저장소 뿌리(site/ 의 바로 위)에 있음 */
const contentDir = path.resolve(ROOT, process.env.CONTENT_DIR || (ORIGIN.open === true ? ".." : path.join("..", "..")));
const doClone = process.argv.includes("--clone");

if (doClone) {
  fs.mkdirSync(contentDir, { recursive: true });
  for (const c of courses) {
    const dest = path.join(contentDir, c.repo);
    if (fs.existsSync(path.join(dest, "index.html"))) {
      /* 이 프로젝트 안(.content)에 받아 둔 사본만 새로 당김(사람이 작업하는 상위 폴더 clone 은 건드리지 않음) */
      if (dest.startsWith(ROOT + path.sep)) execFileSync("git", ["-C", dest, "pull", "--ff-only", "-q"], { stdio: "inherit" });
      continue;
    }
    /* 칠판모드 전용 과목(boardOnly): 저장소가 아직 없거나 비어 있어도(clone 실패·index.html 없음) 전체 빌드를 깨지 않고 건너뛴다 */
    if (c.boardOnly && fs.existsSync(dest)) {
      /* 전에 빈 저장소로 받아 둔 사본: 그사이 내용이 올라왔을 수 있으니 당겨 보고, 안 되면 건너뜀 */
      try { if (dest.startsWith(ROOT + path.sep)) execFileSync("git", ["-C", dest, "pull", "--ff-only", "-q"], { stdio: "inherit" }); } catch { /* 아직 빈 저장소 */ }
      if (!fs.existsSync(path.join(dest, "index.html"))) console.warn(`칠판모드 전용 과목 저장소가 아직 비어 있음: ${pg(c)}`);
      continue;
    }
    console.log(`받는 중: ${c.repo}`);
    try {
      execFileSync("git", ["clone", "--depth", "1", `https://github.com/${OWNER}/${pg(c)}.git`, dest], { stdio: "inherit" });
    } catch (e) {
      if (!c.boardOnly) throw e;
      console.warn(`칠판모드 전용 과목 저장소를 받지 못해 건너뜀: ${pg(c)} (${e.message.split("\n")[0]})`);
      fs.rmSync(dest, { recursive: true, force: true });
    }
  }
}

/* ---------- 작은 도우미 ---------- */
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "");
const strip = (html) =>
  html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
const num = (s, re) => {
  const m = s.match(re);
  return m ? Number(m[1]) : null;
};

/* 과목 첫 화면(index.html)에서 단원 카드 읽기 */
function parseCourseIndex(html) {
  const desc = strip((html.match(/<div class="hero">[\s\S]*?<p>([\s\S]*?)<\/p>/) || [])[1] || "")
    .replace(/\s*아래에서 학습할 (?:대)?단원을 선택하세요\.?\s*$/, "")
    .trim();
  const marks = [];
  for (const m of html.matchAll(/<div class="part-(?:label|heading)">([\s\S]*?)<\/div>/g)) {
    marks.push({ at: m.index, part: strip(m[1]) });
  }
  const cards = {};
  for (const m of html.matchAll(/<a class="unit-card[^"]*" href="([^"]+)">([\s\S]*?)<\/a>/g)) {
    const slug = m[1].replace(/\/$/, "");
    const body = m[2];
    const part = marks.filter((x) => x.at < m.index).pop()?.part || "";
    cards[slug] = {
      chapter: strip((body.match(/<div class="chapter">([\s\S]*?)<\/div>/) || [])[1] || ""),
      title: strip((body.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [])[1] || ""),
      summary: strip((body.match(/<p>([\s\S]*?)<\/p>/) || [])[1] || ""),
      topics: [...((body.match(/<div class="topics">([\s\S]*?)<\/div>/) || [])[1] || "").matchAll(/<span>([\s\S]*?)<\/span>/g)].map((t) => strip(t[1])),
      part,
    };
  }
  return { desc, cards };
}

/* 지도안(LESSON.md) 읽기 */
function parseLesson(md) {
  const lines = md.split(/\r?\n/);
  const h1 = (lines.find((l) => l.startsWith("# ")) || "").replace(/^#\s*/, "");
  const make = md.match(/- 구성:\s*(.+)/)?.[1] || "";
  const counts = {
    stories: num(make, /이야기\s*(\d+)\s*편/),
    quiz: num(make, /수준별 문제\s*(\d+)\s*문항/),
    labs: num(make, /응용 실험실\s*(\d+)\s*사례/),
    real: num(make, /실제 자료\s*(\d+)\s*사례/),
  };
  const standards = [];
  for (const m of md.matchAll(/^- \*\*\[([^\]]+)\]\*\*\s*(.+)$/gm)) {
    if (!standards.some((s) => s.code === m[1])) standards.push({ code: m[1], text: m[2].trim() });
  }
  const periods = [];
  const re = /^## (\d+)차시\s*[—-]\s*(.+?)\s*(?:\(([^)]*)\))?\s*$/gm;
  for (const m of md.matchAll(re)) {
    const after = md.slice(m.index, m.index + 600);
    const terms = (after.match(/- 핵심 용어:\s*(.+)/)?.[1] || "").split(/\s*,\s*/).filter(Boolean);
    periods.push({ n: Number(m[1]), title: m[2].trim(), topic: (m[3] || "").replace(/^\d+\s*·\s*/, "").trim(), terms });
  }
  /* 화면에 보일 본문: 맨 위 제목과 '이 파일은 … 만든 것입니다' 안내 줄은 뺍니다 */
  const body = lines
    .filter((l, i) => !(i < 5 && (l.startsWith("# ") || /^>\s*이 파일은/.test(l))))
    .join("\n")
    .trim();
  return { h1, counts, standards, periods, body };
}

/* 단원 화면의 탭 순서 → 수업 흐름 */
const FIXED = ["수준별 문제", "응용 실험실", "실제 자료", "정리하기", "우리 반", "교과서 실험", "칠판모드"];
function parseFlow(html, hasPre, hasReal) {
  const tabs = [...html.matchAll(/<button class="tab-btn[^"]*"[^>]*>([\s\S]*?)<\/button>/g)]
    .map((m) => strip(m[1]).replace(/^\d+\s*/, ""))
    .filter(Boolean);
  const flow = tabs.map((label) => ({ label, kind: FIXED.includes(label) ? "step" : "story" }));
  if (hasReal && !tabs.includes("실제 자료")) {
    const i = flow.findIndex((f) => f.label === "응용 실험실");
    flow.splice(i >= 0 ? i + 1 : flow.length, 0, { label: "실제 자료", kind: "step" });
  }
  if (hasPre) flow.unshift({ label: "들어가기", kind: "intro" });
  return flow;
}

/* ---------- 모으기 ---------- */
let sharp = null;
try {
  sharp = (await import("sharp")).default;
} catch {
  console.warn("sharp 를 불러오지 못해 대표 그림은 원래 주소로 연결합니다.");
}
const thumbDir = path.join(ROOT, "public", "thumbs");
fs.mkdirSync(thumbDir, { recursive: true });

/* 소단원 목록(QR 모음용) — science-teacher-hub/data/sections.js: { "저장소/단원": [["01","이름"], …] } */
let SECTIONS = {};
try {
  const s = read(path.join(HUB_DIR, "data", "sections.js"));
  SECTIONS = JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1));
} catch (e) {
  console.warn(`소단원 목록을 읽지 못했습니다: ${e.message}`);
}

/* boardOnly(칠판모드 전용 과목: 물리·화학·생명 계열) 은 이야기 단원이 없어 courses 와 따로 boardCourses 에 담는다 — 첫 화면·과목 화면·QR·진도·배포 전 점검은 courses 만 쓴다 */
const out = { generatedAt: new Date().toISOString(), courses: [], boardCourses: [] };
let unitTotal = 0;

for (const c of courses) {
  const dir = path.join(contentDir, c.repo);
  if (!fs.existsSync(dir) && c.boardOnly) {
    console.warn(`칠판모드 전용 과목 폴더가 아직 없어 건너뜀: ${dir}`);
    continue;
  }
  if (!fs.existsSync(dir)) {
    console.error(`과목 폴더가 없습니다: ${dir}  (CONTENT_DIR 을 확인하거나 --clone 을 붙이세요)`);
    process.exit(1);
  }
  const { desc, cards } = parseCourseIndex(read(path.join(dir, "index.html")));
  const slugs = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d/.test(d.name) && fs.existsSync(path.join(dir, d.name, "index.html")))
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));

  const units = [];
  for (const slug of slugs) {
    const ud = path.join(dir, slug);
    const html = read(path.join(ud, "index.html"));
    const lesson = parseLesson(read(path.join(ud, "LESSON.md")));
    const card = cards[slug] || {};
    const h1 = strip((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || "");
    const titleTag = strip((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "").replace(/\s*—.*$/, "");
    const title = card.title || h1 || titleTag;
    const chapter = card.chapter || (lesson.h1.match(/\s([ⅠⅡⅢⅣⅤ](?:-\d+)?)\s/) || [])[1] || slug;

    const pre = read(path.join(ud, "precheck-items.js"));
    /* 진도 열쇠: episodes.js 의 sthUnit("…") → localStorage "sth-<열쇠>" (옛 허브 진도 막대와 같은 값) */
    const key = (read(path.join(ud, "episodes.js")).match(/sthUnit\(\s*"([^"]+)"/) || [])[1] || "";
    if (!key && !c.boardOnly) console.warn(`진도 열쇠(sthUnit)를 못 찾음: ${c.repo}/${slug}`);
    const hasReal = fs.existsSync(path.join(ud, "real-cases.js"));
    const flow = parseFlow(html, !!pre, hasReal);
    /* 칠판모드: 소단원마다 전자칠판 강의 화면 board-0N.html 과, 빈칸 번호가 같은 개념정리 학습지 sheet-0N.html (BOARD_GUIDE.md) */
    const boards = fs
      .readdirSync(ud)
      .map((f) => f.match(/^board-(\d+)\.html$/))
      .filter(Boolean)
      .sort((a, b) => Number(a[1]) - Number(b[1]))
      .map((m) => {
        const n = m[1];
        const bh = read(path.join(ud, m[0]));
        const t = strip((bh.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "");
        /* 정리 영상(유튜브): board-0N.html 의 <meta name="sth-video" content="주소"> · <meta name="sth-video-title" content="제목"> */
        const video = (bh.match(/<meta name="sth-video" content="([^"]+)"/) || [])[1] || null;
        const videoTitle = (bh.match(/<meta name="sth-video-title" content="([^"]+)"/) || [])[1] || null;
        const name = t.replace(/^칠판 강의\s*·\s*/, "").replace(/\s*\([^)]*\)\s*$/, "").trim() || `${n} 소단원`;
        const sheet = fs.existsSync(path.join(ud, `sheet-${n}.html`)) ? `sheet-${n}.html` : null;
        /* 형성평가 form-0N.html (BOARD_GUIDE.md 형성평가) */
        const form = fs.existsSync(path.join(ud, `form-${n}.html`)) ? `form-${n}.html` : null;
        const videos = [];
        if (video) videos.push({ url: video, title: videoTitle || "정리 영상", label: "유튜브 영상" });
        for (const v of VIDEOS) for (const tg of v.targets || []) if (tg.repo === c.repo && tg.unit === slug && tg.n === n && !videos.some((x) => x.url === v.url)) videos.push({ url: v.url, title: v.title, label: v.label || "유튜브 영상", role: tg.role || "", beyond: v.beyond || "" });
        /* 메타 영상이 목록에도 있으면 목록 이름표를 씀 */
        for (const x of videos) { const hit = VIDEOS.find((v) => v.url === x.url); if (hit && hit.label) x.label = hit.label; }
        /* 연결 종류(role): 핵심(성취기준과 바로 맞음) 먼저, 도입(흥미 끌기·적용)은 뒤로 */
        videos.sort((a, b) => (a.role === "도입" ? 1 : 0) - (b.role === "도입" ? 1 : 0));
        const sims = boardSimsOf(c.repo, slug, n);
        return { n, name, board: m[0], sheet, form, video, videoTitle, videos, sims };
      });

    /* 대표 그림: 단원 화면에 처음 나오는 img/ 그림 */
    const im = html.match(/<img src="(img\/[^"]+)"[^>]*?alt="([^"]*)"/);
    const id = `${c.repo}--${slug}`;
    let thumb = null;
    let thumbAlt = "";
    if (im) {
      thumbAlt = strip(im[2]);
      const src = path.join(ud, im[1]);
      const liveSrc = OPEN ? `/${c.repo}/${slug}/${im[1]}` : `${PAGES}/${pg(c)}/${slug}/${im[1]}`;
      thumb = liveSrc;
      if (sharp && fs.existsSync(src)) {
        const dest = path.join(thumbDir, `${id}.webp`);
        try {
          await sharp(src).resize(480, 480, { fit: "cover" }).webp({ quality: 68 }).toFile(dest);
          thumb = `/thumbs/${id}.webp`;
        } catch (e) {
          console.warn(`그림 줄이기 실패(${id}): ${e.message}`);
        }
      }
    }

    units.push({
      id,
      repo: c.repo,
      slug,
      chapter,
      title,
      part: card.part || "",
      summary: card.summary || "",
      topics: card.topics || [],
      /* 정식 단원 주소: 학생 QR 은 절대 주소, 링크는 같은 사이트 안이라 /<저장소>/<단원>/ */
      url: OPEN ? `${OPEN_SITE}/${c.repo}/${slug}/` : `${PAGES}/${pg(c)}/${slug}/`,
      play: OPEN ? `${OPEN_BASE}/${c.repo}/${slug}/` : `/${pg(c)}/${slug}/`,
      thumb,
      thumbAlt,
      key,
      /* 소단원(QR 모음·지도안 QR): sections.js 열쇠는 폴더 이름(과목/단원) — 2026-11-09 주소 변경 뒤 Pages 이름으로만 찾아 늘 비던 것을 폴더 이름으로도 찾음 */
      sections: SECTIONS[`${pg(c)}/${slug}`] || SECTIONS[`${c.repo}/${slug}`] || [],
      counts: { ...lesson.counts, precheck: (pre.match(/\{\s*id:\s*"p/g) || []).length || null },
      standards: lesson.standards,
      periods: lesson.periods,
      flow,
      boards,
      /* 이 단원에 걸린 시뮬레이션 수(자료실 #sim=저장소/단원 바로가기) */
      simCount: simsOf(c.repo, slug).length,
      lesson: lesson.body,
    });
  }
  /* 과목 주소(옛 과목 첫 화면)와 과목 전체 QR(?all=1: 학생은 그 과목 단원 목록만) */
  const courseUrl = OPEN ? `${OPEN_SITE}/${c.repo}/` : `${PAGES}/${pg(c)}/`;
  if (c.boardOnly) {
    out.boardCourses.push({ ...c, description: desc, url: courseUrl, allUrl: `${courseUrl}?all=1`, units });
    console.log(`${c.name}(칠판모드 전용): ${units.length}개 단원 · 칠판 ${units.reduce((n, u) => n + u.boards.length, 0)}편`);
    continue;
  }
  unitTotal += units.length;
  out.courses.push({ ...c, description: desc, url: courseUrl, allUrl: `${courseUrl}?all=1`, units });
  console.log(`${c.name}: ${units.length}개 단원`);
}

/* 첫 화면 '유튜브 영상 모음' — data/videos.json 을 새것부터, 연결된 단원(과목·단원·소단원 이름·주소)을 붙여서 */
out.videos = VIDEOS.slice()
  .reverse()
  .map((v) => {
    const id = v.id || (String(v.url || "").match(/(?:shorts\/|v=|youtu\.be\/|embed\/)([\w-]{11})/) || [])[1];
    if (!id) return null;
    const units = [];
    for (const tg of v.targets || []) {
      const c = out.courses.find((x) => x.repo === tg.repo);
      const u = c && c.units.find((x) => x.slug === tg.unit);
      if (!c || !u) continue;
      const same = (a) => Number(a) === Number(tg.n);
      /* 영상 모음의 소단원 이름은 예전과 똑같이(Pages 이름 열쇠) — 영상 화면 결과가 바뀌지 않게 */
      const sec = ((SECTIONS[`${pg(c)}/${u.slug}`] || []).find((s) => same(s[0])) || [])[1] || (u.boards.find((b) => same(b.n)) || {}).name || "";
      units.push({ course: c.name, color: c.color, chapter: tg.unit, n: tg.n, section: sec, title: u.title, play: u.play, role: tg.role || "" });
    }
    return { id, url: v.url || `https://youtube.com/shorts/${id}`, title: v.title || "", label: v.label || "", dur: v.dur || "", note: v.note || "", beyond: v.beyond || "", units };
  })
  .filter(Boolean);
console.log(`영상 모음: ${out.videos.length}편`);

fs.mkdirSync(path.join(ROOT, "content"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "content", "generated.json"), JSON.stringify(out, null, 1));
console.log(`완료: 과목 ${out.courses.length}개, 단원 ${unitTotal}개 → content/generated.json`);

/* 단원 화면 옮겨 담기 */
/* 자료실 목록 */
buildResources({ root: ROOT, hubDir: HUB_DIR, ...(OPEN ? { base: OPEN_BASE } : {}), courses: [...out.courses, ...out.boardCourses], sims: SIMS });
if (OPEN) console.log(`배포판 모드: basePath="${OPEN_BASE}", 학생 QR 주소 앞부분="${OPEN_SITE || "(상대 주소 — NEXT_PUBLIC_SITE_URL 을 주면 절대 주소)"}"`);

/* 예전 빌드(science-hub-next 시절)가 남긴 복사본이 있으면 지움 — 이제 단원·엔진은 복사하지 않음 */
for (const d of ["u", "engine", "hub-assets", "class", "records", "maps", "phet"]) fs.rmSync(path.join(ROOT, "public", d), { recursive: true, force: true });
