#!/usr/bin/env node
/*
 * 배포판 자료 출처 목록(SOURCES.md) 만들기
 *
 *   import { writeSources } from "./open-sources.mjs";
 *   writeSources(OUT);                         → <OUT>/SOURCES.md (OUT 안의 과목 폴더를 읽음)
 *   writeSources(OUT, { from: <폴더> });       → 다른 곳(예: 원본 과목 저장소들이 모인 폴더)에서 읽고 OUT 에 씀
 *
 *   혼자 돌리기: node _tools/open-sources.mjs [배포판 폴더]   (기본 ../science-hub-open)
 *
 * 모으는 것
 *   1) 단원 data/*.js 맨 위 주석: '출처:' · '이용 조건:' · 링크(주석에 있는 것만) · '받은 날'
 *   2) 단원 real-cases.js · obs-cases.js 의 출처 글(<small>출처: …</small>, src("…")) 가운데
 *      data/ 사본이 없는 것(논문·보고서 수치를 옮긴 것)을 '화면에만 적힌 출처'로
 *   3) 모든 과목 공통: 인물·법칙 카드(assets/people-data.js), PhET, Google 지도, 판 경계(maps/plates.kml), 유튜브
 * 출처 표시 조건은 아래 RULES 에서 고름. 웹에서 확인한 것은 '웹 확인', 자료 주석에만 있는 것은 '자료 주석',
 * 확인하지 못한 것은 '확인 필요'. 링크·라이선스를 지어내지 않음.
 * 원본 파일은 읽기만 함. 커밋·푸시 없음.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CHECKED = "2026-11-29"; /* RULES 의 '웹 확인' 날짜 */

/* ---------- 출처 표시 조건(위쪽 표) ----------
 * basis: web = 기관 누리집에서 확인 · note = 자료 머리 주석에 적힌 조건 · check = 확인 필요
 * unless: 이 규칙보다 구체적인 규칙이 맞으면 이 규칙은 빼기 */
