import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ToastProvider } from './components/ui';
import './index.css';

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
            <div className="text-[16px] font-semibold text-rose-200">界面渲染失败</div>
            <p className="mt-2 text-[12px] leading-5 text-muted">
              Renderer 捕获到未处理错误。数据未受影响；可重新加载后重试。
            </p>
            <pre className="mt-3 max-h-40 overflow-auto rounded-lg border border-line bg-[#080d14] p-3 font-mono text-[10px] leading-4 text-rose-200/80">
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
