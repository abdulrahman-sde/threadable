import * as React from "react"
import { Button } from "@/components/ui/button"

function IconButton({
  label,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "aria-label"> & { label: string }) {
  return (
    <Button
      variant="tool"
      size="icon-sm"
      aria-label={label}
      data-tooltip={label}
      {...props}
    />
  )
}

export { IconButton }
