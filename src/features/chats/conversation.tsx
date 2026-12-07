import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";
import { ArrowDown } from "reicon-react";
import { IconButton } from "@/components/ui/icon-button";
import { IconSwap } from "@/components/ui/icon-swap";
import { InitialsAvatar } from "@/components/ui/initials-avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonReveal } from "@/components/ui/skeleton-reveal";
import { formatTime } from "@/lib/format";
import { StatusToast } from "@/components/ui/status-toast";
import type { MarkKind, Marks } from "@/features/marks/api";
import { MarkActions, MarkBadges } from "@/features/marks/mark-actions";
import { useMarks } from "@/features/marks/use-marks";
import { cn } from "@/lib/utils";
import type { ChatSummary, Message, Quote } from "./api";
import type { Item } from "./items";
import { DocumentIcon, DOCUMENT_TYPE, hasVisualMedia, MediaBlock } from "./media-block";
import { LinkedText } from "./linked-text";
import { DELETED_LABEL, mediaKind, previewText } from "./message-kind";
import { useConversation } from "./use-conversation";


export function Conversation({
  chat,
  focusId,
  focusSeq,
  refreshKey,
  onJump,
  onMarked,
}: {
  chat: ChatSummary;
  focusId: number | null;
  focusSeq: number;
  refreshKey: string;
  onJump: (messageId: number) => void;
  onMarked: (marks: Marks) => void;
}) {
  const { state, loadOlder, loadNewer, loadLatest, patch } = useConversation(chat.id, focusId, focusSeq, refreshKey);
  const changed = useCallback(
    (marks: Marks) => {
      patch(marks.messageId, { done: marks.done, starred: marks.starred });
      onMarked(marks);
    },
    [patch, onMarked],
  );
  const { toggle, toast, closeToast } = useMarks(changed);
  const list = useRef<VirtuosoHandle>(null);
  const [flash, setFlash] = useState<{ id: number; n: number } | null>(null);
  const [atBottom, setAtBottom] = useState(true);

  useEffect(() => {
    if (state.status === "ready" && state.focusId) {
      setFlash((f) => ({ id: state.focusId ?? 0, n: (f?.n ?? 0) + 1 }));
    }
  }, [state.openSeq]);

  const jump = (messageId: number) => {
    const index = state.items.findIndex((i) => i.kind === "message" && i.message.id === messageId);
    if (index < 0) return onJump(messageId);
    list.current?.scrollToIndex({ index, align: "center", behavior: "smooth" });
    setFlash((f) => ({ id: messageId, n: (f?.n ?? 0) + 1 }));
  };

  const loading = state.status === "loading" || state.status === "idle" || !chat.synced;
  if (!loading && state.status === "failed") {
    return <Centered text={state.error ?? "Couldn't load messages"} />;
  }
  if (!loading && state.items.length === 0) return <Centered text="No messages in this chat yet." />;

  const awayFromLatest = !loading && (!atBottom || state.hasNewer);
  const toLatest = () => {
    if (state.hasNewer) return loadLatest();
    list.current?.scrollToIndex({ index: "LAST", align: "end", behavior: "smooth" });
  };

  const focusIndex = state.focusId
    ? state.items.findIndex((i) => i.kind === "message" && i.message.id === state.focusId)
    : -1;

  return (
    <>
      <StatusToast toast={toast} onClose={closeToast} />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <SkeletonReveal loading={loading} skeleton={<MessagesSkeleton />} fill className="min-h-0 flex-1">
          {!loading && (
            <Virtuoso
              key={`${chat.id}-${state.openSeq}`}
              ref={list}
              className="scroll-thin h-full"
              data={state.items}
              firstItemIndex={state.firstItemIndex}
              initialTopMostItemIndex={
                focusIndex >= 0 ? { index: focusIndex, align: "center" } : state.items.length - 1
              }
              computeItemKey={(_, item) => item.key}
              startReached={() => void loadOlder()}
              endReached={() => state.hasNewer && void loadNewer()}
              atBottomStateChange={setAtBottom}
              atBottomThreshold={120}
              followOutput={(atBottom) => (atBottom && !state.hasNewer ? "smooth" : false)}
              increaseViewportBy={{ top: 600, bottom: 600 }}
              components={{ Header: () => <div className="h-4" />, Footer: () => <div className="h-4" /> }}
              itemContent={(_, item) => (
                <div className="px-3 md:px-6">
                  <Row
                    item={item}
                    chat={chat}
                    flash={flash && item.kind === "message" && item.message.id === flash.id ? flash.n : 0}
                    onQuote={jump}
                    onMark={(m, kind) => void toggle(m, kind)}
                  />
                </div>
              )}
            />
          )}
        </SkeletonReveal>
        <div inert={!awayFromLatest} className="absolute right-4 bottom-3 z-10 md:right-6">
          <IconSwap
            showB={awayFromLatest}
            a={<span />}
            b={
              <IconButton label="Latest messages" onClick={toLatest} className="size-9 rounded-pill border bg-card">
                <ArrowDown className="size-4" />
              </IconButton>
            }
          />
        </div>
      </div>
    </>
  );
}

