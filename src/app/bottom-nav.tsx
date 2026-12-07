import type { ComponentType } from "react";
import { Message, MessageText, Search } from "reicon-react";
import { cn } from "@/lib/utils";
import type { View } from "./view";

const TABS: { view: View; label: string; Icon: ComponentType<{ className?: string }> }[] = [
  { view: "chats", label: "Chats", Icon: MessageText },
  { view: "chat", label: "Conversation", Icon: Message },
  { view: "results", label: "Results", Icon: Search },
];

export function BottomNav({ view, onGo }: { view: View; onGo: (view: View) => void }) {
  return (
    <nav className="grid shrink-0 grid-cols-3 border-t bg-background px-2 pt-1.5 pb-[max(.5rem,env(safe-area-inset-bottom))] text-[11px] md:hidden">
      {TABS.map(({ view: target, label, Icon }) => (
        <button
          key={target}
          type="button"
          onClick={() => onGo(target)}
          aria-current={view === target ? "page" : undefined}
          className={cn(
            "flex flex-col items-center gap-0.5 rounded-control py-1",
            view === target ? "text-primary" : "text-muted-foreground",
          )}
        >
          <Icon className="size-5" />
          {label}
        </button>
      ))}
    </nav>
  );
}
