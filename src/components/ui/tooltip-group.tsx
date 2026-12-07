import * as React from "react"
import { createPortal } from "react-dom"
import { cn } from "@/lib/utils"

function TooltipGroup({
  side = "top",
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & { side?: "top" | "bottom" }) {
  const groupRef = React.useRef<HTMLDivElement>(null)
  const layerRef = React.useRef<HTMLDivElement>(null)
  const tipRef = React.useRef<HTMLSpanElement>(null)
  const textRef = React.useRef<HTMLSpanElement>(null)

  React.useEffect(() => {
    const group = groupRef.current
    const layer = layerRef.current
    const tip = tipRef.current
    const text = textRef.current
    if (!group || !layer || !tip || !text) return

    const hide = () => {
      tip.dataset.show = "false"
      tip.setAttribute("aria-hidden", "true")
    }
    const place = (trigger: HTMLElement) => {
      if (trigger.offsetParent === null) return
      const showing = tip.dataset.show === "true"
      text.textContent = trigger.dataset.tooltip ?? ""
      const cs = getComputedStyle(tip)
      const width = Math.ceil(
        text.scrollWidth + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 2
      )
      const gr = group.getBoundingClientRect()
      const r = trigger.getBoundingClientRect()
      layer.style.left = `${gr.left}px`
      layer.style.top = `${gr.top}px`
      layer.style.width = `${gr.width}px`
      layer.style.height = `${gr.height}px`
      const edge = 8
      const centred = r.left + r.width / 2 - width / 2
      const x =
        Math.min(Math.max(centred, edge), window.innerWidth - width - edge) - gr.left
      if (!showing) {
        tip.style.transition = "none"
        tip.style.width = `${width}px`
        tip.style.setProperty("--tt-x", `${x}px`)
        void tip.offsetWidth
        tip.style.transition = ""
      } else {
        tip.style.width = `${width}px`
        tip.style.setProperty("--tt-x", `${x}px`)
      }
      tip.dataset.show = "true"
      tip.setAttribute("aria-hidden", "false")
    }
    const trigger = (e: Event) =>
      e.target instanceof Element
        ? e.target.closest<HTMLElement>("[data-tooltip]")
        : null
    const onEnter = (e: Event) => {
      const t = trigger(e)
      if (t && group.contains(t)) place(t)
    }

    group.addEventListener("pointerover", onEnter)
    group.addEventListener("focusin", onEnter)
    group.addEventListener("focusout", hide)
    group.addEventListener("pointerleave", hide)
    return () => {
      group.removeEventListener("pointerover", onEnter)
      group.removeEventListener("focusin", onEnter)
      group.removeEventListener("focusout", hide)
      group.removeEventListener("pointerleave", hide)
    }
  }, [])

  return (
    <div
      ref={groupRef}
      data-side={side}
      className={cn("t-tt-group", className)}
      {...props}
    >
      {children}
      {createPortal(
        <div
          ref={layerRef}
          data-side={side}
          className="t-tt-group pointer-events-none z-50"
          style={{ position: "fixed" }}
        >
          <span ref={tipRef} className="t-tt" role="tooltip" aria-hidden="true" data-show="false">
            <span ref={textRef} className="t-tt-text" />
          </span>
        </div>,
        document.body
      )}
    </div>
  )
}

export { TooltipGroup }
