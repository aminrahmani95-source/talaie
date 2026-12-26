import React from 'react';

/** نوار یک‌خطی وضعیت آفلاین زیر هدر */
export const OfflineBanner: React.FC<{ visible: boolean; onRetry?: () => void }> = ({ visible, onRetry }) => {
  if (!visible) return null;
  return (
    <div
      role="status"
      className="bg-amber-500/10 border-b border-amber-500/25 text-amber-300 text-xs py-1.5 px-4 text-center font-bold flex items-center justify-center gap-2 flex-wrap"
    >
      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
      <span>آفلاین هستید؛ تغییرات ذخیره و پس از اتصال ارسال می‌شوند.</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-2 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[11px] font-black cursor-pointer"
        >
          تلاش مجدد
        </button>
      )}
    </div>
  );
};
