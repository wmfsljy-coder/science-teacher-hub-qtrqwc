"use client";

import { useRef, useState } from "react";

/* '이 기기 학습 기록 모두 지우기' — 첫 화면 '이 기기의 학습 기록' 옆.
 * 확인 창(<dialog>)에서 두 번 확인한 뒤, 이 사이트가 이 브라우저에 남긴 학습 기록만 지웁니다.
 *   지우는 것: localStorage 의 sth-* (단원 진도·쓴 글·문제 풀이·로그인 정보 등),
 *             형성평가 답(formative:<이 사이트 단원 폴더 주소>…), sessionStorage 의 sth-*(교사 열쇠 등 이 탭에서만 기억하던 것)
 *   남기는 것: 화면 설정(sth-theme·sth-fs·shn-*), 우리 반 연결(sth-class-conn), 다른 사이트의 저장 값
 *   교사 기기 표시(sth-teacher)는 한 번 더 묻고 지웁니다.
 * scopes: 이 사이트 과목 폴더 주소(예: /<저장소>/earth-system-1/) — 형성평가 답 열쇠가 'formative:' + 쪽 주소라 이것으로 이 사이트 것만 고릅니다. */
const KEEP = new Set(["sth-theme", "sth-fs", "sth-teacher", "sth-class-conn"]);   /* 우리 반 연결(배포판)은 남김 — 다시 QR 을 찍지 않게 */

function targets(scopes: string[]) {
  const local: string[] = [];
  const session: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k.startsWith("sth-") && !KEEP.has(k)) local.push(k);
      else if (k.startsWith("formative:") && scopes.some((s) => k.slice(10).startsWith(s))) local.push(k);
    }
  } catch {}
  try {
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith("sth-")) session.push(k);
    }
  } catch {}
  return { local, session };
}

function hasTeacherMark() {
  try {
    return localStorage.getItem("sth-teacher") != null;
  } catch {
    return false;
  }
}

type Step = "explain" | "confirm" | "teacher" | "done";