function Row({
  item,
  chat,
  flash,
  onQuote,
  onMark,
}: {
  item: Item;
  chat: ChatSummary;
  flash: number;
  onQuote: (id: number) => void;
  onMark: (message: Message, kind: MarkKind) => void;
}) {
  if (item.kind === "day") {
    return (
      <div className="flex justify-center pt-6 pb-3">
        <span className="rounded-pill border bg-secondary px-3 py-1 text-[11.5px] font-medium text-secondary-foreground">
          {item.label}
        </span>
      </div>
    );
  }

  const m = item.message;
  const gap = item.first ? "pt-4" : "pt-1.5";

  if (m.isSystem) {
    return (
      <div className={cn("flex justify-center", gap)}>
        <span className="max-w-[85%] rounded-pill bg-secondary/60 px-3 py-1 text-center text-[11.5px] text-muted-foreground">
          {previewText(m)}
        </span>
      </div>
    );
  }

  const flashClass = flash ? "flash" : undefined;
  const actions = (
    <MarkActions done={m.done} starred={m.starred} onToggle={(kind) => onMark(m, kind)} />
  );

  const isDocument = m.waType === DOCUMENT_TYPE;
  const isVisual = hasVisualMedia(m);

  if (m.isMine) {
    return (
      <div key={flash} tabIndex={-1} className={cn("group outline-none", gap, flashClass)}>
        <div className="flex items-center justify-end gap-2">
          {actions}
          <DocumentStack message={m} mine className="max-w-[85%] md:max-w-[62%]">
          <div
            tabIndex={0}
            className={cn(
              "bubble min-w-18 max-w-[85%] rounded-bubble bg-bubble-out px-3.5 leading-relaxed text-bubble-out-foreground outline-none md:max-w-[62%]",
              isDocument ? "max-w-full py-1.5 md:max-w-full" : "py-2",
              isVisual && "w-72 px-2 pt-2",
              item.first && "rounded-tr-notch",
            )}
          >
            {m.quote && <QuoteBlock quote={m.quote} chat={chat} mine onClick={() => onQuote(m.quote?.id ?? 0)} />}
            <div className="flex flex-wrap items-end justify-end gap-x-2.5">
              <div className="min-w-0 max-w-full grow basis-auto"><Body message={m} mine /></div>
              <span className={cn("flex shrink-0 translate-y-1 items-center gap-1.5", isVisual && "pr-1.5 pb-0.5")}>
                <MarkBadges done={m.done} starred={m.starred} onBubble />
                <SentAt at={m.sentAt} mine />
              </span>
            </div>
          </div>
          </DocumentStack>
        </div>
      </div>
    );
  }

  const name = chat.isGroup ? (m.sender ?? "Unknown") : chat.name;
  return (
    <div key={flash} className={cn("group flex gap-2.5 outline-none", gap, flashClass)}>
      {item.first ? <InitialsAvatar name={name} photo={chat.isGroup ? m.avatar : chat.avatar} className="size-8 text-[11px]" /> : <span className="w-8 shrink-0" />}
      <div className="min-w-0 flex-1">
        {item.first && <div className="mb-1 text-[12px] font-medium">{name}</div>}
        <div className="flex items-center gap-2">
          <DocumentStack message={m} className="max-w-[90%] md:max-w-[68%]">
          <div
            tabIndex={0}
            className={cn(
              "bubble w-fit min-w-18 max-w-[90%] rounded-bubble bg-bubble-in px-3.5 leading-relaxed text-bubble-in-foreground transition-opacity outline-none md:max-w-[68%]",
              isDocument ? "max-w-full py-1.5 md:max-w-full" : "py-2",
              isVisual && "w-72 px-2 pt-2",
              item.first && "rounded-tl-notch",
              m.done && "opacity-70",
            )}
          >
            {m.quote && <QuoteBlock quote={m.quote} chat={chat} onClick={() => onQuote(m.quote?.id ?? 0)} />}
            <div className="flex flex-wrap items-end justify-end gap-x-2.5">
              <div className="min-w-0 max-w-full grow basis-auto"><Body message={m} /></div>
              <span className={cn("flex shrink-0 translate-y-1 items-center gap-1.5", isVisual && "pr-1.5 pb-0.5")}>
                <MarkBadges done={m.done} starred={m.starred} />
                <SentAt at={m.sentAt} />
              </span>
            </div>
          </div>
          </DocumentStack>
          {actions}
        </div>
      </div>
    </div>
  );
}

