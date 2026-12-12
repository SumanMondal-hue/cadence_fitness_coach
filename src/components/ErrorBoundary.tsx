import React from "react";
import { Icon } from "./Icon";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let displayMessage = error.message || "Something went wrong.";
    try {
      const parsed = JSON.parse(displayMessage);
      if (parsed && typeof parsed.error === "string") {
        if (parsed.error.toLowerCase().includes("quota exceeded")) {
          displayMessage =
            "Daily database quota reached. Please try again tomorrow or continue in Guest mode.";
        } else if (parsed.error.toLowerCase().includes("permission")) {
          displayMessage =
            "Could not sync data due to permissions. Please sign out and sign back in.";
        } else {
          displayMessage = parsed.error;
        }
      }
    } catch {
      // Plain error string
    }
    return { hasError: true, message: displayMessage };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("Cadence ErrorBoundary caught error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center px-5 py-8">
          <div className="w-full max-w-md rounded-[20px] bg-surface-card border border-outline-subtle p-6 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-danger-container/70 text-on-danger-container shrink-0">
                <Icon name="error" className="text-[22px]" />
              </span>
              <div>
                <h1 className="font-headline text-[20px] font-semibold text-on-surface">
                  Sync Interrupted
                </h1>
                <p className="font-label text-[12px] text-on-surface-muted">
                  Cadence encountered an unexpected issue
                </p>
              </div>
            </div>

            <p className="font-body text-[14px] leading-[20px] text-on-surface-muted text-pretty">
              {this.state.message}
            </p>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] px-5 py-2.5 rounded-full bg-accent text-on-accent font-label text-[14px] font-semibold hover:bg-on-accent-muted transition-colors"
            >
              Reload Cadence
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
