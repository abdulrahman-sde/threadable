import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/tauri";
import { loadMessages, type Anchor, type Message } from "./api";
import { buildItems, type Item } from "./items";

const START_INDEX = 1_000_000;

export type Conversation = {
  status: "idle" | "loading" | "ready" | "failed";
  error: string | null;
  chatId: number | null;
  items: Item[];
  firstItemIndex: number;
  hasOlder: boolean;
  hasNewer: boolean;
  openSeq: number;
  focusId: number | null;
};

const EMPTY: Conversation = {
  status: "idle",
  error: null,
  chatId: null,
  items: [],
  firstItemIndex: START_INDEX,
  hasOlder: false,
  hasNewer: false,
  openSeq: 0,
  focusId: null,
};

const key = (m: Message) => ({ sentAt: m.sentAt, id: m.id });

export function useConversation(chatId: number | null, focusId: number | null, focusSeq: number, refreshKey: string) {
  const [state, setState] = useState<Conversation>(EMPTY);
  const messages = useRef<Message[]>([]);
  const busy = useRef(false);
  const seq = useRef(0);

  const open = useCallback((chatId: number | null, focusId: number | null) => {
    const mine = ++seq.current;
    messages.current = [];
    if (chatId === null) {
      setState(EMPTY);
      return;
    }
    setState((s) => ({ ...EMPTY, status: "loading", chatId, openSeq: s.openSeq }));
    const anchor: Anchor = focusId ? { kind: "around", messageId: focusId } : { kind: "latest" };
    loadMessages(chatId, anchor)
      .then((page) => {
        if (seq.current !== mine) return;
        messages.current = page.messages;
        setState((s) => ({
          status: "ready",
          error: null,
          chatId,
          items: buildItems(page.messages),
          firstItemIndex: START_INDEX,
          hasOlder: page.hasOlder,
          hasNewer: page.hasNewer,
          openSeq: s.openSeq + 1,
          focusId,
        }));
      })
      .catch((error) => {
        if (seq.current === mine) {
          setState((s) => ({ ...s, status: "failed", error: errorMessage(error) }));
        }
      });
  }, []);

  useEffect(() => open(chatId, focusId), [open, chatId, focusId, focusSeq]);

  const loadLatest = useCallback(() => open(chatId, null), [open, chatId]);

  const loadOlder = useCallback(async () => {
    const first = messages.current[0];
    if (busy.current || !first || chatId === null || !state.hasOlder) return;
    busy.current = true;
    const mine = seq.current;
    try {
      const page = await loadMessages(chatId, { kind: "before", ...key(first) });
      if (seq.current !== mine) return;
      const before = buildItems(messages.current).length;
      messages.current = [...page.messages, ...messages.current];
      const items = buildItems(messages.current);
      setState((s) => ({
        ...s,
        items,
        firstItemIndex: s.firstItemIndex - (items.length - before),
        hasOlder: page.hasOlder,
      }));
    } catch (error) {
      setState((s) => ({ ...s, error: errorMessage(error) }));
    } finally {
      busy.current = false;
    }
  }, [chatId, state.hasOlder]);

  const loadNewer = useCallback(async () => {
    const last = messages.current[messages.current.length - 1];
    if (busy.current || !last || chatId === null) return;
    busy.current = true;
    const mine = seq.current;
    try {
      const page = await loadMessages(chatId, { kind: "after", ...key(last) });
      if (seq.current !== mine || page.messages.length === 0) {
        if (seq.current === mine) setState((s) => ({ ...s, hasNewer: page.hasNewer }));
        return;
      }
      messages.current = [...messages.current, ...page.messages];
      setState((s) => ({ ...s, items: buildItems(messages.current), hasNewer: page.hasNewer }));
    } catch (error) {
      setState((s) => ({ ...s, error: errorMessage(error) }));
    } finally {
      busy.current = false;
    }
  }, [chatId]);

  useEffect(() => {
    if (state.status === "ready" && !state.hasNewer) void loadNewer();
  }, [refreshKey]);

  const patch = useCallback((messageId: number, change: Partial<Message>) => {
    messages.current = messages.current.map((m) => (m.id === messageId ? { ...m, ...change } : m));
    setState((s) => ({ ...s, items: buildItems(messages.current) }));
  }, []);

  return { state, loadOlder, loadNewer, loadLatest, patch };
}
