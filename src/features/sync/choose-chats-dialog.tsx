import { useEffect, useMemo, useState } from "react";
import { Check, Loader, Search } from "reicon-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDay } from "@/lib/format";
import { errorMessage } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import { listWhatsAppChats, saveChatChoices, type ChatChoice, type ChatKind } from "./api";

type Show = "all" | "chosen";

type Load =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  | { kind: "loaded"; initial: ChatChoice[] };

export function ChooseChatsDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [rows, setRows] = useState<ChatChoice[]>([]);
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoad({ kind: "loading" });
    setQuery("");
    setShow("all");
    listWhatsAppChats()
      .then((chats) => {
        if (cancelled) return;
        setLoad({ kind: "loaded", initial: chats });
        setRows(chats);
      })
      .catch((error) => {
        if (!cancelled) setLoad({ kind: "failed", message: errorMessage(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const chosen = rows.filter((r) => r.tracked).length;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) => (show === "all" || r.tracked) && (!q || r.name.toLowerCase().includes(q)),
    );
  }, [rows, query, show]);

  const update = (waChatId: string, change: Partial<ChatChoice>) =>
    setRows((current) => current.map((r) => (r.waChatId === waChatId ? { ...r, ...change } : r)));

  const save = async () => {
    if (load.kind !== "loaded") return;
    const before = new Map(load.initial.map((r) => [r.waChatId, r]));
    const changed = rows.filter((r) => {
      const old = before.get(r.waChatId);
      return !old || old.tracked !== r.tracked || old.kind !== r.kind;
    });
    setSaving(true);
    try {
      const count = await saveChatChoices(changed);
      toast.success(count === 1 ? "Tracking 1 chat" : `Tracking ${count} chats`);
      onSaved();
      onOpenChange(false);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_auto_minmax(0,1fr)_auto] sm:max-w-[520px]">
        <DialogHeader className="text-left">
          <DialogTitle>Choose chats</DialogTitle>
          <DialogDescription>
            Only ticked chats are copied. Tag each as Client or Team to filter later.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Tabs value={show} onValueChange={(v) => setShow(v as Show)} className="shrink-0">
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="chosen">Chosen · {chosen}</TabsTrigger>
            </TabsList>
          </Tabs>
          <label className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-field border bg-background px-3 text-muted-foreground focus-within:border-ring dark:bg-input/30">
            <Search className="size-3.5 shrink-0" />
            <input
              type="text"
              aria-label="Find a chat"
              placeholder="Find a chat"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground"
            />
          </label>
        </div>

        <div className="scroll-thin -mx-2 h-[min(420px,55dvh)] overflow-y-auto">
          {load.kind === "loading" && <LoadingRows />}
          {load.kind === "failed" && (
            <p className="px-2 py-6 text-center text-[12.5px] text-muted-foreground">{load.message}</p>
          )}
          {load.kind === "loaded" && visible.length === 0 && (
            <p className="px-2 py-6 text-center text-[12.5px] text-muted-foreground">
              {show === "chosen" ? "No chats chosen yet." : "No chats match."}
            </p>
          )}
          {load.kind === "loaded" && (
            <ul>
              {visible.map((chat) => (
                <ChatRow key={chat.waChatId} chat={chat} onChange={(c) => update(chat.waChatId, c)} />
              ))}
            </ul>
          )}
        </div>

        <DialogFooter className="flex-row items-center justify-end">
          <Button variant="tool" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => void save()}
            disabled={load.kind !== "loaded" || saving}
            aria-busy={saving}
          >
            {saving && <Loader className="size-4 animate-spin" />}
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ChatRow({
  chat,
  onChange,
}: {
  chat: ChatChoice;
  onChange: (change: Partial<ChatChoice>) => void;
}) {
  const meta = [chat.isGroup ? "Group" : null, chat.lastMessageAt ? formatDay(chat.lastMessageAt) : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="flex items-center gap-2 rounded-item px-2 py-1.5 hover:bg-accent/60">
      <button
        type="button"
        role="checkbox"
        aria-checked={chat.tracked}
        onClick={() => onChange({ tracked: !chat.tracked })}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-control py-1 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span
          className={cn(
            "grid size-4 shrink-0 place-items-center rounded-notch border",
            chat.tracked ? "border-primary bg-primary text-primary-foreground" : "bg-background",
          )}
        >
          {chat.tracked && <Check className="size-3" />}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[13px]">{chat.name}</span>
          {meta && <span className="block truncate text-[11px] text-muted-foreground">{meta}</span>}
        </span>
      </button>
      {chat.tracked && (
        <Tabs value={chat.kind} onValueChange={(v) => onChange({ kind: v as ChatKind })} className="shrink-0">
          <TabsList className="[--tabs-radius:var(--radius-control)]">
            <TabsTrigger value="client">Client</TabsTrigger>
            <TabsTrigger value="team">Team</TabsTrigger>
            <TabsTrigger value="other">Other</TabsTrigger>
          </TabsList>
        </Tabs>
      )}
    </li>
  );
}

function LoadingRows() {
  return (
    <div className="space-y-1 px-2">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-2">
          <Skeleton className="size-4 rounded-notch" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-2.5 w-1/2 rounded-pill" />
            <Skeleton className="h-2 w-1/4 rounded-pill" />
          </div>
        </div>
      ))}
    </div>
  );
}
