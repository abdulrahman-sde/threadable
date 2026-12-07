import { convertFileSrc, invoke, type InvokeArgs } from "@tauri-apps/api/core";

export class CommandError extends Error {
  constructor(
    readonly command: string,
    message: string,
  ) {
    super(message);
    this.name = "CommandError";
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Something went wrong";
}

export async function call<T>(command: string, args?: InvokeArgs): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw new CommandError(command, errorMessage(error));
  }
}

export const fileUrl = (path: string) => convertFileSrc(path);

export async function openLink(url: string): Promise<void> {
  const { openUrl } = await import("@tauri-apps/plugin-opener");
  try {
    await openUrl(url);
  } catch (error) {
    throw new CommandError("open_url", errorMessage(error));
  }
}
