#!/usr/bin/env node
/*
 * 원본 업데이트 받기 — 'Use this template' 으로 복사한 내 저장소에 원본 배포판의 새 내용을 골라 넣습니다.
 *   .github/workflows/update-from-original.yml 이 매일 부릅니다(내 컴퓨터에서 시험할 때도 같은 명령).
 *
 *   node _tools/original-update.mjs --original-ref <원본 커밋 또는 가지> [--original-repo <계정/저장소>] [--repo <폴더>]
 *        [--body <파일>] [--title <파일>] [--json <파일>] [--github-output <파일>] [--today YYYY-MM-DD] [--dry-run]
 *
 * 하는 일
 *   1) 기준점(지난번에 넣은 원본 커밋): 내 저장소 main 의 .original-sync.json 의 "original".
 *      없으면(처음) 내 저장소 첫 커밋(템플릿으로 만든 커밋)과 파일 내용(tree)이 똑같은 원본 커밋.
 *      그것도 없으면 첫 커밋 날짜에 가장 가까운(그 전의) 원본 커밋 — 요청 본문에 '추정'이라고 적음.
 *   2) 기준점 → 원본 main 사이에 바뀐 파일마다 세 갈래로 비교(기준 · 내 파일 · 원본):
 *      - 내가 손대지 않은 파일 → 원본 것으로(더함·고침·지움)
 *      - 나도 고치고 원본도 고친 파일 → 줄 단위로 겹치지 않으면 둘 다 담아 합침, 겹치면 내 파일 그대로(목록으로 알림)
 *        CHANGELOG.md 는 겹쳐도 원본의 새 항목만 내 파일 맨 위에 더함
 *      - class-config.js · .original-sync.json · .github/workflows/* 는 절대 바꾸지 않음(작업 흐름 파일은 고치는 법을 안내)
 *   3) 바뀐 것을 git 색인(index)과 작업 폴더에 올리고 .original-sync.json(원본 커밋·날짜)을 씀. 커밋·푸시는 작업 흐름이 함.
 *   4) 요청(PR) 제목·본문(쉬운 말, 원본 CHANGELOG.md 의 새 항목, 지킨 파일 목록, 바뀐 파일 수)과 결과 JSON 을 씀.
 * 이 파일에는 원본 저장소 이름을 적지 않습니다(--original-repo 로 받음, 본문의 링크에만 씀).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const opt = (n, d) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : d);
const REPO = path.resolve(opt("--repo", "."));
const REF = opt("--original-ref", "refs/remotes/original/main");
const ORIG = opt("--original-repo", "");
const TODAY = opt("--today", new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10));
const DRY = args.includes("--dry-run");
const SYNC_FILE = ".original-sync.json";
const ZERO = "0".repeat(40);

/* 절대 건드리지 않는 파일: 학교 연결 설정 · 이 기록 파일 · 작업 흐름(GITHUB_TOKEN 으로 올릴 수 없음) */
const isWorkflow = (p) => /^\.github\/workflows\//.test(p);
const isExcluded = (p) => p === "class-config.js" || p === SYNC_FILE || isWorkflow(p);

function git(argv, { input, buf = false, ok = false } = {}) {
  const r = spawnSync("git", ["-C", REPO, "-c", "core.quotepath=false", ...argv], { input, maxBuffer: 1 << 30, encoding: buf ? "buffer" : "utf8" });
  if (r.error) throw r.error;
  if (!ok && r.status !== 0) throw new Error(`git ${argv.join(" ")} 실패: ${String(r.stderr).trim()}`);
  return ok ? r : r.stdout;
}
const revParse = (x) => { const r = git(["rev-parse", "--verify", "--quiet", x], { ok: true }); return r.status === 0 ? r.stdout.trim() : ""; };

