import { useState } from "react";
import { Loader, Refresh } from "reicon-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/tauri";
import { refreshChatMedia } from "./api";

export type MediaChat = { id: number; name: string };

export function MediaRefreshSection({
  chats,
  onRefreshed,
}: {
  chats: MediaChat[];
  onRefreshed: () => void;
}) {
  const [busyId, setBusyId] = useState<number | null>(null);

  const refresh = async (chat: MediaChat) => {
    setBusyId(chat.id);
    try {
      const changed = await refreshChatMedia(chat.id);
      toast.success(
        changed === 0
          ? `${chat.name}: media already up to date`
          : `${chat.name}: updated ${changed === 1 ? "1 file" : `${changed} files`}`,
      );
      if (changed > 0) onRefreshed();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-[13px] font-medium">Media</h3>
        <p className="text-[12px] text-muted-foreground">
          Photos and files you download in WhatsApp after a chat was copied show up here once you refresh that chat.
        </p>
      </div>
      {chats.length === 0 ? (
        <p className="py-3 text-[12.5px] text-muted-foreground">No chats tracked yet.</p>
      ) : (
        <ul className="scroll-thin -mx-2 max-h-[min(320px,45dvh)] overflow-y-auto">
          {chats.map((chat) => (
            <li key={chat.id} className="flex items-center gap-2 rounded-item px-2 py-1.5 hover:bg-accent/60">
              <span className="min-w-0 flex-1 truncate text-[13px]">{chat.name}</span>
              <Button
                variant="tool"
                size="sm"
                disabled={busyId !== null}
                aria-busy={busyId === chat.id}
                onClick={() => void refresh(chat)}
              >
                {busyId === chat.id ? <Loader className="size-3.5 animate-spin" /> : <Refresh className="size-3.5" />}
                {busyId === chat.id ? "Refreshing…" : "Refresh media"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
