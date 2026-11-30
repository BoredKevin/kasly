import { useState, useEffect } from "react";
import { useMutation, useQuery, useConvex } from "convex/react";
import { useTranslation } from "react-i18next";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import { ResponsiveDialog } from "../../../ui";
import { Button } from "@boredkevin/ui";
import {
  PenLine,
  CalendarDays,
} from "lucide-react";
import { useDeviceSigningKey } from "../hooks/useDeviceSigningKey";
import { AuthorizeDeviceCard } from "./AuthorizeDeviceCard";
import { ManualPaymentForm } from "./payment/ManualPaymentForm";
import { DuesPaymentForm } from "./payment/DuesPaymentForm";
import { AdvancedSigningOptions } from "./payment/AdvancedSigningOptions";
import { HoldToSignButton } from "./payment/HoldToSignButton";

interface RecordPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: Id<"organizations">;
  defaultFundId: Id<"funds"> | null;
  initialMode?: "manual" | "dues";
  prefillUserId?: Id<"users"> | null;
  prefillDuesEventId?: Id<"duesEvents"> | null;
  prefillPeriodCount?: number;
  prefillReceiptCode?: string | null;
  onSuccess?: () => void;
  onOpenKeyGen?: () => void;
}

function formatPeriodsRange(periods: Array<{ periodLabel: string }>): string {
  if (periods.length === 0) return "";
  if (periods.length === 1) return periods[0].periodLabel;
  const first = periods[0].periodLabel;
  const last = periods[periods.length - 1].periodLabel;
  if (first === last) return first;
  return `${first} – ${last}`;
}

