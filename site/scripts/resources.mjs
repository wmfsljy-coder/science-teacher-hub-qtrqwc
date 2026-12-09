/*
 * 자료실 목록 만들기 (fetch-content.mjs 가 부릅니다)
 * 허브의 옛 자료실 표(resources/index.html — _tools/make_resource_list.py 가 만든 것)를 읽어
 * React 자료실 화면이 쓰는 content/resources.json 으로 바꿉니다. 원본 파일은 읽기만 합니다.
 * 단원 링크는 정식 단원 주소(/<저장소>/<단원>/)로.
 */
import fs from "node:fs";
import path from "node:path";

const strip = (h) =>
  h
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
const unent = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/* base: 배포판 모드에서만 줌(과목 폴더가 같은 사이트 안 <basePath>/<과목>/ 에 있음). 원본 허브는 undefined */
/* courses: 단원 이름·주소(fetch-content 의 courses + boardCourses), sims: 허브 data/sims.json 의 sims — 자료실에 CSAi 줄을 더하고,
   모든 줄에 key(저장소/단원)·sec(소단원 번호)를 달아 자료실 주소 #sim=저장소/단원[/소단원] 으로 그 단원 시뮬레이션만 모아 보게 한다 */
export function buildResources({ root, hubDir, base, courses = [], sims = [] }) {
  const repoOf = Object.fromEntries(courses.map((c) => [c.pages || c.repo, c.repo]));
  const src = path.join(hubDir, "resources", "index.html");
  const rows = [];
  const html = fs.existsSync(src) ? fs.readFileSync(src, "utf8") : "";
  for (const m of html.matchAll(/<tr data-s="([^"]*)" data-g="([^"]*)">([\s\S]*?)<\/tr>/g)) {
    const cells = [...m[3].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]);
    if (cells.length < 6) continue;
    const ua = cells[1].match(/<a href="(?:\.\.\/)+([\w-]+)\/([\w-]+)\/?"[^>]*>([\s\S]*?)<\/a>/);
    const links = [...cells[4].matchAll(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((a) => ({ href: unent(a[1]), text: strip(a[2]) }));
    rows.push({
      s: unent(m[1]),
      g: unent(m[2]),
      repo: ua ? ua[1] : "",
      unit: ua ? ua[2] : "",
      play: ua ? `${base ?? ""}/${ua[1]}/${ua[2]}/` : "",
      unitLabel: ua ? strip(ua[3]) : strip(cells[1]),
      tab: strip((cells[1].match(/<div class="sub">([\s\S]*?)<\/div>/) || [])[1] || ""),
      kind: strip(cells[2]),
      word: strip(cells[3]),
      links,
      open: links.length ? "" : strip(cells[4]),
      note: strip(cells[5]),
      key: ua ? `${repoOf[ua[1]] || ua[1]}/${ua[2]}` : "",
      sec: (strip((cells[1].match(/<div class="sub">([\s\S]*?)<\/div>/) || [])[1] || "").match(/^(\d\d)\b/) || [])[1] || "",
    });
  }
  const tableRows = rows.length;
  /* 같은 소단원에 같은 개념의 더 깔끔한 시뮬레이션이 있어 단원 모아 보기(#sim=)에서 뺄 본문 링크(sims.json targets.hide) */
  for (const s of sims) for (const tg of s.targets || []) if (tg.hide) for (const r of rows) if (r.key === `${tg.repo}/${tg.unit}` && r.sec === tg.n && r.links.some((l) => l.href === s.url)) r.hideSim = true;
  /* CSAi 과학 가상실험실 — 단원 본문에는 아직 없고 data/sims.json 에만 있는 것(소단원마다 한 줄) */
  for (const s of sims) {
    if (s.site !== "CSAi") continue;
    for (const tg of s.targets || []) {
      const c = courses.find((x) => x.repo === tg.repo);
      const u = c && c.units.find((x) => x.slug === tg.unit);
      if (!c || !u) continue;
      const b = (u.boards || []).find((x) => x.n === tg.n);
      const secName = b ? b.name : ((u.sections || []).find((x) => x[0] === tg.n) || [])[1] || "";
      rows.push({
        s: c.name,
        g: "CSAi 가상실험",
        repo: tg.pages,
        unit: tg.unit,
        play: u.play,
        unitLabel: `${u.chapter} ${u.title}`,
        tab: `${tg.n} ${secName}`.trim(),
        kind: "🧪 CSAi",
        word: s.title,
        links: [{ href: s.open || s.url, text: `CSAi ${s.title}` }],
        open: "",
        note: s.note || "",
        key: `${tg.repo}/${tg.unit}`,
        sec: tg.n,
      });
    }
  }
  if (rows.length < 100) throw new Error(`자료실 목록이 너무 적습니다(${rows.length}줄) — ${src} 모양이 바뀌었는지 확인`);
  fs.writeFileSync(path.join(root, "content", "resources.json"), JSON.stringify({ rows }));
  console.log(`자료실: ${rows.length}곳(표 ${tableRows} + CSAi ${rows.length - tableRows}) → content/resources.json`);
}
