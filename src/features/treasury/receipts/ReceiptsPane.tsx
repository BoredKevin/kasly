import { useState, useMemo } from "react";
import { useQuery, useMutation } from "convex/react";
import { useTranslation } from "react-i18next";
import { Link } from "wouter";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import { Button, CardContent, CardHeader, CardTitle } from "@boredkevin/ui";
import {
  Plus,
  Printer,
  PenLine,
  Ban,
  ExternalLink,
  Ticket,
  Search,
} from "lucide-react";
import {
  Panel,
  StatusPill,
  EmptyState,
  ResponsiveDialog,
  PageHeader,
} from "../../../ui";
import { PrintReceiptsModal } from "./PrintReceiptsModal";
import { PrintableReceiptItem } from "./types";

interface ReceiptsPaneProps {
  organizationId: Id<"organizations">;
  organizationName: string;
  activeFundId: Id<"funds"> | null;
  canSign: boolean;
  canAdmin: boolean;
  onOpenRecordWithCode: (code: string, fundId: Id<"funds">) => void;
}

type StatusFilter = "all" | "unrecorded" | "recorded" | "voided";

export function ReceiptsPane({
  organizationId,
  organizationName,
  activeFundId,
  canSign,
  canAdmin,
  onOpenRecordWithCode,
}: ReceiptsPaneProps) {
  const { t } = useTranslation();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Queries
  const funds = useQuery(api.treasury.funds.list, { organizationId });
  const receiptConfig = useQuery(api.treasury.receipts.getReceiptConfig, {
    organizationId,
  });
  const receipts = useQuery(api.treasury.receipts.listReceipts, {
    organizationId,
    status: statusFilter === "all" ? undefined : statusFilter,
    limit: 150,
  });

  // Mutations
  const createBatch = useMutation(api.treasury.receipts.createPhysicalBatch);
  const voidReceipt = useMutation(api.treasury.receipts.voidReceipt);

  // Batch Generation Modal state
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [batchFundId, setBatchFundId] = useState<string>("");
  const [batchCount, setBatchCount] = useState<string>("4");
  const [batchLabel, setBatchLabel] = useState<string>("");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Print Modal state
  const [printItems, setPrintItems] = useState<PrintableReceiptItem[] | null>(
    null
  );

  // Void Modal state
  const [voidTarget, setVoidTarget] = useState<{
    id: Id<"receipts">;
    code: string;
  } | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [isVoiding, setIsVoiding] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);

  const activeFunds = useMemo(
    () => funds?.filter((f) => !f.isArchived) ?? [],
    [funds]
  );

  const effectiveBatchFundId =
    batchFundId || activeFundId || activeFunds[0]?._id || "";

  const filteredReceipts = useMemo(() => {
    if (!receipts) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return receipts;
    return receipts.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        (r.label && r.label.toLowerCase().includes(q)) ||
        (r.entryMemo && r.entryMemo.toLowerCase().includes(q)) ||
        r.fundName.toLowerCase().includes(q)
    );
  }, [receipts, searchQuery]);

  const toPrintableItem = (
    r: NonNullable<typeof receipts>[number]
  ): PrintableReceiptItem => {
    if (r.status === "recorded" && r.entryHash && r.entrySequenceNumber) {
      return {
        kind: "recorded",
        code: r.code,
        entryHash: r.entryHash,
        sequenceNumber: r.entrySequenceNumber,
        organizationName,
        fundName: r.fundName,
        currency: r.currency,
        amount: r.entryAmount ?? 0,
        direction: r.entryDirection ?? "credit",
        memo: r.entryMemo ?? "",
        timestamp: r.entryTimestamp ?? r.issuedAt,
        signerName: r.recordedByName,
        footerNote: receiptConfig?.receiptFooterNote,
      };
    }
    return {
      kind: "physical",
      code: r.code,
      organizationName,
      fundName: r.fundName,
      currency: r.currency,
      issuedAt: r.issuedAt,
      label: r.label,
      footerNote: receiptConfig?.receiptFooterNote,
    };
  };

  const handleGenerateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveBatchFundId) return;
    const countNum = Number(batchCount);
    if (!Number.isInteger(countNum) || countNum < 1 || countNum > 50) {
      setCreateError(
        t(
          "treasury.receipts.batchCountError",
          "Count must be between 1 and 50."
        )
      );
      return;
    }

    setIsCreating(true);
    setCreateError(null);
    try {
      const result = await createBatch({
        organizationId,
        fundId: effectiveBatchFundId as Id<"funds">,
        count: countNum,
        label: batchLabel.trim() || undefined,
      });

      const fund = activeFunds.find((f) => f._id === effectiveBatchFundId);
      setIsGenerateOpen(false);
      setBatchLabel("");
      setPrintItems(
        result.receipts.map((r) => ({
          kind: "physical" as const,
          code: r.code,
          organizationName,
          fundName: fund?.name ?? "Fund",
          currency: fund?.currency ?? "IDR",
          issuedAt: r.issuedAt,
          label: batchLabel.trim() || undefined,
          footerNote: receiptConfig?.receiptFooterNote,
        }))
      );
    } catch (err: unknown) {
      setCreateError(
        err instanceof Error ? err.message : "Failed to generate receipts."
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    setIsVoiding(true);
    setVoidError(null);
    try {
      await voidReceipt({
        receiptId: voidTarget.id,
        reason: voidReason.trim(),
      });
      setVoidTarget(null);
      setVoidReason("");
    } catch (err: unknown) {
      setVoidError(
        err instanceof Error ? err.message : "Failed to void receipt."
      );
    } finally {
      setIsVoiding(false);
    }
  };

  const unrecordedPrintable = filteredReceipts
    .filter((r) => r.status === "unrecorded")
    .map(toPrintableItem);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("treasury.receipts.pageTitle", "Receipts")}
        description={t(
          "treasury.receipts.pageDesc",
          "Generate pre-numbered physical receipt slips, track recording status, and print receipts."
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {unrecordedPrintable.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                chamfer="none"
                onClick={() => setPrintItems(unrecordedPrintable)}
                className="min-h-[44px] sm:min-h-9 text-xs flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>
                  {t("treasury.receipts.printUnrecorded", "Print Unrecorded")} (
                  {unrecordedPrintable.length})
                </span>
              </Button>
            )}
            {(canSign || canAdmin) && (
              <Button
                type="button"
                variant="default"
                size="sm"
                chamfer="none"
                onClick={() => setIsGenerateOpen(true)}
                className="min-h-[44px] sm:min-h-9 text-xs flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {t(
                    "treasury.receipts.generateBatch",
                    "Generate Physical Slips"
                  )}
                </span>
              </Button>
            )}
          </div>
        }
      />

      {/* Filters */}
      <Panel>
        <CardContent className="p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(["all", "unrecorded", "recorded", "voided"] as const).map(
              (tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 min-h-[44px] sm:min-h-8 text-xs font-medium rounded-[var(--fintech-radius-sm)] border transition-colors cursor-pointer ${
                    statusFilter === tab
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-secondary/30 text-muted-foreground border-border hover:text-foreground"
                  }`}
                >
                  {t(`treasury.receipts.filter_${tab}`, tab.toUpperCase())}
                </button>
              )
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(
                "treasury.receipts.searchPlaceholder",
                "Search code, label, memo..."
              )}
              className="w-full min-h-[44px] sm:min-h-8 pl-8 pr-3 py-1.5 text-base sm:text-xs bg-background border border-border rounded-[var(--fintech-radius-sm)] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </CardContent>
      </Panel>

      {/* Receipts List */}
      <Panel>
        <CardHeader className="pb-3 border-b border-border/70">
          <CardTitle className="text-sm font-semibold flex items-center justify-between">
            <span>{t("treasury.receipts.listTitle", "Issued Receipts")}</span>
            <span className="text-xs font-mono text-muted-foreground">
              {filteredReceipts.length}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {receipts === undefined ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              {t("common.loading", "Loading...")}
            </div>
          ) : filteredReceipts.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Ticket className="w-6 h-6" />}
                title={t("treasury.receipts.emptyTitle", "No receipts found")}
                description={t(
                  "treasury.receipts.emptyDesc",
                  "Generate physical receipt slips or print a recorded transaction to see receipts here."
                )}
              />
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {filteredReceipts.map((r) => (
                <div
                  key={r._id}
                  className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/20 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-sm text-foreground">
                        {r.code}
                      </span>
                      <StatusPill
                        tone={
                          r.status === "recorded"
                            ? "success"
                            : r.status === "voided"
                            ? "danger"
                            : "warning"
                        }
                      >
                        {t(`treasury.receipts.status_${r.status}`, r.status)}
                      </StatusPill>
                      <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-secondary/60 text-muted-foreground">
                        {r.type}
                      </span>
                    </div>

                    <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-medium text-foreground">
                        {r.fundName}
                      </span>
                      {r.label && <span>· {r.label}</span>}
                      <span>
                        · {new Date(r.issuedAt).toLocaleDateString()}
                      </span>
                    </div>

                    {r.status === "recorded" && r.entryAmount !== undefined && (
                      <div className="text-xs text-foreground font-medium">
                        <span className="font-mono">
                          {r.entryDirection === "credit" ? "+" : "-"}
                          {r.currency} {r.entryAmount.toLocaleString()}
                        </span>{" "}
                        <span className="text-muted-foreground">
                          — {r.entryMemo}
                        </span>
                      </div>
                    )}

                    {r.status === "voided" && r.voidReason && (
                      <div className="text-xs text-destructive-foreground">
                        {t("treasury.receipts.voidReasonLabel", "Reason")}:{" "}
                        {r.voidReason}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {r.status === "unrecorded" && canSign && (
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        chamfer="none"
                        onClick={() => onOpenRecordWithCode(r.code, r.fundId)}
                        className="min-h-[44px] sm:min-h-8 text-xs flex items-center gap-1"
                      >
                        <PenLine className="w-3.5 h-3.5" />
                        <span>
                          {t("treasury.receipts.recordBtn", "Record")}
                        </span>
                      </Button>
                    )}

                    {r.status !== "voided" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        chamfer="none"
                        onClick={() => setPrintItems([toPrintableItem(r)])}
                        className="min-h-[44px] sm:min-h-8 text-xs flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>{t("treasury.receipts.printAction", "Print")}</span>
                      </Button>
                    )}

                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      chamfer="none"
                      className="min-h-[44px] sm:min-h-8 text-xs flex items-center gap-1"
                    >
                      <Link href={`/r/${r.code}`}>
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{t("treasury.receipts.verifyBtn", "Verify")}</span>
                      </Link>
                    </Button>

                    {r.status === "unrecorded" && canAdmin && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        chamfer="none"
                        onClick={() => {
                          setVoidTarget({ id: r._id, code: r.code });
                          setVoidReason("");
                          setVoidError(null);
                        }}
                        className="min-h-[44px] sm:min-h-8 text-xs text-destructive-foreground border-destructive/40 hover:bg-destructive/15 flex items-center gap-1"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>{t("treasury.receipts.voidBtn", "Void")}</span>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Panel>

      {/* Generate Batch Modal */}
      <ResponsiveDialog
        isOpen={isGenerateOpen}
        onClose={() => setIsGenerateOpen(false)}
        title={t(
          "treasury.receipts.generateBatchTitle",
          "Generate Physical Receipt Slips"
        )}
        description={t(
          "treasury.receipts.generateBatchDesc",
          "Issue 1 to 50 pre-numbered receipt slips ready to print and hand out."
        )}
        maxWidth="sm"
      >
        <form onSubmit={handleGenerateBatch} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              {t("treasury.receipts.selectFund", "Fund")}
            </label>
            <select
              value={effectiveBatchFundId}
              onChange={(e) => setBatchFundId(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-9 px-3 py-2 text-base sm:text-xs bg-background border border-border rounded-[var(--fintech-radius-sm)] text-foreground"
            >
              {activeFunds.map((f) => (
                <option key={f._id} value={f._id}>
                  {f.name} ({f.currency})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              {t("treasury.receipts.slipCount", "Number of Slips (1–50)")}
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={batchCount}
              onChange={(e) => setBatchCount(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-9 px-3 py-2 text-base sm:text-xs font-mono bg-background border border-border rounded-[var(--fintech-radius-sm)] text-foreground"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              {t("treasury.receipts.batchLabel", "Batch Label (Optional)")}
            </label>
            <input
              type="text"
              value={batchLabel}
              onChange={(e) => setBatchLabel(e.target.value)}
              placeholder={t(
                "treasury.receipts.batchLabelPlaceholder",
                "e.g., Buku Kwitansi #1"
              )}
              className="w-full min-h-[44px] sm:min-h-9 px-3 py-2 text-base sm:text-xs bg-background border border-border rounded-[var(--fintech-radius-sm)] text-foreground"
            />
          </div>

          {createError && (
            <div className="p-2.5 bg-destructive/15 border border-destructive/40 text-destructive-foreground text-xs rounded-[var(--fintech-radius-sm)]">
              {createError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              chamfer="none"
              onClick={() => setIsGenerateOpen(false)}
              className="min-h-[44px] sm:min-h-9"
            >
              {t("common.cancel", "Cancel")}
            </Button>
            <Button
              type="submit"
              variant="default"
              size="sm"
              chamfer="none"
              disabled={isCreating || !effectiveBatchFundId}
              className="min-h-[44px] sm:min-h-9"
            >
              {isCreating
                ? t("common.generating", "Generating...")
                : t(
                    "treasury.receipts.generateAndPrint",
                    "Generate & Print"
                  )}
            </Button>
          </div>
        </form>
      </ResponsiveDialog>

      {/* Void Receipt Modal */}
      <ResponsiveDialog
        isOpen={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={t("treasury.receipts.voidTitle", "Void Physical Receipt")}
        description={
          voidTarget
            ? t(
                "treasury.receipts.voidDesc",
                "Voiding {{code}} permanently prevents it from being recorded.",
                { code: voidTarget.code }
              )
            : ""
        }
        maxWidth="sm"
      >
        <form onSubmit={handleConfirmVoid} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              {t("treasury.receipts.voidReasonLabel", "Reason")}
            </label>
            <input
              type="text"
              required
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder={t(
                "treasury.receipts.voidReasonPlaceholder",
                "e.g., Damaged slip, misprint, lost"
              )}
              className="w-full min-h-[44px] sm:min-h-9 px-3 py-2 text-base sm:text-xs bg-background border border-border rounded-[var(--fintech-radius-sm)] text-foreground"
            />
          </div>

          {voidError && (
            <div className="p-2.5 bg-destructive/15 border border-destructive/40 text-destructive-foreground text-xs rounded-[var(--fintech-radius-sm)]">
              {voidError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              chamfer="none"
              onClick={() => setVoidTarget(null)}
              className="min-h-[44px] sm:min-h-9"
            >
              {t("common.cancel", "Cancel")}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              chamfer="none"
              disabled={isVoiding || !voidReason.trim()}
              className="min-h-[44px] sm:min-h-9"
            >
              {isVoiding
                ? t("common.processing", "Processing...")
                : t("treasury.receipts.confirmVoid", "Void Receipt")}
            </Button>
          </div>
        </form>
      </ResponsiveDialog>

      {/* Print Modal */}
      {printItems && (
        <PrintReceiptsModal
          isOpen={Boolean(printItems)}
          onClose={() => setPrintItems(null)}
          items={printItems}
          defaultPaperSize={receiptConfig?.defaultPaperSize ?? "a4_4up"}
        />
      )}
    </div>
  );
}
