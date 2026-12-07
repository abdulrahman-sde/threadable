import * as React from "react"
import { Users } from "reicon-react"
import { fileUrl } from "@/lib/tauri"
import { cn } from "@/lib/utils"

function initials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words
  return letters.map((w) => w[0]?.toUpperCase() ?? "").join("") || "?"
}

function InitialsAvatar({
  name,
  group = false,
  photo = null,
  className,
}: {
  name: string
  group?: boolean
  photo?: string | null
  className?: string
}) {
  const [broken, setBroken] = React.useState<string | null>(null)
  const showPhoto = photo !== null && broken !== photo
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-10 shrink-0 place-items-center overflow-hidden rounded-pill bg-secondary text-[12px] font-medium text-secondary-foreground ring-1 ring-border",
        className
      )}
    >
      {showPhoto ? (
        <img
          src={fileUrl(photo)}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setBroken(photo)}
          className="size-full rounded-pill object-cover"
        />
      ) : group ? (
        <Users className="size-1/2" />
      ) : (
        initials(name)
      )}
    </span>
  )
}

export { InitialsAvatar }