const RULES = [
  { id: "kma", re: /기상청/, org: "기상청", name: "기상청 날씨누리 과거관측·고층 관측",
    cond: "공공누리 제1유형(출처 표시). 출처를 구체적으로 밝혀야 함", credit: "출처: 기상청 날씨누리 과거관측(관측소 이름·번호)",
    basis: "web", link: "https://www.kma.go.kr/kma/guide/copyright.jsp" },
  { id: "openmeteo", re: /Open-Meteo/, org: "Open-Meteo · ECMWF", name: "Open-Meteo (원자료 ECMWF ERA5·IFS)",
    cond: "CC BY 4.0 — 출처 표시, 바꾼 점 밝히기. 원자료 ECMWF(ERA5 는 코페르니쿠스 기후변화서비스)도 함께 밝히기",
    credit: "Weather data by Open-Meteo.com · 원자료 ECMWF / Copernicus Climate Change Service", basis: "web", link: "https://open-meteo.com/en/licence" },
  { id: "gaia", re: /Gaia|가이아/, org: "ESA", name: "ESA 가이아(Gaia DR3)",
    cond: "CC BY-NC 3.0 IGO(ESA 가이아 이용 안내 기준) — 출처 표시, 영리 목적 제한", credit: "ESA/Gaia/DPAC",
    basis: "web", link: "https://www.cosmos.esa.int/web/gaia-users/license" },
  { id: "hipparcos", re: /히파르코스|Hipparcos/, org: "ESA", name: "ESA 히파르코스 목록(1997)",
    cond: "CC BY-NC 3.0 IGO — 출처 표시, 영리 목적 제한", credit: "Credit: ESA", basis: "web", link: "https://www.cosmos.esa.int/web/hipparcos/catalogues" },
  { id: "vizier", re: /VizieR/, org: null, name: "CDS VizieR(목록을 받은 곳)",
    cond: "원 목록의 저자·논문 인용. VizieR 이용 감사 문구 권장", credit: "This research has made use of the VizieR catalogue access tool, CDS, Strasbourg, France",
    basis: "web", link: "https://cds.unistra.fr/vizier-org/licences_vizier.html" },
  { id: "sdss", re: /SDSS|슬론 디지털/, org: "SDSS", name: "SDSS(슬론 디지털 전천 탐사) DR18",
    cond: "공개 자료는 공공 영역. 감사 문구(SDSS-V 지원 기관) 요청", credit: "Funding for the Sloan Digital Sky Survey V has been provided by … (sdss.org)",
    basis: "web", link: "https://www.sdss.org/collaboration/citing-sdss/" },
  { id: "ogle", re: /OGLE/, org: "OGLE(바르샤바 대학)", name: "OGLE-III 변광성 목록",
    cond: "논문 인용 요청(Udalski 외 2008, Acta Astron. 58, 69 · Soszyński 외 2008·2010). 라이선스 문구는 확인 필요",
    credit: "OGLE-III (Udalski et al. 2008; Soszyński et al. 2008, 2010)", basis: "check", link: "https://ogle.astrouw.edu.pl/" },
  { id: "sparc", re: /SPARC/, org: "SPARC", name: "SPARC 은하 회전 곡선",
    cond: "논문 인용: Lelli, McGaugh & Schombert (2016), AJ 152, 157. 라이선스 문구는 확인 필요",
    credit: "SPARC (Lelli, McGaugh & Schombert 2016)", basis: "check", link: null },
  { id: "silso", re: /SILSO/, org: "SILSO(벨기에 왕립 천문대)", name: "SILSO 국제 흑점 수",
    cond: "CC BY-NC 4.0 — 출처 표시, 영리 목적 제한", credit: "Source: WDC-SILSO, Royal Observatory of Belgium, Brussels",
    basis: "web", link: "https://www.sidc.be/SILSO/datafiles" },
  { id: "power", re: /POWER/, org: "NASA", name: "NASA POWER(랭글리 연구소)",
    cond: "NASA 공개 자료. 쓸 때 출처 문구 요청", credit: "The data was obtained from NASA Langley Research Center's POWER project funded through the NASA Earth Science Division",
    basis: "web", link: "https://power.larc.nasa.gov/docs/referencing/" },
  { id: "exo", re: /Exoplanet Archive|외계 행성 자료/, org: "NASA · Caltech/IPAC", name: "NASA 외계 행성 자료실",
    cond: "공개 자료. 감사 문구 요청", credit: "This research has made use of the NASA Exoplanet Archive, which is operated by the California Institute of Technology, under contract with NASA under the Exoplanet Exploration Program",
    basis: "web", link: "https://exoplanet.ipac.caltech.edu/docs/acknowledge.html" },
  { id: "nasa", re: /NASA|미국 항공우주국/, unless: ["power", "exo"], org: "NASA", name: "NASA(JPL Horizons·GISTEMP·GSFC OMNI 등)",
    cond: "미국 정부 저작물(공공 영역) — 기관 이름 밝히기 권장", credit: "NASA/JPL, NASA GISS 등", basis: "note", link: null },
  { id: "noaa", re: /NOAA|해양대기청|NSIDC|설빙/, unless: ["silso"], org: "NOAA", name: "NOAA(·NSIDC)",
    cond: "미국 정부 자료(공공 영역) — 기관 이름 밝히기 권장, NSIDC 는 인용 권장", credit: "NOAA, NSIDC", basis: "note", link: null },
  { id: "usgs", re: /USGS|지질조사국/, org: "USGS", name: "USGS 지진 목록",
    cond: "공공 영역 — 출처 표시 요청", credit: "Credit: U.S. Geological Survey", basis: "web", link: "https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits" },
  { id: "pbdb", re: /PBDB|Paleobiology/, org: "PBDB", name: "고생물학 데이터베이스(PBDB)", cond: "CC BY 4.0 — 출처 표시", credit: "Paleobiology Database", basis: "note", link: null },
  { id: "owid", re: /Our World in Data/, org: "Our World in Data", name: "Our World in Data 에너지 자료", cond: "CC BY 4.0 — 출처 표시", credit: "Our World in Data", basis: "note", link: null },
  { id: "research", re: /아르고|Argo|네바다|Nevada|ALOHA|하와이 해양 시계열|Pantheon/, org: null, name: "연구 자료(Argo·네바다 GPS·HOT·Pantheon+)",
    cond: "논문·자료 인용 요청(각 단원 표의 이용 조건에 적힌 문헌). 라이선스 문구는 확인 필요", credit: "각 단원 표의 문헌", basis: "check", link: null },
  { id: "gbif", re: /GBIF/, org: "GBIF", name: "GBIF 생물 기록", cond: "기록마다 CC0·CC BY 등(자료 주석). 인용 방법은 확인 필요", credit: "GBIF.org", basis: "check", link: null },
  { id: "celestrak", re: /CelesTrak/, org: "CelesTrak", name: "CelesTrak 위성 목록(SATCAT)", cond: "'공개 자료'(자료 주석). 이용 조건 문구는 확인 필요", credit: "CelesTrak", basis: "check", link: null },
  { id: "wiki", re: /위키백과|Wikipedia|위키미디어/, org: null, name: "위키백과·위키데이터·위키미디어 공용",
    cond: "위키백과 글 CC BY-SA(출처 표시·같은 조건), 위키데이터 CC0(자료 주석). 인물 카드 사진은 위키미디어 공용 파일마다 조건이 달라 확인 필요", credit: "위키백과(문서 이름·주소), 사진 작가·라이선스", basis: "note", link: null },
];
/* 자료 파일이 아니라 화면에 링크·삽입으로 쓰는 것(공통) */
const COMMON_RULES = {
  phet: { name: "PhET 시뮬레이션(콜로라도 대학교 볼더)",
    cond: "링크·삽입만(사본 없음). 2026-03-29 전 공개분 CC BY 4.0, 그 뒤 공개분 CC BY-NC 4.0 — 쓰는 곳 가까이에 출처 표시, PhET 로고 가리지 않기",
    credit: "Simulation by PhET Interactive Simulations, University of Colorado Boulder, licensed under CC BY-NC 4.0 (phet.colorado.edu)",
    basis: "web", link: "https://phet.colorado.edu/en/licensing" },
  gmaps: { name: "Google 지도·내 지도(My Maps) 삽입", cond: "링크·삽입만. 지도 안의 Google 로고·저작권 표시를 가리지 않기. 세부 약관은 확인 필요",
    credit: "(지도 안 표시 그대로)", basis: "check", link: null },
  plates: { name: "판 경계선(maps/plates.kml)", cond: "", credit: "Bird (2003) PB2002 · Ahlenius·Nordpil", basis: "note", link: null },
  youtube: { name: "유튜브 영상(data/videos.json)", cond: "링크·삽입만(사본 없음). 영상 저작권은 각 채널에 있음", credit: "(영상 안 채널 표시 그대로)", basis: "note", link: null },
};

