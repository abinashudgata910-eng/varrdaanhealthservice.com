import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Vardaan Health ErrorBoundary caught:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8">
            <p className="text-xs font-semibold text-red-700">Vardaan Health · Recovery</p>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              Something interrupted your session
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Please reload to continue. If this was a database permission check, verify
              you are signed in with the right role.
            </p>
            <pre className="mt-4 max-h-36 overflow-auto rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-700">
              {this.state.message}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex min-h-[44px] items-center rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59] cursor-pointer"
            >
              Reload Vardaan Health
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
