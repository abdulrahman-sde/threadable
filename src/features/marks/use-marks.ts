import { useCallback, useRef, useState } from "react";
import { toast as errorToast } from "sonner";
import type { Toast } from "@/components/ui/status-toast";
import { errorMessage } from "@/lib/tauri";
import { setMessageMark, type MarkKind, type Marks } from "./api";

type Markable = { id: number; done: boolean; starred: boolean };

export function useMarks(onChanged: (marks: Marks) => void) {
  const [toast, setToast] = useState<Toast | null>(null);
  const seq = useRef(0);

  const apply = useCallback(
    async (messageId: number, kind: MarkKind, on: boolean) => {
      try {
        const marks = await setMessageMark(messageId, kind, on);
        onChanged(marks);
        return marks;
      } catch (error) {
        errorToast.error(errorMessage(error));
        return null;
      }
    },
    [onChanged],
  );

  const toggle = useCallback(
    async (message: Markable, kind: MarkKind) => {
      const on = kind === "done" ? !message.done : !message.starred;
      const marks = await apply(message.id, kind, on);
      if (!marks || kind !== "done") return;
      seq.current += 1;
      setToast({
        id: seq.current,
        text: on ? "Marked as done" : "Done removed",
        withCheck: on,
        action: {
          label: "Undo",
          onClick: () => {
            setToast(null);
            void apply(message.id, "done", !on);
          },
        },
      });
    },
    [apply],
  );

  const closeToast = useCallback(() => setToast(null), []);

  return { toggle, toast, closeToast };
}
