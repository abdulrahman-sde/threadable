import * as React from "react"
import { cn } from "@/lib/utils"

const format = (n: number) => n.toLocaleString("en-US")

function SubtleNumber({ value, className }: { value: number; className?: string }) {
  const ref = React.useRef<HTMLSpanElement>(null)
  const shown = React.useRef(value)

  React.useEffect(() => {
    const number = ref.current
    const before = shown.current
    if (!number || before === value) return
    const prev = format(before)
    const str = format(value)
    const sameLength = prev.length === str.length
    number.style.setProperty("--subtle-dir", value >= before ? "1" : "-1")
    number.setAttribute("aria-label", str)
    number.classList.remove("is-animating")
    number.replaceChildren()
    ;[...str].forEach((ch, i) => {
      if (sameLength && prev[i] === ch) {
        number.append(ch)
        return
      }
      const slot = document.createElement("span")
      slot.className = "t-subtle-slot"
      if (sameLength) {
        const old = document.createElement("span")
        old.className = "t-subtle-old"
        old.setAttribute("aria-hidden", "true")
        old.textContent = prev[i]
        slot.appendChild(old)
      }
      const fresh = document.createElement("span")
      fresh.className = "t-subtle-new"
      fresh.textContent = ch
      slot.appendChild(fresh)
      number.appendChild(slot)
    })
    shown.current = value
    void number.offsetHeight
    number.classList.add("is-animating")
  }, [value])

  return (
    <span ref={ref} className={cn("t-subtle-number", className)} aria-label={format(shown.current)}>
      {format(shown.current)}
    </span>
  )
}

export { SubtleNumber }
