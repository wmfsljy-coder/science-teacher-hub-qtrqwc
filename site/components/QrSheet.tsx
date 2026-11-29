"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { KIND_BORDER, KIND_TAG, KIND_TAG_CLS, QrSvg, type QrKind } from "@/components/Qr";
import { useClassConn, withConn } from "@/components/useClassConn";

type Target = { label: string; url: string; note: string };
export type QrCourse = {
  repo: string;
  name: string;
  allUrl: string;
  /** 교사 QR(허브 과목 화면 · 과목 첫 화면 교사 보기) */
  teacher: Target[];
  units: { slug: string; chapter: string; title: string; url: string; sections: [string, string][]; teacher: Target[] }[];
};
/* 카드 한 장 — 갈래(kind)마다 따로 만들어 섞이지 않음 */
type CardData = { key: string; kind: QrKind; level: "subject" | "unit" | "section"; subj: string; unit: string; sec: string; label: string; url: string; note: string };

function subscribeNone() {
  return () => {};
}
const param = (k: string) => {
  try {
    return new URLSearchParams(location.search).get(k) || "";
  } catch {
    return "";
  }
};

const chip = (on: boolean) =>
  `min-h-12 rounded-2xl border-2 px-4 text-base font-bold transition focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-teal-500 ${
    on
      ? "border-teal-700 bg-teal-700 text-white dark:border-teal-400 dark:bg-teal-400 dark:text-slate-950"
      : "border-slate-300 bg-white text-slate-700 hover:border-teal-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
  }`;
const kindBtn = (k: QrKind, on: boolean) =>
  `min-h-16 flex-1 rounded-2xl border-4 px-5 text-xl font-extrabold transition focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-teal-500 sm:text-2xl ${
    on
      ? k === "s"
        ? "border-green-600 bg-green-600 text-white"
        : "border-blue-900 bg-blue-900 text-white"
      : k === "s"
        ? "border-green-600 bg-white text-green-800 hover:bg-green-50 dark:bg-slate-900 dark:text-green-300"
        : "border-blue-900 bg-white text-blue-900 hover:bg-orange-50 dark:border-blue-400 dark:bg-slate-900 dark:text-blue-200"
  }`;

/* 과목·단원·소단원 입장 QR 모음(인쇄하면 A4 한 장에 6개). 맨 위에서 🎒 학생 QR | 🧑‍🏫 교사 QR 을 고르면 그 갈래만 보이고 그 갈래만 인쇄됨.
 * 주소 ?k=t(교사) · ?s=과목이름 · ?u=저장소/단원 으로 바로 고를 수 있음 */
