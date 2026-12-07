import { Fragment, useMemo, useState } from "react";
import { More, Thumbtack } from "reicon-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InitialsAvatar } from "@/components/ui/initials-avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDay, formatTime } from "@/lib/format";
import { errorMessage } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import { setChatPinned, type ChatSummary } from "./api";
import { previewText } from "./message-kind";
import type { ChatsLoad } from "./use-chats";

export type ChatFilter = "all" | "client" | "team";


function when(unixSeconds: number): string {
  const day = formatDay(unixSeconds);
  return day === "Today" ? formatTime(unixSeconds) : day;
}

export function ChatList({
  load,
  filter,
  query,
  selectedId,
  onSelect,
  onChanged,
}: {
  load: ChatsLoad;
  filter: ChatFilter;
  query: string;
  selectedId: number | null;
  onSelect: (chat: ChatSummary) => void;
  onChanged: () => void;
}) {
  const visible = useMemo(() => {
    if (load.kind !== "loaded") return [];
    const q = query.trim().toLowerCase();
    return load.chats.filter(
      (c) => (filter === "all" || c.kind === filter) && (!q || c.name.toLowerCase().includes(q)),
    );
  }, [load, filter, query]);

  if (load.kind === "loading") return <ListSkeleton rows={4} />;
  if (load.kind === "failed") return <Empty text={load.message} />;
  if (load.chats.length === 0) return <Empty text="No chats yet. Choose chats with +." />;
  if (visible.length === 0) {
    return <Empty text={query ? "No chats match." : `No ${filter} chats. Tag chats with +.`} />;
  }

  const togglePin = (chat: ChatSummary) =>
    setChatPinned(chat.id, !chat.pinned)
      .then(onChanged)
      .catch((error) => toast.error(errorMessage(error)));

  return (
    <ul>
      {visible.map((chat, i) => (
        <Fragment key={chat.id}>
          {i > 0 && visible[i - 1].pinned && !chat.pinned && !query && (
            <li aria-hidden="true" className="mx-3 my-2 h-px bg-border" />
          )}
          <ChatRow
            chat={chat}
            selected={chat.id === selectedId}
            onSelect={() => onSelect(chat)}
            onTogglePin={() => void togglePin(chat)}
          />
        </Fragment>
      ))}
    </ul>
  );
}

function ChatRow({
  chat,
  selected,
  onSelect,
  onTogglePin,
}: {
  chat: ChatSummary;
  selected: boolean;
  onSelect: () => void;
  onTogglePin: () => void;
}) {
  const last = chat.last;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const swap = hovered || focused || menuOpen ? "b" : "a";
  const preview = last
    ? `${last.isMine ? "You: " : chat.isGroup && last.sender ? `${last.sender}: ` : ""}${previewText(last)}`
    : "No messages yet";

  return (
    <li
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={(e) => setFocused(e.target.matches(":focus-visible"))}
      onBlur={() => setFocused(false)}
      className={cn(
        "group relative flex items-center rounded-item transition-colors",
        selected ? "bg-sidebar-accent text-sidebar-accent-foreground" : "hover:bg-accent/60",
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-item px-3 py-2.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <InitialsAvatar name={chat.name} group={chat.isGroup} photo={chat.avatar} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="truncate text-[13.5px] font-medium">{chat.name}</span>
            {last && (
              <span className="t-icon-swap ml-auto shrink-0 text-[11px] text-muted-foreground/70" data-state={swap}>
                <span className="t-icon" data-icon="a">
                  {when(last.sentAt)}
                </span>
              </span>
            )}
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            {chat.synced ? (
              <span className="truncate text-[12.5px] text-muted-foreground">{preview}</span>
            ) : (
              <Skeleton className="h-2.5 w-2/3 rounded-pill" aria-label="Copying messages" />
            )}
            <span className="ml-auto flex shrink-0 items-center gap-1.5">
              {chat.pinned && <Thumbtack className="size-3.5 text-muted-foreground" aria-label="Pinned" />}
              {chat.unread > 0 && (
                <span className="grid h-[18px] min-w-[18px] place-items-center rounded-pill bg-primary px-1 text-[10.5px] font-medium text-primary-foreground">
                  {chat.unread}
                </span>
              )}
            </span>
          </span>
        </span>
      </button>
      <DropdownMenu onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`More for ${chat.name}`}
            className={cn("absolute top-1.5 right-1.5 text-muted-foreground", swap === "a" && "pointer-events-none")}
          >
            <span className="t-icon-swap" data-state={swap}>
              <span className="t-icon" data-icon="b">
                <More className="size-4 [&_g]:fill-current" />
              </span>
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onTogglePin}>
            <Thumbtack className="size-4" />
            {chat.pinned ? "Unpin chat" : "Pin chat"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-label="Loading chats" className="space-y-1">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-3 py-2.5">
          <Skeleton className="size-10 rounded-pill" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-2.5 w-1/2 rounded-pill" />
            <Skeleton className="h-2.5 w-3/4 rounded-pill" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="grid h-full place-items-center px-4 text-center text-[12.5px] text-muted-foreground">{text}</p>
  );
}
