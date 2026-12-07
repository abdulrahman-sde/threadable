import { TextSwap } from "@/components/ui/text-swap";
import { cn } from "@/lib/utils";

export type StatusTone = "ok" | "busy" | "wait" | "problem";

export function StatusLine({ text, tone, detail }: { text: string; tone: StatusTone; detail?: string }) {
  return (
    <span
      className={cn(
        "flex min-w-0 flex-1 items-center text-[12px]",
        tone === "problem" ? "text-destructive" : "text-muted-foreground",
      )}
      data-tooltip={detail ? `${text}. ${detail}` : text}
      role="status"
    >
      <TextSwap text={text} className="max-w-full min-w-0 truncate" />
    </span>
  );
}
