import { StatusLine, type StatusTone } from "@/components/ui/status-line";
import { formatAgo } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import type { SyncState, WhatsAppStatus } from "./api";

const BLOCKED: Record<Exclude<WhatsAppStatus["state"], "ready">, string> = {
  needsFullDiskAccess: "Needs Full Disk Access",
  notInstalled: "WhatsApp not found",
  schemaChanged: "Sync paused",
};

function describe(sync: SyncState, now: Date): { text: string; tone: StatusTone } {
  switch (sync.state) {
    case "starting":
      return { text: "Checking WhatsApp…", tone: "busy" };
    case "nothingTracked":
      return { text: "No chats tracked", tone: "wait" };
    case "idle":
      if (sync.waiting > 0)
        return {
          text: sync.waiting === 1 ? "1 chat not synced yet" : `${sync.waiting} chats not synced yet`,
          tone: "wait",
        };
      return sync.lastSyncedAt === null
        ? { text: "Not synced yet", tone: "wait" }
        : { text: `Synced ${formatAgo(sync.lastSyncedAt, now)}`, tone: "ok" };
    case "syncing":
      return { text: "Syncing…", tone: "busy" };
    case "synced":
      return { text: `Synced ${formatAgo(sync.at, now)}`, tone: "ok" };
    case "blocked":
      return sync.status.state === "ready"
        ? { text: "Waiting for WhatsApp", tone: "wait" }
        : { text: BLOCKED[sync.status.state], tone: "problem" };
    case "failed":
      return { text: "Sync failed", tone: "problem" };
  }
}

export function SyncStatus({ sync }: { sync: SyncState }) {
  const now = useNow(30_000);
  return <StatusLine {...describe(sync, now)} detail={sync.state === "failed" ? sync.message : undefined} />;
}
