import { AlertTriangle, FolderCheck, Loader2, X } from 'lucide-react';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  targetPath: string;
  details?: string[];
  confirmLabel: string;
  destructive?: boolean;
  isSubmitting?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  targetPath,
  details,
  confirmLabel,
  destructive = false,
  isSubmitting = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-lg border border-[#D9D0C1] bg-[#FBF9F5] p-6 shadow-xl dark:border-[#2F2B25] dark:bg-[#1B1916]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${
                destructive
                  ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                  : 'border-[#14532D]/25 bg-[#14532D]/8 text-[#14532D] dark:border-[#4D9A73]/30 dark:bg-[#4D9A73]/12 dark:text-[#4D9A73]'
              }`}
            >
              {destructive ? <AlertTriangle className="h-4 w-4" /> : <FolderCheck className="h-4 w-4" />}
            </div>
            <h2
              id="confirm-dialog-title"
              className="font-display text-2xl font-semibold leading-tight text-[#1C1917] dark:text-[#EBE6DC]"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            aria-label="Close confirmation dialog"
            className="rounded-md p-1.5 text-[#676158] transition-colors hover:bg-[#EBE6DF] hover:text-[#1C1917] disabled:opacity-50 dark:text-[#988F82] dark:hover:bg-[#24211D] dark:hover:text-[#EBE6DC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-[15px] leading-relaxed text-[#44403C] dark:text-[#C8C0B4]">
          {description}
        </p>

        <div className="mt-4 rounded-md border border-[#D9D0C1] bg-[#F7F4EE] px-3.5 py-2.5 text-xs text-[#676158] dark:border-[#2F2B25] dark:bg-[#141311] dark:text-[#988F82]">
          <span className="font-medium text-[#1C1917] dark:text-[#EBE6DC]">Destination: </span>
          <span>{targetPath}</span>
        </div>

        {details && details.length > 0 && (
          <ul className="mt-3 space-y-1.5 text-sm text-[#44403C] dark:text-[#C8C0B4]">
            {details.map((line, i) => (
              <li key={i} className="flex items-start gap-2">
                <span aria-hidden="true" className="text-[#8A6232] dark:text-[#C49A62]">
                  ·
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 flex items-center justify-end gap-3 border-t border-[#D9D0C1]/70 pt-4 dark:border-[#2F2B25]">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="rounded-md border border-[#D9D0C1] bg-transparent px-4 py-2 text-sm font-medium text-[#44403C] transition-colors hover:bg-[#EBE6DF] disabled:opacity-50 whitespace-nowrap shrink-0 dark:border-[#2F2B25] dark:text-[#C8C0B4] dark:hover:bg-[#24211D]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium text-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 ${
              destructive
                ? 'bg-red-700 hover:bg-red-800 dark:bg-red-700 dark:hover:bg-red-600'
                : 'bg-[#14532D] hover:bg-[#0F3F22] dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]'
            }`}
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
