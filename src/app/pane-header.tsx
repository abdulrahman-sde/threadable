import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PaneHeader({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div data-tauri-drag-region className={cn("flex h-[60px] shrink-0 items-center gap-2 border-b px-4", className)}>
      {children}
    </div>
  );
}