/* ---------- 작은 도구 ---------- */
const read = (p) => fs.readFileSync(p, "utf8");
const exists = (p) => fs.existsSync(p);
const isDir = (p) => exists(p) && fs.statSync(p).isDirectory();
const cell = (s) => String(s ?? "").replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();
const cut = (s, n) => {
  s = s.trim();
  if (s.length <= n) return s;
  const t = s.slice(0, n);
  const at = Math.max(t.lastIndexOf(", "), t.lastIndexOf(" — "), t.lastIndexOf(" "));
  return (at > n * 0.6 ? t.slice(0, at) : t).replace(/[,\s—·]+$/, "") + " …";
};
const URL_RE = /https?:\/\/[^\s"'<>)\]」,]+/g;
const cleanUrl = (u) => u.replace(/[.·;:]+$/, "");
const basisText = (r) => (r.basis === "web" ? `웹 확인(${CHECKED})` : r.basis === "note" ? "자료 주석" : "**확인 필요**");

/* 맨 위 주석(/* … *\/ 와 // 줄) */
function headerComment(src) {
  const m = /^\s*((?:\/\*[\s\S]*?\*\/\s*|\/\/[^\n]*\n\s*)*)/.exec(src);
  return (m ? m[1] : "").replace(/^\s*\/\*+|\*+\/\s*$/g, "").replace(/^\s*\/\/ ?/gm, "").trim();
}

/* data/*.js 머리 주석 → { source, cond, links, date } */
function parseHeader(h) {
  const lines = h.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const flat = lines.join(" ");
  let srcLine = lines.find((l) => /출처\s*:/.test(l));
  let source = srcLine ? srcLine.replace(/^.*?출처\s*:\s*/, "") : lines.find((l) => /기상청|NASA|NOAA|USGS|자료/.test(l)) || lines[0] || "";
  source = source.replace(URL_RE, "").replace(/\s*,?\s*…\/\S+/g, "").replace(/\s+—\s*(?=,|$)/g, "").split(/\s*(?:이용 조건\s*:|받은 날)/)[0].replace(/[\s—·:]+$/, "").trim();
  const cm = /이용 조건\s*:\s*(.*?)(?=\s*https?:\/\/|\s*받은 날|$)/.exec(flat);
  const cond = cm ? cm[1].replace(/[\s.·]+$/, "").trim() : "";
  const links = [...new Set((flat.match(URL_RE) || []).map(cleanUrl))];
  const dm = /받은 날\s*:?\s*(\d{4}-\d{2}-\d{2})/.exec(flat);
  return { source, cond, links, date: dm ? dm[1] : "", text: flat };
}

/* 기관 이름: 규칙의 org → 괄호 속 영문 약칭 → 앞 단어 셋 */
function orgOf(source, rules) {
  if (/NSIDC/.test(source)) return "NSIDC";
  const r = rules.find((x) => x.org);
  if (r) return r.org;
  const m = [...source.matchAll(/\(([A-Z][A-Za-z0-9 .\-/]{1,28})\)/g)].map((x) => x[1]).find((x) => !/^CC\b/.test(x));
  if (m) return m;
  return source.split(/[,(—]/)[0].split(/\s+/).slice(0, 3).join(" ");
}

function matchRules(text) {
  const hit = RULES.filter((r) => r.re.test(text));
  return hit.filter((r) => !(r.unless || []).some((id) => hit.some((h) => h.id === id)));
}

/* ---------- JS 문자열 이어 붙이기 읽기(출처 글) ---------- */
function readLiteral(s, i) {
  const q = s[i];
  let j = i + 1, out = "";
  while (j < s.length && s[j] !== q && s[j] !== "\n") {
    if (s[j] === "\\") { out += s[j + 1] === "n" ? " " : s[j + 1]; j += 2; continue; }
    out += s[j++];
  }
  return { text: out, end: j + 1 };
}
/* i 는 따옴표 위치. "…" + 식 + "…" 을 이어 읽고, 식 자리는 '…' 로 */
function readConcat(s, i) {
  const parts = [];
  let j = i;
  for (let guard = 0; guard < 200; guard++) {
    while (j < s.length && /\s/.test(s[j])) j++;
    if (s[j] === '"' || s[j] === "'") {
      const l = readLiteral(s, j);
      parts.push(l.text);
      j = l.end;
      if (l.text.includes("</small>")) break;
    } else {
      const st = j;
      let depth = 0;
      while (j < s.length) {
        const c = s[j];
        if (c === '"' || c === "'") { j = readLiteral(s, j).end; continue; }
        if ("([{".includes(c)) depth++;
        else if (")]}".includes(c)) { if (depth === 0) break; depth--; }
        else if (depth === 0 && "+;,\n".includes(c)) break;
        j++;
      }
      if (j === st) break;
      parts.push("…");
    }
    let k = j;
    while (k < s.length && /\s/.test(s[k])) k++;
    if (s[k] !== "+") break;
    j = k + 1;
  }
  return parts.join("");
}
const stripTags = (t) => t.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s*(…\s*)+/g, " … ").replace(/\s+/g, " ").trim();

/* real-cases.js / obs-cases.js 의 출처 글 모음 */
function screenSources(file) {
  const s = read(file);
  const out = [];
  /* <small> 이 들어 있는 문자열: 그 줄에서 문자열 시작 따옴표를 찾아 이어 읽음 */
  for (const m of s.matchAll(/<small>/g)) {
    const lineStart = s.lastIndexOf("\n", m.index) + 1;
    let q = -1;
    for (let k = lineStart, open = null; k < m.index; k++) {
      const c = s[k];
      if (c === "\\") { k++; continue; }
      if (open) { if (c === open) open = null; continue; }
      if (c === '"' || c === "'") { open = c; q = k; }
    }
    if (q < 0) continue;
    const whole = readConcat(s, q);
    const at = whole.indexOf("<small>");
    if (at < 0) continue;
    const body = whole.slice(at, whole.indexOf("</small>", at) >= 0 ? whole.indexOf("</small>", at) : undefined);
    out.push({ text: stripTags(body), obs: false });
  }
  /* obs-cases 의 src("…") */
  for (const m of s.matchAll(/\bsrc\(\s*(["'])/g)) out.push({ text: stripTags("출처: " + readConcat(s, m.index + m[0].length - 1)), obs: true });
  /* 틀만 있는 것(function src(s) { return "<small>출처: " + s …) 빼기 */
  return out.filter((o) => o.text.replace(/^(출처|자료)\s*:\s*/, "").replace(/[…·\s]/g, "").length > 25 && !/^(출처|자료)\s*:\s*…/.test(o.text));
}

/* ---------- 모으기 ---------- */
function unitDirs(subjectDir) {
  return fs.readdirSync(subjectDir)
    .filter((n) => n !== "assets" && isDir(path.join(subjectDir, n)) && exists(path.join(subjectDir, n, "index.html")))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
}
function unitTitle(dir) {
  const m = /<title>([^<]*)<\/title>/i.exec(read(path.join(dir, "index.html")));
  return m ? m[1].split(/\s+[—–-]\s+/)[0].trim() : "";
}
function walkFiles(dir, test, acc = []) {
  if (!isDir(dir)) return acc;
  for (const n of fs.readdirSync(dir)) {
    if (/^(\.git|node_modules|site|_tools|\.github)$/.test(n)) continue;
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) walkFiles(p, test, acc);
    else if (test(p)) acc.push(p);
  }
  return acc;
}

export function collectSources(root) {
  const coursesPath = [path.join(root, "site", "lib", "courses.json"), path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "site", "lib", "courses.json")].find(exists);
  const courses = JSON.parse(read(coursesPath));
  const used = new Map(); /* rule id → Set(위치) */
  const note = (r, where) => { if (!used.has(r.id)) used.set(r.id, new Set()); used.get(r.id).add(where); };
  const subjects = [];
  const checks = [];
  for (const c of courses) {
    const sdir = path.join(root, c.repo);
    if (!isDir(sdir)) continue;
    const units = [];
    for (const u of unitDirs(sdir)) {
      const udir = path.join(sdir, u);
      const ddir = path.join(udir, "data");
      const rows = [];
      if (isDir(ddir)) {
        for (const f of fs.readdirSync(ddir).filter((n) => /\.js$/.test(n)).sort()) {
          const h = parseHeader(headerComment(read(path.join(ddir, f))));
          const rules = matchRules(h.text);
          rules.forEach((r) => note(r, `${c.repo}/${u}`));
          const ruleCond = rules.map((r) => r.cond)[0] || "";
          const row = {
            file: `data/${f}`,
            org: orgOf(h.source, rules),
            source: h.source,
            links: h.links,
            date: h.date || "확인 필요",
            cond: h.cond || ruleCond || "확인 필요",
          };
          if (!h.date) checks.push(`${c.repo}/${u}/data/${f}: 받은 날 없음`);
          if (!h.cond && !ruleCond) checks.push(`${c.repo}/${u}/data/${f}: 이용 조건 없음`);
          if (!h.source) checks.push(`${c.repo}/${u}/data/${f}: 출처 글 없음`);
          rows.push(row);
        }
      }
      const screen = [];
      const seen = new Set();
      let obsCount = 0;
      for (const name of ["real-cases.js", "obs-cases.js"]) {
        const p = path.join(udir, name);
        if (!exists(p)) continue;
        for (const o of screenSources(p)) {
          matchRules(o.text).forEach((r) => note(r, `${c.repo}/${u}`));
          if (o.obs) { obsCount++; continue; } /* obs-cases 는 data/obs-*.js 머리 주석이 같은 자료를 적고 있음 */
          const refs = [...o.text.matchAll(/data\/([\w.-]+\.js)/g)].map((m) => m[1]);
          if (refs.length && refs.some((f) => exists(path.join(ddir, f)))) continue;
          const t = o.text.replace(/^(출처|자료)\s*:\s*/, "");
          if (seen.has(t)) continue;
          seen.add(t);
          screen.push(t);
        }
      }
      if (rows.length || screen.length) units.push({ unit: u, title: unitTitle(udir), rows, screen, obsCount });
    }
    if (units.length) subjects.push({ repo: c.repo, name: c.name, units });
  }

  /* 공통: 인물 카드·PhET·지도·판 경계·영상 */
  const common = [];
  const people = courses.map((c) => path.join(root, c.repo, "assets", "people-data.js")).filter(exists);
  if (people.length) {
    const h = parseHeader(headerComment(read(people[0])));
    matchRules(h.text).forEach((r) => note(r, "assets/people-data.js"));
    common.push({ what: "인물·법칙 카드", where: `${people.length}과목 assets/people-data.js`, source: h.source.replace(/[,\s]+$/, ""), links: h.links, date: h.date || "확인 필요", cond: "위키백과 글 CC BY-SA 4.0 · 위키데이터 CC0(자료 주석). 사진은 위키미디어 공용 파일마다 조건이 다름 — **확인 필요**" });
  }
  const scan = walkFiles(root, (p) => /\.(html|js|json)$/.test(p) && !/[\\/]data[\\/][^\\/]+\.js$/.test(p));
  const has = (re) => scan.filter((p) => re.test(read(p)));
  const subjOf = (ps) => [...new Set(ps.map((p) => path.relative(root, p).split(path.sep)[0]))];
  const phet = has(/phet\.colorado\.edu/);
  if (phet.length) common.push({ what: COMMON_RULES.phet.name, where: `${subjOf(phet).length}곳(이야기·응용 실험실·자료실)`, source: "phet.colorado.edu 에서 바로 불러옴", links: [], date: "—", cond: COMMON_RULES.phet.cond, rule: "phet" });
  const gm = has(/google\.com\/maps|maps\.google\.com/);
  if (gm.length) common.push({ what: COMMON_RULES.gmaps.name, where: `${subjOf(gm).length}곳(지도 보기·판 구조 지도)`, source: "Google 지도에서 바로 불러옴", links: [], date: "—", cond: COMMON_RULES.gmaps.cond, rule: "gmaps" });
  const kml = path.join(root, "maps", "plates.kml");
  if (exists(kml)) {
    const d = (/<description>([^<]*)<\/description>/.exec(read(kml)) || [])[1] || "";
    const lic = (/\(([^)]*(?:Attribution|CC [A-Z-]+|Commons)[^)]*)\)/.exec(d) || [])[1];
    COMMON_RULES.plates.cond = lic ? `${lic} — 출처 표시` : "확인 필요";
    if (!lic) COMMON_RULES.plates.basis = "check";
    const src = d.replace(/^판 경계:\s*/, "").replace(/\s*\([^)]*Attribution[^)]*\)/, "").split(/\.\s+(?=[가-힣])/)[0].trim();
    common.push({ what: COMMON_RULES.plates.name, where: "maps/plates.kml", source: src, links: [], date: "확인 필요", cond: COMMON_RULES.plates.cond, rule: "plates" });
  }
  if (exists(path.join(root, "data", "videos.json"))) common.push({ what: COMMON_RULES.youtube.name, where: "칠판모드·영상 모음", source: "YouTube", links: [], date: "—", cond: COMMON_RULES.youtube.cond, rule: "youtube" });

  const webp = walkFiles(root, (p) => /[\\/]img[\\/][^\\/]+\.webp$/i.test(p)).length;
  return { subjects, common, used, checks, webp };
}

