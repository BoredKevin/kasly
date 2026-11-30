import { useTranslation } from "react-i18next";
import { Button } from "@boredkevin/ui";
import { Check, Loader2 } from "lucide-react";

export interface HoldToSignButtonProps {
  paymentMode: "manual" | "dues";
  currency: string;
  duesCalculatedAmount: number;
  isSigning: boolean;
  isSubmitDisabled: boolean;
  cancelLabel: string;
  onClose: () => void;
  onSubmit: () => void;
}

export function HoldToSignButton({
  paymentMode,
  currency,
  duesCalculatedAmount,
  isSigning,
  isSubmitDisabled,
  cancelLabel,
  onClose,
  onSubmit,
}: HoldToSignButtonProps) {
  const { t } = useTranslation();

  return (
    <div className="pt-3 border-t border-border">
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          chamfer="none"
          onClick={onClose}
          disabled={isSigning}
          size="sm"
          className="w-full sm:w-auto min-h-[44px] sm:min-h-9 text-xs cursor-pointer"
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant="default"
          chamfer="none"
          size="sm"
          disabled={isSubmitDisabled || isSigning}
          onClick={onSubmit}
          className="w-full sm:w-auto min-h-[44px] sm:min-h-9 text-xs flex items-center justify-center gap-1.5 cursor-pointer px-5 py-2 sm:min-w-[180px]"
        >
          {isSigning ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                {t("treasury.signing.recordingPayment", "Recording Payment...")}
              </span>
            </>
          ) : (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>
                {paymentMode === "dues"
                  ? t("treasury.signing.recordPaymentAmount", "Record Payment ({{amount}})", {
                      amount: `${currency} ${duesCalculatedAmount.toLocaleString("id-ID")}`,
                    })
                  : t("treasury.signing.recordPayment", "Record Payment")}
              </span>
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
