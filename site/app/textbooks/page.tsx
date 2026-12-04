import type { Metadata } from "next";
import TextbookBrowser, { type TbCourse } from "@/components/TextbookBrowser";
import { TeacherOnlyTag } from "@/components/Textbook";
import { getCourses, getTextbooks, tbNoBook, tbUnitsOf, type TbBook } from "@/lib/content";

export const metadata: Metadata = {
  title: "교과서 대조",
  description: "교사용 · 허브 소단원이 다른 출판사 교과서 어디에 있는지(쪽수), 용어·심화·다른 교과서에만 있는 내용, 보충 카드",
};

/* 상단 메뉴 '📚 교과서 대조'(영상 모음 옆) — 교사용. 자료는 허브 data/textbooks.json(fetch-content 가 generated.json 에 담음).
 * 단원 화면에서는 교사 기기에서만 assets/textbook-teacher.js 가 같은 자료로 소단원 카드를 붙입니다(학생 화면에는 보이지 않음). */
export default function TextbooksPage() {
  const tb = getTextbooks();
  if (!tb) {
    return (
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <h1 className="text-3xl font-extrabold tracking-tight">📚 교과서 대조</h1>
        <p className="mt-3 text-lg text-slate-600 dark:text-slate-300">아직 대조 자료가 없습니다.</p>
      </div>
    );
  }
  const courses: TbCourse[] = getCourses()
    .map((c) => ({
      repo: c.repo,
      name: c.name,
      emoji: c.emoji,
      noBook: tbNoBook(tb, c.repo),
      units: tbUnitsOf(tb, c.repo)
        .map(([key, u]) => {
          const slug = key.split("/").slice(1).join("/");
          const cu = c.units.find((x) => x.slug === slug);
          return { key, chapter: cu?.chapter ?? slug, title: cu?.title ?? u.title, play: cu?.play ?? "", tb: u };
        })
        .sort((a, b) => a.key.localeCompare(b.key, "en", { numeric: true })),
    }))
    .filter((c) => c.units.length);
  const seen = new Set<string>();
  const books: TbBook[] = tb.books.filter((b) => {
    const k = `${b.pub}|${b.subject}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const supp = Object.entries(tb.supp || {});
  const suppWhere: Record<string, string> = {};
  for (const [id, s] of supp) {
    const c = s.where && getCourses().find((x) => x.repo === s.where!.key.split("/")[0]);
    if (s.where) suppWhere[id] = [c?.name, s.where.label || `${s.where.key.split("/")[1]} ${s.where.n}`].filter(Boolean).join(" ");
  }
  const total = courses.reduce((n, c) => n + c.units.reduce((m, u) => m + Object.keys(u.tb.subs).length, 0), 0);

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <section className="mb-6">
        <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-blue-900 dark:text-blue-300">
          <TeacherOnlyTag /> 교사용 · 학생 화면에는 보이지 않습니다
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">📚 교과서 대조</h1>
        <p className="mt-3 max-w-3xl text-lg leading-relaxed text-slate-600 dark:text-slate-300">
          허브는 비상교육 교과서 순서·용어를 따릅니다. 우리 학교 교과서를 고르면 허브 소단원 {total}개가 그 책 어디(쪽수)에 있는지, 용어가 어떻게 다른지, 허브에만 있는 심화 내용과 다른 교과서에만 있는 내용을 볼 수 있습니다.
          고른 교과서는 이 기기에 기억되고, 단원 화면을 교사 미리 보기로 열면 소단원마다 같은 내용이 &lsquo;📚 다른 교과서&rsquo; 카드로 보입니다.
        </p>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          대응: <b>같음</b> 주제·범위가 거의 같음 · <b>일부</b> 나뉘거나 합쳐짐·일부만 다룸 · <b>없음</b> 그 책에 없음 · <b>확인불가</b> 받아 둔 파일이 견본이라 그 단원이 없음. 교과서 본문·그림은 옮기지 않고 소단원 제목과 쪽수만 적었습니다({tb.version} 기준).
        </p>
      </section>
      <TextbookBrowser publishers={tb.publishers} courses={courses} supp={supp} books={books} suppWhere={suppWhere} />
    </div>
  );
}
