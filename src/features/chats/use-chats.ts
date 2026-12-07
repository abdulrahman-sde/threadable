import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/lib/tauri";
import { listChats, type ChatSummary } from "./api";

export type ChatsLoad =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  | { kind: "loaded"; chats: ChatSummary[] };

export function useChats(refreshKey: string) {
  const [load, setLoad] = useState<ChatsLoad>({ kind: "loading" });

  const reload = useCallback(async () => {
    try {
      setLoad({ kind: "loaded", chats: await listChats() });
    } catch (error) {
      setLoad({ kind: "failed", message: errorMessage(error) });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, refreshKey]);

  return { load, reload };
}
