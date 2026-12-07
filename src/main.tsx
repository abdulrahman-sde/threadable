import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "@/app/app";
import { CrashScreen } from "@/app/crash-screen";
import "@/styles/globals.css";

if (import.meta.env.DEV && !("__TAURI_INTERNALS__" in window)) {
  await import("@/dev/browser-preview");
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </React.StrictMode>,
);
