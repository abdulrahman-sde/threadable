import * as React from "react"
import { TextSwap } from "@/components/ui/text-swap"
import { usePresence } from "@/lib/motion"
import { cn } from "@/lib/utils"

export type Progress = {
  title: string
  count?: React.ReactNode
  done?: number
  total?: number
  hint?: string
}

function ProgressPanel({ progress, className }: { progress: Progress | null; className?: string }) {
  const last = React.useRef<Progress | null>(progress)
  if (progress) last.current = progress
  const phase = usePresence(progress !== null, "--panel-close-dur", 350)
  const shown = last.current
  if (phase === "closed" || !shown) return null

  const fraction =
    shown.done !== undefined && shown.total ? Math.min(1, Math.max(0, shown.done / shown.total)) : null

  return (
    <div
      className={cn("t-panel-slide", className)}
      data-open={phase === "open" ? "true" : "false"}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
        <TextSwap text={shown.title} className="min-w-0 truncate font-medium" />
        {shown.count && <span className="shrink-0 text-[12px] text-muted-foreground">{shown.count}</span>}
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-pill bg-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={fraction === null ? undefined : Math.round(fraction * 100)}
      >
        <div
          className={cn("h-full rounded-pill bg-primary", fraction === null && "w-full animate-pulse opacity-40")}
          style={fraction === null ? undefined : { width: `${fraction * 100}%` }}
        />
      </div>
      {shown.hint && <p className="mt-2 text-[11.5px] leading-snug text-muted-foreground">{shown.hint}</p>}
    </div>
  )
}

export { ProgressPanel }
