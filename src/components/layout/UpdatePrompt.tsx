import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { RefreshCw } from 'lucide-react';
import {
  SW_UPDATE_EVENT,
  applyServiceWorkerUpdate,
  hasWaitingServiceWorkerUpdate,
} from '../../app/registerServiceWorker';

/**
 * صفحه تمام‌صفحه اجباری «نسخه جدید آماده است» — بدون دکمه «بعداً» تا کاربر
 * پیش از ادامه کار حتماً برنامه را به‌روزرسانی کند.
 */
export const UpdatePrompt: React.FC = () => {
  const [visible, setVisible] = useState(() => hasWaitingServiceWorkerUpdate());
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    const show = () => setVisible(true);
    window.addEventListener(SW_UPDATE_EVENT, show);
    return () => window.removeEventListener(SW_UPDATE_EVENT, show);
  }, []);

  if (!visible) return null;

  const handleUpdate = () => {
    if (updating) return;
    setUpdating(true);
    applyServiceWorkerUpdate();
  };

  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="sw-update-title"
      aria-describedby="sw-update-desc"
      dir="rtl"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-canvas/95 backdrop-blur-md"
    >
      <div className="w-full max-w-sm rounded-2xl bg-surface border border-line-strong shadow-2xl p-6 text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-brand-soft text-brand-ink flex items-center justify-center">
          <RefreshCw className={`w-7 h-7 ${updating ? 'animate-spin' : ''}`} />
        </div>

        <div className="space-y-2">
          <h2 id="sw-update-title" className="text-lg font-black text-ink">
            نسخه جدید برنامه آماده است
          </h2>
          <p id="sw-update-desc" className="text-sm text-ink-2 leading-relaxed">
            برای استفاده از آخرین اصلاحات و هماهنگی کامل با سرور، لطفاً برنامه را به‌روزرسانی کنید.
          </p>
        </div>

        <button
          type="button"
          onClick={handleUpdate}
          disabled={updating}
          className="w-full py-3.5 px-4 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-70 text-on-brand text-sm font-black flex items-center justify-center gap-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <RefreshCw className={`w-4 h-4 ${updating ? 'animate-spin' : ''}`} />
          {updating ? 'در حال به‌روزرسانی…' : 'به‌روزرسانی برنامه'}
        </button>
      </div>
    </div>,
    document.body,
  );
};
