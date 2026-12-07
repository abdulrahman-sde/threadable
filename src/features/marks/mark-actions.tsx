import { CheckCircle, Star } from "reicon-react";
import { IconButton } from "@/components/ui/icon-button";
import { IconSwap } from "@/components/ui/icon-swap";
import { TooltipGroup } from "@/components/ui/tooltip-group";
import { cn } from "@/lib/utils";
import type { MarkKind } from "./api";

export function MarkActions({
  done,
  starred,
  onToggle,
}: {
  done: boolean;
  starred: boolean;
  onToggle: (kind: MarkKind) => void;
}) {
  return (
    <TooltipGroup className="shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
      <IconButton
        label={done ? "Undo done" : "Mark done"}
        aria-pressed={done}
        onClick={() => onToggle("done")}
        className={cn("size-6", done ? "text-success hover:text-success" : "")}
      >
        <IconSwap
          showB={done}
          a={<CheckCircle className="size-3.5" />}
          b={<CheckCircle weight="Filled" className="size-3.5" />}
        />
      </IconButton>
      <IconButton
        label={starred ? "Unstar" : "Star"}
        aria-pressed={starred}
        onClick={() => onToggle("star")}
        className={cn("size-6", starred ? "text-warning hover:text-warning" : "")}
      >
        <IconSwap showB={starred} a={<Star className="size-3.5" />} b={<Star weight="Filled" className="size-3.5" />} />
      </IconButton>
    </TooltipGroup>
  );
}

export function MarkBadges({ done, starred, onBubble = false }: { done: boolean; starred: boolean; onBubble?: boolean }) {
  if (!done && !starred) return null;
  return (
    <span className="inline-flex items-center gap-1.5">
      {done && (
        <span
          className={cn(
            "inline-flex items-center gap-0.5 rounded-pill px-1.5 py-px text-[10.5px] font-medium",
            onBubble ? "bg-black/15 text-bubble-out-foreground" : "bg-secondary text-success",
          )}
        >
          <CheckCircle weight="Filled" className="size-2.5" />
          Done
        </span>
      )}
      {starred && <Star weight="Filled" className={cn("size-3", onBubble ? "text-bubble-out-foreground" : "text-warning")} />}
    </span>
  );
}