/* ---------- 쓰기 ---------- */
export function renderSources(data) {
  const { subjects, common, used } = data;
  const L = [];
  L.push("# 자료 출처", "");
  L.push("수업 화면의 '실제 자료'가 쓰는 관측값·목록의 출처입니다. 단원 `data/*.js` 맨 위 주석과 '실제 자료' 탭의 출처 글(`real-cases.js`·`obs-cases.js`)에서 저절로 모았습니다.", "");
  L.push("- 링크는 원래 주석에 적힌 것만 옮겼습니다. 조건을 확인하지 못한 것은 **확인 필요**로 적었습니다.");
  L.push("- 고쳐서 다시 나눌 때는 아래 표의 조건(출처 표시 등)을 지켜 주세요. 이 저장소 자체의 라이선스는 `LICENSE` 를 보세요.", "");

  L.push("## 출처 표시가 필요한 자료", "");
  L.push("| 자료 | 조건 | 표시 예 | 근거 |", "| --- | --- | --- | --- |");
  for (const r of RULES) {
    if (!used.has(r.id)) continue;
    L.push(`| ${cell(r.name)} | ${cell(r.cond)} | ${cell(r.credit)} | ${r.link ? `[${basisText(r).replace(/\*/g, "")}](${r.link})` : basisText(r)} |`);
  }
  for (const c of common) {
    if (!c.rule) continue;
    const r = COMMON_RULES[c.rule];
    L.push(`| ${cell(r.name)} | ${cell(r.cond)} | ${cell(r.credit)} | ${r.link ? `[${basisText(r)}](${r.link})` : basisText(r)} |`);
  }
  L.push("");

  L.push("## 모든 과목 공통", "");
  L.push("| 무엇 | 어디 | 출처 | 링크 | 받은 날 | 이용 조건 |", "| --- | --- | --- | --- | --- | --- |");
  for (const c of common) L.push(`| ${cell(c.what)} | ${cell(c.where)} | ${cell(cut(c.source, 120))} | ${c.links.length ? c.links.slice(0, 2).map((u) => `<${u}>`).join("<br>") : "—"} | ${cell(c.date)} | ${cell(c.cond)} |`);
  L.push("");

  for (const s of subjects) {
    L.push(`## ${s.name} (\`${s.repo}/\`)`, "");
    for (const u of s.units) {
      L.push(`### ${u.unit}${u.title ? " " + u.title : ""}`, "");
      if (u.rows.length) {
        L.push("| 자료 파일 | 기관 | 자료 | 링크 | 받은 날 | 이용 조건 |", "| --- | --- | --- | --- | --- | --- |");
        for (const r of u.rows) {
          L.push(`| \`${r.file}\` | ${cell(r.org) || "—"} | ${cell(cut(r.source, 170))} | ${r.links.length ? r.links.slice(0, 2).map((x) => `<${x}>`).join("<br>") : "—"} | ${r.date === "확인 필요" ? "**확인 필요**" : r.date} | ${r.cond === "확인 필요" ? "**확인 필요**" : cell(r.cond)} |`);
        }
        L.push("");
      }
      if (u.screen.length) {
        L.push("화면에만 적힌 출처(논문·보고서 수치를 옮김, 사본 파일 없음):", "");
        for (const t of u.screen) L.push(`- ${cut(t, 500).replace(/\|/g, "\\|")}`);
        L.push("");
      }
    }
  }

  L.push("---", "");
  L.push("단원 그림 가운데 사진처럼 보이는 삽화(hero 그림, img/*.webp)는 AI로 만든 그림입니다.", "");
  return L.join("\n");
}

