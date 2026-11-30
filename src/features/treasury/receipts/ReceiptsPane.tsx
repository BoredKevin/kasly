import { useState, useMemo } from "react";
import { useQuery, useMutation } from "convex/react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "wouter";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import {
  Button,
  CardContent,
  CardHeader,
  CardTitle,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@boredkevin/ui";
import {
  Plus,
  Printer,
  PenLine,
  Ban,
  ExternalLink,
  Ticket,
  Search,
  MoreHorizontal,
  Copy,
  Check,
} from "lucide-react";
import {
  Panel,
  StatusPill,
  EmptyState,
  ResponsiveDialog,
  ConfirmDialog,
  PageHeader,
} from "../../../ui";
import { useFormat } from "../../../hooks/useFormat";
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
  const [, setLocation] = useLocation();
  const { date: formatDate, money: formatMoney } = useFormat();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Queries — fetch all statuses (up to 150) so inline filter counts stay accurate
  const funds = useQuery(api.treasury.funds.list, { organizationId });
  const receiptConfig = useQuery(api.treasury.receipts.getReceiptConfig, {
    organizationId,
  });
  const receipts = useQuery(api.treasury.receipts.listReceipts, {
    organizationId,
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

  // Void ConfirmDialog state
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

  const statusCounts = useMemo(() => {
    const counts = { all: 0, unrecorded: 0, recorded: 0, voided: 0 };
    if (!receipts) return counts;
    counts.all = receipts.length;
    for (const r of receipts) {
      if (r.status === "unrecorded") counts.unrecorded++;
      else if (r.status === "recorded") counts.recorded++;
      else if (r.status === "voided") counts.voided++;
    }
    return counts;
  }, [receipts]);

  const filteredReceipts = useMemo(() => {
    if (!receipts) return [];
    const q = searchQuery.trim().toLowerCase();
    return receipts.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        (r.label && r.label.toLowerCase().includes(q)) ||
        (r.entryMemo && r.entryMemo.toLowerCase().includes(q)) ||
        r.fundName.toLowerCase().includes(q)
      );
    });
  }, [receipts, statusFilter, searchQuery]);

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

  const handleConfirmVoid = async () => {
    if (!voidTarget) return;
    const trimmedReason = voidReason.trim();
    if (!trimmedReason) {
      setVoidError(
        t("treasury.receipts.voidReasonRequired", "Please enter a reason.")
      );
      return;
    }
    setIsVoiding(true);
    setVoidError(null);
    try {
      await voidReceipt({
        receiptId: voidTarget.id,
        reason: trimmedReason,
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

  const handleCopyLink = async (code: string) => {
    const url = `${window.location.origin}/r/${code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(code);
      setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 2000);
    } catch {
      // Clipboard API unavailable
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
                className="min-h-[44px] sm:min-h-9 rounded-[var(--fintech-radius-sm)] text-xs flex items-center gap-1.5"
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
                className="min-h-[44px] sm:min-h-9 rounded-[var(--fintech-radius-sm)] text-xs flex items-center gap-1.5"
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

      {/* Unboxed Search + Single-Row Scrollable Filters */}
      <div className="space-y-2.5">
        <div className="relative w-full">
          <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(
              "treasury.receipts.searchPlaceholder",
              "Search code, label, memo..."
            )}
            className="w-full h-11 sm:h-9 pl-9 sm:pl-8 pr-3 text-base sm:text-xs bg-card/60 border border-border/80 rounded-[var(--fintech-radius-sm)] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap scrollbar-none pb-0.5">
          {(["all", "unrecorded", "recorded", "voided"] as const).map((tab) => {
            const isActive = statusFilter === tab;
            const count = statusCounts[tab];
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] sm:min-h-8 text-xs font-medium rounded-[var(--fintech-radius-sm)] border transition-colors cursor-pointer ${
                  isActive
                    ? "bg-primary/15 text-primary border-primary/40"
                    : "bg-card/50 text-muted-foreground border-border/70 hover:text-foreground hover:bg-muted/40"
                }`}
              >
                <span>
                  {t(`treasury.receipts.filter_${tab}`, tab.toUpperCase())}
                </span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isActive ? "text-primary/90" : "text-muted-foreground/80"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Receipts List */}
      <Panel>
        <CardHeader className="px-4 py-3 border-b border-border/70">
          <CardTitle className="text-sm font-semibold flex items-center justify-between">
            <span>{t("treasury.receipts.listTitle", "Issued Receipts")}</span>
            <span className="text-xs font-mono tabular-nums text-muted-foreground">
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
              {filteredReceipts.map((r) => {
                const statusTone =
                  r.status === "recorded"
                    ? "success"
                    : r.status === "voided"
                    ? "danger"
                    : "warning";

                const typeLabel = t(
                  `treasury.receipts.type_${r.type}`,
                  r.type === "physical" ? "Physical" : "Digital"
                );

                return (
                  <div
                    key={r._id}
                    className="py-3 px-4 flex items-center justify-between gap-3 hover:bg-muted/20 transition-colors"
                  >
                    {/* Left: clickable 2-line summary */}
                    <Link
                      href={`/r/${r.code}`}
                      className="min-w-0 flex-1 block group cursor-pointer"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-semibold text-sm text-foreground group-hover:text-primary transition-colors">
                          {r.code}
                        </span>
                        <StatusPill tone={statusTone}>
                          {t(`treasury.receipts.status_${r.status}`, r.status)}
                        </StatusPill>
                      </div>

                      <div className="mt-0.5 text-xs text-muted-foreground truncate">
                        <span>{formatDate(r.issuedAt)}</span>
                        <span> · {typeLabel}</span>
                        {r.status === "recorded" && r.entryAmount !== undefined ? (
                          <span className="font-mono text-foreground/90">
                            {" "}
                            · {r.entryDirection === "credit" ? "+" : "-"}
                            {formatMoney(r.entryAmount, r.currency)}
                          </span>
                        ) : r.label ? (
                          <span> · {r.label}</span>
                        ) : null}
                      </div>
                    </Link>

                    {/* Right: subtle tinted Record CTA + overflow menu */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {r.status === "unrecorded" && canSign && (
                        <button
                          type="button"
                          onClick={() => onOpenRecordWithCode(r.code, r.fundId)}
                          className="bg-primary/15 text-primary hover:bg-primary/25 border border-primary/30 rounded-[var(--fintech-radius-sm)] h-9 px-3 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <PenLine className="w-3.5 h-3.5" />
                          <span>
                            {t("treasury.receipts.recordBtn", "Record")}
                          </span>
                        </button>
                      )}

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label={t(
                              "treasury.receipts.moreActions",
                              "More actions"
                            )}
                            className="w-9 h-9 inline-flex items-center justify-center rounded-[var(--fintech-radius-sm)] border border-border/70 bg-background/60 hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          {r.status !== "voided" && (
                            <DropdownMenuItem
                              onClick={() =>
                                setPrintItems([toPrintableItem(r)])
                              }
                            >
                              <Printer className="w-3.5 h-3.5 mr-2" />
                              <span>
                                {t("treasury.receipts.printAction", "Print")}
                              </span>
                            </DropdownMenuItem>
                          )}

                          <DropdownMenuItem
                            onClick={() => setLocation(`/r/${r.code}`)}
                          >
                            <ExternalLink className="w-3.5 h-3.5 mr-2" />
                            <span>
                              {t("treasury.receipts.verifyBtn", "Verify")}
                            </span>
                          </DropdownMenuItem>

                          <DropdownMenuItem
                            onClick={() => handleCopyLink(r.code)}
                          >
                            {copiedCode === r.code ? (
                              <Check className="w-3.5 h-3.5 mr-2 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 mr-2" />
                            )}
                            <span>
                              {copiedCode === r.code
                                ? t("treasury.receipts.copiedLink", "Copied")
                                : t(
                                    "treasury.receipts.copyLink",
                                    "Copy Link"
                                  )}
                            </span>
                          </DropdownMenuItem>

                          {r.status === "unrecorded" && canAdmin && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => {
                                  setVoidTarget({ id: r._id, code: r.code });
                                  setVoidReason("");
                                  setVoidError(null);
                                }}
                                className="text-rose-400 focus:text-rose-400"
                              >
                                <Ban className="w-3.5 h-3.5 mr-2" />
                                <span>
                                  {t("treasury.receipts.voidBtn", "Void")}
                                </span>
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              })}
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
              className="min-h-[44px] sm:min-h-9 rounded-[var(--fintech-radius-sm)]"
            >
              {t("common.cancel", "Cancel")}
            </Button>
            <Button
              type="submit"
              variant="default"
              size="sm"
              chamfer="none"
              disabled={isCreating || !effectiveBatchFundId}
              className="min-h-[44px] sm:min-h-9 rounded-[var(--fintech-radius-sm)]"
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

      {/* Void Receipt ConfirmDialog */}
      <ConfirmDialog
        isOpen={Boolean(voidTarget)}
        onClose={() => {
          setVoidTarget(null);
          setVoidError(null);
        }}
        onConfirm={handleConfirmVoid}
        variant="danger"
        title={t("treasury.receipts.voidTitle", "Void Physical Receipt")}
        confirmText={t("treasury.receipts.confirmVoid", "Void Receipt")}
        cancelText={t("common.cancel", "Cancel")}
        isLoading={isVoiding}
        error={voidError}
        description={
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {voidTarget
                ? t(
                    "treasury.receipts.voidDesc",
                    "Voiding {{code}} permanently prevents it from being recorded.",
                    { code: voidTarget.code }
                  )
                : ""}
            </p>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground block">
                {t("treasury.receipts.voidReasonLabel", "Reason")}
              </label>
              <input
                type="text"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder={t(
                  "treasury.receipts.voidReasonPlaceholder",
                  "e.g., Damaged slip, misprint, lost"
                )}
                className="w-full min-h-[44px] sm:min-h-9 px-3 py-2 text-base sm:text-xs bg-background border border-border rounded-[var(--fintech-radius-sm)] text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>
        }
      />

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
