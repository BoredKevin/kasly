import { useTranslation } from "react-i18next";
import { Button } from "@boredkevin/ui";
import { Check, Loader2 } from "lucide-react";

export interface BulkDuesCommitBarProps {
  totalBatchAmount: number;
  currency: string;
  pendingCount: number;
  totalBatchCycles: number;
  isProcessing: boolean;
  isSubmitDisabled: boolean;
  batchProgress: { current: number; total: number };
  formatMoney: (amount: number, currency: string) => string;
  onSubmit: () => void;
}

export function BulkDuesCommitBar({
  totalBatchAmount,
  currency,
  pendingCount,
  totalBatchCycles,
  isProcessing,
  isSubmitDisabled,
  batchProgress,
  formatMoney,
  onSubmit,
}: BulkDuesCommitBarProps) {
  const { t } = useTranslation();

  return (
    <div className="p-4 border-t border-border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-1">
        <div className="text-xs font-semibold text-foreground flex items-center gap-2">
          <span>Batch Total:</span>
          <span className="font-mono text-emerald-400 text-sm font-bold">
            {formatMoney(totalBatchAmount, currency)}
          </span>
          <span className="text-muted-foreground text-xs">
            ({pendingCount} member{pendingCount === 1 ? "" : "s"} · {totalBatchCycles} cycle{totalBatchCycles === 1 ? "" : "s"})
          </span>
        </div>
        <p className="text-[11px] text-muted-foreground">
          {isProcessing
            ? `Recording payments: ${batchProgress.current} / ${batchProgress.total} completed...`
            : "Payments will be signed and recorded sequentially using this device."}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="default"
          chamfer="none"
          size="sm"
          disabled={isSubmitDisabled}
          onClick={onSubmit}
          className="text-xs flex items-center justify-center gap-1.5 cursor-pointer px-6 py-2.5 min-w-[220px] rounded-[var(--fintech-radius-md)]"
        >
          {isProcessing ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                {t("treasury.signing.processingBatch", "Processing {{current}} of {{total}}...", {
                  current: batchProgress.current + 1,
                  total: batchProgress.total,
                })}
              </span>
            </>
          ) : (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>
                {pendingCount === 1
                  ? t("treasury.signing.recordOnePayment", "Record 1 Payment")
                  : t("treasury.signing.recordNPayments", "Record {{count}} Payments", {
                      count: pendingCount,
                    })}
              </span>
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
