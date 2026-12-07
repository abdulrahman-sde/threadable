import type { Progress } from "@/components/ui/progress-panel";
import { StatusLine } from "@/components/ui/status-line";
import { SubtleNumber } from "@/components/ui/subtle-number";
import type { IndexState } from "./api";

const PAUSE_HINT = "Closing the app pauses this.";

export function indexProgress(index: IndexState): Progress | null {
  switch (index.state) {
    case "loadingModel":
      return { title: "Loading search model" };
    case "indexing": {
      const left = Math.max(0, index.total - index.done);
      return {
        title: "Preparing search",
        count: (
          <>
            <SubtleNumber value={left} /> left
          </>
        ),
        done: index.done,
        total: index.total,
        hint: `Some older messages may not show up in search yet. ${PAUSE_HINT}`,
      };
    }
    default:
      return null;
  }
}

export function IndexFailed({ index }: { index: IndexState }) {
  if (index.state !== "failed") return null;
  return <StatusLine text="Meaning search off" tone="problem" detail={index.message} />;
}
