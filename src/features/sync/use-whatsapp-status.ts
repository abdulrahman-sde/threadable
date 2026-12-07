import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/lib/tauri";
import { getWhatsAppStatus, type WhatsAppStatus } from "./api";

export type WhatsAppCheck =
  | { kind: "checking" }
  | { kind: "done"; status: WhatsAppStatus }
  | { kind: "failed"; message: string };

export function useWhatsAppStatus() {
  const [check, setCheck] = useState<WhatsAppCheck>({ kind: "checking" });

  const recheck = useCallback(async () => {
    try {
      setCheck({ kind: "done", status: await getWhatsAppStatus() });
    } catch (error) {
      setCheck({ kind: "failed", message: errorMessage(error) });
    }
  }, []);

  useEffect(() => {
    void recheck();
    const onFocus = () => void recheck();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [recheck]);

  return { check, recheck };
}
