import * as React from "react"
import { cn } from "@/lib/utils"

const VISIBLE_MS = 3200

type Toast = { id: number; text: string; withCheck: boolean; action?: { label: string; onClick: () => void } }

function StatusToast({ toast, onClose, className }: { toast: Toast | null; onClose: () => void; className?: string }) {
  const [shown, setShown] = React.useState<Toast | null>(toast)
  const checkRef = React.useRef<HTMLSpanElement>(null)

  React.useEffect(() => {
    if (!toast) return
    setShown(toast)
    const check = checkRef.current
    if (check) {
      check.dataset.state = "out"
      void check.offsetWidth
      if (toast.withCheck) check.dataset.state = "in"
    }
    const timer = setTimeout(onClose, VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [toast, onClose])

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "t-toast pointer-events-none absolute top-[72px] left-1/2 z-40 -ml-[130px] flex w-[260px] items-center gap-2.5 rounded-surface border bg-popover px-3 py-2.5 text-popover-foreground",
        toast && "is-open",
        className
      )}
    >
      <span
        ref={checkRef}
        className={cn("t-success-check grid size-5 place-items-center text-success", !shown?.withCheck && "hidden")}
        data-state="out"
        aria-hidden="true"
      >
        <svg className="size-5" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 25l8 8 16-17" pathLength="20" />
        </svg>
      </span>
      <span className="text-[13px]">{shown?.text}</span>
      {shown?.action && (
        <button
          type="button"
          onClick={shown.action.onClick}
          className={cn(
            "ml-auto rounded-control px-2 py-1 text-[12px] font-medium text-primary hover:bg-accent",
            toast && "pointer-events-auto"
          )}
        >
          {shown.action.label}
        </button>
      )}
    </div>
  )
}

export { StatusToast, type Toast }
