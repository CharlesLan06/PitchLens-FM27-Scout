import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ToastProvider } from './components/ui';
import { applyTheme, getStoredTheme } from './lib/theme';
import './index.css';

// Apply the persisted theme before React mounts. Running this from the bundle
// instead of an inline <script> keeps the production CSP at script-src 'self'.
applyTheme(getStoredTheme());

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[pitchlens] renderer crashed', error, info.componentStack);
  }

  override render() {
    if (this.state.error) {
      return (
        <div className="flex h-full items-center justify-center p-8">
          <div className="card max-w-xl p-6">
            <div className="text-16 font-semibold text-danger">界面渲染失败</div>
            <p className="mt-2 text-12 leading-5 text-muted">
              Renderer 捕获到未处理错误。数据未受影响；可重新加载后重试。
            </p>
            <pre className="mt-3 max-h-40 overflow-auto rounded-control border border-line bg-code p-3 font-mono text-10 leading-4 text-danger/80">
              {this.state.error.message}
            </pre>
            <button
              type="button"
              className="btn btn-primary mt-4"
              onClick={() => window.location.reload()}
            >
              重新加载
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      <ToastProvider>
        <App />
      </ToastProvider>
    </ErrorBoundary>
  </StrictMode>,
);
