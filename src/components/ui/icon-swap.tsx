import * as React from "react"

function IconSwap({
  showB,
  a,
  b,
}: {
  showB: boolean
  a: React.ReactNode
  b: React.ReactNode
}) {
  return (
    <span className="t-icon-swap" data-state={showB ? "b" : "a"}>
      <span className="t-icon" data-icon="a">{a}</span>
      <span className="t-icon" data-icon="b">{b}</span>
    </span>
  )
}

export { IconSwap }
