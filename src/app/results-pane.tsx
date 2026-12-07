import { X } from "reicon-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipGroup } from "@/components/ui/tooltip-group";
import type { ResultFilter, SearchHit } from "@/features/search/api";
import { ResultsList } from "@/features/search/results-list";
import type { Search } from "@/features/search/use-search";
import { cn } from "@/lib/utils";
import { PaneHeader } from "./pane-header";
import type { View } from "./view";

export function ResultsPane({
  className,
  search,
  activeId,
  onGo,
  onOpen,
}: {
  className?: string;
  search: Search;
  activeId: number | null;
  onGo: (view: View) => void;
  onOpen: (hit: SearchHit) => void;
}) {
  const count = search.results.kind === "loaded" ? search.results.hits.length : null;

  return (
    <aside
      className={cn(
        "min-w-0 flex-1 flex-col overflow-hidden bg-card text-card-foreground md:border-l xl:w-[340px] xl:flex-none",
        className,
      )}
    >
      <PaneHeader className="max-md:pl-21">
        <h2 className="text-[15px] font-medium tracking-tight">Results</h2>
        {count !== null && (
          <span className="rounded-pill bg-secondary px-1.5 py-px text-[11px] text-muted-foreground">
            {count}
          </span>
        )}
        <TooltipGroup side="bottom" className="ml-auto">
          <IconButton label="Close" className="xl:hidden" onClick={() => onGo("chat")}>
            <X className="size-[15px]" />
          </IconButton>
        </TooltipGroup>
      </PaneHeader>
      <div className="shrink-0 space-y-2 px-4 pt-3 pb-1">
        <Tabs value={search.filter} onValueChange={(v) => search.setFilter(v as ResultFilter)}>
          <TabsList fill>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="done">Done</TabsTrigger>
            <TabsTrigger value="starred">Starred</TabsTrigger>
          </TabsList>
        </Tabs>
        {search.results.kind === "loaded" && search.results.corrected && (
          <p className="truncate text-[12px] text-muted-foreground">
            Showing results for <span className="text-foreground">{search.results.corrected}</span>
          </p>
        )}
        {search.scope && (
          <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
            <span className="min-w-0 truncate">
              In <span className="text-foreground">{search.scope.chatName}</span>
            </span>
            <Button
              variant="ghost"
              size="xs"
              className="ml-auto shrink-0 text-muted-foreground"
              onClick={() => search.setScope(null)}
            >
              All chats
            </Button>
          </div>
        )}
      </div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        <ResultsList
          results={search.results}
          query={search.query}
          emptyHint="Search or ask to see results here."
          activeId={activeId}
          onOpen={onOpen}
        />
      </div>
    </aside>
  );
}
