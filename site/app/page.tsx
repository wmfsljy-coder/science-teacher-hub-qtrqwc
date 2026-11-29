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
        <div role="note" className="rounded-2xl border-2 border-teal-300 bg-teal-50 px-4 py-3 text-base font-bold text-teal-900 dark:border-teal-700 dark:bg-teal-950/50 dark:text-teal-100">
          <span className="block text-sm font-semibold text-teal-800 dark:text-teal-200">
            📚 기준 교과서: 2022 개정 교육과정 <b>비상교육</b> 교과서 10종(통합과학1·2, 과학탐구실험1·2, 지구과학, 지구시스템과학, 행성우주과학, 기후변화와 환경생태, 융합과학탐구, 과학의 역사와 문화)의 단원 순서·용어·탐구를 따랐습니다. 다른 출판사 교과서는 단원 순서·용어·쪽수가 다를 수 있어요.
          </span>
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
          <details className="group mt-2 text-sm font-semibold text-teal-900 dark:text-teal-100">
            <summary className="inline-flex min-h-10 cursor-pointer select-none items-center gap-2 rounded-xl border-2 border-teal-300 bg-white px-3 font-extrabold hover:border-teal-600 dark:border-teal-700 dark:bg-teal-950 [&::-webkit-details-marker]:hidden">
              ⚠️ 쓰기 전에 알아 둘 점 (7가지)
              <span className="text-xs font-bold text-teal-700 group-open:hidden dark:text-teal-300">펼치기 ▾</span>
              <span className="hidden text-xs font-bold text-teal-700 group-open:inline dark:text-teal-300">접기 ▴</span>
            </summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 font-medium leading-relaxed">
              <li><b>보조 자료입니다.</b> 교과서를 대신하지 않아요. 화면의 ‘📘 ○○쪽’ 탐구 쪽수는 비상교육 교과서 기준이에요.</li>
              <li><b>수업 전에 한 번 확인해 주세요.</b> 과학 내용은 교사와 AI가 검토했지만 오류가 남아 있을 수 있어요. 찾으면 GitHub Issues로 알려 주세요.</li>
              <li><b>모형은 단순화한 것입니다.</b> 그림마다 붙은 자료 종류 배지(모식도·모형·실제 관측값…)와 이야기마다 있는 ‘이 모형이 실제와 다른 점’을 함께 알려 주세요.</li>
              <li><b>학생 기록은 그 학생 기기에만 남아요.</b> 기기·브라우저를 바꾸거나 기록을 지우면 사라져요. 반별로 모으려면 ‘우리 반 연결하기(선택)’로 선생님 구글 시트에 모으세요(학생 정보는 그 시트에만 저장).</li>
              <li><b>학교 망에서는</b> 유튜브 영상·구글 지도가 막힐 수 있어요. 막혀도 수업은 그대로 돼요. 인터넷이 불안하면 과목 화면에서 ‘내려받기’를 미리 해 두세요.</li>
              <li><b>자동으로 업데이트돼요.</b> 고친 내용은 앱을 다음에 열 때 적용되고 ‘바뀐 점 보기’에 적혀요. 학기 중에는 단원 구조를 바꾸지 않아 학생 기록이 유지돼요.</li>
              <li><b>비영리로만 쓰세요.</b> 학습 내용은 CC BY-NC-SA(판매·유료 강좌 금지), 바깥 자료는 각 기관의 조건을 따라요(<a className="underline underline-offset-2" href={SOURCES_URL}>SOURCES.md</a>). 삽화 일부는 AI로 만들었어요.</li>
            </ol>
          </details>
          {/* 앱 설치 단추 자리 — pwa.js 가 채움(크롬·엣지 설치 / 아이폰·아이패드 안내, 설치했으면 빈칸). React 가 안쪽을 건드리지 않게 dangerouslySetInnerHTML */}
          <span data-pwa-install="" className="block" dangerouslySetInnerHTML={{ __html: "" }} />
        </div>
      </div>
      {main}
    </>
  );
}
