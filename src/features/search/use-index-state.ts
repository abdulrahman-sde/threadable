import { useBackendState } from "@/lib/use-backend-state";
import { getSearchIndexState, onSearchIndexState, type IndexState } from "./api";

const failed = (message: string): IndexState => ({ state: "failed", message });

export function useIndexState() {
  return useBackendState<IndexState>({ state: "starting" }, getSearchIndexState, onSearchIndexState, failed);
}
