/** A confirm strip in place of the button that asked (never window.confirm). */
export function InlineConfirm({
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div role="alertdialog" aria-label={message} className="flex flex-wrap items-center gap-2 rounded border border-amber-300/30 bg-amber-300/10 px-3 py-1.5 text-xs text-stone-200">
      <span>{message}</span>
      <button type="button" onClick={onConfirm} className="rounded bg-amber-300 px-2 py-0.5 font-semibold text-stone-900">
        {confirmLabel}
      </button>
      <button type="button" onClick={onCancel} className="rounded px-2 py-0.5 text-stone-400 hover:text-stone-100">
        Cancel
      </button>
    </div>
  );
}
