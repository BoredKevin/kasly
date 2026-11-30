import { useState, useEffect } from "react";
import { useQuery } from "convex/react";
import { useTranslation } from "react-i18next";
import { Link } from "wouter";
import { Button, CardContent, CardHeader, CardTitle, CardDescription } from "@boredkevin/ui";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Lock,
  Printer,
  Share2,
  ChevronDown,
  ChevronUp,
  Camera,
  MessageCircle,
  PenLine,
  ShieldCheck,
  SearchX,
} from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { Panel, StatusPill, CopyField } from "../../../ui";
import { RecordPaymentModal } from "../components/RecordPaymentModal";
import { PrintReceiptsModal } from "./PrintReceiptsModal";

interface ReceiptVerificationPageProps {
  code: string;
}

function buildWhatsappUrl(params: {
  phone: string;
  code: string;
  organizationName: string;
  fundName: string;
  verifyUrl: string;
  template?: string;
}): string {
  const defaultMsg = `Halo Admin ${params.organizationName},\n\nSaya ingin menanyakan status kwitansi fisik berikut:\n• Kode: ${params.code}\n• Dana: ${params.fundName}\n• Link Verifikasi: ${params.verifyUrl}\n\nMohon bantuannya untuk pencatatan di sistem. Terima kasih!`;

  const rawText = params.template
    ? params.template
        .replace(/\{\{code\}\}/g, params.code)
        .replace(/\{\{organization\}\}/g, params.organizationName)
        .replace(/\{\{fund\}\}/g, params.fundName)
        .replace(/\{\{url\}\}/g, params.verifyUrl)
    : defaultMsg;

  return `https://wa.me/${params.phone}?text=${encodeURIComponent(rawText)}`;
}

