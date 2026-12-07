import { toast } from "sonner";
import { splitLinks } from "@/lib/links";
import { errorMessage, openLink } from "@/lib/tauri";
import { cn } from "@/lib/utils";

export function LinkedText({ text, mine = false }: { text: string; mine?: boolean }) {
  return splitLinks(text).map((part, i) =>
    part.href ? (
      <a
        key={i}
        href={part.href}
        onClick={(event) => {
          event.preventDefault();
          openLink(part.href ?? "").catch((error) => toast.error(errorMessage(error)));
        }}
        className={cn(
          "cursor-pointer break-all underline active:opacity-70 decoration-1 underline-offset-2 transition-colors outline-none focus-visible:rounded-control focus-visible:ring-[3px] focus-visible:ring-ring/50",
          mine
            ? "font-medium text-bubble-out-foreground decoration-bubble-out-foreground/60 hover:decoration-bubble-out-foreground"
            : "font-medium text-link decoration-link/45 hover:decoration-link",
        )}
      >
        {part.text}
      </a>
    ) : (
      part.text
    ),
  );
}