export default function QrSheet({ courses, open = false, base = "" }: { courses: QrCourse[]; open?: boolean; base?: string }) {
  /* 처음 한 번 주소의 ?s= · ?u= · ?k= 를 읽음(서버 그림에서는 빈값) */
  const initS = useSyncExternalStore(subscribeNone, () => param("s"), () => "");
  const initU = useSyncExternalStore(subscribeNone, () => param("u"), () => "");
  const initK = useSyncExternalStore(subscribeNone, () => param("k"), () => "");
  const [pickS, setPickS] = useState<string | null>(null);
  const [pickU, setPickU] = useState<string | null>(null);
  const [pickK, setPickK] = useState<QrKind | null>(null);
  const [cls, setCls] = useState("");
  const [big, setBig] = useState<CardData | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const conn = useClassConn(open, base);

  const k: QrKind = pickK ?? (initK === "t" ? "t" : "s");
  const s = pickS ?? (initS ? courses.find((c) => c.name.startsWith(initS) || c.repo === initS)?.repo || "" : initU ? initU.split("/")[0] : "");
  const u = pickU ?? (initU && (!pickS || pickS === initU.split("/")[0]) ? initU : "");

  const remember = (ns: string, nu: string, nk: QrKind) => {
    const a = new URLSearchParams();
    const c = courses.find((x) => x.repo === ns);
    if (nk === "t") a.set("k", "t");
    if (c) a.set("s", c.name);
    if (nu) a.set("u", nu);
    history.replaceState(null, "", a.toString() ? `?${a}` : location.pathname);
  };

  const groups = useMemo(() => {
    const list = s === "*" ? courses : courses.filter((c) => c.repo === s);
    const stu = (url: string) => withConn(url, conn, cls);
    return list.map((c) => {
      const units = c.units.filter((x) => !u || `${c.repo}/${x.slug}` === u);
      const cards: { head: string; items: CardData[] }[] = [];
      if (!u)
        cards.push({
          head: `${c.name} — 과목 전체`,
          items:
            k === "s"
              ? [{ key: `${c.repo}-all-s`, kind: "s", level: "subject", subj: c.name, unit: "과목 전체 · 단원 목록", sec: "", label: "", url: stu(c.allUrl), note: "" }]
              : c.teacher.map((t, i) => ({ key: `${c.repo}-all-t${i}`, kind: "t" as const, level: "subject" as const, subj: c.name, unit: "과목 전체", sec: "", label: t.label, url: t.url, note: t.note })),
        });
      for (const x of units) {
        const unitName = `${x.chapter} ${x.title}`;
        const whole: CardData[] =
          k === "s"
            ? [{ key: `${c.repo}-${x.slug}-s`, kind: "s", level: "unit", subj: c.name, unit: unitName, sec: "단원 전체 · 00 들어가기부터", label: "", url: stu(x.url), note: "" }]
            : x.teacher.map((t, i) => ({ key: `${c.repo}-${x.slug}-t${i}`, kind: "t" as const, level: "unit" as const, subj: c.name, unit: unitName, sec: "단원 전체", label: t.label, url: t.url, note: t.note }));
        const secs: CardData[] = x.sections.map(([no, nm]) =>
          k === "s"
            ? { key: `${c.repo}-${x.slug}-${no}-s`, kind: "s", level: "section", subj: c.name, unit: unitName, sec: `소단원 ${no} ${nm}`, label: "", url: stu(`${x.url}?sec=${no}`), note: "" }
            : { key: `${c.repo}-${x.slug}-${no}-t`, kind: "t", level: "section", subj: c.name, unit: unitName, sec: `소단원 ${no} ${nm}`, label: "소단원 교사 미리 보기", url: `${x.url}?sec=${no}&open=1`, note: x.teacher[0]?.note || "" },
        );
        cards.push({ head: `${c.name} · ${unitName}`, items: [...whole, ...secs] });
      }
      return { repo: c.repo, cards };
    });
  }, [courses, s, u, k, conn, cls]);

  const openBig = (c: CardData) => {
    setBig(c);
    requestAnimationFrame(() => dlg.current?.showModal());
  };
  const course = courses.find((c) => c.repo === s);
  const kindName = k === "s" ? "🎒 학생 QR" : "🧑‍🏫 교사 QR";

  return (
    <div data-qr-kind={k}>
      <div className="no-print space-y-4 rounded-3xl border-2 border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 sm:p-5">
        <div role="group" aria-label="QR 갈래" className="flex flex-wrap gap-3">
          {(["s", "t"] as const).map((x) => (
            <button key={x} type="button" aria-pressed={k === x} className={kindBtn(x, k === x)} onClick={() => { setPickK(x); remember(s === "*" ? "" : s, u, x); }}>
              {x === "s" ? "🎒 학생 QR" : "🧑‍🏫 교사 QR"}
            </button>
          ))}
          <p className="w-full text-sm font-semibold text-slate-600 dark:text-slate-300">
            {k === "s"
              ? "학생 QR: 학생이 찍어 단원·소단원·과목 단원 목록으로 들어갑니다. 교사용 주소(교사 미리 보기·지도안)는 하나도 들어가지 않습니다."
              : "교사 QR: 교사 휴대폰으로 찍어 교사 미리 보기(교사 안내·시연 모드)·허브 지도안을 엽니다. 학생에게 보여 주거나 나눠 주지 마세요."}
          </p>
        </div>
        <div role="group" aria-label="과목" className="flex flex-wrap gap-2">
          <span className="w-full text-sm font-bold text-slate-500 dark:text-slate-400">과목</span>
          {courses.map((c) => (
            <button key={c.repo} type="button" aria-pressed={s === c.repo} className={chip(s === c.repo)} onClick={() => { setPickS(c.repo); setPickU(""); remember(c.repo, "", k); }}>
              {c.name}
            </button>
          ))}
          <button type="button" aria-pressed={s === "*"} className={chip(s === "*")} onClick={() => { setPickS("*"); setPickU(""); remember("", "", k); }}>
            모든 과목
          </button>
        </div>
        {course && (
          <div role="group" aria-label="단원" className="flex flex-wrap gap-2">
            <span className="w-full text-sm font-bold text-slate-500 dark:text-slate-400">단원 (고르면 그 단원만 인쇄)</span>
            <button type="button" aria-pressed={!u} className={chip(!u)} onClick={() => { setPickU(""); remember(s, "", k); }}>
              전체 단원
            </button>
            {course.units.map((x) => {
              const id = `${course.repo}/${x.slug}`;
              return (
                <button key={id} type="button" aria-pressed={u === id} className={chip(u === id)} onClick={() => { setPickU(id); remember(s, id, k); }}>
                  {x.chapter} {x.title}
                </button>
              );
            })}
          </div>
        )}
        {k === "s" && conn && (
          <div role="group" aria-label="반 연결" className="flex flex-wrap gap-2">
            <span className="w-full text-sm font-bold text-slate-500 dark:text-slate-400">반 연결 (학생 QR 에 우리 반 연결을 함께 넣음)</span>
            <button type="button" aria-pressed={!cls} className={chip(!cls)} onClick={() => setCls("")}>
              {conn.from === "device" ? "연결만 (반은 학생이 고름)" : "넣지 않음"}
            </button>
            {conn.classes.map((c) => (
              <button key={c.v} type="button" aria-pressed={cls === c.v} className={chip(cls === c.v)} onClick={() => setCls(c.v)}>
                {c.t}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4 dark:border-slate-700">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!s}
            className={`min-h-14 rounded-2xl px-6 text-lg font-bold text-white disabled:opacity-40 ${k === "s" ? "bg-green-700 hover:bg-green-800" : "bg-blue-900 hover:bg-blue-950"}`}
          >
            🖨 {kindName}만 인쇄 (A4 한 장에 6개)
          </button>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {k === "s"
              ? "‘크게 띄우기’는 교실 화면 가득 QR 을 보여 줍니다. 소단원 QR 을 찍으면 그 소단원 이야기가 바로 열리고, 문제도 그 소단원에 맞춰 나옵니다."
              : "인쇄하면 교사 QR 만 나옵니다(학생 QR 은 한 장도 섞이지 않음). 교사용 꼬리표가 카드마다 붙습니다."}
          </p>
        </div>
      </div>

      {!s && <p className="mt-8 text-center text-lg text-slate-500">위에서 과목을 고르세요.</p>}
      {s && (
        <p className={`qr-print-head mt-6 hidden text-base font-extrabold print:block ${k === "s" ? "text-green-700" : "text-blue-900"}`}>
          {k === "s" ? "🎒 학생 QR — 학생에게 나눠 주는 카드" : "🧑‍🏫 교사 QR — 교사용 · 학생에게 보여 주지 마세요"}
        </p>
      )}

      {groups.map((g) =>
        g.cards.map((grp) => (
          <section key={`${k}-${grp.head}`} className="qr-group mt-8">
            <h2 className="mb-3 text-lg font-extrabold">
              <span className={`mr-2 inline-block rounded-full px-2 py-0.5 align-middle text-xs ${k === "s" ? "bg-green-100 text-green-800" : "bg-orange-100 text-blue-900"}`}>{kindName}</span>
              {grp.head}
            </h2>
            <ul className="qr-grid grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {grp.items.map((c) => (
                <li key={c.key} data-kind={c.kind} data-url={c.url} className={`qr-card flex flex-col items-center rounded-3xl border-[3px] bg-white p-4 text-center text-slate-900 ${KIND_BORDER[c.kind]}`}>
                  <p className={`${KIND_TAG_CLS[c.kind]} rounded-full px-3 py-1 text-sm font-extrabold`}>{KIND_TAG[c.kind]}</p>
                  <p className="mt-1.5 text-xs font-bold text-slate-500">{c.subj}</p>
                  <p className="mt-0.5 text-lg font-extrabold leading-snug">{c.unit}</p>
                  {c.sec && <p className="text-sm font-bold text-slate-700">{c.sec}</p>}
                  {c.label && <p className="text-sm font-extrabold text-orange-700">{c.label}</p>}
                  <QrSvg text={c.url} label={`${c.unit} ${c.sec} ${c.kind === "s" ? "학생 입장" : "교사용"} QR`} className="my-2 w-44 max-w-full" />
                  <p className="break-all text-[11px] text-slate-500">{c.url.replace(/^https?:\/\//, "")}</p>
                  {c.note && <p className="qr-note mt-1 text-xs font-bold text-blue-900">{c.note}</p>}
                  <div className="no-print mt-3 flex gap-2">
                    <button type="button" onClick={() => openBig(c)} className={`min-h-11 rounded-xl px-3 text-sm font-bold text-white ${c.kind === "s" ? "bg-green-700 hover:bg-green-800" : "bg-blue-900 hover:bg-blue-950"}`}>
                      크게 띄우기
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )),
      )}

      <dialog
        ref={dlg}
        onClose={() => setBig(null)}
        onClick={(e) => e.target === e.currentTarget && dlg.current?.close()}
        aria-label={big?.kind === "t" ? "교사용 QR 크게 보기" : "학생 입장 QR 크게 보기"}
        className={`m-auto max-h-[96vh] w-[min(96vw,820px)] rounded-3xl border-8 bg-white p-6 text-slate-900 backdrop:bg-slate-950/80 ${big?.kind === "t" ? "border-blue-900" : "border-green-600"}`}
      >
        {big && (
          <div className="flex flex-col items-center text-center" data-kind={big.kind} data-url={big.url}>
            <p className={`${KIND_TAG_CLS[big.kind]} rounded-full px-5 py-1.5 text-xl font-extrabold sm:text-2xl`}>{KIND_TAG[big.kind]}</p>
            <p className="mt-2 text-base font-bold text-slate-500">{big.subj}</p>
            <p className="text-2xl font-extrabold sm:text-3xl">{big.unit}</p>
            {big.sec && <p className="text-lg font-bold text-slate-700">{big.sec}</p>}
            {big.label && <p className="text-lg font-extrabold text-orange-700">{big.label}</p>}
            <QrSvg text={big.url} label={`${big.unit} ${big.kind === "s" ? "학생 입장" : "교사용"} QR`} className="my-4 w-[min(64vh,80vw)]" />
            <p className="break-all text-lg font-semibold">{big.url}</p>
            {big.note && <p className="mt-1 text-base font-bold text-blue-900">{big.note}</p>}
            <button type="button" autoFocus onClick={() => dlg.current?.close()} className="mt-4 min-h-14 rounded-2xl border-2 border-slate-300 px-8 text-lg font-bold hover:border-teal-600">
              닫기
            </button>
          </div>
        )}
      </dialog>
    </div>
  );
}