export function ReceiptVerificationPage({ code }: ReceiptVerificationPageProps) {
  const { t } = useTranslation();
  const data = useQuery(api.treasury.receipts.getPublicReceipt, { code });

  const [showProof, setShowProof] = useState(false);
  const [isPrintOpen, setIsPrintOpen] = useState(false);
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [capturedPhotoFile, setCapturedPhotoFile] = useState<File | null>(null);
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    return () => {
      if (capturedPhotoUrl) {
        URL.revokeObjectURL(capturedPhotoUrl);
      }
    };
  }, [capturedPhotoUrl]);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://kasly.app";
  const normalizedCode = code.trim().toUpperCase();
  const verifyUrl = `${origin}/r/${normalizedCode}`;

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (capturedPhotoUrl) {
      URL.revokeObjectURL(capturedPhotoUrl);
    }
    setCapturedPhotoFile(file);
    setCapturedPhotoUrl(URL.createObjectURL(file));
  };

  const handleSharePhoto = async () => {
    if (!capturedPhotoFile || typeof navigator === "undefined" || !navigator.share) {
      return;
    }
    try {
      if (navigator.canShare && navigator.canShare({ files: [capturedPhotoFile] })) {
        await navigator.share({
          title: `Receipt ${normalizedCode}`,
          text: `Physical receipt ${normalizedCode} (${verifyUrl})`,
          files: [capturedPhotoFile],
        });
      } else {
        await navigator.share({
          title: `Receipt ${normalizedCode}`,
          text: `Physical receipt ${normalizedCode}`,
          url: verifyUrl,
        });
      }
    } catch {
      // User cancelled share
    }
  };

  const handleShareReceipt = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Kasly Receipt ${normalizedCode}`,
          url: verifyUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(verifyUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  if (data === undefined) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
        <Panel className="w-full max-w-md p-6 animate-pulse space-y-4">
          <div className="h-6 w-32 bg-muted rounded" />
          <div className="h-10 w-48 bg-muted rounded" />
          <div className="h-24 w-full bg-muted rounded" />
        </Panel>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-4 py-8">
      <div className="w-full max-w-md space-y-4">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-1">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-bold tracking-tight text-foreground hover:opacity-80"
          >
            <span className="w-7 h-7 rounded-[var(--fintech-radius-sm)] bg-primary/10 border border-primary/30 flex items-center justify-center text-primary font-mono text-xs">
              K
            </span>
            <span>Kasly</span>
          </Link>
          <span className="text-xs font-mono text-muted-foreground">
            {normalizedCode}
          </span>
        </div>

        {/* NOT FOUND */}
        {data.status === "not_found" && (
          <Panel>
            <CardHeader className="text-center space-y-2 pb-4">
              <div className="w-12 h-12 rounded-full bg-muted/60 flex items-center justify-center mx-auto text-muted-foreground">
                <SearchX className="w-6 h-6" />
              </div>
              <CardTitle className="text-lg">
                {t("treasury.receipts.notFoundTitle", "Receipt Not Found")}
              </CardTitle>
              <CardDescription>
                {t(
                  "treasury.receipts.notFoundDesc",
                  "No receipt matches code {{code}}. Check the code and try again.",
                  { code: normalizedCode }
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0 flex justify-center">
              <Button asChild variant="outline" size="sm" chamfer="none" className="min-h-[44px] sm:min-h-9">
                <Link href="/">{t("common.backHome", "Back to Home")}</Link>
              </Button>
            </CardContent>
          </Panel>
        )}

        {/* RESTRICTED */}
        {data.status === "restricted" && (
          <Panel>
            <CardHeader className="text-center space-y-2 pb-4">
              <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400">
                <Lock className="w-6 h-6" />
              </div>
              <CardTitle className="text-lg">
                {t("treasury.receipts.restrictedTitle", "Private Receipt")}
              </CardTitle>
              <CardDescription>
                {data.organizationName} · {data.fundName}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-center">
              <p className="text-xs text-muted-foreground leading-relaxed">
                {data.requiresAuth
                  ? t(
                      "treasury.receipts.restrictedAuthDesc",
                      "This organization restricts public receipt viewing. Sign in as a member to verify this receipt."
                    )
                  : t(
                      "treasury.receipts.restrictedForbiddenDesc",
                      "Your account does not have permission to view receipts for this organization."
                    )}
              </p>
              {data.requiresAuth && (
                <Button
                  asChild
                  variant="default"
                  size="sm"
                  chamfer="none"
                  className="w-full min-h-[44px]"
                >
                  <Link
                    href={`/login?redirectTo=${encodeURIComponent(
                      `/r/${data.code}`
                    )}`}
                  >
                    {t("auth.signInToView", "Sign In to View Receipt")}
                  </Link>
                </Button>
              )}
            </CardContent>
          </Panel>
        )}

        {/* VOIDED */}
        {data.status === "voided" && (
          <Panel className="border-destructive/40">
            <CardHeader className="space-y-2 pb-3 border-b border-border/70">
              <div className="flex items-center justify-between gap-2">
                <StatusPill tone="danger">
                  <XCircle className="w-3.5 h-3.5 mr-1 inline" />
                  {t("treasury.receipts.statusVoided", "Voided")}
                </StatusPill>
                <span className="font-mono text-xs text-muted-foreground">
                  {data.code}
                </span>
              </div>
              <CardTitle className="text-lg">{data.organizationName}</CardTitle>
              <CardDescription>{data.fundName}</CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-3 text-xs">
              <p className="text-muted-foreground leading-relaxed">
                {t(
                  "treasury.receipts.voidedDesc",
                  "This physical receipt slip has been voided and is no longer valid for recording payments."
                )}
              </p>
              {data.voidReason && (
                <div className="p-3 rounded-[var(--fintech-radius-sm)] bg-destructive/10 border border-destructive/30">
                  <div className="text-[11px] font-semibold text-destructive-foreground mb-0.5">
                    {t("treasury.receipts.voidReasonLabel", "Reason")}
                  </div>
                  <div className="text-foreground">{data.voidReason}</div>
                </div>
              )}
              <div className="flex justify-between text-muted-foreground pt-1">
                <span>{t("treasury.receipts.issuedAt", "Issued")}</span>
                <span>{new Date(data.issuedAt).toLocaleDateString()}</span>
              </div>
              {data.voidedAt && (
                <div className="flex justify-between text-muted-foreground">
                  <span>{t("treasury.receipts.voidedAt", "Voided")}</span>
                  <span>{new Date(data.voidedAt).toLocaleDateString()}</span>
                </div>
              )}
            </CardContent>
          </Panel>
        )}

        {/* UNRECORDED */}
        {data.status === "unrecorded" && (
          <>
            <Panel className="border-amber-500/40">
              <CardHeader className="space-y-2 pb-3 border-b border-border/70">
                <div className="flex items-center justify-between gap-2">
                  <StatusPill tone="warning">
                    <AlertTriangle className="w-3.5 h-3.5 mr-1 inline" />
                    {t("treasury.receipts.statusUnrecorded", "Not Yet Recorded")}
                  </StatusPill>
                  <span className="font-mono text-xs font-semibold text-foreground">
                    {data.code}
                  </span>
                </div>
                <CardTitle className="text-lg">{data.organizationName}</CardTitle>
                <CardDescription>
                  {data.fundName}
                  {data.label ? ` · ${data.label}` : ""}
                </CardDescription>
              </CardHeader>

              <CardContent className="pt-4 space-y-4">
                <div className="p-3 rounded-[var(--fintech-radius-sm)] bg-amber-500/10 border border-amber-500/30 text-xs space-y-1.5">
                  <div className="font-semibold text-amber-300">
                    {t(
                      "treasury.receipts.unrecordedGuidanceTitle",
                      "Issued Slip — Pending Ledger Entry"
                    )}
                  </div>
                  <p className="text-muted-foreground leading-relaxed">
                    {t(
                      "treasury.receipts.unrecordedGuidanceDesc",
                      "This physical receipt was officially issued on {{date}}, but the payment has not been recorded in the digital ledger yet. Keep your signed paper receipt and take a clear photo if you need to follow up.",
                      { date: new Date(data.issuedAt).toLocaleDateString() }
                    )}
                  </p>
                </div>

                {/* Treasurer Quick-Record CTA */}
                {data.canRecordAsTreasurer && (
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    chamfer="none"
                    onClick={() => setIsRecordOpen(true)}
                    className="w-full min-h-[44px] flex items-center justify-center gap-2 font-semibold"
                  >
                    <PenLine className="w-4 h-4" />
                    <span>
                      {t(
                        "treasury.receipts.recordNowCta",
                        "Record This Receipt Now"
                      )}
                    </span>
                  </Button>
                )}

                {/* Optional Local Camera Preview & Photo Share */}
                <div className="space-y-2.5 pt-1 border-t border-border/60">
                  <div className="text-xs font-medium text-foreground">
                    {t(
                      "treasury.receipts.photoEvidenceLabel",
                      "Photo of Signed Physical Receipt (Optional)"
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="flex-1 min-w-[160px] min-h-[44px] px-3 py-2 rounded-[var(--fintech-radius-sm)] border border-border bg-secondary/40 hover:bg-secondary/70 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors">
                      <Camera className="w-4 h-4" />
                      <span>
                        {capturedPhotoUrl
                          ? t("treasury.receipts.retakePhoto", "Retake Photo")
                          : t("treasury.receipts.takePhoto", "Take Photo")}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handlePhotoSelect}
                        className="sr-only"
                      />
                    </label>

                    {capturedPhotoFile &&
                      typeof navigator !== "undefined" &&
                      typeof navigator.share === "function" && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          chamfer="none"
                          onClick={() => void handleSharePhoto()}
                          className="min-h-[44px] flex items-center gap-1.5 text-xs"
                        >
                          <Share2 className="w-4 h-4" />
                          <span>
                            {t("treasury.receipts.sharePhoto", "Share Photo")}
                          </span>
                        </Button>
                      )}
                  </div>

                  {capturedPhotoUrl && (
                    <div className="rounded-[var(--fintech-radius-sm)] overflow-hidden border border-border bg-black/20">
                      <img
                        src={capturedPhotoUrl}
                        alt="Physical receipt preview"
                        className="w-full max-h-56 object-contain"
                      />
                    </div>
                  )}
                </div>

                {/* WhatsApp Escalation */}
                {data.adminWhatsappNumber && (
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    chamfer="none"
                    className="w-full min-h-[44px] border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 flex items-center justify-center gap-2"
                  >
                    <a
                      href={buildWhatsappUrl({
                        phone: data.adminWhatsappNumber,
                        code: data.code,
                        organizationName: data.organizationName,
                        fundName: data.fundName,
                        verifyUrl,
                        template: data.whatsappMessageTemplate,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>
                        {t(
                          "treasury.receipts.contactWhatsapp",
                          "Confirm via WhatsApp Admin"
                        )}
                      </span>
                    </a>
                  </Button>
                )}

                {data.receiptFooterNote && (
                  <p className="text-[11px] text-muted-foreground text-center pt-1">
                    {data.receiptFooterNote}
                  </p>
                )}
              </CardContent>
            </Panel>

            {data.canRecordAsTreasurer && (
              <RecordPaymentModal
                isOpen={isRecordOpen}
                onClose={() => setIsRecordOpen(false)}
                organizationId={data.organizationId}
                defaultFundId={data.fundId}
                prefillReceiptCode={data.code}
              />
            )}
          </>
        )}

        {/* RECORDED or REVERSED */}
        {(data.status === "recorded" || data.status === "reversed") && (
          <>
            <Panel
              className={
                data.status === "reversed"
                  ? "border-amber-500/40"
                  : "border-emerald-500/30"
              }
            >
              <CardHeader className="space-y-2 pb-3 border-b border-border/70">
                <div className="flex items-center justify-between gap-2">
                  <StatusPill
                    tone={data.status === "reversed" ? "warning" : "success"}
                  >
                    {data.status === "reversed" ? (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5 mr-1 inline" />
                        {t("treasury.receipts.statusReversed", "Reversed")}
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1 inline" />
                        {t("treasury.receipts.statusVerified", "Verified Receipt")}
                      </>
                    )}
                  </StatusPill>
                  <span className="font-mono text-xs text-muted-foreground">
                    {data.code}
                  </span>
                </div>

                <div>
                  <CardTitle className="text-lg">
                    {data.organizationName}
                  </CardTitle>
                  <CardDescription>
                    {data.fundName} · #{data.entry.sequenceNumber}
                  </CardDescription>
                </div>
              </CardHeader>

              <CardContent className="pt-4 space-y-4">
                {/* Clean Amount Summary */}
                <div className="p-4 rounded-[var(--fintech-radius-md)] bg-secondary/30 border border-border/70 space-y-1">
                  <div className="text-xs text-muted-foreground">
                    {data.entry.direction === "credit"
                      ? t(
                          "treasury.receipts.incomingPayment",
                          "Incoming Payment"
                        )
                      : t(
                          "treasury.receipts.outgoingExpense",
                          "Outgoing Expense"
                        )}
                  </div>
                  <div className="text-2xl font-bold font-mono tracking-tight text-foreground">
                    {data.entry.direction === "credit" ? "+" : "-"}
                    {data.currency} {data.entry.amount.toLocaleString()}
                  </div>
                </div>

                {/* Metadata */}
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground shrink-0">
                      {t("treasury.receipts.fieldNote", "Note")}
                    </span>
                    <span className="text-foreground text-right font-medium">
                      {data.entry.memo}
                    </span>
                  </div>
                  {data.entry.duesPeriodLabel && (
                    <div className="flex justify-between gap-4">
                      <span className="text-muted-foreground shrink-0">
                        {t("treasury.receipts.duesPeriod", "Dues Period")}
                      </span>
                      <span className="text-foreground text-right">
                        {data.entry.duesPeriodLabel}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground shrink-0">
                      {t("treasury.receipts.fieldDate", "Date")}
                    </span>
                    <span className="text-foreground text-right">
                      {new Date(data.entry.timestamp).toLocaleString()}
                    </span>
                  </div>
                  {data.entry.signerName && (
                    <div className="flex justify-between gap-4">
                      <span className="text-muted-foreground shrink-0">
                        {t("treasury.receipts.recordedBy", "Recorded By")}
                      </span>
                      <span className="text-foreground text-right">
                        {data.entry.signerName}
                      </span>
                    </div>
                  )}
                </div>

                {/* Print & Share Actions */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/70">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    chamfer="none"
                    onClick={() => setIsPrintOpen(true)}
                    className="min-h-[44px] sm:min-h-9 flex items-center justify-center gap-1.5 text-xs"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{t("treasury.receipts.printAction", "Print")}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    chamfer="none"
                    onClick={() => void handleShareReceipt()}
                    className="min-h-[44px] sm:min-h-9 flex items-center justify-center gap-1.5 text-xs"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>
                      {copiedLink
                        ? t("common.copied", "Copied!")
                        : t("common.share", "Share")}
                    </span>
                  </Button>
                </div>

                {/* Collapsed Cryptographic Proof Accordion */}
                <div className="border-t border-border/70 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowProof((prev) => !prev)}
                    className="w-full min-h-[44px] sm:min-h-8 flex items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-primary" />
                      <span>
                        {t(
                          "treasury.receipts.cryptoProofAccordion",
                          "Cryptographic Proof"
                        )}
                      </span>
                    </span>
                    {showProof ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {showProof && (
                    <div className="mt-3 space-y-2.5 pt-2 border-t border-border/50">
                      <CopyField
                        label={t("treasury.entry.entryHash", "Entry Hash")}
                        value={data.entry.entryHash}
                      />
                      <CopyField
                        label={t(
                          "treasury.entry.previousHash",
                          "Previous Hash"
                        )}
                        value={data.entry.previousHash}
                      />
                      <CopyField
                        label={t("treasury.entry.keyId", "Signing Key ID")}
                        value={data.entry.keyId}
                      />
                      <CopyField
                        label={t("treasury.entry.signature", "ECDSA Signature")}
                        value={data.entry.signature}
                      />
                    </div>
                  )}
                </div>

                {data.receiptFooterNote && (
                  <p className="text-[11px] text-muted-foreground text-center pt-1">
                    {data.receiptFooterNote}
                  </p>
                )}
              </CardContent>
            </Panel>

            <PrintReceiptsModal
              isOpen={isPrintOpen}
              onClose={() => setIsPrintOpen(false)}
              items={[
                {
                  kind: "recorded",
                  code: data.code,
                  entryHash: data.entry.entryHash,
                  sequenceNumber: data.entry.sequenceNumber,
                  organizationName: data.organizationName,
                  fundName: data.fundName,
                  currency: data.currency,
                  amount: data.entry.amount,
                  direction: data.entry.direction,
                  memo: data.entry.memo,
                  timestamp: data.entry.timestamp,
                  signerName: data.entry.signerName,
                  isReversed: data.status === "reversed",
                  footerNote: data.receiptFooterNote,
                },
              ]}
            />
          </>
        )}
      </div>
    </div>
  );
}
