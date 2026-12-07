import type { ComponentType } from "react";
import { Call, Document, Image, Location, Mic, Sticker, Users, Video } from "reicon-react";

type Kind = { label: string; Icon: ComponentType<{ className?: string }> };

const KINDS: Record<number, Kind> = {
  1: { label: "Photo", Icon: Image },
  2: { label: "Video", Icon: Video },
  3: { label: "Voice message", Icon: Mic },
  4: { label: "Contact", Icon: Users },
  5: { label: "Location", Icon: Location },
  8: { label: "Document", Icon: Document },
  11: { label: "GIF", Icon: Image },
  15: { label: "Sticker", Icon: Sticker },
  59: { label: "Call", Icon: Call },
};

export const DELETED_LABEL = "Deleted in WhatsApp";

export function mediaKind(waType: number): Kind | null {
  return KINDS[waType] ?? null;
}

export function previewText(m: { text: string | null; waType: number; deletedInWa: boolean }): string {
  if (m.text) return m.text;
  if (m.deletedInWa) return DELETED_LABEL;
  return mediaKind(m.waType)?.label ?? "Message";
}