/* 커밋의 파일 목록: 경로 → { mode, sha } (하위 저장소(commit)는 뺌) */
function tree(commit) {
  const m = new Map();
  for (const line of git(["ls-tree", "-r", "-z", "--full-tree", commit]).split("\0")) {
    if (!line) continue;
    const tab = line.indexOf("\t");
    const [mode, type, sha] = line.slice(0, tab).split(" ");
    if (type === "blob") m.set(line.slice(tab + 1), { mode, sha });
  }
  return m;
}
const blob = (sha) => git(["cat-file", "blob", sha], { buf: true });
const same = (x, y) => (!x && !y) || (!!x && !!y && x.sha === y.sha && x.mode === y.mode);
const isBinary = (b) => b.subarray(0, 8000).includes(0);

/* ---------- 1) 기준점 ---------- */
const theirs = revParse(`${REF}^{commit}`);
if (!theirs) { console.error(`원본 커밋을 찾지 못했습니다: ${REF} (git fetch 를 먼저)`); process.exit(2); }
const head = revParse("HEAD^{commit}");
if (!head) { console.error("내 저장소에 커밋이 없습니다."); process.exit(2); }

function findBase() {
  const r = git(["show", `HEAD:${SYNC_FILE}`], { ok: true });
  if (r.status === 0) {
    try {
      const j = JSON.parse(r.stdout);
      if (j.original && revParse(`${j.original}^{commit}`)) return { base: revParse(`${j.original}^{commit}`), how: "sync", note: `${SYNC_FILE} 에 적힌 지난번 원본 커밋(${j.date || "날짜 없음"})` };
      if (j.original) console.warn(`! ${SYNC_FILE} 의 원본 커밋 ${j.original} 을 원본 기록에서 찾지 못해 다시 찾습니다.`);
    } catch { console.warn(`! ${SYNC_FILE} 을 읽지 못해 다시 찾습니다.`); }
  }
  /* 처음: 내 저장소 첫 커밋(뿌리 커밋, 가장 오래된 것) */
  const roots = git(["rev-list", "--max-parents=0", "HEAD"]).trim().split("\n").filter(Boolean);
  const root = roots.map((c) => ({ c, t: Number(git(["log", "-1", "--format=%ct", c]).trim()) })).sort((a, b) => a.t - b.t)[0];
  const rootTree = revParse(`${root.c}^{tree}`);
  for (const line of git(["log", "--format=%H %T", theirs]).split("\n")) {
    const [c, t] = line.split(" ");
    if (t && t === rootTree) return { base: c, how: "tree", note: "내 저장소 첫 커밋(템플릿으로 만든 때)과 파일이 똑같은 원본 커밋" };
  }
  const when = git(["log", "-1", "--format=%cI", root.c]).trim();
  const near = git(["rev-list", "-1", `--before=${when}`, theirs]).trim();
  if (near) return { base: near, how: "date", note: `내 저장소 첫 커밋 날짜(${when.slice(0, 10)}) 바로 전의 원본 커밋으로 **추정**했어요. 첫 커밋과 똑같은 원본 커밋을 찾지 못했기 때문이에요(템플릿으로 만든 뒤 첫 커밋을 고쳤거나 원본 기록이 바뀐 경우). 아래 목록을 한 번 살펴보세요.` };
  const oldest = git(["rev-list", "--max-parents=0", theirs]).trim().split("\n").filter(Boolean).pop();
  return { base: oldest, how: "oldest", note: "기준점을 찾지 못해 원본의 맨 처음 커밋에서부터 비교했어요(**추정**). 아래 목록을 한 번 살펴보세요." };
}
const { base, how, note } = findBase();

/* ---------- 2) 파일마다 비교 ---------- */
const B = tree(base), T = tree(theirs), O = tree(head);
const diff = [...new Set([...B.keys(), ...T.keys()])].filter((p) => !same(B.get(p), T.get(p))).sort();

