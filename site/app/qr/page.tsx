import type { Metadata } from "next";
import { TeacherMark } from "@/components/DeviceMode";
import QrSheet, { type QrCourse } from "@/components/QrSheet";
import { BASE, getCourses, OPEN, teacherCourseTargets, teacherUnitTargets } from "@/lib/content";

export const metadata: Metadata = {
  title: "입장 QR 모음(학생 · 교사)",
  description: "과목 전체·단원·소단원별 🎒 학생 QR 과 🧑‍🏫 교사 QR — 갈래를 골라 크게 띄우기, A4 인쇄",
};

export default function QrPage() {
  const courses: QrCourse[] = getCourses().map((c) => ({
    repo: c.repo,
    name: c.name,
    allUrl: c.allUrl,
    teacher: teacherCourseTargets(c),
    units: c.units.map((u) => ({ slug: u.slug, chapter: u.chapter, title: u.title, url: u.url, sections: u.sections, teacher: teacherUnitTargets(c, u) })),
  }));
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      <TeacherMark />
      <div className="no-print">
        <h1 className="text-3xl font-extrabold tracking-tight">📱 입장 QR 모음 — 🎒 학생 QR · 🧑‍🏫 교사 QR</h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
          맨 위에서 갈래를 먼저 고르세요. <b className="text-green-700 dark:text-green-400">🎒 학생 QR</b> 은 학생이 찍는 카드(과목 전체 · 단원 전체 · 소단원)이고,{" "}
          <b className="text-blue-900 dark:text-blue-300">🧑‍🏫 교사 QR</b> 은 교사 휴대폰으로 찍어 교사 미리 보기·지도안을 여는 카드입니다. 인쇄하면 고른 갈래만 나와서 섞이지 않습니다.
        </p>
      </div>
      <div className="mt-6">
        <QrSheet courses={courses} open={OPEN} base={BASE} />
      </div>
    </div>
  );
}
