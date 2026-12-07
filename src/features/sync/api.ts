import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { call } from "@/lib/tauri";

export type WhatsAppStatus =
  | { state: "ready"; chats: number; messages: number }
  | { state: "needsFullDiskAccess" }
  | { state: "notInstalled" }
  | { state: "schemaChanged"; missing: string[] };

export const getWhatsAppStatus = () => call<WhatsAppStatus>("whatsapp_status");

export const openFullDiskAccessSettings = () => call<void>("open_full_disk_access_settings");

export type ChatKind = "client" | "team" | "other";

export type ChatChoice = {
  waChatId: string;
  name: string;
  isGroup: boolean;
  lastMessageAt: number | null;
  tracked: boolean;
  kind: ChatKind;
};

export const listWhatsAppChats = () => call<ChatChoice[]>("list_whatsapp_chats");

export const saveChatChoices = (choices: Pick<ChatChoice, "waChatId" | "name" | "tracked" | "kind">[]) =>
  call<number>("save_chat_choices", { choices });

export type SyncState =
  | { state: "starting" }
  | { state: "nothingTracked" }
  | { state: "idle"; lastSyncedAt: number | null; waiting: number }
  | { state: "syncing"; done: number; total: number; current: string | null }
  | { state: "synced"; at: number; added: number }
  | { state: "blocked"; status: WhatsAppStatus }
  | { state: "failed"; message: string };

export const getSyncState = () => call<SyncState>("sync_state");

export const syncNow = () => call<void>("sync_now");

export const refreshChatMedia = (chatId: number) => call<number>("refresh_chat_media", { chatId });

export const SYNC_EVENT = "sync-state";

export const onSyncState = (handler: (state: SyncState) => void): Promise<UnlistenFn> =>
  listen<SyncState>(SYNC_EVENT, (event) => handler(event.payload));
