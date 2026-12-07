import { ArrowUp, Loader } from "reicon-react";
import { Button } from "@/components/ui/button";
import { IconSwap } from "@/components/ui/icon-swap";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Mode, Search } from "./use-search";

export function Composer({ search, onSubmitted }: { search: Search; onSubmitted: () => void }) {
  const searching = search.busy;
  return (
    <form
      className="mx-auto flex max-w-2xl items-center gap-2 rounded-field border bg-background p-1 backdrop-blur-md dark:bg-input/30"
      onSubmit={(e) => {
        e.preventDefault();
        search.submit();
        onSubmitted();
      }}
    >
      <Tabs value={search.mode} onValueChange={(v) => search.setMode(v as Mode)} className="shrink-0">
        <TabsList className="[--tabs-radius:var(--radius-control)]">
          <TabsTrigger value="ask">Ask</TabsTrigger>
          <TabsTrigger value="search">Search</TabsTrigger>
        </TabsList>
      </Tabs>
      <input
        type="search"
        aria-label={search.mode === "ask" ? "Ask your chats" : "Search your chats"}
        placeholder={search.scope ? `Search in ${search.scope.chatName}…` : "Ask or search your chats…"}
        value={search.text}
        onChange={(e) => search.setText(e.target.value)}
        className="block min-w-0 flex-1 bg-transparent px-1 py-2 text-[13px] outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
      />
      <Button
        type="submit"
        variant="gradient"
        size="icon-sm"
        aria-busy={searching}
        aria-label={search.mode === "ask" ? "Ask" : "Search"}
        className="mr-0.5"
      >
        <span className="size-3.5">
          <IconSwap
            showB={searching}
            a={<ArrowUp className="size-3.5" />}
            b={<Loader className="size-3.5 animate-spin" />}
          />
        </span>
      </Button>
    </form>
  );
}
