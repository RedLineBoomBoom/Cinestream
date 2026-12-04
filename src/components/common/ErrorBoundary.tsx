import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Trash2 } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[Cinestream ErrorBoundary] Uncaught React exception:', error, errorInfo);
    this.setState({ errorInfo });
  }

  public componentDidMount() {
    if (import.meta.hot) {
      import.meta.hot.on('vite:afterUpdate', () => {
        if (this.state.hasError) {
          this.setState({ hasError: false, error: null, errorInfo: null });
        }
      });
    }
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleHardReset = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const reg of registrations) {
          await reg.unregister();
        }
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        for (const key of keys) {
          await caches.delete(key);
        }
      }
      localStorage.clear();
      sessionStorage.clear();
    } catch (e) {
      console.warn('Reset error:', e);
    }
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      const errorMessage = this.state.error?.message || 'Terjadi kesalahan sistem yang tidak terduga.';

      return (
        <div className="fixed inset-0 z-[999999] flex items-center justify-center bg-[#07080c] text-white p-6 select-none overflow-y-auto">
          <div className="relative max-w-md w-full bg-[#0c0e16] border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl text-center backdrop-blur-2xl">
            {/* Glowing Accent */}
            <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-28 h-28 bg-cyan-500/20 rounded-full blur-3xl pointer-events-none" />

            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-400 shadow-lg shadow-cyan-500/20">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <h2 className="text-xl sm:text-2xl font-bold font-sans tracking-tight text-white mb-2">
              Terjadi Kendala Memuat Layar
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 font-light mb-6 leading-relaxed">
              Cinestream Nova mendeteksi pembaruan cache atau gangguan komponen. Klik tombol di bawah untuk memuat ulang dengan versi terbaru.
            </p>

            {/* Error detail (collapsed) */}
            <div className="bg-black/50 border border-white/5 rounded-xl p-3 mb-6 text-left overflow-x-auto max-h-24">
              <p className="font-mono text-[11px] text-rose-400/90 break-words line-clamp-3">
                {errorMessage}
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                onClick={this.handleReload}
                className="w-full flex items-center justify-center gap-2 py-3 px-5 rounded-full bg-gradient-to-r from-[#0284C7] to-[#4F46E5] hover:from-[#0EA5E9] hover:to-[#6366F1] text-white font-semibold text-sm transition-all duration-200 shadow-lg shadow-cyan-500/30 active:scale-[0.98]"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Muat Ulang Aplikasi</span>
              </button>

              <button
                onClick={this.handleHardReset}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white font-medium text-xs transition-all duration-200"
              >
                <Trash2 className="w-3.5 h-3.5 text-slate-400" />
                <span>Bersihkan Cache & Buka Beranda</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
