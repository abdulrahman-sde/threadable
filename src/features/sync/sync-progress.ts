import type { Progress } from "@/components/ui/progress-panel";
import type { SyncState } from "./api";

export function syncProgress(sync: SyncState): Progress | null {
  if (sync.state !== "syncing") return null;
  return {
    title: sync.current ? `Copying ${sync.current}` : "Copying chats",
    count: `${Math.min(sync.done + 1, sync.total)} of ${sync.total}`,
    done: sync.done,
    total: sync.total,
    hint: "Closing the app stops this. Press Sync now again and it carries on where it stopped.",
  };
}
