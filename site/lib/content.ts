/*
 * 빌드할 때만 쓰는 내용 읽기 도구.
 * scripts/fetch-content.mjs 가 만든 content/generated.json 을 읽어 페이지에 넘깁니다.
 * (내용 폴더 위치는 CONTENT_DIR 환경 변수로 정하며, 스크립트가 처리합니다.)
 */
import fs from "node:fs";
import path from "node:path";
import ORIGIN from "./origin.json";

/** 배포판 모드(전국 선생님용, 반 연결·교사 화면 없음) — next.config.ts 가 NEXT_PUBLIC_OPEN=1 을 넣어 줌 */
export const OPEN = process.env.NEXT_PUBLIC_OPEN === "1";
/** 이 사이트 소스 저장소(배포판은 Actions 가 넣어 주는 NEXT_PUBLIC_GITHUB_REPO = <계정>/<저장소>, 없으면 링크 숨김) */
export const GITHUB = OPEN
  ? process.env.NEXT_PUBLIC_GITHUB_REPO
    ? `https://github.com/${process.env.NEXT_PUBLIC_GITHUB_REPO}`
    : ""
  : ORIGIN.github;
/** 원본 허브의 GitHub 계정(지도안 원본 링크용, 배포판은 빈칸) */
export const OWNER = ORIGIN.owner;
/** basePath (일반 <a> 링크·정적 파일 주소에 붙임) */
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
/** 배포판 자료 출처(저장소 뿌리 SOURCES.md) — 저장소를 알면 GitHub 화면, 모르면 사이트 안 사본(assemble-open 이 뿌리 파일을 out/ 에 더함). 원본 허브는 빈칸 */
export const SOURCES_URL = OPEN ? (GITHUB ? `${GITHUB}/blob/HEAD/SOURCES.md` : `${BASE}/SOURCES.md`) : "";
/** 배포판 '우리 학교 연결 키트' 안내(저장소 뿌리 KIT.md) — SOURCES_URL 과 같은 꼴. 원본 허브는 빈칸 */
export const KIT_URL = OPEN ? (GITHUB ? `${GITHUB}/blob/HEAD/KIT.md` : `${BASE}/KIT.md`) : "";

export type FlowStep = { label: string; kind: "intro" | "story" | "step" };
/** 칠판모드 한 소단원: 번호(01…), 소단원 이름, 단원 폴더 안 파일 이름(칠판 강의 화면 · 같은 번호의 개념정리 학습지 · 형성평가) */
/** video: 정리 영상(유튜브) 주소 · videoTitle: 영상 제목 — board-0N.html 의 sth-video 메타에서 읽음 */
export type Board = { n: string; name: string; board: string; sheet: string | null; form?: string | null; video?: string | null; videoTitle?: string | null; videos?: { url: string; title: string; label: string; role?: string; beyond?: string }[] };
export type Standard = { code: string; text: string };
export type Period = { n: number; title: string; topic: string; terms: string[] };
export type Counts = {
  stories: number | null;
  quiz: number | null;
  labs: number | null;
  real: number | null;
  precheck: number | null;
};

export type Unit = {
  id: string;
  repo: string;
  slug: string;
  chapter: string;
  title: string;
  part: string;
  summary: string;
  topics: string[];
  /** 정식 단원 주소(QR용, 절대 주소): https://wmfsljy-coder.github.io/<저장소>/<단원>/ */
  url: string;
  /** 같은 사이트 안 단원 주소 /<저장소>/<단원>/ (일반 <a> 링크용 — basePath 밖이라 next/link 쓰지 않음) */
  play: string;
  /** 진도 열쇠: localStorage "sth-<key>" (episodes.js 의 sthUnit 값) */
  key: string;
  /** 소단원 [번호, 이름] — QR 모음용 */
  sections: [string, string][];
  thumb: string | null;
  thumbAlt: string;
  counts: Counts;
  standards: Standard[];
  periods: Period[];
  flow: FlowStep[];
  /** 칠판모드(board-0N.html) — 없으면 빈 목록 */
  boards: Board[];
  lesson: string;
};

export type Course = {
  repo: string;
  pages?: string; /* GitHub 저장소·Pages 이름(2026-11-09 주소 바꿈). 없으면 repo */
  name: string;
  family: string;
  category: string;
  grade: string;
  emoji: string;
  color: string;
  landing: string | null;
  description: string;
  /** 과목 첫 화면(과목 저장소) */
  url: string;
  /** 과목 전체 QR 주소(?all=1) */
  allUrl: string;
  units: Unit[];
};

/** 첫 화면 '유튜브 영상 모음' 한 편 — 허브 data/videos.json 을 fetch-content 가 새것부터 정리(연결 단원 이름·주소 포함) */
/* role: 핵심(성취기준과 바로 맞음) · 도입(흥미 끌기·적용) — data/videos.json targets[].role */
export type VideoUnit = { course: string; color: string; chapter: string; n: string; section: string; title: string; play: string; role?: string };
/* beyond: 교육과정 밖 내용 안내(있을 때만) */
export type Video = { id: string; url: string; title: string; label: string; dur: string; note: string; beyond?: string; units: VideoUnit[] };

