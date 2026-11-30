import { useTranslation } from "react-i18next";
import { QrCodeSvg } from "./QrCodeSvg";
import { PaperSize, PrintableRecordedReceiptData } from "./types";

function formatReceiptAmount(amount: number, currency: string): string {
  return `${currency} ${amount.toLocaleString()}`;
}

interface PrintableRecordedReceiptCardProps {
  receipt: PrintableRecordedReceiptData;
  paperSize: PaperSize;
}

export function PrintableRecordedReceiptCard({
  receipt,
  paperSize,
}: PrintableRecordedReceiptCardProps) {
  const { t } = useTranslation();
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://kasly.app";
  const verifyPath = receipt.code
    ? `/r/${receipt.code}`
    : `/${receipt.entryHash.slice(0, 8)}`;
  const verifyUrl = `${origin}${verifyPath}`;

  const isThermal58 = paperSize === "thermal_58mm";
  const isThermal80 = paperSize === "thermal_80mm";
  const isThermal = isThermal58 || isThermal80;
  const isCompact = isThermal || paperSize === "a4_6up";
  const qrSize = isThermal58 ? 64 : isThermal80 ? 72 : isCompact ? 68 : 84;

  return (
    <div
      className={`print-card-item bg-white text-black border border-black flex flex-col justify-between ${
        isThermal
          ? "border-dashed border-x-0 border-t-0 pb-3 pt-1 px-1"
          : isCompact
          ? "p-3 rounded-none"
          : "p-4 rounded-none"
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-black pb-2 mb-2">
        <div className="min-w-0">
          <div
            className={`font-bold uppercase tracking-tight truncate ${
              isThermal58 ? "text-[11px]" : "text-xs"
            }`}
          >
            {receipt.organizationName}
          </div>
          <div className="text-[10px] text-neutral-700 truncate">
            {receipt.fundName} · #{receipt.sequenceNumber}
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[9px] uppercase tracking-wider font-bold px-1 py-0.5 border border-black inline-block">
            {receipt.isReversed
              ? t("treasury.receipts.statusReversed", "REVERSED")
              : t("treasury.receipts.statusRecorded", "RECORDED")}
          </div>
          {receipt.code && (
            <div className="font-mono font-bold text-xs mt-0.5">
              {receipt.code}
            </div>
          )}
        </div>
      </div>

      {/* Amount & Details */}
      <div className="space-y-1.5 flex-1">
        <div className="py-1 border-b border-dashed border-black/40">
          <div className="text-[9px] uppercase tracking-wider text-neutral-700">
            {receipt.direction === "credit"
              ? t("treasury.receipts.incomingPayment", "Incoming Payment")
              : t("treasury.receipts.outgoingExpense", "Outgoing Expense")}
          </div>
          <div
            className={`font-bold font-mono ${
              isThermal58 ? "text-base" : "text-lg"
            }`}
          >
            {receipt.direction === "credit" ? "+" : "-"}
            {formatReceiptAmount(receipt.amount, receipt.currency)}
          </div>
        </div>

        <div className="text-[10px] space-y-1">
          <div>
            <span className="font-semibold">
              {t("treasury.receipts.fieldNote", "Note")}:{" "}
            </span>
            <span>{receipt.memo}</span>
          </div>
          <div>
            <span className="font-semibold">
              {t("treasury.receipts.fieldDate", "Date")}:{" "}
            </span>
            <span>{new Date(receipt.timestamp).toLocaleString()}</span>
          </div>
          {receipt.signerName && (
            <div>
              <span className="font-semibold">
                {t("treasury.receipts.recordedBy", "Recorded By")}:{" "}
              </span>
              <span>{receipt.signerName}</span>
            </div>
          )}
        </div>
      </div>

      {/* Footer + QR */}
      <div className="mt-3 pt-2 border-t border-black flex items-end justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="text-[9px] font-semibold">
            {t("treasury.receipts.scanToVerify", "Scan QR to verify online")}
          </div>
          <div className="text-[8px] font-mono text-neutral-700 truncate">
            {verifyPath}
          </div>
          {receipt.footerNote && (
            <p className="text-[8px] text-neutral-700 mt-1 leading-tight line-clamp-2">
              {receipt.footerNote}
            </p>
          )}
        </div>

        <div className="flex flex-col items-center shrink-0">
          <QrCodeSvg
            value={verifyUrl}
            size={qrSize}
            margin={1}
            ariaLabel={`QR ${receipt.code ?? receipt.entryHash}`}
          />
        </div>
      </div>
    </div>
  );
}