function DocumentStack({
  message: m,
  mine = false,
  className,
  children,
}: {
  message: Message;
  mine?: boolean;
  className?: string;
  children: ReactNode;
}) {
  if (m.waType !== DOCUMENT_TYPE) return children;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", mine ? "items-end" : "items-start", className)}>
      <DocumentIcon message={m} className={mine ? "mr-2" : "ml-2"} />
      {children}
    </div>
  );
}

function SentAt({ at, mine = false }: { at: number; mine?: boolean }) {
  return (
    <span className={cn("text-[10px] tabular-nums", mine ? "text-bubble-out-foreground/60" : "text-muted-foreground/70")}>
      {formatTime(at)}
    </span>
  );
}

function Body({ message: m, mine = false }: { message: Message; mine?: boolean }) {
  const kind = mediaKind(m.waType);
  const muted = mine ? "text-bubble-out-foreground/70" : "text-muted-foreground";
  const showText = m.text && m.waType !== DOCUMENT_TYPE;
  return (
    <>
      <MediaBlock message={m} mine={mine} />
      {showText && (
        <p className={cn("break-words whitespace-pre-wrap", hasVisualMedia(m) && "px-1.5")}>
          <LinkedText text={m.text ?? ""} mine={mine} />
        </p>
      )}
      {!m.text && !kind && !m.deletedInWa && <p className={cn("italic", muted)}>Message</p>}
      {m.deletedInWa && <p className={cn("mt-0.5 text-[11px] italic", muted)}>{DELETED_LABEL}</p>}
    </>
  );
}

function QuoteBlock({
  quote,
  chat,
  mine = false,
  onClick,
}: {
  quote: Quote;
  chat: ChatSummary;
  mine?: boolean;
  onClick: () => void;
}) {
  const who = quote.isMine ? "You" : chat.isGroup ? (quote.sender ?? "Unknown") : chat.name;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "mb-1.5 block w-full cursor-pointer rounded-control border-l-[3px] px-2.5 py-1.5 text-left text-[12px] transition-colors",
        mine
          ? "border-bubble-out-foreground bg-white/25 hover:bg-white/30"
          : "border-primary bg-card hover:bg-card/80 dark:bg-white/12 dark:hover:bg-white/16",
      )}
    >
      <span className={cn("block font-semibold", mine ? "text-bubble-out-foreground" : "text-primary")}>{who}</span>
      <span className={cn("line-clamp-2", mine ? "text-bubble-out-foreground/80" : "text-muted-foreground")}>
        {previewText({ ...quote, deletedInWa: false })}
      </span>
    </button>
  );
}

function MessagesSkeleton() {
  return (
    <div aria-label="Loading messages" className="relative min-h-0 flex-1 space-y-4 overflow-hidden px-3 py-4 md:px-6">
      {[
        "w-2/5",
        "ml-auto w-1/3",
        "w-1/2",
        "w-1/4",
        "ml-auto w-2/5",
        "w-1/3",
      ].map((width, i) => (
        <Skeleton key={i} className={cn("h-10 rounded-bubble", width)} />
      ))}
    </div>
  );
}

function Centered({ text }: { text: string }) {
  return (
    <div className="relative grid min-h-0 flex-1 place-items-center px-6 text-center text-[12.5px] text-muted-foreground">
      {text}
    </div>
  );
}
