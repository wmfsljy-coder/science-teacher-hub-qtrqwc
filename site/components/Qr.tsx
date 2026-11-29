import QRCode from "qrcode";

/* QR 그림(SVG 경로)을 바로 만듭니다(서버·네트워크 없이). 서버 화면·브라우저 화면 모두에서 씀(훅 없음). */
export function qrPath(text: string) {
  const q = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = q.modules.size;
  const d = q.modules.data;
  let p = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (d[y * n + x]) p += `M${x + 2} ${y + 2}h1v1h-1z`;
  return { p, size: n + 4 };
}

export function QrSvg({ text, label, className }: { text: string; label?: string; className?: string }) {
  const { p, size } = qrPath(text);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={className}
      shapeRendering="crispEdges"
      data-qr={text}
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={p} fill="#0f172a" />
    </svg>
  );
}

/* 두 갈래 — 색·꼬리표·말로 확실히 나눔 */
export type QrKind = "s" | "t";
export const KIND_TAG: Record<QrKind, string> = { s: "🎒 학생용", t: "🧑‍🏫 교사용 · 학생에게 보여 주지 마세요" };
export const KIND_TAG_CLS: Record<QrKind, string> = {
  s: "qr-tag bg-green-600 text-white",
  t: "qr-tag bg-orange-500 text-white",
};
export const KIND_BORDER: Record<QrKind, string> = { s: "qk-s border-green-600", t: "qk-t border-blue-900" };
