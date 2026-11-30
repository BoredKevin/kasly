import { useState } from "react";
import { useMutation, useConvex } from "convex/react";
import { useTranslation } from "react-i18next";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import { ResponsiveDialog } from "../../../ui";
import {
  Button,
  Input,
  Badge,
} from "@boredkevin/ui";
import {
  AlertTriangle,
  Check,
  Loader2,
} from "lucide-react";
import { useDeviceSigningKey } from "../hooks/useDeviceSigningKey";
import { AuthorizeDeviceCard } from "./AuthorizeDeviceCard";

export interface TargetLedgerEntry {
  _id: Id<"ledgerEntries">;
  fundId: Id<"funds">;
  sequenceNumber: number;
  direction: string;
  amount: number;
  memo: string;
  keyId: string;
  duesEventId?: Id<"duesEvents">;
}

interface RevertEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: Id<"organizations">;
  entry: TargetLedgerEntry | null;
  currency?: string;
  onSuccess?: () => void;
  onOpenKeyGen?: () => void;
}

export function RevertEntryModal({
  isOpen,
  onClose,
  organizationId,
  entry,
  currency = "---",
  onSuccess,
}: RevertEntryModalProps) {
  const { t } = useTranslation();
  const convex = useConvex();
  const device = useDeviceSigningKey(organizationId);

  const [reason, setReason] = useState<string>("");
  const [isSigning, setIsSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const revertEntryMutation = useMutation(api.treasury.ledger.revertEntry);

  if (!isOpen || !entry || typeof document === "undefined") return null;

  const compensatingDirection = entry.direction === "credit" ? "debit" : "credit";
  const isTargetCredit = entry.direction === "credit";

  const isSubmitDisabled = Boolean(
    isSigning || device.status !== "ready" || !reason.trim()
  );

  const executeRevert = async () => {
    if (!reason.trim() || isSubmitDisabled) return;

    setIsSigning(true);
    setError(null);

    try {
      // 1. Query chain HEAD to determine sequence and previousHash
      const latestEntry = await convex.query(api.treasury.ledger.getLatestEntry, {
        fundId: entry.fundId,
      });

      const sequenceNumber = latestEntry.nextSequenceNumber;
      const previousHash = latestEntry.nextPreviousHash;
      const memo = `Revert #${entry.sequenceNumber}: ${reason.trim()}`;

      // 2. Construct signing payload for compensating transaction and digitally sign via Web Crypto
      const { signature, keyId } = await device.signPayload({
        fundId: entry.fundId,
        sequenceNumber,
        previousHash,
        direction: compensatingDirection,
        amount: entry.amount,
        memo,
      });

      // 3. Submit revert mutation to Convex backend
      await revertEntryMutation({
        targetEntryId: entry._id,
        reason: reason.trim(),
        keyId,
        previousHash,
        signature,
      });

      setReason("");
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      console.error("Revert failure:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Failed to sign and commit compensating entry."
      );
    } finally {
      setIsSigning(false);
    }
  };

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onClose={onClose}
      title={`${t("treasury.ledger.revertEntry", "Revert Transaction")} #${entry.sequenceNumber}`}
      description="Append an offsetting compensating transaction to HEAD."
      maxWidth="lg"
    >
      <div className="pt-2 space-y-4">
        {error && (
              <div className="p-3 bg-destructive/10 border border-destructive/40 text-xs font-mono text-destructive-foreground space-y-1">
                <p className="font-bold uppercase tracking-wider text-[10px]">
                  Revert Error
                </p>
                <p className="leading-snug">{error}</p>
              </div>
            )}

            {/* Target Entry Summary Banner */}
            <div className="p-3 bg-muted/20 border border-border/70 rounded-[var(--fintech-radius-sm)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className={`text-[10px] font-mono px-1.5 py-0.5 ${
                      isTargetCredit
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                        : "bg-red-500/15 text-red-300 border-red-500/30"
                    }`}
                  >
                    {isTargetCredit ? "CREDIT" : "DEBIT"}
                  </Badge>
                  <span className="font-bold font-mono text-sm text-foreground">
                    {currency} {entry.amount.toLocaleString()}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1 truncate max-w-[260px] sm:max-w-md">
                  "{entry.memo}"
                </p>
              </div>
              <span className="text-xs font-mono text-muted-foreground shrink-0">
                #{entry.sequenceNumber}
              </span>
            </div>

            {/* Concise Reversal Notice */}
            <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-[var(--fintech-radius-xs)] text-xs text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">
                Appends an offsetting <strong>{compensatingDirection.toUpperCase()}</strong> of {currency} {entry.amount.toLocaleString()} to chain HEAD.
                {entry.duesEventId && " Linked dues status will be restored to unpaid."}
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
              }}
              className="space-y-3.5 pt-1"
            >
              {/* Revert Reason */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  Reason for Reversal *
                </label>
                <Input
                  type="text"
                  placeholder="e.g. Duplicate entry, refund, clerical error"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={isSigning}
                  required
                  chamfer="none"
                  className="text-xs"
                />
              </div>

              {device.status !== "loading" && device.status !== "ready" && (
                <AuthorizeDeviceCard organizationId={organizationId} status={device.status} compact />
              )}

              {/* Form Action Buttons */}
              <div className="pt-3 border-t border-border">
                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    chamfer="none"
                    disabled={isSigning}
                    onClick={onClose}
                    className="cursor-pointer text-xs"
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    chamfer="none"
                    disabled={isSubmitDisabled}
                    onClick={() => {
                      void executeRevert();
                    }}
                    className="text-xs flex items-center justify-center gap-1.5 cursor-pointer px-4 py-2 min-w-[160px]"
                  >
                    {isSigning ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{t("treasury.signing.confirmingReversal", "Confirming...")}</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>{t("treasury.signing.confirmReversal", "Confirm Reversal")}</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </form>
      </div>
    </ResponsiveDialog>
  );
}
