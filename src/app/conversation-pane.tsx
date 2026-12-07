import type { ReactNode } from "react";
import { Calendar, ChevronLeft, List, Search, Star } from "reicon-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { InitialsAvatar } from "@/components/ui/initials-avatar";
import { PageSwap } from "@/components/ui/page-swap";
import { TextSwap } from "@/components/ui/text-swap";
import { TooltipGroup } from "@/components/ui/tooltip-group";
import type { ChatSummary } from "@/features/chats/api";
import { Conversation } from "@/features/chats/conversation";
import type { Marks } from "@/features/marks/api";
import { cn } from "@/lib/utils";
import { PaneHeader } from "./pane-header";
import type { View } from "./view";

export type Focus = { messageId: number; seq: number } | null;

const countFormat = new Intl.NumberFormat();

export function ConversationPane({
  className,
  chat,
  focus,
  refreshKey,
  composer,
  onGo,
  onJump,
  onSearchChat,
  onStarred,
  onMarked,
}: {
  className?: string;
  chat: ChatSummary | null;
  focus: Focus;
  refreshKey: string;
  composer: ReactNode;
  onGo: (view: View) => void;
  onJump: (messageId: number) => void;
  onSearchChat: (chat: ChatSummary) => void;
  onStarred: (chat: ChatSummary) => void;
  onMarked: (marks: Marks) => void;
}) {

  return (
    <main
      className={cn(
        "doodle relative min-w-0 flex-1 flex-col overflow-hidden bg-card text-card-foreground",
        className,
      )}
    >
      <PaneHeader className="relative z-10 gap-3 bg-card/80 backdrop-blur max-md:pl-21">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back to chats"
          className="-ml-1 text-muted-foreground md:hidden"
          onClick={() => onGo("chats")}
        >
          <ChevronLeft className="size-[18px]" />
        </Button>
        {chat && <InitialsAvatar name={chat.name} group={chat.isGroup} photo={chat.avatar} className="size-9" />}
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[15px] font-medium tracking-tight">
            <TextSwap text={chat?.name ?? "No chat open"} className="max-w-full truncate align-top" />
          </div>
          <div className="mt-0.5 truncate text-[12px] text-muted-foreground">
            <TextSwap
              text={
                chat
                  ? `${countFormat.format(chat.messageCount)} ${chat.messageCount === 1 ? "message" : "messages"}`
                  : "Pick a chat to read it here"
              }
              className="max-w-full truncate align-top"
            />
          </div>
        </div>
        <TooltipGroup side="bottom" className="ml-auto gap-1.5">
          <IconButton label="Starred in this chat" disabled={!chat} onClick={() => chat && onStarred(chat)}>
            <Star className="size-[15px]" />
          </IconButton>
          <span className="mx-0.5 h-5 w-px self-center bg-border" />
          <IconButton label="Search this chat" disabled={!chat} onClick={() => chat && onSearchChat(chat)}>
            <Search className="size-[15px]" />
          </IconButton>
          <IconButton label="Results" className="xl:hidden" onClick={() => onGo("results")}>
            <List className="size-[15px]" />
          </IconButton>
          <IconButton label="Jump to date">
            <Calendar className="size-[15px]" />
          </IconButton>
        </TooltipGroup>
      </PaneHeader>

      <PageSwap
        className="min-h-0 flex-1"
        pageKey={chat ? `${chat.id}-${chat.synced}-${focus?.seq ?? 0}` : "none"}
        value={{ chat, focus }}
        render={(page) =>
          page.chat ? (
            <Conversation
              chat={page.chat}
              focusId={page.focus?.messageId ?? null}
              focusSeq={page.focus?.seq ?? 0}
              refreshKey={refreshKey}
              onJump={onJump}
              onMarked={onMarked}
            />
          ) : null
        }
      />

      <div className="relative z-10 shrink-0 px-3 pb-3 md:px-5 md:pb-4">
        {composer}
      </div>
    </main>
  );
}
