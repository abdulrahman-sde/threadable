import * as React from "react"
import { cn } from "@/lib/utils"

function SkeletonReveal({
  loading,
  skeleton,
  fill = false,
  className,
  children,
}: {
  loading: boolean
  skeleton: React.ReactNode
  fill?: boolean
  className?: string
  children: React.ReactNode
}) {
  const ref = React.useRef<HTMLDivElement>(null)
  const skeletonRef = React.useRef<HTMLDivElement>(null)

  React.useLayoutEffect(() => {
    const skel = ref.current
    const bones = skeletonRef.current
    if (!skel || !bones) return
    if (!loading) {
      bones.classList.remove("is-pulsing")
      skel.classList.add("is-revealed")
      return
    }
    skel.classList.add("is-resetting")
    skel.classList.remove("is-revealed")
    bones.classList.remove("is-pulsing")
    void bones.offsetWidth
    skel.classList.remove("is-resetting")
    bones.classList.add("is-pulsing")
  }, [loading])

  return (
    <div ref={ref} className={cn("t-skel", !fill && "flow", className)} aria-busy={loading}>
      <div
        ref={skeletonRef}
        className="t-skel-skeleton [--pulse-count:infinite]"
        aria-hidden="true"
      >
        {loading && skeleton}
      </div>
      <div className="t-skel-content">{children}</div>
    </div>
  )
}

export { SkeletonReveal }