export default function ClearDeviceRecords({ scopes }: { scopes: string[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const [step, setStep] = useState<Step>("explain");
  const [count, setCount] = useState(0);
  const [teacher, setTeacher] = useState(false); /* 열 때 읽음(그리는 중에 저장소를 읽으면 서버 그림과 달라짐) */
  const [agree, setAgree] = useState(false);
  const [removed, setRemoved] = useState(0);
  const [teacherCleared, setTeacherCleared] = useState<boolean | null>(null);

  const open = () => {
    const d = dialogRef.current;
    if (!d || d.open) return;
    const t = targets(scopes);
    setCount(t.local.length + t.session.length);
    setTeacher(hasTeacherMark());
    setStep("explain");
    setAgree(false);
    setRemoved(0);
    setTeacherCleared(null);
    d.showModal();
  };
  const close = () => {
    const d = dialogRef.current;
    if (d?.open) d.close();
  };
  /* 진도 막대(useSyncExternalStore 가 'storage' 를 들음)를 다시 그리게 */
  const repaint = () => {
    try {
      window.dispatchEvent(new Event("storage"));
    } catch {}
  };

  const clearAll = () => {
    const t = targets(scopes);
    let n = 0;
    for (const k of t.local) {
      try {
        localStorage.removeItem(k);
        n++;
      } catch {}
    }
    for (const k of t.session) {
      try {
        sessionStorage.removeItem(k);
        n++;
      } catch {}
    }
    setRemoved(n);
    repaint();
    setStep(hasTeacherMark() ? "teacher" : "done");
  };

  const finishTeacher = (clear: boolean) => {
    if (clear) {
      try {
        localStorage.removeItem("sth-teacher");
      } catch {}
    }
    setTeacherCleared(clear);
    repaint();
    setStep("done");
  };

  const btn =
    "min-h-12 rounded-xl px-4 text-base font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-teal-500";
  const btnGhost = `${btn} border-2 border-slate-300 bg-white text-slate-800 hover:border-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100`;
  const btnDanger = `${btn} bg-rose-700 text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-rose-500 dark:text-slate-950 dark:hover:bg-rose-400`;

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        className="min-h-9 rounded-lg border-2 border-slate-200 px-2.5 text-xs font-bold text-slate-600 hover:border-rose-500 hover:text-rose-700 focus-visible:outline-4 focus-visible:outline-teal-500 dark:border-slate-700 dark:text-slate-300 dark:hover:border-rose-400 dark:hover:text-rose-300"
      >
        이 기기 학습 기록 모두 지우기
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby="clear-dev-title"
        onClose={() => openerRef.current?.focus()}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="m-auto w-[min(92vw,32rem)] rounded-3xl border-2 border-slate-200 bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        {step === "explain" && (
          <div>
            <h2 id="clear-dev-title" className="text-xl font-extrabold">
              이 기기 학습 기록 모두 지우기
            </h2>
            <p className="mt-3 text-base leading-relaxed">
              이 사이트가 <b>이 브라우저</b>에 저장한 학습 기록(단원 진도·쓴 글·문제 풀이·형성평가 답·로그인 정보)을 지웁니다.
            </p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              <li>
                지울 항목: <b>{count}개</b>
              </li>
              <li>화면 설정(밝기·글자 크기)과 다른 사이트의 기록은 그대로 둡니다.</li>
              <li>선생님 시트에 이미 올라간 기록은 지워지지 않습니다.</li>
              <li>교사 기기 표시는 마지막에 따로 묻습니다.</li>
            </ul>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" className={btnGhost} onClick={close} autoFocus>
                취소
              </button>
              <button type="button" className={btnDanger} onClick={() => setStep("confirm")} disabled={count === 0 && !teacher}>
                {count === 0 && !teacher ? "지울 기록이 없습니다" : "다음"}
              </button>
            </div>
          </div>
        )}
        {step === "confirm" && (
          <div>
            <h2 id="clear-dev-title" className="text-xl font-extrabold text-rose-700 dark:text-rose-300">
              정말 지울까요?
            </h2>
            <p className="mt-3 text-base leading-relaxed">
              지우면 <b>되돌릴 수 없습니다.</b> 이 기기에서 한 학습 기록 {count}개가 모두 사라집니다.
            </p>
            <label className="mt-4 flex items-start gap-2 text-base font-semibold">
              <input type="checkbox" className="mt-1 h-5 w-5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              되돌릴 수 없다는 것을 알고 지웁니다
            </label>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" className={btnGhost} onClick={close} autoFocus>
                취소
              </button>
              <button type="button" className={btnDanger} onClick={clearAll} disabled={!agree}>
                모두 지우기
              </button>
            </div>
          </div>
        )}
        {step === "teacher" && (
          <div>
            <h2 id="clear-dev-title" className="text-xl font-extrabold">
              학습 기록 {removed}개를 지웠습니다
            </h2>
            <p className="mt-3 text-base leading-relaxed">
              이 기기는 <b>교사 기기</b>로 표시되어 있습니다(단원의 &lsquo;← 허브&rsquo; 링크·교사 미리 보기). 이 표시도 지울까요?
            </p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">학생 기기라면 지우세요. 이 첫 화면을 다시 열면 다시 교사 기기로 표시됩니다.</p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => finishTeacher(false)} autoFocus>
                표시는 남기기
              </button>
              <button type="button" className={btnDanger} onClick={() => finishTeacher(true)}>
                표시도 지우기
              </button>
            </div>
          </div>
        )}
        {step === "done" && (
          <div>
            <h2 id="clear-dev-title" className="text-xl font-extrabold">
              다 지웠습니다
            </h2>
            <p className="mt-3 text-base leading-relaxed" role="status">
              학습 기록 {removed}개를 지웠습니다
              {teacherCleared === true ? " · 교사 기기 표시도 지웠습니다" : teacherCleared === false ? " · 교사 기기 표시는 남겼습니다" : ""}.
            </p>
            <div className="mt-5 flex justify-end">
              <button type="button" className={btnGhost} onClick={close} autoFocus>
                닫기
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
