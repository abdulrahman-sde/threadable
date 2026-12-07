import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { markChatSeen, type ChatSummary } from "@/features/chats/api";
import { useChats } from "@/features/chats/use-chats";
import type { SearchHit } from "@/features/search/api";
import { Composer } from "@/features/search/composer";
import { useSearch } from "@/features/search/use-search";
import { useIndexState } from "@/features/search/use-index-state";
import { useSyncState } from "@/features/sync/use-sync-state";
import { errorMessage } from "@/lib/tauri";
import { useTheme } from "@/lib/theme";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { BottomNav } from "./bottom-nav";
import { ConversationPane, type Focus } from "./conversation-pane";
import { ResultsPane } from "./results-pane";
import { Sidebar } from "./sidebar";
import { PAGE_ID, PHONE_QUERY, paneVisibility, type View } from "./view";

export function App() {
  const [view, setView] = useState<View>("chats");
  const phone = useMediaQuery(PHONE_QUERY);
  const panes = paneVisibility(view, phone);
  const page = (target: View) =>
    phone
      ? { className: "t-page flex", "data-page-id": PAGE_ID[target], inert: target !== view }
      : { className: "contents" };
  const { theme } = useTheme();
  const sync = useSyncState();
  const index = useIndexState();
  const [dataVersion, setDataVersion] = useState(0);
  const refreshKey = String(dataVersion);
  const bumpData = useCallback(() => setDataVersion((v) => v + 1), []);
  useEffect(() => {
    if (sync.state === "synced") bumpData();
  }, [sync, bumpData]);
  const { load: chats, reload: reloadChats } = useChats(refreshKey);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [focus, setFocus] = useState<Focus>(null);
  const search = useSearch();

  useEffect(() => {
    if (selectedId === null) return;
    markChatSeen(selectedId)
      .then(reloadChats)
      .catch((error) => toast.error(errorMessage(error)));
  }, [selectedId, refreshKey, reloadChats]);

  const showResults = () => {
    if (!matchMedia("(min-width: 1280px)").matches) setView("results");
  };

  const selected =
    chats.kind === "loaded" ? (chats.chats.find((c) => c.id === selectedId) ?? null) : null;

  const openChat = (chat: ChatSummary) => {
    setSelectedId(chat.id);
    setFocus(null);
    setView("chat");
  };

  const jumpTo = (messageId: number, chatId?: number) => {
    if (chatId !== undefined) setSelectedId(chatId);
    setFocus((f) => ({ messageId, seq: (f?.seq ?? 0) + 1 }));
    setView("chat");
  };

  const openHit = (hit: SearchHit) => jumpTo(hit.messageId, hit.chatId);

  const searchChat = (chat: ChatSummary) => {
    search.setScope({ chatId: chat.id, chatName: chat.name });
    search.setMode("search");
    showResults();
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <div
        className={cn("flex min-h-0 flex-1", phone && "t-page-slide")}
        data-page={phone ? PAGE_ID[view] : undefined}
      >
        <div {...page("chats")}>
          <Sidebar
            className={panes.chats}
            sync={sync}
            index={index}
            chats={chats}
            selectedId={selectedId}
            onSelect={openChat}
            onChatsChanged={() => void reloadChats()}
            onMediaRefreshed={bumpData}
          />
        </div>
        <div {...page("chat")}>
          <ConversationPane
            className={panes.chat}
            chat={selected}
            focus={focus}
            refreshKey={refreshKey}
            composer={<Composer search={search} onSubmitted={showResults} />}
            onGo={setView}
            onJump={(messageId) => jumpTo(messageId)}
            onSearchChat={searchChat}
            onStarred={(chat) => {
              search.showMarked("starred", { chatId: chat.id, chatName: chat.name });
              showResults();
            }}
            onMarked={search.applyMarks}
          />
        </div>
        <div {...page("results")}>
          <ResultsPane
            className={panes.results}
            search={search}
            activeId={focus?.messageId ?? null}
            onGo={setView}
            onOpen={openHit}
          />
        </div>
      </div>
      <BottomNav view={view} onGo={setView} />
      <Toaster theme={theme} />
    </div>
  );
}
