import HomeBrowser, { type CourseCardData, type SearchItem } from "@/components/HomeBrowser";
import { TeacherMark } from "@/components/DeviceMode";
import { ProgressSummary } from "@/components/Progress";
import { assetUrl, BASE, getCourses, OPEN, SOURCES_URL } from "@/lib/content";

export default function Home() {
  const courses = getCourses();
  const unitTotal = courses.reduce((n, c) => n + c.units.length, 0);
  /* 과목 폴더 주소(단원 주소에서 마지막 단원 칸을 댐 것) — '이 기기 학습 기록 모두 지우기'가 이 사이트 형성평가 답만 고르는 데 씀 */
  const subjectDirs = [...new Set(courses.flatMap((c) => c.units.map((u) => u.play.replace(/[^/]+\/?$/, ""))))].filter((s) => s.length > 1);

  const courseCards: CourseCardData[] = courses.map((c) => ({
    repo: c.repo,
    name: c.name,
    family: c.family,
    category: c.category,
    grade: c.grade,
    emoji: c.emoji,
    color: c.color,
    description: c.description,
    unitCount: c.units.length,
    keys: c.units.map((u) => u.key).filter(Boolean),
    thumbs: c.units.slice(0, 3).map((u) => assetUrl(u.thumb)),
  }));

  const items: SearchItem[] = courses.flatMap((c) =>
    c.units.map((u) => ({
      id: u.id,
      repo: c.repo,
      slug: u.slug,
      courseName: c.name,
      family: c.family,
      grade: c.grade,
      color: c.color,
      chapter: u.chapter,
      title: u.title,
      summary: u.summary,
      url: u.url,
      play: u.play,
      unitKey: u.key,
      thumb: assetUrl(u.thumb),
      thumbAlt: u.thumbAlt,
      codes: u.standards.map((s) => s.code),
      hay: [
        c.name,
        c.family,
        u.chapter,
        u.title,
        u.part,
        u.summary,
        ...u.topics,
        ...u.standards.map((s) => `${s.code} ${s.text}`),
        ...u.periods.map((p) => `${p.title} ${p.topic} ${p.terms.join(" ")}`),
        ...u.flow.filter((f) => f.kind === "story").map((f) => f.label),
      ]
        .join(" ")
        .toLowerCase(),
    })),
  );

  const main = (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <section className="mb-8">
        <p className="text-sm font-bold text-teal-700 dark:text-teal-300">2022 개정 교육과정 · 고등학교 과학</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
          수업할 단원을 찾고, 바로 여세요
        </h1>
        <p className="mt-3 max-w-2xl text-lg leading-relaxed text-slate-600 dark:text-slate-300">
          {courses.length}과목 {unitTotal}단원. 지도안을 읽고, 학생에게 QR로 단원을 띄우고, &lsquo;수업 열기&rsquo;로 시작합니다.
        </p>
      </section>
      <TeacherMark />
      <div className="mb-6">
        <ProgressSummary keys={courses.flatMap((c) => c.units.map((u) => u.key)).filter(Boolean)} scopes={subjectDirs} />
      </div>
      <HomeBrowser courses={courseCards} items={items} />
    </div>
  );
  /* 배포판(OPEN): 맨 위에 한 줄 안내. 원본 허브는 main 그대로(빌드 결과가 바뀌지 않게) */
  if (!OPEN) return main;
  return (
    <>
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <p role="note" className="rounded-2xl border-2 border-teal-300 bg-teal-50 px-4 py-3 text-base font-bold text-teal-900 dark:border-teal-700 dark:bg-teal-950/50 dark:text-teal-100">
          선생님 누구나 무료로 쓰는 수업 자료 배포판 · 각자 고쳐 써도 됩니다
          <span className="mt-1 block text-sm font-semibold text-teal-800 dark:text-teal-200">
            2022 개정 교육과정 기반 보조 자료(교과서를 대신하지 않습니다) · 그림 일부는 AI로 만들었습니다 · 자료 출처는{" "}
            <a className="underline underline-offset-2 hover:text-teal-950 dark:hover:text-white" href={SOURCES_URL}>
              SOURCES.md
            </a>
          </span>
          <span className="mt-1 block text-sm font-semibold text-teal-800 dark:text-teal-200">
            반별 기록을 내 구글 시트로 모으려면{" "}
            <a className="underline underline-offset-2 hover:text-teal-950 dark:hover:text-white" href={`${BASE}/connect/`}>
              우리 반 연결하기(선택)
            </a>
          </span>
          {/* 앱 설치 단추 자리 — pwa.js 가 채움(크롬·엣지 설치 / 아이폰·아이패드 안내, 설치했으면 빈칸). React 가 안쪽을 건드리지 않게 dangerouslySetInnerHTML */}
          <span data-pwa-install="" className="block" dangerouslySetInnerHTML={{ __html: "" }} />
        </p>
      </div>
      {main}
    </>
  );
}
