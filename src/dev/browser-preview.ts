import { emit } from "@tauri-apps/api/event";
import { mockIPC } from "@tauri-apps/api/mocks";
import type { Anchor, ChatSummary, Message } from "@/features/chats/api";
import type { IndexState } from "@/features/search/api";
import type { ChatChoice, SyncState } from "@/features/sync/api";

const now = () => Math.floor(Date.now() / 1000);

const chats: ChatChoice[] = [
  { waChatId: "1@lid", name: "Client — Tax project", isGroup: false, lastMessageAt: now() - 600, tracked: true, kind: "client" },
  { waChatId: "2@lid", name: "Team lead", isGroup: false, lastMessageAt: now() - 7200, tracked: true, kind: "team" },
  { waChatId: "3@g.us", name: "Neurix dev group", isGroup: true, lastMessageAt: now() - 90_000, tracked: false, kind: "other" },
  { waChatId: "4@lid", name: "Client — Accounting", isGroup: false, lastMessageAt: now() - 300_000, tracked: false, kind: "other" },
  { waChatId: "5@g.us", name: "Payroll questions", isGroup: true, lastMessageAt: now() - 900_000, tracked: false, kind: "other" },
  { waChatId: "6@lid", name: "DATEV import", isGroup: false, lastMessageAt: now() - 4_000_000, tracked: false, kind: "other" },
];

const lines = [
  "Hi, for payroll we need to discuss how the monthly salaries come into the app.",
  "Sure. Do you send us payslips for every employee, or one list?",
  "Usually one list from the bank. I'll check with the accountant.",
  "Spoke with the accountant. The Zahlungsliste is the main way. Payslips are optional — only if a client has no list, they can upload payslips instead.",
  "Got it. So the import reads the payment list first, payslips as fallback.",
  "Just to confirm again: payment list first, payslips only as alternative.",
  "Can you send the DATEV export from October?",
  "Merged, deploying tonight",
];

function makeMessages(chatIndex: number, count: number, group: boolean): Message[] {
  const start = now() - count * 3 * 3600;
  return Array.from({ length: count }, (_, i) => {
    const mine = i % 3 === 1;
    const id = chatIndex * 100_000 + i + 1;
    const waType = i % 17 === 5 ? 8 : i % 23 === 7 ? 1 : 0;
    return {
      id,
      sentAt: start + i * 3 * 3600,
      sender: mine ? null : group ? ["Anna", "Ben", "Chris"][i % 3] : null,
      isMine: mine,
      isSystem: i % 41 === 0 && group,
      text: waType === 8 ? "Zahlungsliste_Oktober.pdf" : waType === 1 && i % 2 ? null : lines[i % lines.length],
      waType,
      deletedInWa: i % 29 === 11,
      starred: false,
      done: false,
      avatar: null,
      media: waType === 0 ? null : { path: null, thumb: null, size: waType === 8 ? 293_379 : 449_095, seconds: null },
      quote:
        i % 13 === 4 && i > 1
          ? { id: id - 1, sender: group ? "Anna" : null, isMine: false, text: lines[(i - 1) % lines.length], waType: 0 }
          : null,
    };
  });
}

const store = new Map<string, Message[]>();
const messagesFor = (chat: ChatChoice, index: number) => {
  if (!store.has(chat.waChatId)) store.set(chat.waChatId, makeMessages(index + 1, chat.isGroup ? 400 : 160, chat.isGroup));
  return store.get(chat.waChatId) ?? [];
};

function summaries(): ChatSummary[] {
  return chats
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c.tracked)
    .map(({ c, i }) => {
      const msgs = messagesFor(c, i);
      const last = [...msgs].reverse().find((m) => !m.isSystem) ?? null;
      return {
        id: i + 1,
        name: c.name,
        kind: c.kind,
        isGroup: c.isGroup,
        pinned: pinned.has(i + 1),
        unread: i === 0 ? 2 : 0,
        messageCount: msgs.length,
        synced: synced.has(c.waChatId),
        avatar: null,
        last: last && {
          text: last.text,
          sentAt: last.sentAt,
          isMine: last.isMine,
          sender: last.sender,
          waType: last.waType,
          deletedInWa: last.deletedInWa,
        },
      };
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.last?.sentAt ?? 0) - (a.last?.sentAt ?? 0));
}

function page(chatId: number, anchor: Anchor, limit: number) {
  const chat = chats[chatId - 1];
  let msgs = chat ? messagesFor(chat, chatId - 1) : [];
  if (anchor.kind === "around") {
    const owner = chats.findIndex((_, i) => Math.floor(anchor.messageId / 100_000) === i + 1);
    chatId = owner + 1;
    msgs = messagesFor(chats[owner], owner);
  }
  const at = (m: Message) => msgs.indexOf(m);
  let slice: Message[];
  switch (anchor.kind) {
    case "latest":
      slice = msgs.slice(-limit);
      break;
    case "before":
      slice = msgs.filter((m) => m.id < anchor.id).slice(-limit);
      break;
    case "after":
      slice = msgs.filter((m) => m.id > anchor.id).slice(0, limit);
      break;
    case "around": {
      const i = msgs.findIndex((m) => m.id === anchor.messageId);
      slice = msgs.slice(Math.max(0, i - limit / 2), i + limit / 2 + 1);
    }
  }
  return {
    chatId,
    messages: slice,
    hasOlder: slice.length > 0 && at(slice[0]) > 0,
    hasNewer: slice.length > 0 && at(slice[slice.length - 1]) < msgs.length - 1,
  };
}

