import * as React from "react"
import { Tabs as TabsPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

function TabsList({
  className,
  fill = false,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & { fill?: boolean }) {
  const barRef = React.useRef<HTMLDivElement>(null)
  const pillRef = React.useRef<HTMLSpanElement>(null)

  React.useLayoutEffect(() => {
    const bar = barRef.current
    const pill = pillRef.current
    if (!bar || !pill) return

    const active = () =>
      bar.querySelector<HTMLElement>('.t-tab[aria-selected="true"]') ??
      bar.querySelector<HTMLElement>(".t-tab")
    const moveTo = (animate: boolean) => {
      const tab = active()
      if (!tab) return
      const place = () => {
        pill.style.transform = `translateX(${tab.offsetLeft}px)`
        pill.style.width = `${tab.offsetWidth}px`
      }
      if (animate) return place()
      const prev = pill.style.transition
      pill.style.transition = "none"
      place()
      void pill.offsetWidth
      pill.style.transition = prev
    }

    moveTo(false)
    const resize = new ResizeObserver(() => moveTo(false))
    resize.observe(bar)
    const select = new MutationObserver(() => moveTo(true))
    select.observe(bar, { subtree: true, attributeFilter: ["aria-selected"] })
    return () => {
      resize.disconnect()
      select.disconnect()
    }
  }, [])

  return (
    <TabsPrimitive.List
      ref={barRef}
      data-slot="tabs-list"
      className={cn("t-tabs", fill && "fill", className)}
      {...props}
    >
      <span ref={pillRef} className="t-tabs-pill" aria-hidden="true" />
      {children}
    </TabsPrimitive.List>
  )
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "t-tab whitespace-nowrap outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
