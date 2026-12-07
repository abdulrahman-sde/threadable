import * as React from "react"
import { cssMs } from "@/lib/motion"
import { cn } from "@/lib/utils"

function TextSwap({ text, className }: { text: string; className?: string }) {
  const ref = React.useRef<HTMLSpanElement>(null)
  const shown = React.useRef(text)

  React.useEffect(() => {
    const el = ref.current
    if (!el) return
    if (shown.current === text) {
      el.classList.remove("is-exit")
      return
    }
    el.classList.add("is-exit")
    const timer = setTimeout(() => {
      shown.current = text
      el.textContent = text
      el.classList.remove("is-exit")
      el.classList.add("is-enter-start")
      void el.offsetHeight
      el.classList.remove("is-enter-start")
    }, cssMs("--text-swap-dur", 150))
    return () => clearTimeout(timer)
  }, [text])

  return (
    <span ref={ref} className={cn("t-text-swap", className)}>
      {shown.current}
    </span>
  )
}

export { TextSwap }
