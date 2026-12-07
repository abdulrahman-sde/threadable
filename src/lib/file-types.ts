export type FileTone =
  | "pdf"
  | "doc"
  | "sheet"
  | "slides"
  | "archive"
  | "text"
  | "code"
  | "image"
  | "audio"
  | "video"
  | "other";

const TONES: Record<Exclude<FileTone, "other">, string[]> = {
  pdf: ["pdf"],
  doc: ["doc", "docx", "rtf", "odt", "pages"],
  sheet: ["xls", "xlsx", "xlsm", "csv", "tsv", "ods", "numbers"],
  slides: ["ppt", "pptx", "odp", "key"],
  archive: ["zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz"],
  text: ["txt", "md", "markdown", "log", "rtfd"],
  code: ["json", "xml", "html", "htm", "css", "js", "ts", "tsx", "jsx", "py", "sql", "yaml", "yml", "sh", "java", "kt", "swift", "go", "rs", "php", "rb", "c", "cpp", "h"],
  image: ["png", "jpg", "jpeg", "gif", "webp", "heic", "svg", "bmp", "tiff", "psd", "ai", "fig", "sketch"],
  audio: ["mp3", "m4a", "wav", "aac", "ogg", "opus", "flac"],
  video: ["mp4", "mov", "m4v", "avi", "mkv", "webm"],
};

const LABELS: Record<string, string> = {
  markdown: "MD",
  numbers: "NUM",
  pages: "PAGES",
  jpeg: "JPG",
  htm: "HTML",
  yaml: "YML",
};

const BY_EXTENSION = new Map<string, FileTone>(
  Object.entries(TONES).flatMap(([tone, exts]) => exts.map((ext) => [ext, tone as FileTone])),
);

export function fileExtension(...names: (string | null | undefined)[]): string | null {
  for (const name of names) {
    const match = name?.trim().match(/\.([a-z0-9]{1,8})$/i);
    if (match) return match[1].toLowerCase();
  }
  return null;
}

export function fileType(ext: string | null): { tone: FileTone; label: string } {
  if (!ext) return { tone: "other", label: "FILE" };
  return { tone: BY_EXTENSION.get(ext) ?? "other", label: LABELS[ext] ?? ext.slice(0, 4).toUpperCase() };
}
