import { useEffect, useState } from "react";
import type { UnlistenFn } from "@tauri-apps/api/event";
import { errorMessage } from "@/lib/tauri";

export function useBackendState<T>(
  initial: T,
  get: () => Promise<T>,
  subscribe: (handler: (next: T) => void) => Promise<UnlistenFn>,
  failed: (message: string) => T,
) {
  const [state, setState] = useState<T>(initial);

  useEffect(() => {
    let active = true;
    let stop: UnlistenFn | undefined;
    let heard = false;
    const fail = (error: unknown) => {
      if (active) setState(failed(errorMessage(error)));
    };
    subscribe((next) => {
      heard = true;
      if (active) setState(next);
    })
      .then((unlisten) => {
        if (active) stop = unlisten;
        else unlisten();
      })
      .catch(fail);
    get()
      .then((current) => {
        if (active && !heard) setState(current);
      })
      .catch(fail);
    return () => {
      active = false;
      stop?.();
    };
  }, [get, subscribe, failed]);

  return state;
}
