import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Moon, Plus, Refresh, Search, Setting, Sun } from "reicon-react";
import { IconButton } from "@/components/ui/icon-button";
import { IconSwap } from "@/components/ui/icon-swap";
import { ProgressPanel } from "@/components/ui/progress-panel";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipGroup } from "@/components/ui/tooltip-group";
import type { ChatSummary } from "@/features/chats/api";
import { ChatList, type ChatFilter } from "@/features/chats/chat-list";
import type { ChatsLoad } from "@/features/chats/use-chats";
import type { IndexState } from "@/features/search/api";
import { IndexFailed, indexProgress } from "@/features/search/index-status";
import { syncNow, type SyncState } from "@/features/sync/api";
import { ChooseChatsDialog } from "@/features/sync/choose-chats-dialog";
import { SyncStatus } from "@/features/sync/sync-status";
import { syncProgress } from "@/features/sync/sync-progress";
import { useWhatsAppStatus } from "@/features/sync/use-whatsapp-status";
import { WhatsAppHelp } from "@/features/sync/whatsapp-help";
import { cssMs } from "@/lib/motion";
import { errorMessage } from "@/lib/tauri";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { PaneHeader } from "./pane-header";
import { SettingsDialog } from "./settings-dialog";

export function Sidebar({
  className,
  sync,
  index,
  chats,
  selectedId,
  onSelect,
  onChatsChanged,
  onMediaRefreshed,
}: {
  className?: string;
  sync: SyncState;
  index: IndexState;
  chats: ChatsLoad;
  selectedId: number | null;
  onSelect: (chat: ChatSummary) => void;
  onChatsChanged: () => void;
  onMediaRefreshed: () => void;
}) {
  const [filter, setFilter] = useState<ChatFilter>("all");
  const [query, setQuery] = useState("");
  const { theme, toggle } = useTheme();
  const { check, recheck } = useWhatsAppStatus();
  const ready = check.kind === "done" && check.status.state === "ready";
  const [choosing, setChoosing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [clicked, setClicked] = useState(false);
  const busy = clicked || sync.state === "syncing" || sync.state === "starting";
  const syncSettled = sync.state === "synced" || sync.state === "idle" || sync.state === "nothingTracked";

  useEffect(() => {
    if (sync.state === "blocked") void recheck();
  }, [sync.state, recheck]);

  useEffect(() => {
    if (!clicked) return;
    const timer = setTimeout(() => setClicked(false), cssMs("--sync-spin-min", 1000));
    return () => clearTimeout(timer);
  }, [clicked]);

  return (
    <aside
      className={cn(
        "min-w-0 flex-1 flex-col overflow-hidden bg-card text-card-foreground md:w-[280px] md:flex-none md:border-r lg:w-[320px]",
        className,
      )}
    >
      <PaneHeader className="pl-21">
        <TooltipGroup side="bottom" className="ml-auto gap-1.5">
          <IconButton label="Choose chats" disabled={!ready} onClick={() => setChoosing(true)}>
            <Plus className="size-[15px]" />
          </IconButton>
        </TooltipGroup>
      </PaneHeader>

      <div className="shrink-0 px-4 pt-3">
        <Tabs value={filter} onValueChange={(v) => setFilter(v as ChatFilter)}>
          <TabsList fill>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="client">Client</TabsTrigger>
            <TabsTrigger value="team">Team</TabsTrigger>
          </TabsList>
        </Tabs>
        <label className="mt-2 flex h-8 items-center gap-2 rounded-field border bg-background px-3 text-muted-foreground focus-within:border-ring dark:bg-input/30">
          <Search className="size-3.5 shrink-0" />
          <input
            type="text"
            aria-label="Find a chat"
            placeholder="Find a chat"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground"
          />
        </label>
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {ready ? (
          <ChatList
            load={chats}
            filter={filter}
            query={query}
            selectedId={selectedId}
            onSelect={onSelect}
            onChanged={onChatsChanged}
          />
        ) : (
          <WhatsAppHelp check={check} onRecheck={() => void recheck()} />
        )}
      </div>

      <ProgressPanel progress={syncProgress(sync) ?? indexProgress(index)} className="shrink-0 border-t px-4 py-3" />

      <TooltipGroup className="flex h-[52px] shrink-0 items-center gap-1.5 border-t px-4">
        {syncSettled && index.state === "failed" ? <IndexFailed index={index} /> : <SyncStatus sync={sync} />}
        <IconButton
          label={busy ? "Syncing…" : "Sync now"}
          aria-busy={busy}
          disabled={busy}
          onClick={() => {
            setClicked(true);
            syncNow().catch((error) => toast.error(errorMessage(error)));
          }}
          className="disabled:opacity-100"
        >
          <Refresh className={cn("size-4", busy && "animate-spin")} />
        </IconButton>
        <IconButton label="Theme" onClick={toggle}>
          <IconSwap
            showB={theme === "dark"}
            a={<Moon className="size-4" />}
            b={<Sun className="size-4" />}
          />
        </IconButton>
        <IconButton label="Settings" onClick={() => setSettingsOpen(true)}>
          <Setting className="size-4" />
        </IconButton>
      </TooltipGroup>
      <ChooseChatsDialog open={choosing} onOpenChange={setChoosing} onSaved={onChatsChanged} />
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        chats={chats.kind === "loaded" ? chats.chats : []}
        onMediaRefreshed={onMediaRefreshed}
      />
    </aside>
  );
}
