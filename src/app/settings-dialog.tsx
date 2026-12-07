import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MediaRefreshSection, type MediaChat } from "@/features/sync/media-refresh-section";

export function SettingsDialog({
  open,
  onOpenChange,
  chats,
  onMediaRefreshed,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chats: MediaChat[];
  onMediaRefreshed: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader className="text-left">
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>Threadable only reads WhatsApp. Nothing here changes your chats there.</DialogDescription>
        </DialogHeader>
        <MediaRefreshSection chats={chats} onRefreshed={onMediaRefreshed} />
      </DialogContent>
    </Dialog>
  );
}
