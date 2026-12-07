import { useBackendState } from "@/lib/use-backend-state";
import { getSyncState, onSyncState, type SyncState } from "./api";

const failed = (message: string): SyncState => ({ state: "failed", message });

export function useSyncState() {
  return useBackendState<SyncState>({ state: "starting" }, getSyncState, onSyncState, failed);
}
