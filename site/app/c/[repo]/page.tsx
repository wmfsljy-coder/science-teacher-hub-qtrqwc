import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Counts from "@/components/Counts";
import QrProjector from "@/components/QrProjector";
import Thumb from "@/components/Thumb";
import UnitVideos, { type UnitVideo } from "@/components/UnitVideos";
import { UnitTextbook, type UnitTbSub } from "@/components/Textbook";
import { assetUrl, BASE, getCourse, getCourses, getTextbooks, getVideos, OPEN, tbNoBook, teacherCourseTargets, type Unit } from "@/lib/content";
import { btnPrimary, btnSecondary, card, tone } from "@/lib/ui";

export const dynamicParams = false;

export function generateStaticParams() {
  return getCourses().map((c) => ({ repo: c.repo }));
}

export async function generateMetadata({ params }: PageProps<"/c/[repo]">): Promise<Metadata> {
  const { repo } = await params;
  const c = getCourse(repo);
  return { title: c?.name ?? "과목", description: c?.description };
}

export default async function CoursePage({ params }: PageProps<"/c/[repo]">) {
  const { repo } = await params;
  const course = getCourse(repo);
  if (!course) notFound();
  const t = tone(course.color);

  /* 단원별 연결 영상(허브 data/videos.json, 새것부터) — 단원 주소(play)로 맞춤 */
  const allVideos = getVideos();
  const videosOf = (u: Unit): UnitVideo[] =>
    allVideos
      .map((v) => ({ v, hits: v.units.filter((x) => x.play === u.play) }))
      .filter((x) => x.hits.length)
      .map(({ v, hits }) => ({
        id: v.id,
        title: v.title,
        dur: v.dur,
        secs: hits.map((h) => `${h.n} ${h.section}`.trim()),
        role: hits.some((h) => h.role === "핵심") ? "핵심" : hits.some((h) => h.role === "도입") ? "도입" : "",
        beyond: v.beyond || "",
      }))
      .sort((a, b) => (a.role === "도입" ? 1 : 0) - (b.role === "도입" ? 1 : 0));

  /* 다른 교과서 대조(교사 전용, data/textbooks.json) — 단원 카드의 '📚 교과서 쪽수' */
  const tb = getTextbooks();
  const noBook = tb ? tbNoBook(tb, course.repo) : [];
  const tbSubsOf = (u: Unit): UnitTbSub[] => {
    const tu = tb?.units[`${course.repo}/${u.slug}`];
    if (!tu) return [];
    return Object.entries(tu.subs)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([n, s]) => ({ n, name: s.name, pubs: s.pubs || {}, extra: (s.terms?.length || 0) + (s.deep?.length || 0) + (s.only?.length || 0) + (s.supp?.length || 0) }));
  };

  /* 대단원(part)별로 묶기 */
  const groups: { part: string; units: Unit[] }[] = [];
  for (const u of course.units) {
    const g = groups.find((x) => x.part === u.part);
    if (g) g.units.push(u);
    else groups.push({ part: u.part, units: [u] });
  }

  const actions = (
        <div className="flex flex-wrap gap-2 border-t border-slate-200 px-5 py-4 dark:border-slate-700 sm:px-7" data-teacher>
          <a href={`${BASE}/qr/?s=${encodeURIComponent(course.name)}`} className="inline-flex min-h-11 items-center rounded-xl border-2 border-green-600 px-3 text-sm font-bold text-green-800 hover:bg-green-50 dark:text-green-300">
            🎒 학생 QR 모음·인쇄
          </a>
          <a href={`${BASE}/qr/?k=t&s=${encodeURIComponent(course.name)}`} className="inline-flex min-h-11 items-center rounded-xl border-2 border-blue-900 px-3 text-sm font-bold text-blue-900 hover:bg-orange-50 dark:border-blue-500 dark:text-blue-200">
            🧑‍🏫 교사 QR 모음·인쇄
          </a>
          <a href={course.url} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center rounded-xl border-2 border-slate-300 px-3 text-sm font-bold hover:border-teal-600 dark:border-slate-600">
            과목 첫 화면(학생용 단원 목록) ↗
          </a>
        </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      <nav aria-label="위치" className="mb-4 text-base" data-teacher>
        <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-slate-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
          ← 모든 과목
        </Link>
      </nav>

      <header className={`${card} overflow-hidden`}>
        <div className={`h-2 ${t.bar}`} aria-hidden />
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-7">
          <span aria-hidden className={`grid h-20 w-20 shrink-0 place-items-center rounded-3xl text-5xl ${t.soft}`}>
            {course.emoji}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-1.5">
              <span className={`rounded-lg px-2 py-0.5 text-sm font-bold ${t.badge}`}>{course.category}</span>
              <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-sm font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {course.grade}
              </span>
              <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-sm font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                단원 {course.units.length}개
              </span>
            </div>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{course.name}</h1>
            <p className="mt-2 max-w-3xl text-base leading-relaxed text-slate-600 dark:text-slate-300">{course.description}</p>
          </div>
        </div>
        {/* 배포판(OPEN): 아래에 '이 과목 인터넷 없이 쓰기'(내려받기·진행·크기·지우기) 자리 — 뿌리 pwa.js 가 채움(모양도 pwa.js).
            원본 허브는 예전과 같은 자식 구조(빌드 결과가 바뀌지 않게) */}
        {OPEN ? (
          <>
            {actions}
            <div data-pwa-offline={course.repo} dangerouslySetInnerHTML={{ __html: "" }} />
          </>
        ) : (
          actions
        )}
      </header>

      {/* 과목 입장 QR — 🎒 학생 QR(과목 전체 단원 목록)과 🧑‍🏫 교사 QR(허브 과목 화면 · 과목 첫 화면 교사 보기)을 칸으로 나눔 */}
      <div className="no-print mt-6 grid items-start gap-5 md:grid-cols-2" data-teacher>
        <section className={`${card} border-green-600 p-5 dark:border-green-700`} aria-labelledby="cqr-s" data-qr-section="s">
          <h2 id="cqr-s" className="mb-3 text-lg font-extrabold text-green-800 dark:text-green-300">
            🎒 학생 QR
          </h2>
          <QrProjector kind="s" head={{ subj: course.name, unit: "과목 전체 · 단원 목록" }} targets={[{ label: "과목 전체", url: course.allUrl, note: "" }]} open={OPEN} base={BASE} />
        </section>
        <section className={`${card} border-blue-900 p-5 dark:border-blue-700`} aria-labelledby="cqr-t" data-qr-section="t">
          <h2 id="cqr-t" className="mb-1 text-lg font-extrabold text-blue-900 dark:text-blue-200">
            🧑‍🏫 교사 QR
          </h2>
          <p className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">교사 휴대폰으로만 찍으세요. 학생에게 보여 주지 마세요.</p>
          <QrProjector kind="t" head={{ subj: course.name, unit: "과목 전체" }} targets={teacherCourseTargets(course)} />
        </section>
      </div>

      {groups.map((g) => (
        <section key={g.part || "all"} className="mt-10" aria-labelledby={`p-${g.units[0].slug}`}>
          {g.part && (
            <h2 id={`p-${g.units[0].slug}`} className={`mb-4 text-lg font-extrabold ${t.text}`}>
              {g.part}
            </h2>
          )}
          <ul className="grid items-start gap-5 md:grid-cols-2">
            {g.units.map((u) => (
              <li key={u.slug} className={`${card} flex flex-col overflow-hidden`}>
                <div className="flex gap-4 p-4 sm:p-5">
                  <Thumb src={assetUrl(u.thumb)} alt={u.thumbAlt} className="aspect-square w-28 shrink-0 rounded-2xl sm:w-36" />
                  <div className="min-w-0 flex-1">
                    <span className={`text-sm font-extrabold ${t.text}`}>{u.chapter}</span>
                    <h3 className="text-xl font-extrabold leading-snug">
                      <Link href={`/u/${course.repo}/${u.slug}/plan/`} className="hover:underline focus-visible:outline-4 focus-visible:outline-teal-500">
                        {u.title}
                      </Link>
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{u.summary}</p>
                  </div>
                </div>
                <div className="px-4 sm:px-5">
                  <Counts counts={u.counts} />
                </div>
                <UnitVideos videos={videosOf(u)} unitTitle={`${course.repo}-${u.slug}`}>
                  <a href={u.play} className={btnPrimary} aria-label={`${u.title} 수업 열기`}>
                    수업 열기
                  </a>
                  <Link href={`/u/${course.repo}/${u.slug}/plan/`} className={btnSecondary} data-teacher>
                    지도안·QR
                  </Link>
                </UnitVideos>
                {tb && (
                  <UnitTextbook
                    id={`${course.repo}-${u.slug}`}
                    publishers={tb.publishers}
                    subs={tbSubsOf(u)}
                    noBook={noBook}
                    href={`/textbooks/#${course.repo}-${u.slug}`}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
