import { call } from "@/lib/tauri";

export type MarkKind = "done" | "star";

export type Marks = {
  messageId: number;
  done: boolean;
  starred: boolean;
  doneAt: number | null;
};

export const setMessageMark = (messageId: number, mark: MarkKind, on: boolean) =>
  call<Marks>("set_message_mark", { messageId, mark, on });
