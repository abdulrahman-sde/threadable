import { call } from "@/lib/tauri";

export type LastMessage = {
  text: string | null;
  sentAt: number;
  isMine: boolean;
  sender: string | null;
  waType: number;
  deletedInWa: boolean;
};

export type ChatSummary = {
  id: number;
  name: string;
  kind: "client" | "team" | "other";
  isGroup: boolean;
  pinned: boolean;
  unread: number;
  messageCount: number;
  synced: boolean;
  avatar: string | null;
  last: LastMessage | null;
};

export type Quote = {
  id: number;
  sender: string | null;
  isMine: boolean;
  text: string | null;
  waType: number;
};

export type Message = {
  id: number;
  sentAt: number;
  sender: string | null;
  isMine: boolean;
  isSystem: boolean;
  text: string | null;
  waType: number;
  deletedInWa: boolean;
  starred: boolean;
  done: boolean;
  quote: Quote | null;
  avatar: string | null;
  media: Media | null;
};

export type Media = {
  path: string | null;
  thumb: string | null;
  size: number | null;
  seconds: number | null;
};

export type Anchor =
  | { kind: "latest" }
  | { kind: "before"; sentAt: number; id: number }
  | { kind: "after"; sentAt: number; id: number }
  | { kind: "around"; messageId: number };

export type Page = {
  chatId: number;
  messages: Message[];
  hasOlder: boolean;
  hasNewer: boolean;
};

export const listChats = () => call<ChatSummary[]>("list_chats");

export const loadMessages = (chatId: number, anchor: Anchor, limit = 120) =>
  call<Page>("load_messages", { chatId, anchor, limit });

export const setChatPinned = (chatId: number, pinned: boolean) =>
  call<void>("set_chat_pinned", { chatId, pinned });

export const markChatSeen = (chatId: number) => call<void>("mark_chat_seen", { chatId });

export const openMedia = (messageId: number) => call<void>("open_media", { messageId });
