import React from 'react';
import { applyServiceWorkerUpdate, hasWaitingServiceWorkerUpdate } from '../../app/registerServiceWorker';

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Global React ErrorBoundary: guarantees a chunk-load error or unexpected render error
 * NEVER unmounts the entire app into a blank white/dark screen.
 */
export class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): State {
    return {
      hasError: true,
      message: String((error as any)?.message || error || 'خطای غیرمنتظره در نمایش صفحه'),
    };
  }

  componentDidCatch(error: unknown) {
    console.error('[AppErrorBoundary] Uncaught render error:', error);
  }

  handleReload = () => {
    if (hasWaitingServiceWorkerUpdate()) {
      applyServiceWorkerUpdate();
      return;
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    const isChunk = /dynamically imported module|chunk|load failed|preload css/i.test(this.state.message);
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-[#0c0f15] text-[#ece7dc] flex items-center justify-center p-6 font-sans"
      >
        <div className="max-w-md w-full rounded-2xl border border-white/10 bg-[#141821] p-6 space-y-4 text-center shadow-2xl">
          <h1 className="text-base font-bold">
            {isChunk ? 'نسخه‌ی جدید برنامه منتشر شده است' : 'خطایی در بارگذاری صفحه رخ داد'}
          </h1>
          <p className="text-xs text-white/70 leading-relaxed">
            {isChunk
              ? 'برای دریافت فایل‌های نسخه‌ی تازه، دکمه‌ی زیر را بزنید تا برنامه بدون از دست رفتن اطلاعات شما دوباره باز شود.'
              : 'یک خطای غیرمنتظره پیش آمد. با زدن دکمه‌ی زیر صفحه را دوباره بارگذاری کنید.'}
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="w-full py-3 px-4 rounded-xl bg-[#d4af37] text-black font-bold text-sm hover:opacity-95 transition cursor-pointer"
          >
            بارگذاری مجدد برنامه
          </button>
        </div>
      </div>
    );
  }
}
