"use client";

/*
 * '📚 교과서 대조'(/textbooks/) 화면 본문 — 교사용.
 * 출판사 고르기(sth-textbook) · 과목 고르기 → 단원별 표(허브 소단원 | 고른 출판사 소단원·쪽·대응 | 용어 | 심화 | 다른 교과서에만),
 * 보충 카드 전문, 받아 둔 교과서 파일 상태. 자료는 허브 data/textbooks.json.
 */
import { useState } from "react";
import type { TbBook, TbOnly, TbSupp, TbUnit } from "@/lib/content";
import { BASE_PUB, FitChip, pageText, PubPicker, TeacherOnlyTag, useTextbookPub } from "@/components/Textbook";

export type TbCourse = { repo: string; name: string; emoji: string; noBook: string[]; units: { key: string; chapter: string; title: string; play: string; tb: TbUnit }[] };

const deepText = (x: string | { t: string; note?: string }) => (typeof x === "string" ? x : `${x.t}${x.note ? ` — ${x.note}` : ""}`);
const orderText = (x: string | { pub?: string; note: string }) => (typeof x === "string" ? x : `${x.pub ? `[${x.pub}] ` : ""}${x.note}`);

function OnlyItem({ o, prefix = "" }: { o: TbOnly; prefix?: string }) {
  return (
    <li>
      {prefix}
      {o.pubs?.length ? <b>[{o.pubs.join("·")}] </b> : null}
      {o.t}
      {o.p ? <span className="text-slate-500 dark:text-slate-400"> ({pageText(o.p)})</span> : null}
      {o.note ? ` — ${o.note}` : ""}
    </li>
  );
}

const pillCls = (on: boolean) =>
  `inline-flex min-h-11 items-center gap-1 rounded-xl border-2 px-3 text-sm font-bold transition focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
    on
      ? "border-teal-700 bg-teal-700 text-white dark:border-teal-400 dark:bg-teal-500 dark:text-slate-950"
      : "border-slate-300 bg-white text-slate-800 hover:border-teal-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
  }`;