export function writeSources(outDir, opts = {}) {
  const root = path.resolve(opts.from || outDir);
  const data = collectSources(root);
  const md = renderSources(data);
  const file = path.join(path.resolve(outDir), "SOURCES.md");
  fs.writeFileSync(file, md);
  const ruleChecks = RULES.filter((r) => data.used.has(r.id) && r.basis === "check").map((r) => r.name);
  const commonChecks = data.common.filter((c) => c.rule && COMMON_RULES[c.rule].basis === "check").map((c) => COMMON_RULES[c.rule].name);
  return {
    file,
    subjects: data.subjects.length,
    units: data.subjects.reduce((n, s) => n + s.units.length, 0),
    dataFiles: data.subjects.reduce((n, s) => n + s.units.reduce((m, u) => m + u.rows.length, 0), 0),
    screenOnly: data.subjects.reduce((n, s) => n + s.units.reduce((m, u) => m + u.screen.length, 0), 0),
    attribution: [...RULES.filter((r) => data.used.has(r.id)).map((r) => r.name), ...data.common.filter((c) => c.rule).map((c) => COMMON_RULES[c.rule].name)],
    needCheck: [...ruleChecks, ...commonChecks, ...data.checks],
    webp: data.webp,
  };
}

/* 혼자 돌리기 */
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const HUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const out = path.resolve(process.argv[2] || path.join(HUB, "..", "science-hub-open"));
  const r = writeSources(out);
  console.log(`SOURCES.md → ${r.file}`);
  console.log(`  과목 ${r.subjects} · 단원 ${r.units} · 자료 파일 ${r.dataFiles} · 화면에만 적힌 출처 ${r.screenOnly} · img/*.webp ${r.webp}개`);
  console.log(`  출처 표시 조건 ${r.attribution.length}가지: ${r.attribution.join(" / ")}`);
  console.log(`  확인 필요 ${r.needCheck.length}:`);
  for (const c of r.needCheck) console.log("    - " + c);
}