export function RecordPaymentModal({
  isOpen,
  onClose,
  organizationId,
  defaultFundId,
  initialMode = "manual",
  prefillUserId = null,
  prefillDuesEventId: _prefillDuesEventId = null,
  prefillPeriodCount = 1,
  prefillReceiptCode = null,
  onSuccess,
}: RecordPaymentModalProps) {
  const { t } = useTranslation();
  const convex = useConvex();
  const funds = useQuery(api.treasury.funds.list, { organizationId });
  const members = useQuery(api.members.list, { organizationId });
  const device = useDeviceSigningKey(organizationId);

  const [paymentMode, setPaymentMode] = useState<"manual" | "dues">(initialMode);
  const [selectedFundIdState, setSelectedFundIdState] = useState<Id<"funds"> | null>(
    defaultFundId ?? null
  );
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedFundIdState(defaultFundId ?? null);
    }
  }, [isOpen, defaultFundId]);

  // Derived effective fund and key IDs
  const selectedFundId = selectedFundIdState ?? defaultFundId ?? funds?.[0]?._id ?? null;

  // Physical receipt code linking
  const [receiptCode, setReceiptCode] = useState<string>(prefillReceiptCode ?? "");
  const unrecordedReceipts = useQuery(
    api.treasury.receipts.listReceipts,
    isOpen && selectedFundId
      ? { organizationId, fundId: selectedFundId, status: "unrecorded", limit: 30 }
      : "skip"
  );

  useEffect(() => {
    if (isOpen) {
      setReceiptCode(prefillReceiptCode ?? "");
    }
  }, [isOpen, prefillReceiptCode]);

  // Manual payment state
  const [direction, setDirection] = useState<"credit" | "debit">("credit");
  const [amountInput, setAmountInput] = useState<string>("");
  const [memo, setMemo] = useState<string>("");

  // Dues payment state
  const [manualDuesUserId, setManualDuesUserId] = useState<string>("");
  const duesUserId = prefillUserId ?? manualDuesUserId;

  const [duesPeriodCount, setDuesPeriodCount] = useState<number>(prefillPeriodCount);
  const [showDuesBreakdown, setShowDuesBreakdown] = useState<boolean>(false);
  const [customDuesMemo, setCustomDuesMemo] = useState<string>("");

  const [isSigning, setIsSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const commitEntry = useMutation(api.treasury.ledger.commitEntry);
  const markDuesPaid = useMutation(api.treasury.dues.markDuesPaid);

  // Query unpaid periods for selected dues user in selected fund
  const unpaidPeriods = useQuery(
    api.treasury.dues.getMemberUnpaidPeriods,
    duesUserId && selectedFundId
      ? { organizationId, fundId: selectedFundId, userId: duesUserId as Id<"users"> }
      : "skip"
  );

  // Auto-update dues memo when user or periods change
  const selectedMember = members?.find((m) => m.userId === duesUserId);
  const selectedPeriodsToPay = unpaidPeriods?.slice(0, duesPeriodCount) ?? [];
  const duesCalculatedAmount = selectedPeriodsToPay.reduce((sum, p) => sum + p.amount, 0);

  const periodRangeLabel = formatPeriodsRange(selectedPeriodsToPay);
  const defaultDuesMemo =
    selectedMember && selectedPeriodsToPay.length > 0
      ? `Dues Payment (${selectedPeriodsToPay.length} cycle${selectedPeriodsToPay.length > 1 ? "s" : ""}: ${periodRangeLabel}) - ${selectedMember.nickname || selectedMember.name || "Member"}`
      : "";

  const effectiveDuesMemo = customDuesMemo || defaultDuesMemo;

  const isSubmitDisabled = Boolean(
    isSigning ||
    !selectedFundId ||
    device.status !== "ready" ||
    (paymentMode === "manual" ? !amountInput || !memo.trim() : !duesUserId || duesCalculatedAmount <= 0)
  );

  const executeCommit = async () => {
    if (!selectedFundId || isSubmitDisabled) return;

    setIsSigning(true);
    setError(null);

    try {
      // 1. Query chain HEAD to determine sequence and previousHash
      const latestEntry = await convex.query(api.treasury.ledger.getLatestEntry, {
        fundId: selectedFundId,
      });

      const sequenceNumber = latestEntry.nextSequenceNumber;
      const previousHash = latestEntry.nextPreviousHash;

      if (paymentMode === "manual") {
        const parsedAmount = parseInt(amountInput.replace(/[^0-9]/g, ""), 10);
        if (isNaN(parsedAmount) || parsedAmount <= 0) {
          setError("Amount must be a positive integer in smallest currency units.");
          setIsSigning(false);
          return;
        }

        if (!memo.trim()) {
          setError("Memo cannot be empty.");
          setIsSigning(false);
          return;
        }

        // 2. Construct signing payload and digitally sign via Web Crypto
        const { signature, keyId } = await device.signPayload({
          fundId: selectedFundId,
          sequenceNumber,
          previousHash,
          direction,
          amount: parsedAmount,
          memo: memo.trim(),
        });

        // 3. Submit signed entry to Convex backend
        await commitEntry({
          fundId: selectedFundId,
          previousHash,
          direction,
          amount: parsedAmount,
          memo: memo.trim(),
          keyId,
          signature,
          receiptCode: receiptCode.trim() || undefined,
        });

        setAmountInput("");
        setMemo("");
        setReceiptCode("");
      } else {
        // DUES PAYMENT MODE
        if (!duesUserId) {
          setError("Please select a member.");
          setIsSigning(false);
          return;
        }

        if (duesCalculatedAmount <= 0 || selectedPeriodsToPay.length === 0) {
          setError("Selected member has no outstanding periods to pay.");
          setIsSigning(false);
          return;
        }

        const finalDuesMemo = effectiveDuesMemo.trim() || `Dues Payment - ${selectedMember?.nickname || selectedMember?.name || "Member"}`;

        const { signature, keyId } = await device.signPayload({
          fundId: selectedFundId,
          sequenceNumber,
          previousHash,
          direction: "credit",
          amount: duesCalculatedAmount,
          memo: finalDuesMemo,
        });

        await markDuesPaid({
          organizationId,
          userId: duesUserId as Id<"users">,
          fundId: selectedFundId,
          periodCount: duesPeriodCount,
          keyId,
          previousHash,
          signature,
          memo: finalDuesMemo,
          receiptCode: receiptCode.trim() || undefined,
        });
        setReceiptCode("");
      }

      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to sign or commit ledger entry."
      );
    } finally {
      setIsSigning(false);
    }
  };

  const currentFund = funds?.find((f) => f._id === selectedFundId);
  const currency = currentFund?.currency ?? "IDR";

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onClose={onClose}
      title={paymentMode === "dues" ? t("treasury.dues.recordPayment", "Record Dues Payment") : t("treasury.ledger.recordEntry", "Record Ledger Entry")}
      description={
        paymentMode === "dues"
          ? "Cryptographically sign and credit member dues payment into the treasury."
          : "Digitally sign and commit an immutable treasury transaction."
      }
      maxWidth="lg"
    >
      <div className="pt-2 space-y-4">
        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-muted/40 border border-border/70 rounded-[var(--fintech-radius-sm)]">
          <Button
            type="button"
            variant={paymentMode === "manual" ? "default" : "ghost"}
            chamfer="none"
            size="sm"
            onClick={() => {
              setPaymentMode("manual");
              setError(null);
            }}
            className={`text-xs flex items-center justify-center gap-2 cursor-pointer ${
              paymentMode === "manual" ? "" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>Manual Entry</span>
          </Button>

          <Button
            type="button"
            variant={paymentMode === "dues" ? "default" : "ghost"}
            chamfer="none"
            size="sm"
            onClick={() => {
              setPaymentMode("dues");
              setError(null);
            }}
            className={`text-xs flex items-center justify-center gap-2 cursor-pointer ${
              paymentMode === "dues" ? "" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Dues Payment</span>
          </Button>
        </div>

        {device.status !== "loading" && device.status !== "ready" ? (
          <AuthorizeDeviceCard organizationId={organizationId} status={device.status} />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
            className="space-y-4"
          >
            {paymentMode === "manual" ? (
              <ManualPaymentForm
                direction={direction}
                amountInput={amountInput}
                memo={memo}
                currency={currentFund?.currency ?? "Units"}
                isSigning={isSigning}
                onDirectionChange={setDirection}
                onAmountChange={setAmountInput}
                onMemoChange={setMemo}
              />
            ) : (
              <DuesPaymentForm
                members={members}
                duesUserId={duesUserId}
                unpaidPeriods={unpaidPeriods}
                duesPeriodCount={duesPeriodCount}
                showDuesBreakdown={showDuesBreakdown}
                effectiveDuesMemo={effectiveDuesMemo}
                defaultDuesMemo={defaultDuesMemo}
                currency={currency}
                duesCalculatedAmount={duesCalculatedAmount}
                selectedPeriodsToPay={selectedPeriodsToPay}
                periodRangeLabel={periodRangeLabel}
                isSigning={isSigning}
                onUserSelect={(userId) => {
                  setManualDuesUserId(userId);
                  setDuesPeriodCount(1);
                }}
                onPeriodCountChange={setDuesPeriodCount}
                onToggleBreakdown={() => setShowDuesBreakdown((prev) => !prev)}
                onCustomMemoChange={setCustomDuesMemo}
              />
            )}

            {/* Optional Physical Receipt Code Link */}
            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-medium text-muted-foreground flex items-center justify-between">
                <span>
                  {t(
                    "treasury.receipts.linkPhysicalCode",
                    "Link Physical Receipt Code (Optional)"
                  )}
                </span>
                {unrecordedReceipts && unrecordedReceipts.length > 0 && (
                  <span className="text-[11px] font-mono text-muted-foreground">
                    {unrecordedReceipts.length}{" "}
                    {t("treasury.receipts.availableSlips", "available")}
                  </span>
                )}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={receiptCode}
                  onChange={(e) => setReceiptCode(e.target.value.toUpperCase())}
                  placeholder="KSL-XXXXXX"
                  disabled={isSigning}
                  className="flex-1 min-h-[44px] sm:min-h-9 px-3 py-2 text-base sm:text-xs font-mono uppercase bg-background border border-border rounded-[var(--fintech-radius-sm)] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
                {unrecordedReceipts && unrecordedReceipts.length > 0 && (
                  <select
                    value={
                      unrecordedReceipts.some((r) => r.code === receiptCode)
                        ? receiptCode
                        : ""
                    }
                    onChange={(e) => {
                      if (e.target.value) setReceiptCode(e.target.value);
                    }}
                    disabled={isSigning}
                    aria-label={t(
                      "treasury.receipts.selectUnrecordedSlip",
                      "Select unrecorded slip"
                    )}
                    className="sm:w-44 min-h-[44px] sm:min-h-9 px-2.5 py-2 text-base sm:text-xs font-mono bg-background border border-border rounded-[var(--fintech-radius-sm)] text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="">
                      {t("treasury.receipts.pickSlip", "Pick a slip...")}
                    </option>
                    {unrecordedReceipts.map((r) => (
                      <option key={r._id} value={r.code}>
                        {r.code}
                        {r.label ? ` (${r.label})` : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Advanced Options Toggle */}
            <AdvancedSigningOptions
              funds={funds}
              selectedFundId={selectedFundId}
              defaultFundId={defaultFundId}
              currentFundName={currentFund?.name}
              isSigning={isSigning}
              showAdvanced={showAdvanced}
              onToggleAdvanced={() => setShowAdvanced(!showAdvanced)}
              onFundChange={setSelectedFundIdState}
            />

            {error && (
              <div className="p-2.5 bg-destructive/15 border border-destructive/40 text-destructive-foreground text-xs font-mono">
                {error}
              </div>
            )}

            <HoldToSignButton
              paymentMode={paymentMode}
              currency={currency}
              duesCalculatedAmount={duesCalculatedAmount}
              isSigning={isSigning}
              isSubmitDisabled={isSubmitDisabled}
              cancelLabel={t("common.cancel")}
              onClose={onClose}
              onSubmit={() => {
                void executeCommit();
              }}
            />
          </form>
        )}
      </div>
    </ResponsiveDialog>
  );
}