/* 다른 교과서 대조(교사 전용) — 허브 data/textbooks.json. 비상은 기준 교과서라 pubs 에 없음 */
export type TbMatch = { t: string; p: string; fit: string; note?: string };
export type TbOnly = { pubs?: string[]; t: string; p?: string; note?: string };
export type TbTerm = { hub: string; book: string; pubs?: string[]; note?: string };
export type TbSub = { name: string; pubs: Record<string, TbMatch>; terms?: TbTerm[]; deep?: (string | { t: string; note?: string })[]; only?: TbOnly[]; supp?: string[] };
export type TbUnit = { pages?: string; title: string; subs: Record<string, TbSub>; order?: (string | { pub?: string; note: string })[]; only?: TbOnly[] };
export type TbBook = { repo: string; subject: string; pub: string; author?: string; complete?: boolean; range?: string };
export type TbSupp = {
  title: string;
  where?: { key: string; n: string; label?: string };
  why?: string;
  goal?: string;
  points?: string[];
  activity?: string[];
  check?: { q: string; a: string }[];
  notes?: string;
  sources?: string[];
};
export type Textbooks = { version: string; note?: string; base: string; publishers: string[]; books: TbBook[]; units: Record<string, TbUnit>; supp?: Record<string, TbSupp> };

type Generated = { generatedAt: string; courses: Course[]; videos?: Video[]; textbooks?: Textbooks | null };

let cache: Generated | null = null;

function load(): Generated {
  if (cache) return cache;
  const file = path.join(process.cwd(), "content", "generated.json");
  if (!fs.existsSync(file)) {
    throw new Error("content/generated.json 이 없습니다. 먼저 `node scripts/fetch-content.mjs` 를 실행하세요.");
  }
  cache = JSON.parse(fs.readFileSync(file, "utf8")) as Generated;
  return cache;
}

export function getCourses(): Course[] {
  return load().courses;
}

export function getCourse(repo: string): Course | undefined {
  return getCourses().find((c) => c.repo === repo);
}

export function getUnit(repo: string, slug: string): { course: Course; unit: Unit } | undefined {
  const course = getCourse(repo);
  const unit = course?.units.find((u) => u.slug === slug);
  return course && unit ? { course, unit } : undefined;
}

export function getAllUnits(): Unit[] {
  return getCourses().flatMap((c) => c.units);
}

export function getVideos(): Video[] {
  return load().videos ?? [];
}

/** 다른 교과서 대조(교사 전용). data/textbooks.json 이 없으면 null */
export function getTextbooks(): Textbooks | null {
  return load().textbooks ?? null;
}

/** 이 과목의 대조 단원(키 "<repo>/<단원>") */
export function tbUnitsOf(tb: Textbooks, repo: string): [string, TbUnit][] {
  return Object.entries(tb.units).filter(([k]) => k.split("/")[0] === repo);
}

/** 이 과목에 교과서가 없는 출판사(책 목록에도 없고 대응도 하나도 없음) — 예: 지학사는 통합과학만 */
export function tbNoBook(tb: Textbooks, repo: string): string[] {
  const units = tbUnitsOf(tb, repo);
  return tb.publishers.filter(
    (p) =>
      p !== tb.base &&
      !tb.books.some((b) => b.pub === p && b.repo === repo) &&
      !units.some(([, u]) => Object.values(u.subs).some((s) => s.pubs && s.pubs[p])),
  );
}

export function generatedAt(): string {
  return load().generatedAt;
}

/* 이미지 주소: 우리 사이트 안 파일이면 basePath 를 붙입니다. */
export function assetUrl(src: string | null): string | null {
  if (!src) return null;
  return src.startsWith("/") ? `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${src}` : src;
}

/* 자료실(옛 허브 resources/ 표를 빌드 때 읽은 것) */
export type ResourceRow = {
  s: string;
  g: string;
  repo: string;
  unit: string;
  play: string;
  unitLabel: string;
  tab: string;
  kind: string;
  word: string;
  links: { href: string; text: string }[];
  open: string;
  note: string;
};

export function getResources(): { intro: string; rows: ResourceRow[] } {
  const file = path.join(process.cwd(), "content", "resources.json");
  if (!fs.existsSync(file)) return { intro: "", rows: [] };
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
/* 교사 QR 용 허브 절대 주소(교사 휴대폰으로 찍어 여는 곳). 원본: https://<계정>.github.io<basePath>/ ·
 * 배포판: 과목 주소(<사이트>/<과목>/)에서 과목 칸을 뺀 사이트 뿌리(학생 QR 과 같은 앞부분 — NEXT_PUBLIC_SITE_URL 이 없으면 상대 주소) */
export function hubUrl(course: Course, p: string): string {
  const root = OPEN ? course.url.slice(0, course.url.length - `${course.repo}/`.length) : `https://${OWNER}.github.io${BASE}/`;
  return root + p.replace(/^\//, "");
}
/* 교사 QR 목록(단원·소단원·과목) — 학생 QR 과 섞이지 않게 따로 만듦 */
export type QrTarget = { label: string; url: string; note: string };
export const TEACH_NOTE = "교사 미리 보기(교사 안내·시연 모드)가 열립니다";
export function teacherUnitTargets(course: Course, unit: Unit, sec?: string): QrTarget[] {
  return [
    { label: sec ? "소단원 교사 미리 보기" : "단원 교사 미리 보기", url: `${unit.url}${sec ? `?sec=${sec}&open=1` : "?open=1"}`, note: TEACH_NOTE },
    ...(sec ? [] : [{ label: "지도안·QR (허브)", url: hubUrl(course, `u/${course.repo}/${unit.slug}/plan/`), note: "허브의 이 단원 지도안·QR 화면이 열립니다" }]),
  ];
}
export function teacherCourseTargets(course: Course): QrTarget[] {
  return [
    { label: "허브 과목 화면", url: hubUrl(course, `c/${course.repo}/`), note: "허브의 이 과목 화면(단원별 지도안·QR)이 열립니다" },
    { label: "과목 첫 화면(교사 보기)", url: `${course.url}?open=1`, note: "과목 첫 화면이 교사 보기로 열립니다(단원 QR 버튼이 보임)" },
  ];
}
