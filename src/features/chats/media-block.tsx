import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CloudDownload, Loader, Play } from "reicon-react";
import { FileIcon } from "@/components/ui/file-icon";
import { IconSwap } from "@/components/ui/icon-swap";
import { cssMs } from "@/lib/motion";
import { fileExtension } from "@/lib/file-types";
import { formatBytes, formatDuration } from "@/lib/format";
import { errorMessage, fileUrl } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import { openMedia, type Message } from "./api";
import { mediaKind } from "./message-kind";

const PICTURE_TYPES = [1, 11, 15];
const VIDEO_TYPE = 2;
const VOICE_TYPE = 3;
export const DOCUMENT_TYPE = 8;
const NOT_DOWNLOADED = "Not downloaded";

function details(m: Message): string {
  const media = m.media;
  if (!media) return "";
  return [
    media.seconds !== null ? formatDuration(media.seconds) : null,
    media.size !== null && m.waType !== VOICE_TYPE ? formatBytes(media.size) : null,
    media.path === null ? NOT_DOWNLOADED : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function useOpenMedia(id: number) {
  const [opening, setOpening] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const open = () => {
    if (opening) return;
    setOpening(true);
    const started = performance.now();
    openMedia(id)
      .catch((error) => toast.error(errorMessage(error)))
      .finally(() => {
        const left = cssMs("--open-feedback-min", 700) - (performance.now() - started);
        timer.current = setTimeout(() => setOpening(false), Math.max(0, left));
      });
  };
  return { opening, open };
}

const pressable =
  "cursor-pointer outline-none transition-opacity focus-visible:ring-[3px] focus-visible:ring-ring/50 active:opacity-75 aria-busy:cursor-progress";

const spinner = <Loader className="size-full animate-spin" />;

export function hasVisualMedia(m: Message): boolean {
  const visual = PICTURE_TYPES.includes(m.waType) || m.waType === VIDEO_TYPE;
  return visual && Boolean(m.media?.path ?? m.media?.thumb);
}

export function MediaBlock({ message: m, mine }: { message: Message; mine: boolean }) {
  const kind = mediaKind(m.waType);
  if (!kind) return null;
  const media = m.media;
  const onDisk = media?.path != null;
  const { opening, open } = useOpenMedia(m.id);
  const muted = mine ? "text-bubble-out-foreground/70" : "text-muted-foreground";
  const isPicture = PICTURE_TYPES.includes(m.waType);
  const isVideo = m.waType === VIDEO_TYPE;
  const picture = isPicture && media?.path ? media.path : media?.thumb;

  if ((isPicture || isVideo) && picture) {
    return (
      <button
        type="button"
        onClick={open}
        disabled={!onDisk}
        aria-busy={opening}
        aria-label={onDisk ? `Open ${kind.label.toLowerCase()}` : `${kind.label}, ${NOT_DOWNLOADED.toLowerCase()}`}
        className={cn(
          "relative mb-1.5 block w-full overflow-hidden rounded-control bg-black/20",
          onDisk ? pressable : "cursor-default outline-none",
        )}
      >
        <img
          src={fileUrl(picture)}
          alt=""
          loading="lazy"
          decoding="async"
          className={cn("block h-auto max-h-96 min-h-24 w-full object-contain", !(isPicture && onDisk) && "blur-[2px]")}
        />
        <span
          className={cn(
            "absolute inset-0 bg-black/35 transition-opacity",
            opening ? "opacity-100" : "opacity-0",
          )}
        />
        {(isVideo || opening) && (
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid size-10 place-items-center rounded-pill bg-black/50 text-white">
              <span className="size-5">
                <IconSwap showB={opening} a={<Play weight="Filled" className="size-5" />} b={spinner} />
              </span>
            </span>
          </span>
        )}
        {(isVideo || !onDisk) && details(m) && (
          <span className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-1 rounded-pill bg-black/55 px-2 py-0.5 text-[10.5px] text-white">
            {!onDisk && <CloudDownload className="size-3" />}
            {details(m)}
          </span>
        )}
      </button>
    );
  }

  const isDocument = m.waType === DOCUMENT_TYPE;
  const label = isDocument && m.text ? m.text : kind.label;
  const info = details(m);
  const row = (
    <>
      {!isDocument && (
        <span
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-control",
            mine ? "bg-white/25" : "bg-card text-muted-foreground dark:bg-white/12",
          )}
        >
          <span className="size-4">
            <IconSwap showB={opening} a={<kind.Icon className="size-4" />} b={spinner} />
          </span>
        </span>
      )}
      {isDocument ? (
        <span className="flex min-w-0 items-baseline gap-2 text-left">
          <span className="truncate text-[13px] font-medium">{label}</span>
          {info && <span className={cn("shrink-0 text-[11px]", muted)}>{info}</span>}
        </span>
      ) : (
        <span className="min-w-0 text-left">
          <span className={cn("block truncate text-[12.5px]", muted)}>{label}</span>
          {info && <span className={cn("block text-[10.5px]", muted)}>{info}</span>}
        </span>
      )}
    </>
  );

  const rowClass = cn("flex max-w-full items-center gap-2.5", m.text && !isDocument && "mb-1");
  return onDisk ? (
    <button
      type="button"
      onClick={open}
      aria-busy={opening}
      aria-label={`Open ${label}`}
      className={cn(rowClass, "rounded-control", pressable, opening && "opacity-75")}
    >
      {row}
    </button>
  ) : (
    <div className={rowClass}>{row}</div>
  );
}

export function DocumentIcon({ message: m, className }: { message: Message; className?: string }) {
  const media = m.media;
  const { opening, open } = useOpenMedia(m.id);
  const icon = <FileIcon ext={fileExtension(m.text, media?.path)} className="h-12 w-10" />;
  if (media?.path == null) return <span className={cn("relative shrink-0", className)}>{icon}</span>;
  return (
    <button
      type="button"
      aria-busy={opening}
      aria-label={`Open ${m.text ?? "document"}`}
      onClick={open}
      className={cn("relative shrink-0 rounded-control hover:opacity-90", pressable, className)}
    >
      <span className={cn("block transition-opacity", opening && "opacity-40")}>{icon}</span>
      <span
        className={cn(
          "absolute inset-0 grid place-items-center text-foreground transition-opacity",
          opening ? "opacity-100" : "opacity-0",
        )}
      >
        <span className="size-5">{spinner}</span>
      </span>
    </button>
  );
}
