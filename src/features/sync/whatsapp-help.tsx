import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/tauri";
import { toast } from "sonner";
import { openFullDiskAccessSettings } from "./api";
import type { WhatsAppCheck } from "./use-whatsapp-status";

export function WhatsAppHelp({ check, onRecheck }: { check: WhatsAppCheck; onRecheck: () => void }) {
  if (check.kind === "checking") return null;

  if (check.kind === "failed") {
    return (
      <Panel title="Couldn't read WhatsApp" onRecheck={onRecheck}>
        <p>{check.message}</p>
      </Panel>
    );
  }

  switch (check.status.state) {
    case "ready":
      return null;
    case "notInstalled":
      return (
        <Panel title="WhatsApp not found" onRecheck={onRecheck}>
          <p>Install WhatsApp for Mac from the App Store, sign in once, then check again.</p>
        </Panel>
      );
    case "schemaChanged":
      return (
        <Panel title="WhatsApp changed its format" onRecheck={onRecheck}>
          <p>Syncing is paused so nothing gets copied wrong. Chats already copied are safe.</p>
          <p className="break-all">Missing: {check.status.missing.join(", ")}</p>
        </Panel>
      );
    case "needsFullDiskAccess":
      return (
        <Panel title="Allow access to WhatsApp" onRecheck={onRecheck}>
          <p>macOS keeps WhatsApp's chats private. Threadable only reads them, never changes them.</p>
          <ol className="list-decimal space-y-1 pl-4">
            <li>Open Full Disk Access in System Settings.</li>
            <li>Turn on Threadable.</li>
            <li>Come back here. It checks again by itself.</li>
          </ol>
          <Button
            size="sm"
            className="mt-1 w-full"
            onClick={() =>
              openFullDiskAccessSettings().catch((error) => toast.error(errorMessage(error)))
            }
          >
            Open System Settings
          </Button>
        </Panel>
      );
  }
}

function Panel({
  title,
  onRecheck,
  children,
}: {
  title: string;
  onRecheck: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="m-2 space-y-2 rounded-item border bg-background p-4 text-[12.5px] leading-relaxed text-muted-foreground dark:bg-input/30">
      <h3 className="text-[13px] font-medium text-foreground">{title}</h3>
      {children}
      <Button variant="tool" size="sm" className="w-full" onClick={onRecheck}>
        Check again
      </Button>
    </div>
  );
}
