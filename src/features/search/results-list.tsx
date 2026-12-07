import { Fragment } from "react";
import { Check, Danger, MessageSearch, SearchStatus } from "reicon-react";
import type { ComponentType } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonReveal } from "@/components/ui/skeleton-reveal";
import { formatDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MARK_END, MARK_START, type SearchHit } from "./api";
import type { ResultsLoad } from "./use-search";

function Snippet({ text }: { text: string }) {
  const parts = text.split(MARK_START);
  return (
    <>
      {parts.map((part, i) => {
        if (i === 0) return <Fragment key={i}>{part}</Fragment>;
        const [hit, rest = ""] = part.split(MARK_END);
        return (
          <Fragment key={i}>
            <mark>{hit}</mark>
            {rest}
          </Fragment>
        );
      })}
    </>
  );
}

export function ResultsList({
  results,
  query,
  emptyHint,
  activeId,
  onOpen,
}: {
  results: ResultsLoad;
  query: string;
  emptyHint: string;
  activeId: number | null;
  onOpen: (hit: SearchHit) => void;
}) {
  if (results.kind === "idle") return <EmptyState Icon={MessageSearch} title="Find anything" hint={emptyHint} />;
  if (results.kind === "failed") return <EmptyState Icon={Danger} title="Search didn't work" hint={results.message} />;

  const hits = results.kind === "loaded" ? results.hits : results.previous;
  const loading = results.kind === "loading";
  if (!loading && hits.length === 0) {
    return query ? (
      <EmptyState Icon={SearchStatus} title="No results" hint={`Nothing matches “${query}”. Try other words.`} />
    ) : (
      <EmptyState Icon={MessageSearch} title="Nothing here yet" hint={emptyHint} />
    );
  }

  return (
    <SkeletonReveal loading={loading} skeleton={<ResultsSkeleton />} className="min-h-full">
      <ul>
          {hits.map((hit, i) => {
            const active = hit.messageId === activeId;
            const prevActive = i > 0 && hits[i - 1].messageId === activeId;
            return (
              <li key={hit.messageId}>
                {i > 0 && !active && !prevActive && <div aria-hidden="true" className="mx-3 h-px bg-border" />}
                <button
                  type="button"
                  onClick={() => onOpen(hit)}
                  className={cn(
                    "block w-full rounded-item px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "hover:bg-accent/60",
                  )}
                >
                  <span className="line-clamp-2 text-[12.5px] leading-[1.6] text-foreground/85">
                    {hit.isMine && <span className="text-muted-foreground">You: </span>}
                    <Snippet text={hit.snippet} />
                  </span>
                  <span className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="truncate">{hit.chatName}</span>
                    <span>·</span>
                    <span className="shrink-0">{formatDay(hit.sentAt)}</span>
                    {hit.done && (
                      <span className="ml-1 inline-flex shrink-0 items-center gap-1 text-success">
                        <Check className="size-3" />
                        Done
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
    </SkeletonReveal>
  );
}

function ResultsSkeleton() {
  return (
    <div>
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="rounded-item px-3 py-2.5">
          <Skeleton className="h-2.5 w-1/3 rounded-pill" />
          <Skeleton className="mt-2.5 h-2.5 w-full rounded-pill" />
          <Skeleton className="mt-1.5 h-2.5 w-4/5 rounded-pill" />
        </div>
      ))}
    </div>
  );
}

function EmptyState({
  Icon,
  title,
  hint,
}: {
  Icon: ComponentType<{ className?: string }>;
  title: string;
  hint: string;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 px-6 pb-10 text-center">
      <span className="mb-2 grid size-11 place-items-center rounded-control bg-secondary text-muted-foreground">
        <Icon className="size-5" />
      </span>
      <p className="text-[13px] font-medium text-foreground">{title}</p>
      <p className="max-w-60 text-[12px] leading-relaxed text-muted-foreground">{hint}</p>
    </div>
  );
}
