import { useId } from "react";
import { fileType, type FileTone } from "@/lib/file-types";
import { cn } from "@/lib/utils";

const TONE_CLASS: Record<FileTone, string> = {
  pdf: "text-file-pdf",
  doc: "text-file-doc",
  sheet: "text-file-sheet",
  slides: "text-file-slides",
  archive: "text-file-archive",
  text: "text-file-text",
  code: "text-file-code",
  image: "text-file-image",
  audio: "text-file-audio",
  video: "text-file-video",
  other: "text-file-other",
};

type Stroke = "s" | "s2" | "f";

const GLYPHS: Record<FileTone, [string, Stroke][]> = {
  "pdf": [["M10 10.6h6.5", "s2"], ["M10 14.2h10", "s"], ["M10 17.2h10", "s"], ["M10 20.2h7", "s"]],
  "doc": [["M11.2 18.9l.7-2.7 6.3-6.3a1.45 1.45 0 0 1 2.05 2.05l-6.3 6.3Z", "s"], ["M16.6 11.5l2 2", "s"], ["M15.5 20.4h4.8", "s"]],
  "sheet": [["M11 10.2h9a1.4 1.4 0 0 1 1.4 1.4v7.4a1.4 1.4 0 0 1-1.4 1.4h-9a1.4 1.4 0 0 1-1.4-1.4v-7.4a1.4 1.4 0 0 1 1.4-1.4Z", "s"], ["M9.6 13.4h11.8M9.6 16.6h11.8M14 10.2v10.2", "s"]],
  "slides": [["M10.8 10h9.4a1.3 1.3 0 0 1 1.3 1.3v5.6a1.3 1.3 0 0 1-1.3 1.3h-9.4a1.3 1.3 0 0 1-1.3-1.3v-5.6a1.3 1.3 0 0 1 1.3-1.3Z", "s"], ["M15.5 18.2v2.2M13.2 20.6h4.6", "s"], ["M14.4 12.4v3.4l2.9-1.7Z", "f"]],
  "archive": [["M14.2 9.6h1.3M15.5 11h1.3M14.2 12.4h1.3M15.5 13.8h1.3", "s"], ["M14.4 15.6h2.2a.9.9 0 0 1 .9.9v2.6a.9.9 0 0 1-.9.9h-2.2a.9.9 0 0 1-.9-.9v-2.6a.9.9 0 0 1 .9-.9Z", "s"], ["M15.5 17.4v.9", "s"]],
  "text": [["M10 11h11M10 14h11M10 17h11M10 20h6.5", "s"]],
  "code": [["M13 12l-3 3.2 3 3.2M18 12l3 3.2-3 3.2M16.3 11l-1.6 8.4", "s"]],
  "image": [["M19 10.6a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3Z", "f"], ["M9.6 20l3.8-5.1a.6.6 0 0 1 .95 0l2.2 2.9 1.4-1.6a.6.6 0 0 1 .9 0l2.6 3.8Z", "f"]],
  "audio": [["M14.3 18.6V11.3l5.5-1.3v7", "s"], ["M12.4 16.8a1.9 1.9 0 1 0 0 3.8a1.9 1.9 0 1 0 0-3.8ZM17.9 15.2a1.9 1.9 0 1 0 0 3.8a1.9 1.9 0 1 0 0-3.8Z", "f"]],
  "video": [["M13.4 10.9v8.6a.8.8 0 0 0 1.2.7l6.5-4.3a.8.8 0 0 0 0-1.4l-6.5-4.3a.8.8 0 0 0-1.2.7Z", "f"]],
  "other": []
};

const PAGE =
  "M8.5 1h10.3c.8 0 1.56.32 2.12.88l6.2 6.2c.56.56.88 1.32.88 2.12V29a6 6 0 0 1-6 6H8.5a6 6 0 0 1-6-6V7a6 6 0 0 1 6-6Z";

export function FileIcon({ ext, className }: { ext: string | null; className?: string }) {
  const { tone, label } = fileType(ext);
  const id = `file${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="0 0 30 36" aria-hidden className={cn("h-9 w-7.5 shrink-0", TONE_CLASS[tone], className)}>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="white" stopOpacity="0.38" />
          <stop offset="0.55" stopColor="white" stopOpacity="0.06" />
          <stop offset="1" stopColor="black" stopOpacity="0.08" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="white" stopOpacity="0.7" />
          <stop offset="0.5" stopColor="white" stopOpacity="0.15" />
          <stop offset="1" stopColor="white" stopOpacity="0.3" />
        </linearGradient>
      </defs>
      <path d={PAGE} fill="currentColor" />
      <path d={PAGE} fill={`url(#${id}s)`} />
      <path d={PAGE} fill="none" stroke={`url(#${id}r)`} strokeWidth="0.7" />
      <path
        d="M19.5 1.2v5.3a3 3 0 0 0 3 3h5.3"
        fill="none"
        stroke="white"
        strokeOpacity="0.55"
        strokeWidth="1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g fillOpacity={0.95}>
        {GLYPHS[tone].map(([d, kind]) =>
          kind === "f" ? (
            <path key={d} d={d} fill="white" />
          ) : (
            <path
              key={d}
              d={d}
              fill="none"
              stroke="white"
              strokeWidth={kind === "s2" ? 1.9 : 1.25}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ),
        )}
      </g>
      <rect x="8.5" y="23.6" width="14" height="5.6" rx="2.8" fill="white" fillOpacity="0.22" />
      <text
        x="15.5"
        y="27.75"
        textAnchor="middle"
        fontSize={label.length > 4 ? 3.4 : label.length > 3 ? 3.8 : 4.2}
        fontWeight={500}
        letterSpacing="0.04em"
        fill="white"
        fontFamily="inherit"
      >
        {label}
      </text>
    </svg>
  );
}
