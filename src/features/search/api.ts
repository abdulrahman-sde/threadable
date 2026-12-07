import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { call } from "@/lib/tauri";

export type ResultFilter = "all" | "done" | "starred";

export type SearchHit = {
  messageId: number;
  chatId: number;
  chatName: string;
  sentAt: number;
  isMine: boolean;
  sender: string | null;
  snippet: string;
  done: boolean;
  starred: boolean;
};

export const MARK_START = "";
export const MARK_END = "";

export const searchMessages = (request: {
  query: string;
  filter: ResultFilter;
  chatId: number | null;
  limit: number;
  meaning: boolean;
}) => call<SearchResults>("search_messages", { request });

export type SearchResults = { hits: SearchHit[]; corrected: string | null };

export type IndexState =
  | { state: "starting" }
  | { state: "loadingModel" }
  | { state: "indexing"; done: number; total: number }
  | { state: "ready"; messages: number }
  | { state: "failed"; message: string };

export const getSearchIndexState = () => call<IndexState>("search_index_state");

export const INDEX_EVENT = "search-index-state";

export const onSearchIndexState = (handler: (state: IndexState) => void): Promise<UnlistenFn> =>
  listen<IndexState>(INDEX_EVENT, (event) => handler(event.payload));
