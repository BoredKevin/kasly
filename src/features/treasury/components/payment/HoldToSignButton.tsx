import React from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@boredkevin/ui";
import { Lock, Sparkles } from "lucide-react";

export interface HoldToSignButtonProps {
  paymentMode: "manual" | "dues";
  currency: string;
  duesCalculatedAmount: number;
  isSigning: boolean;
  isHolding: boolean;
  holdProgress: number;
  holdDurationMs: number;
  isSubmitDisabled: boolean;
  cancelLabel: string;
  onClose: () => void;
  onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: () => void;
  onPointerLeave: () => void;
  onPointerCancel: () => void;
}

export function HoldToSignButton({
  paymentMode,
  currency,
  duesCalculatedAmount,
  isSigning,
  isHolding,
  holdProgress,
  holdDurationMs,
  isSubmitDisabled,
  cancelLabel,
  onClose,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
}: HoldToSignButtonProps) {
  const { t } = useTranslation();

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isSubmitDisabled) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
    }
    onPointerDown(e);
  };

  return (
    <div className="pt-3 border-t border-border space-y-2">
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          chamfer="none"
          onClick={onClose}
          disabled={isSigning || isHolding}
          size="sm"
          className="w-full sm:w-auto min-h-[44px] sm:min-h-9 text-xs cursor-pointer"
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant="cyber"
          chamfer="none"
          size="sm"
          disabled={isSubmitDisabled}
          onPointerDown={handlePointerDown}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerLeave}
          onPointerCancel={onPointerCancel}
          onContextMenu={(e) => e.preventDefault()}
          className={`relative overflow-hidden w-full sm:w-auto min-h-[48px] sm:min-h-9 text-xs flex items-center justify-center gap-1.5 cursor-pointer touch-none select-none px-4 py-2 sm:min-w-[220px] transition-all ${
            isHolding ? "border-emerald-400/80 shadow-[0_0_15px_rgba(52,211,153,0.3)]" : ""
          }`}
        >
          {/* Hold Progress Fill */}
          {isHolding && (
            <div
              className="absolute inset-0 bg-emerald-500/35 pointer-events-none transition-none"
              style={{
                width: `${Math.min(100, holdProgress * 100)}%`,
              }}
            />
          )}

          <span className="relative z-10 flex items-center gap-1.5 font-mono">
            {isSigning ? (
              <>
                <Sparkles className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                <span>
                  {t("treasury.signing.signingAndCommitting", "Signing & Committing...")}
                </span>
              </>
            ) : isHolding ? (
              <>
                <Lock className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                <span>
                  {t("treasury.signing.holdCountdown", "Hold to Sign: {{seconds}}s", {
                    seconds: ((holdDurationMs * (1 - holdProgress)) / 1000).toFixed(1),
                  })}
                </span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {paymentMode === "dues"
                    ? t("treasury.signing.holdToSignDues", "Hold to Sign ({{amount}})", {
                        amount: `${currency} ${duesCalculatedAmount.toLocaleString("id-ID")}`,
                      })
                    : t("treasury.signing.holdToSignCommit", "Hold to Sign & Commit")}
                </span>
              </>
            )}
          </span>
        </Button>
      </div>
      {!isSubmitDisabled && !isSigning && (
        <p className="text-[11px] font-mono text-muted-foreground text-center sm:text-right">
          {t("treasury.signing.cannotUndo", "You cannot undo this action.")}
        </p>
      )}
    </div>
  );
}
