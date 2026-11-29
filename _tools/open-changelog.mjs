/*
 * 배포판 CHANGELOG.md(바뀐 점) 다루기 — build_open.mjs 와 open-sync-summary.mjs 가 함께 씀.
 *   mdToHtml(md)              CHANGELOG.md → 화면용 HTML(제목 #~###, 목록 -, **굵게**, `코드`, [링크](주소))
 *   changelogPage(md, ver)    배포판 changelog/index.html 전체
 *   mergeChangelog(tpl, prev) 틀(open-template/CHANGELOG.md)과 배포판에 이미 있던 CHANGELOG.md 를 합침
 *                             - 머리말(첫 '## ' 앞)은 틀의 것
 *                             - 같은 제목의 항목은 틀의 것이 이김, 배포판에만 있는 항목(자동 업데이트 항목)은 남김
 *                             - 항목은 제목 속 날짜(YYYY-MM-DD) 최신 순(날짜가 같으면 원래 차례)
 *   prependEntry(md, entry)   새 항목을 머리말 바로 아래(맨 위 항목)로 넣음
 */

export function mdToHtml(md) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (a, t, u) => `<a href="${/^(https?:|\.|\/|#)/.test(u) ? u : "../" + u}">${t}</a>`);
  let html = "", list = false;
  for (const line of md.split(/\r?\n/)) {
    const h = /^(#{1,3})\s+(.*)$/.exec(line), li = /^\s*[-*]\s+(.*)$/.exec(line);
    if (!li && list) { html += "</ul>\n"; list = false; }
    if (h) html += `<h${h[1].length + 0}>${inline(h[2])}</h${h[1].length}>\n`;
    else if (li) { if (!list) { html += "<ul>\n"; list = true; } html += `<li>${inline(li[1])}</li>\n`; }
    else if (line.trim()) html += `<p>${inline(line)}</p>\n`;
  }
  if (list) html += "</ul>\n";
  return html;
}

export function changelogPage(md, version) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>바뀐 점 · 과학 수업 허브</title>
<link rel="icon" href="../icon.svg" type="image/svg+xml">
<script>try{var t=localStorage.getItem('shn-theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}</script>
<style>
body{margin:0;background:#f8fafc;color:#0f172a;font:17px/1.7 system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}
.dark body{background:#020617;color:#f1f5f9}
main{max-width:760px;margin:0 auto;padding:20px 18px 60px}
a{color:#0f766e;font-weight:700}.dark a{color:#5eead4}
h1{font-size:28px;margin:12px 0}h2{font-size:21px;margin:28px 0 8px;padding-top:12px;border-top:2px solid #e2e8f0}.dark h2{border-color:#334155}
li{margin:6px 0}code{background:rgba(20,184,166,.12);padding:1px 5px;border-radius:6px;font-size:.92em}
</style>
<script src="../pwa.js" defer></script>
</head>
<body>
<main>
<p><a href="../">← 과학 수업 허브 첫 화면</a></p>
${mdToHtml(md)}<p style="color:#64748b;font-size:14px">버전 ${version}</p>
</main>
</body>
</html>
`;
}

/* '## ' 로 나눔 → { head, items: [{ title, text }] } (text 는 제목 줄 포함, 끝 빈 줄 정리) */
function split(md) {
  const s = String(md || "").replace(/\r\n/g, "\n");
  const at = s.search(/^## /m);
  const head = at < 0 ? s : s.slice(0, at);
  const items = [];
  if (at >= 0) {
    for (const part of s.slice(at).split(/^(?=## )/m)) {
      const title = part.split("\n", 1)[0].replace(/^##\s+/, "").trim();
      items.push({ title, text: part.replace(/\s*$/, "\n") });
    }
  }
  return { head: head.replace(/\s*$/, "\n"), items };
}
const dateOf = (t) => (/(\d{4}-\d{2}-\d{2})/.exec(t) || [, ""])[1];

export function mergeChangelog(tpl, prev) {
  if (!prev) return tpl; /* 처음 빌드(또는 다른 폴더로 빌드): 틀 그대로 — 예전과 같음 */
  const T = split(tpl);
  const P = split(prev);
  const byTitle = new Map(T.items.map((i) => [i.title, i]));
  if (P.items.every((i) => byTitle.has(i.title))) return tpl; /* 남길 자동 항목이 없으면 틀 그대로 */
  const order = [];
  const seen = new Set();
  /* 배포판에 있던 차례를 바탕으로, 틀에 같은 제목이 있으면 틀의 글로 */
  for (const i of P.items) { if (seen.has(i.title)) continue; seen.add(i.title); order.push(byTitle.get(i.title) || i); }
  for (const i of T.items) if (!seen.has(i.title)) { seen.add(i.title); order.push(i); }
  const sorted = order.map((i, k) => ({ i, k })).sort((a, b) => (dateOf(b.i.title) || "0").localeCompare(dateOf(a.i.title) || "0") || a.k - b.k).map((x) => x.i);
  return T.head + (sorted.length ? "\n" + sorted.map((i) => i.text).join("\n") : "");
}

export function prependEntry(md, entry) {
  const P = split(md);
  const e = String(entry).replace(/\r\n/g, "\n").replace(/\s*$/, "\n");
  const title = e.split("\n", 1)[0].replace(/^##\s+/, "").trim();
  const rest = P.items.filter((i) => i.title !== title); /* 같은 제목(같은 날 다시 돌린 것)은 새것으로 바꿈 */
  return P.head + "\n" + [e, ...rest.map((i) => i.text)].join("\n");
}
