import { formatDay } from "@/lib/format";
import type { Message } from "./api";

export type Item =
  | { kind: "day"; key: string; label: string }
  | { kind: "message"; key: string; message: Message; first: boolean };

const dayKey = (unixSeconds: number) => {
  const d = new Date(unixSeconds * 1000);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

const author = (m: Message) => (m.isSystem ? "system" : m.isMine ? "me" : (m.sender ?? "them"));

export function buildItems(messages: Message[], now = new Date()): Item[] {
  const items: Item[] = [];
  let day = "";
  let prev = "";
  for (const m of messages) {
    const d = dayKey(m.sentAt);
    if (d !== day) {
      day = d;
      prev = "";
      items.push({ kind: "day", key: `day-${d}`, label: formatDay(m.sentAt, now) });
    }
    const who = author(m);
    items.push({ kind: "message", key: `m-${m.id}`, message: m, first: who !== prev });
    prev = who;
  }
  return items;
}
