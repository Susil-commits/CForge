import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ContextForge UI boundary caught error:', error, info.componentStack);
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: null });
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-[#0f1012] text-[#eceef2] flex items-center justify-center p-6">
          <div className="w-full max-w-lg bg-[#181a1e] border border-[#2c3038] rounded p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#f87171] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h1 className="text-base font-semibold text-[#eceef2]">Interface Error</h1>
                <p className="text-xs text-[#9ca3af] mt-1 leading-relaxed">
                  A rendering error interrupted the ContextForge console. You can retry mounting the current view or reload the page.
                </p>
              </div>
            </div>

            {this.state.errorMessage && (
              <div className="bg-[#0f1012] border border-[#2c3038] rounded p-3 text-xs font-mono text-[#fca5a5] break-words">
                {this.state.errorMessage}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleReset}
                className="px-3 py-1.5 text-xs font-medium bg-[#1f2228] hover:bg-[#272b33] border border-[#2c3038] text-[#eceef2] rounded cursor-pointer transition-colors"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#eceef2] hover:bg-[#d1d5db] text-[#0f1012] rounded cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload Console</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
