import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/tauri";

export class CrashScreen extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return { message: errorMessage(error) };
  }

  render() {
    if (this.state.message === null) return this.props.children;
    return (
      <div className="grid h-dvh place-items-center bg-background p-6 text-center">
        <div className="max-w-sm space-y-3">
          <h1 className="text-[15px] font-medium">Something went wrong</h1>
          <p className="text-[12.5px] text-muted-foreground">{this.state.message}</p>
          <Button onClick={() => location.reload()}>Reload</Button>
        </div>
      </div>
    );
  }
}
