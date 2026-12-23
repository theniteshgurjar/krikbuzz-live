import { AlertCircle, Info, Sparkles, Trophy, X, Zap } from 'lucide-react';

const STYLES = {
  wicket: {
    wrap: 'border-[#FCA5A5] bg-[#0F172A] text-white ring-1 ring-[#EF4444]/60',
    iconWrap: 'bg-[#DC2626] text-white',
    title: 'text-[#FCA5A5]',
    Icon: AlertCircle,
  },
  win: {
    wrap: 'border-[#6EE7B7] bg-[#064E3B] text-white',
    iconWrap: 'bg-[#10B981] text-[#052E16]',
    title: 'text-[#A7F3D0]',
    Icon: Trophy,
  },
  close: {
    wrap: 'border-[#FCD34D] bg-[#78350F] text-white',
    iconWrap: 'bg-[#F59E0B] text-[#1C1202]',
    title: 'text-[#FDE68A]',
    Icon: Zap,
  },
  miss: {
    wrap: 'border-[#CBD5E1] bg-[#1E293B] text-white',
    iconWrap: 'bg-[#475569] text-slate-100',
    title: 'text-slate-300',
    Icon: Sparkles,
  },
  void: {
    wrap: 'border-[#CBD5E1] bg-white text-[#0F172A]',
    iconWrap: 'bg-[#E2E8F0] text-[#334155]',
    title: 'text-[#475569]',
    Icon: Info,
  },
};

export default function ToastStack({ toasts = [], onDismiss }) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="assertive"
      aria-atomic="false"
      className="pointer-events-none fixed top-14 right-3 left-3 z-50 flex flex-col items-end gap-2 sm:left-auto sm:w-80"
    >
      {toasts.map((toast) => {
        const theme = STYLES[toast.kind] || STYLES.void;
        const Icon = theme.Icon;
        return (
          <div
            key={toast.id}
            role="status"
            className={`animate-ball-pop pointer-events-auto flex w-full items-start gap-2.5 rounded-2xl border p-3 shadow-xl ${theme.wrap}`}
          >
            <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${theme.iconWrap}`}>
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className={`text-[10px] font-extrabold tracking-wider uppercase ${theme.title}`}>
                {toast.title}
              </p>
              <p className="mt-0.5 text-xs leading-snug">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="shrink-0 rounded-lg p-1 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