export default function TextbookBrowser({
  publishers,
  courses,
  supp,
  books,
  suppWhere,
}: {
  publishers: string[];
  courses: TbCourse[];
  supp: [string, TbSupp][];
  books: TbBook[];
  suppWhere: Record<string, string>;
}) {
  const [pub] = useTextbookPub();
  const [subj, setSubj] = useState<string>("all");
  const shown = subj === "all" ? courses : courses.filter((c) => c.repo === subj);
  const others = publishers.filter((p) => p !== BASE_PUB);

  return (
    <div>
      <div className="sticky top-0 z-20 -mx-4 mb-6 border-b border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:rounded-2xl sm:border-2 sm:px-4 dark:border-slate-800 dark:bg-slate-950/95">
        <PubPicker publishers={publishers} />
        <div role="group" aria-label="과목 고르기" className="mt-3 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
          <button type="button" aria-pressed={subj === "all"} onClick={() => setSubj("all")} className={`${pillCls(subj === "all")} shrink-0 whitespace-nowrap`}>
            모든 과목
          </button>
          {courses.map((c) => (
            <button key={c.repo} type="button" aria-pressed={subj === c.repo} onClick={() => setSubj(c.repo)} className={`${pillCls(subj === c.repo)} shrink-0 whitespace-nowrap`}>
              <span aria-hidden>{c.emoji}</span> {c.name}
            </button>
          ))}
        </div>
      </div>

      {shown.map((c) => (
        <section key={c.repo} id={c.repo} className="mb-12 scroll-mt-40" aria-labelledby={`h-${c.repo}`}>
          <h2 id={`h-${c.repo}`} className="mb-3 text-2xl font-extrabold">
            <span aria-hidden>{c.emoji}</span> {c.name}
          </h2>
          {pub !== BASE_PUB && c.noBook.includes(pub) && (
            <p className="mb-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-base font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              이 과목은 {pub} 교과서가 없습니다{pub === "지학사" ? "(지학사 고등 과학은 통합과학만 발행)" : ""}. 표에는 다른 출판사 대응을 함께 보여 줍니다.
            </p>
          )}
          {c.units.map((u) => {
            const subs = Object.entries(u.tb.subs).sort(([a], [b]) => a.localeCompare(b));
            const single = pub !== BASE_PUB && !c.noBook.includes(pub);
            return (
              <div key={u.key} id={`${c.repo}-${u.key.split("/")[1]}`} className="mb-6 scroll-mt-40 overflow-hidden rounded-2xl border-2 border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b-2 border-slate-200 bg-slate-100 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
                  <h3 className="text-lg font-extrabold">
                    {u.chapter} {u.title}
                  </h3>
                  <a href={`${u.play}?open=1`} className="text-sm font-bold text-blue-900 underline underline-offset-4 dark:text-blue-300">
                    단원 화면(교사 미리 보기) ↗
                  </a>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-left dark:bg-slate-950">
                        <th scope="col" className="w-44 border-b-2 border-slate-200 px-3 py-2 font-extrabold dark:border-slate-700">허브 소단원</th>
                        <th scope="col" className="border-b-2 border-slate-200 px-3 py-2 font-extrabold dark:border-slate-700">
                          {single ? `${pub} 대응` : pub === BASE_PUB ? "출판사별 쪽수 (비상 = 허브 순서 그대로)" : "출판사별 쪽수"}
                        </th>
                        <th scope="col" className="w-48 border-b-2 border-slate-200 px-3 py-2 font-extrabold dark:border-slate-700">🔤 용어 (허브 → 교과서)</th>
                        <th scope="col" className="w-48 border-b-2 border-slate-200 px-3 py-2 font-extrabold dark:border-slate-700">🔺 심화 · ➕ 다른 교과서에만 · 📋 보충</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subs.map(([n, s]) => {
                        const m = single ? s.pubs[pub] : undefined;
                        return (
                          <tr key={n} className="align-top">
                            <th scope="row" className="border-b border-slate-200 px-3 py-2 text-left font-bold dark:border-slate-700">
                              {n} {s.name}
                            </th>
                            <td className="border-b border-slate-200 px-3 py-2 dark:border-slate-700">
                              {single ? (
                                m ? (
                                  <>
                                    <span className="font-semibold">{m.t}</span>{" "}
                                    <span className="whitespace-nowrap font-extrabold text-blue-900 dark:text-blue-300">{pageText(m.p)}</span> <FitChip fit={m.fit} />
                                    {m.note && <span className="mt-0.5 block text-slate-600 dark:text-slate-400">{m.note}</span>}
                                  </>
                                ) : (
                                  <span className="text-slate-500">대응 정보 없음</span>
                                )
                              ) : (
                                <ul className="space-y-0.5">
                                  {others.map((p) => {
                                    const x = s.pubs[p];
                                    if (!x) return null;
                                    return (
                                      <li key={p}>
                                        <b className="inline-block w-12">{p}</b> <span className="whitespace-nowrap font-bold text-blue-900 dark:text-blue-300">{pageText(x.p)}</span> <FitChip fit={x.fit} />{" "}
                                        <span className="text-slate-600 dark:text-slate-400">{x.t}</span>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                            </td>
                            <td className="border-b border-slate-200 px-3 py-2 dark:border-slate-700">
                              {s.terms?.length ? (
                                <ul className="space-y-0.5">
                                  {s.terms.map((t, i) => (
                                    <li key={i}>
                                      <b>{t.hub}</b> → <b>{t.book}</b>
                                      {t.pubs?.length ? <span className="text-slate-500 dark:text-slate-400"> ({t.pubs.join("·")})</span> : null}
                                      {t.note ? ` — ${t.note}` : ""}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="border-b border-slate-200 px-3 py-2 dark:border-slate-700">
                              {s.deep?.length ? (
                                <ul className="mb-1 space-y-0.5">
                                  {s.deep.map((d, i) => (
                                    <li key={i}>🔺 {deepText(d)}</li>
                                  ))}
                                </ul>
                              ) : null}
                              {s.only?.length ? (
                                <ul className="mb-1 space-y-0.5">
                                  {s.only.map((o, i) => (
                                    <OnlyItem key={i} o={o} prefix="➕ " />
                                  ))}
                                </ul>
                              ) : null}
                              {s.supp?.length
                                ? s.supp.map((id) => (
                                    <a key={id} href={`#supp-${id}`} className="block font-bold text-orange-700 underline underline-offset-2 dark:text-orange-300">
                                      📋 보충 카드
                                    </a>
                                  ))
                                : null}
                              {!s.deep?.length && !s.only?.length && !s.supp?.length ? <span className="text-slate-400">—</span> : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {(u.tb.order?.length || u.tb.only?.length) ? (
                  <div className="border-t-2 border-slate-200 px-4 py-3 text-sm leading-relaxed dark:border-slate-700">
                    {u.tb.order?.length ? (
                      <>
                        <p className="font-extrabold">단원 구성·순서 차이</p>
                        <ul className="mb-2 list-disc pl-5">
                          {u.tb.order.map((x, i) => (
                            <li key={i}>{orderText(x)}</li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                    {u.tb.only?.length ? (
                      <>
                        <p className="font-extrabold">단원 전체 · 다른 교과서에만 있는 내용</p>
                        <ul className="list-disc pl-5">
                          {u.tb.only.map((o, i) => (
                            <OnlyItem key={i} o={o} />
                          ))}
                        </ul>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </section>
      ))}

      {supp.length > 0 && (
        <section className="mb-12" aria-labelledby="h-supp">
          <h2 id="h-supp" className="mb-1 text-2xl font-extrabold">📋 보충 카드</h2>
          <p className="mb-4 text-base text-slate-600 dark:text-slate-300">
            다른 교과서 대부분이 다루는데 허브 이야기에는 없는 공통 핵심입니다. 단원 화면을 교사 미리 보기로 열면 그 소단원 카드에서 화면 가득 띄울 수 있습니다.
          </p>
          <div className="space-y-3">
            {supp.map(([id, s]) => (
              <details key={id} id={`supp-${id}`} className="scroll-mt-40 rounded-2xl border-2 border-orange-600 bg-white open:shadow-sm dark:border-orange-500 dark:bg-slate-900">
                <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-2 px-4 py-3 text-lg font-extrabold focus-visible:outline-4 focus-visible:outline-amber-500">
                  📋 {s.title}
                  {suppWhere[id] && <span className="text-sm font-bold text-slate-500 dark:text-slate-400">· {suppWhere[id]}</span>}
                </summary>
                <div className="space-y-3 border-t-2 border-orange-200 px-4 py-4 text-base leading-relaxed dark:border-orange-900">
                  {s.goal && <p className="font-bold text-blue-900 dark:text-blue-300">🎯 {s.goal}</p>}
                  {s.points?.length ? (
                    <div>
                      <p className="font-extrabold text-orange-700 dark:text-orange-300">핵심 정리</p>
                      <ul className="list-disc pl-6">
                        {s.points.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {s.activity?.length ? (
                    <div>
                      <p className="font-extrabold text-orange-700 dark:text-orange-300">교실 활동</p>
                      <ul className="list-disc pl-6">
                        {s.activity.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {s.check?.length ? (
                    <div>
                      <p className="font-extrabold text-orange-700 dark:text-orange-300">확인 문제</p>
                      <ol className="list-decimal pl-6">
                        {s.check.map((c, i) => (
                          <li key={i}>
                            {c.q}
                            <span className="block font-semibold text-green-800 dark:text-green-300">답: {c.a}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : null}
                  <div className="rounded-xl bg-blue-50 p-3 text-sm dark:bg-blue-950/40">
                    {s.where?.label && <p><b>놓는 자리</b> · {s.where.label}</p>}
                    {s.why && <p><b>왜 넣었나(다른 교과서)</b> · {s.why}</p>}
                    {s.notes && <p><b>교사 참고</b> · {s.notes}</p>}
                    {s.sources?.length ? (
                      <>
                        <p className="font-bold">확인한 출처</p>
                        <ul className="list-disc pl-5">
                          {s.sources.map((x, i) => (
                            <li key={i} className="break-all">{x}</li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                  </div>
                </div>
              </details>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="h-books">
        <h2 id="h-books" className="mb-1 text-2xl font-extrabold">📁 대조에 쓴 교과서</h2>
        <p className="mb-3 flex flex-wrap items-center gap-2 text-base text-slate-600 dark:text-slate-300">
          <TeacherOnlyTag /> 견본(일부 단원만)인 책은 나머지 단원을 &lsquo;확인불가&rsquo;로 두었습니다.
        </p>
        <div className="overflow-x-auto rounded-2xl border-2 border-slate-200 dark:border-slate-700">
          <table className="w-full min-w-[560px] border-collapse bg-white text-sm dark:bg-slate-900">
            <thead>
              <tr className="bg-slate-100 text-left dark:bg-slate-800">
                <th scope="col" className="px-3 py-2 font-extrabold">출판사</th>
                <th scope="col" className="px-3 py-2 font-extrabold">과목</th>
                <th scope="col" className="px-3 py-2 font-extrabold">저자</th>
                <th scope="col" className="px-3 py-2 font-extrabold">범위</th>
              </tr>
            </thead>
            <tbody>
              {books.map((b, i) => (
                <tr key={i} className="border-t border-slate-200 dark:border-slate-700">
                  <td className="px-3 py-1.5 font-bold">{b.pub}</td>
                  <td className="px-3 py-1.5">{b.subject}</td>
                  <td className="px-3 py-1.5">{b.author || ""}</td>
                  <td className="px-3 py-1.5">
                    {b.complete === false ? <span className="font-bold text-amber-700 dark:text-amber-300">견본 · </span> : null}
                    {b.range || (b.complete === false ? "" : "전권")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
