export type View = "chats" | "chat" | "results";

export const PHONE_QUERY = "(max-width: 767.98px)";

export const PAGE_ID: Record<View, number> = { chats: 3, chat: 4, results: 5 };

export function paneVisibility(view: View, phone: boolean) {
  if (phone) return { chats: "flex", chat: "flex", results: "flex" };
  return {
    chats: "hidden md:flex",
    chat: view === "results" ? "hidden xl:flex" : "hidden md:flex",
    results: view === "results" ? "flex" : "hidden xl:flex",
  };
}