/* 원본 CHANGELOG.md 에서 기준점 뒤에 새로 생긴 항목('## ' 단위) */
const splitCl = (s) => {
  s = String(s || "").replace(/\r\n/g, "\n");
  const at = s.search(/^## /m);
  if (at < 0) return { head: s, items: [] };
  return { head: s.slice(0, at), items: s.slice(at).split(/^(?=## )/m).map((x) => x.replace(/\s+$/, "")).filter(Boolean) };
};
const norm = (x) => x.replace(/\s+/g, " ").trim();
const clOf = (m) => (m.get("CHANGELOG.md") ? blob(m.get("CHANGELOG.md").sha).toString("utf8") : "");
const baseCl = new Set(splitCl(clOf(B)).items.map(norm));
const newEntries = diff.includes("CHANGELOG.md") ? splitCl(clOf(T)).items.filter((x) => !baseCl.has(norm(x))) : [];

function merge3(o, b, t, p) {
  if ([o, b, t].some(isBinary)) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orig-upd-"));
  try {
    const f = (n, d) => { const q = path.join(dir, n); fs.writeFileSync(q, d); return q; };
    const r = spawnSync("git", ["merge-file", "-p", "-L", "선생님", "-L", "기준", "-L", "원본", f("o", o), f("b", b), f("t", t)], { maxBuffer: 1 << 30 });
    if (r.status === 0) return r.stdout;
    /* CHANGELOG.md: 겹치면 원본의 새 항목만 내 파일 맨 위 항목 자리에 더함 */
    if (p === "CHANGELOG.md" && r.status > 0) {
      const mine = splitCl(o.toString("utf8"));
      const have = new Set(mine.items.map(norm));
      const add = newEntries.filter((x) => !have.has(norm(x)));
      if (!add.length) return o;
      return Buffer.from((mine.head.replace(/\s*$/, "") + "\n\n" + [...add, ...mine.items].join("\n\n") + "\n").replace(/^\n+/, ""));
    }
    return null;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const ops = []; /* { p, kind: add|modify|delete, mode, sha } */
const merged = [], kept = [], workflows = [], already = [];
let classConfig = false;
for (const p of diff) {
  const b = B.get(p), t = T.get(p), o = O.get(p);
  if (p === "class-config.js") { classConfig = true; continue; }
  if (isWorkflow(p)) { workflows.push({ p, kind: !t ? "delete" : !b ? "add" : "modify", mine: !!o && !same(o, t) }); continue; }
  if (isExcluded(p)) continue;
  if (same(o, t)) { already.push(p); continue; }
  if (same(o, b)) {
    if (!t) ops.push({ p, kind: "delete" });
    else ops.push({ p, kind: o ? "modify" : "add", mode: t.mode, sha: t.sha });
    continue;
  }
  /* 선생님도 고친 파일 */
  if (o && b && t) {
    const out = merge3(blob(o.sha), blob(b.sha), blob(t.sha), p);
    if (out && !out.equals(blob(o.sha))) {
      const sha = git(["hash-object", "-w", "--no-filters", "--stdin"], { input: out }).trim();
      ops.push({ p, kind: "modify", mode: o.mode, sha });
      merged.push(p);
      continue;
    }
    if (out) { already.push(p); continue; }
    kept.push({ p, why: [o, b, t].some((x) => isBinary(blob(x.sha))) ? "선생님도 바꾸고 원본도 바꾼 파일이에요(그림 같은 파일은 합칠 수 없어요)" : "선생님도 고치고 원본도 같은 곳을 고쳤어요" });
  } else if (!o) kept.push({ p, why: b ? "선생님이 지운 파일인데 원본에서 고쳤어요" : "?" });
  else if (!t) kept.push({ p, why: "원본에서는 지운 파일인데 선생님이 고쳐 쓰고 있어서 남겨 두었어요" });
  else kept.push({ p, why: "원본이 새로 만든 파일과 같은 이름의 파일을 선생님도 만들었어요" });
}

const count = { add: 0, modify: 0, delete: 0 };
for (const x of ops) count[x.kind]++;
const fingerprint = crypto.createHash("sha256").update(ops.map((x) => `${x.p}\t${x.sha || "-"}`).join("\n")).digest("hex").slice(0, 16);
const changed = diff.length > 0;

/* ---------- 3) 올리기(색인 + 작업 폴더) + .original-sync.json ---------- */
if (changed && !DRY) {
  if (ops.length) {
    git(["update-index", "-z", "--index-info"], { input: ops.map((x) => (x.kind === "delete" ? `0 ${ZERO}\t${x.p}\0` : `${x.mode} ${x.sha}\t${x.p}\0`)).join("") });
    const put = ops.filter((x) => x.kind !== "delete").map((x) => x.p);
    if (put.length) git(["checkout-index", "-f", "-z", "--stdin"], { input: put.join("\0") + "\0" });
    for (const x of ops) if (x.kind === "delete") fs.rmSync(path.join(REPO, x.p), { force: true });
  }
  const sync = { _: "원본 업데이트 받기(.github/workflows/update-from-original.yml)가 마지막으로 넣은 원본 배포판 커밋입니다. 다음 업데이트는 여기서부터 셉니다. 고치지 마세요.", original: theirs, date: TODAY };
  fs.writeFileSync(path.join(REPO, SYNC_FILE), JSON.stringify(sync, null, 2) + "\n");
  git(["add", "--", SYNC_FILE]);
}

/* ---------- 4) 요청 제목·본문 ---------- */
const short = (s) => s.slice(0, 7);
const enc = (p) => p.split("/").map(encodeURIComponent).join("/");
const link = (p, at = theirs) => (ORIG ? ` — [원본 파일](https://github.com/${ORIG}/blob/${at}/${enc(p)})` : "");
const compare = ORIG ? `https://github.com/${ORIG}/compare/${base}...${theirs}` : "";
const cap = (list, n, f) => [...list.slice(0, n).map(f), ...(list.length > n ? [`- …그리고 ${list.length - n}개 더`] : [])];
const title = `원본 업데이트 승인 요청 — ${TODAY}`;
const L = [];
L.push("**승인하려면 'Merge pull request' → 'Confirm merge'만 누르세요.** 몇 분 뒤 내 사이트에 반영됩니다(학생 기록은 그대로). 원하지 않으면 **Close** 를 누르세요.", "");
L.push("## 원본에서 바뀐 점", "");
if (newEntries.length) {
  let used = 0;
  for (const e of newEntries) {
    const t = e.replace(/^## /, "### ");
    if (used + t.length > 30000) { L.push("…(나머지는 원본의 CHANGELOG.md 에서 보세요)", ""); break; }
    L.push(t, ""); used += t.length;
  }
} else L.push("원본의 CHANGELOG.md 에 새로 적힌 설명은 없어요. 아래 바뀐 파일 목록을 보세요.", "");
if (kept.length) {
  L.push(`## 선생님이 고친 파일이라 원본 업데이트를 넣지 않았어요 (${kept.length}개)`, "");
  L.push(...cap(kept, 200, (k) => `- \`${k.p}\` — ${k.why}${link(k.p, T.get(k.p) ? theirs : base)}`), "");
  L.push("직접 넣고 싶으면: '원본 파일'을 열어 필요한 부분만 내 파일에 옮겨 적으세요" + (compare ? `(원본에서 바뀐 곳은 [원본에서 바뀐 부분 모두 보기](${compare})에서 초록·빨간 줄로 보여요)` : "") + ".");
  L.push("내 수정은 버리고 원본대로 바꾸려면: 내 저장소에서 그 파일을 열고 연필 단추(Edit) → 원본 파일 내용을 통째로 붙여 넣기 → **Commit changes**.", "");
}
if (merged.length) {
  L.push(`## 선생님이 고친 곳과 겹치지 않아 함께 합친 파일 (${merged.length}개)`, "");
  L.push("선생님이 고친 내용은 그대로 두고, 원본에서 바뀐 다른 줄만 더했어요. 승인 전에 'Files changed' 에서 확인할 수 있어요.", "");
  L.push(...cap(merged, 100, (p) => `- \`${p}\``), "");
}
if (workflows.length) {
  L.push(`## 저절로 넣을 수 없는 파일(작업 흐름) (${workflows.length}개)`, "");
  L.push("`.github/workflows/` 안의 파일은 GitHub 보안 규칙 때문에 이 요청으로 바꿀 수 없어요. 원하면 손으로 한 번 바꿔 주세요.", "");
  for (const w of workflows) {
    if (w.kind === "delete") L.push(`- \`${w.p}\` — 원본에서 지웠어요. 내 저장소에서도 지우려면 파일을 열고 … 메뉴 → **Delete file** → Commit changes.`);
    else L.push(`- \`${w.p}\` — 원본에서 ${w.kind === "add" ? "새로 만들었어요" : "고쳤어요"}${link(w.p)}. 원본 파일 내용을 모두 복사 → 내 저장소에서 ${w.kind === "add" ? "**Add file → Create new file** 에 같은 이름(경로)으로" : "같은 파일을 열고 연필 단추(Edit)"} → 붙여 넣기 → **Commit changes**.${w.mine ? " (선생님이 고친 파일이면 고친 곳을 다시 넣어 주세요.)" : ""}`);
  }
  L.push("");
}
if (classConfig) L.push("## 그대로 둔 설정 파일", "", "- `class-config.js`(우리 학교 연결 설정)는 원본에서 바뀌었어도 절대 바꾸지 않아요. 원본의 새 설정 항목이 필요하면 저장소의 `KIT.md` 를 보고 손으로 넣어 주세요.", "");
L.push("## 바뀐 파일 수", "");
L.push(`- 이 요청으로 바뀌는 파일 **${ops.length}개** (새 파일 ${count.add} · 고친 파일 ${count.modify} · 지운 파일 ${count.delete})` + (kept.length ? ` · 지킨 파일 ${kept.length}개` : "") + ` · 기록 파일 \`${SYNC_FILE}\``);
L.push(`- 원본 커밋 ${short(base)} → ${short(theirs)}` + (compare ? ` ([원본에서 바뀐 부분 모두 보기](${compare}))` : ""));
L.push(`- 기준점: ${note}`, "");
if (ops.length) {
  L.push("<details><summary>바뀌는 파일 목록</summary>", "");
  const mark = { add: "새 파일", modify: "고침", delete: "지움" };
  L.push(...cap(ops, 300, (x) => `- ${mark[x.kind]} \`${x.p}\``), "", "</details>", "");
}
L.push("이 요청은 매일 아침 7시(한국 시각) 저절로 확인해 만들어요. 그만 받으려면 Actions → '원본 업데이트 받기' → … → **Disable workflow**.", "");
L.push(`<!-- original-sha: ${theirs} -->`, `<!-- update-fingerprint: ${fingerprint} -->`);
let body = L.join("\n") + "\n";
if (body.length > 60000) body = body.slice(0, 59000) + `\n\n…(본문이 너무 길어 줄였어요)\n\n<!-- original-sha: ${theirs} -->\n<!-- update-fingerprint: ${fingerprint} -->\n`;

const result = {
  changed, original: theirs, base, baseHow: how, files: ops.length, added: count.add, modified: count.modify, deleted: count.delete,
  merged, kept, workflows, classConfigChanged: classConfig, alreadySame: already.length, changelogEntries: newEntries.length, fingerprint, title,
};
if (opt("--body")) fs.writeFileSync(opt("--body"), body);
if (opt("--title")) fs.writeFileSync(opt("--title"), title + "\n");
if (opt("--json")) fs.writeFileSync(opt("--json"), JSON.stringify(result, null, 2) + "\n");
if (opt("--github-output")) fs.appendFileSync(opt("--github-output"), `changed=${changed}\noriginal=${theirs}\nfingerprint=${fingerprint}\nfiles=${ops.length}\n`);
console.log(changed
  ? `원본 ${short(base)} → ${short(theirs)} (기준점: ${how}) · 바뀌는 파일 ${ops.length}개(새 ${count.add} · 고침 ${count.modify} · 지움 ${count.delete}) · 합침 ${merged.length} · 지킴 ${kept.length} · 작업 흐름 ${workflows.length} · class-config.js ${classConfig ? "바뀜(그대로 둠)" : "그대로"}${DRY ? " · (--dry-run: 아무것도 쓰지 않음)" : ""}`
  : `원본에 새 내용이 없습니다(기준점 ${short(base)} = 원본 ${short(theirs)}, 찾은 방법: ${how}).`);
