import * as React from "react"
import { cssMs } from "@/lib/motion"
import { cn } from "@/lib/utils"

type Slot<T> = { key: string; value: T } | null
type Side = 0 | 1

function PageSwap<T>({
  pageKey,
  value,
  render,
  className,
}: {
  pageKey: string
  value: T
  render: (value: T) => React.ReactNode
  className?: string
}) {
  const [slots, setSlots] = React.useState<[Slot<T>, Slot<T>]>([{ key: pageKey, value }, null])
  const [shown, setShown] = React.useState<Side>(0)
  const other: Side = shown === 0 ? 1 : 0

  React.useEffect(() => {
    if (slots[shown]?.key === pageKey) return
    const target = other
    setSlots((s) => (target === 0 ? [{ key: pageKey, value }, s[1]] : [s[0], { key: pageKey, value }]))
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setShown(target))
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [pageKey])

  const stale = slots[shown]?.key === pageKey && slots[other] !== null

  React.useEffect(() => {
    if (!stale) return
    const timer = setTimeout(
      () => setSlots((s) => (other === 0 ? [null, s[1]] : [s[0], null])),
      cssMs("--page-fade-dur", 250),
    )
    return () => clearTimeout(timer)
  }, [stale, other])

  return (
    <div className={cn("t-page-slide", className)} data-page={shown + 1}>
      {slots.map((slot, i) =>
        slot ? (
          <div key={slot.key} className="t-page flex flex-col" data-page-id={i + 1} inert={i !== shown}>
            {render(slot.key === pageKey ? value : slot.value)}
          </div>
        ) : null,
      )}
    </div>
  )
}

export { PageSwap }
