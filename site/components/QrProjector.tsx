"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { KIND_BORDER, KIND_TAG, KIND_TAG_CLS, QrSvg, type QrKind } from "@/components/Qr";
import { useClassConn, withConn } from "@/components/useClassConn";

/* 입장 QR 한 칸(🎒 학생 QR 또는 🧑‍🏫 교사 QR — 한 칸에 한 갈래만). '크게 띄우기'를 누르면 네이티브 <dialog>(showModal)로 화면 가득.
 * 맨 위에 늘 [갈래 꼬리표 · 과목 · 단원 · 소단원], 테두리 색이 갈래와 같음(학생 초록 · 교사 남색).
 * 교사 QR 은 고를 곳(교사 미리 보기 · 허브 지도안 …)이 여럿이면 버튼으로 바꿈. 학생 QR 은 배포판 반 연결(?c=)이 있으면 붙임.
 * - showModal: 배경은 자동으로 inert(누를 수도, 초점이 갈 수도 없음)
 * - Tab/Shift+Tab: 창 안 버튼끼리만 돌도록 한 번 더 가둠
 * - Esc 또는 바깥(배경) 누르기: 닫기 → '크게 띄우기' 버튼으로 초점 되돌림 */
type Target = { label: string; url: string; note: string };
export default function QrProjector({
  kind,
  head,
  targets,
  open: isOpen = false,
  base = "",
}: {
  kind: QrKind;
  head: { subj: string; unit: string; sec?: string };
  targets: Target[];
  open?: boolean;
  base?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [ti, setTi] = useState(0);
  const conn = useClassConn(isOpen && kind === "s", base);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const t = targets[Math.min(ti, targets.length - 1)];
  const url = kind === "s" ? withConn(t.url, conn, "") : t.url;
  const what = kind === "s" ? "학생 입장" : "교사용";

  const show = () => {
    const d = dialogRef.current;
    if (!d || d.open) return;
    d.showModal();
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
  };

  const close = () => {
    const d = dialogRef.current;
    if (d?.open) d.close();
  };

  /* close 이벤트(Esc·닫기 버튼·배경 클릭 모두 여기로 옴) */
  const onClosed = () => {
    document.body.style.overflow = "";
    openerRef.current?.focus();
  };

  const trapTab = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key !== "Tab") return;
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("button, a[href], [tabindex]:not([tabindex='-1'])"));
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !e.currentTarget.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !e.currentTarget.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const tag = (size: string) => <p className={`${KIND_TAG_CLS[kind]} inline-block rounded-full font-extrabold ${size}`}>{KIND_TAG[kind]}</p>;
  const picker = (size: string) =>
    targets.length > 1 && (
      <div role="group" aria-label="교사 QR 고르기" className="flex flex-wrap justify-center gap-1.5">
        {targets.map((x, i) => (
          <button
            key={x.url}
            type="button"
            aria-pressed={i === ti}
            onClick={() => setTi(i)}
            className={`rounded-xl border-2 border-blue-900 font-bold ${size} ${i === ti ? "bg-blue-900 text-white" : "bg-white text-blue-900 dark:bg-slate-900 dark:text-blue-200"}`}
          >
            {x.label}
          </button>
        ))}
      </div>
    );

  return (
    <div data-kind={kind} data-url={url}>
      <div className={`rounded-2xl border-[3px] bg-white p-3 text-center text-slate-900 ${KIND_BORDER[kind]}`}>
        {tag("px-3 py-1 text-sm")}
        <p className="mt-1.5 text-xs font-bold text-slate-500">{head.subj}</p>
        <p className="text-sm font-extrabold leading-snug">{head.unit}</p>
        {head.sec && <p className="text-xs font-bold text-slate-600">{head.sec}</p>}
        {kind === "t" && <div className="mt-2">{picker("min-h-9 px-2 text-xs")}</div>}
        <div className="mx-auto mt-2 w-full max-w-[220px] [&>svg]:h-auto [&>svg]:w-full">
          <QrSvg text={url} label={`${head.unit} ${what} QR 코드`} />
        </div>
        {kind === "t" && <p className="text-xs font-bold text-blue-900">{t.note}</p>}
      </div>
      <p className="mt-2 break-all text-center text-xs text-slate-500 dark:text-slate-400">{url}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          ref={openerRef}
          type="button"
          onClick={show}
          aria-haspopup="dialog"
          className={`min-h-12 rounded-xl px-3 text-base font-bold text-white focus-visible:outline-4 focus-visible:outline-teal-500 ${kind === "s" ? "bg-green-700 hover:bg-green-800" : "bg-blue-900 hover:bg-blue-950"}`}
        >
          크게 띄우기
        </button>
        <button
          type="button"
          onClick={copy}
          className="min-h-12 rounded-xl border-2 border-slate-300 px-3 text-base font-bold hover:border-teal-600 focus-visible:outline-4 focus-visible:outline-teal-500 dark:border-slate-600"
        >
          {copied ? "복사했어요" : "주소 복사"}
        </button>
      </div>

      <dialog
        ref={dialogRef}
        aria-label={`${what} QR 크게 보기`}
        onClose={onClosed}
        onKeyDown={trapTab}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className={`fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none flex-col items-center justify-center gap-3 border-[12px] bg-white p-6 text-slate-900 backdrop:bg-slate-950/70 open:flex ${kind === "s" ? "border-green-600" : "border-blue-900"}`}
      >
        {tag("px-5 py-1.5 text-xl sm:text-3xl")}
        <p className="text-center text-base font-bold text-slate-500 sm:text-xl">{head.subj}</p>
        <p className="text-center text-2xl font-extrabold sm:text-4xl">{head.unit}</p>
        {head.sec && <p className="text-center text-lg font-bold text-slate-700 sm:text-2xl">{head.sec}</p>}
        {kind === "t" && picker("min-h-11 px-3 text-base")}
        <div className="aspect-square w-[min(80vw,55vh)] [&>svg]:h-full [&>svg]:w-full">
          <QrSvg text={url} />
        </div>
        <p className="break-all text-center text-lg font-semibold sm:text-2xl">{url}</p>
        {kind === "t" && <p className="text-center text-base font-bold text-blue-900 sm:text-xl">{t.note}</p>}
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" onClick={copy} className="min-h-14 rounded-2xl border-2 border-slate-300 px-6 text-xl font-bold focus-visible:outline-4 focus-visible:outline-teal-500">
            {copied ? "복사했어요" : "주소 복사"}
          </button>
          <button ref={closeRef} type="button" onClick={close} className="min-h-14 rounded-2xl bg-slate-900 px-8 text-xl font-bold text-white focus-visible:outline-4 focus-visible:outline-teal-500">
            닫기 (Esc)
          </button>
        </div>
      </dialog>
    </div>
  );
}