const pinned = new Set<number>([1]);
const synced = new Set<string>(chats.filter((c) => c.tracked).map((c) => c.waChatId));

let state: SyncState = { state: "idle", lastSyncedAt: now() - 3 * 3600, waiting: 0 };
let running = false;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function publish(next: SyncState) {
  state = next;
  await emit("sync-state", next);
}

async function runSync() {
  if (running) return;
  running = true;
  const tracked = chats.filter((c) => c.tracked);
  if (tracked.length === 0) {
    await publish({ state: "nothingTracked" });
  } else {
    for (const [done, chat] of tracked.entries()) {
      await publish({ state: "syncing", done, total: tracked.length, current: chat.name });
      await wait(1200);
      synced.add(chat.waChatId);
    }
    await publish({ state: "synced", at: now(), added: 42 });
    for (let done = 0; done < 42; done += 16) {
      await publishIndex({ state: "indexing", done, total: 42 });
      await wait(900);
    }
    await publishIndex({ state: "ready", messages: 332 });
  }
  running = false;
}

let indexState: IndexState = { state: "ready", messages: 290 };

async function publishIndex(next: IndexState) {
  indexState = next;
  await emit("search-index-state", next);
}

mockIPC(
  async (cmd, args) => {
    await wait(400);
    switch (cmd) {
      case "whatsapp_status":
        return { state: "ready", chats: chats.length, messages: 30537 };
      case "list_whatsapp_chats":
        await wait(600);
        return structuredClone(chats);
      case "save_chat_choices": {
        await wait(700);
        const input = (args as { choices: Pick<ChatChoice, "waChatId" | "tracked" | "kind">[] }).choices;
        for (const c of input) {
          const chat = chats.find((x) => x.waChatId === c.waChatId);
          if (chat) Object.assign(chat, { tracked: c.tracked, kind: c.kind });
        }
        const tracked = chats.filter((c) => c.tracked);
        await publish(
          tracked.length === 0
            ? { state: "nothingTracked" }
            : { state: "idle", lastSyncedAt: now() - 3 * 3600, waiting: tracked.filter((c) => !synced.has(c.waChatId)).length },
        );
        return tracked.length;
      }
      case "sync_now":
        void runSync();
        return null;
      case "sync_state":
        return state;
      case "refresh_chat_media":
        await wait(900);
        return 3;
      case "open_media":
        throw "This file isn't on your Mac. Download it in WhatsApp first.";
      case "search_index_state":
        return indexState;
      case "list_chats":
        return summaries();
      case "load_messages": {
        const a = args as { chatId: number; anchor: Anchor; limit: number };
        return page(a.chatId, a.anchor, a.limit);
      }
      case "search_messages": {
        const r = (args as { request: { query: string; filter: string; chatId: number | null; meaning: boolean } })
          .request;
        await wait(r.meaning ? 600 : 60);
        const words = r.query.toLowerCase().split(/\s+/).filter(Boolean);
        if (words.length === 0 && r.filter === "all") return [];
        const hits = chats.flatMap((c, i) => {
          if (!c.tracked || (r.chatId !== null && r.chatId !== i + 1)) return [];
          return messagesFor(c, i)
            .filter((m) => r.filter !== "done" || m.done)
            .filter((m) => r.filter !== "starred" || m.starred)
            .filter((m) => words.every((w) => m.text?.toLowerCase().includes(w)))
            .slice(-15)
            .map((m) => ({
              messageId: m.id,
              chatId: i + 1,
              chatName: c.name,
              sentAt: m.sentAt,
              isMine: m.isMine,
              sender: m.sender,
              snippet: words.length
                ? (m.text ?? "").replace(new RegExp(`(${words.join("|")})`, "gi"), "\uE000$1\uE001")
                : (m.text ?? ""),
              done: m.done,
              starred: m.starred,
            }));
        });
        const fixed = r.query.replace(/invoce/gi, "invoice");
        return { hits, corrected: fixed !== r.query ? fixed : null };
      }
      case "set_message_mark": {
        const a = args as { messageId: number; mark: "done" | "star"; on: boolean };
        const m = [...store.values()].flat().find((x) => x.id === a.messageId);
        if (!m) throw "message not found";
        if (a.mark === "done") m.done = a.on;
        else m.starred = a.on;
        return { messageId: m.id, done: m.done, starred: m.starred, doneAt: m.done ? now() : null };
      }
      case "set_chat_pinned": {
        const a = args as { chatId: number; pinned: boolean };
        if (a.pinned) pinned.add(a.chatId);
        else pinned.delete(a.chatId);
        return null;
      }
      case "mark_chat_seen":
        return null;
      default:
        return null;
    }
  },
  { shouldMockEvents: true },
);

