import { useTranslation } from "react-i18next";
import { QrCodeSvg } from "./QrCodeSvg";
import { PaperSize, PrintablePhysicalReceiptData } from "./types";

interface PrintablePhysicalReceiptCardProps {
  receipt: PrintablePhysicalReceiptData;
  paperSize: PaperSize;
}

export function PrintablePhysicalReceiptCard({
  receipt,
  paperSize,
}: PrintablePhysicalReceiptCardProps) {
  const { t } = useTranslation();
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://kasly.app";
  const verifyUrl = `${origin}/r/${receipt.code}`;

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
            {receipt.fundName}
            {receipt.label ? ` · ${receipt.label}` : ""}
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[9px] uppercase tracking-wider font-semibold text-neutral-700">
            {t("treasury.receipts.physicalSlipTitle", "Receipt")}
          </div>
          <div
            className={`font-mono font-bold tracking-wider ${
              isThermal58 ? "text-xs" : "text-sm"
            }`}
          >
            {receipt.code}
          </div>
        </div>
      </div>

      {/* Handwritten Fill-In Lines */}
      <div
        className={`space-y-2 flex-1 ${
          isThermal58 ? "text-[10px]" : "text-[11px]"
        }`}
      >
        <div className="flex items-end gap-1.5">
          <span className="font-semibold shrink-0 w-14">
            {t("treasury.receipts.fieldPayer", "Payer")}:
          </span>
          <span className="flex-1 border-b border-dotted border-black h-4" />
        </div>
        <div className="flex items-end gap-1.5">
          <span className="font-semibold shrink-0 w-14">
            {t("treasury.receipts.fieldAmount", "Amount")}:
          </span>
          <span className="font-mono text-[10px] shrink-0">
            {receipt.currency ?? "IDR"}
          </span>
          <span className="flex-1 border-b border-dotted border-black h-4" />
        </div>
        <div className="flex items-end gap-1.5">
          <span className="font-semibold shrink-0 w-14">
            {t("treasury.receipts.fieldDate", "Date")}:
          </span>
          <span className="flex-1 border-b border-dotted border-black h-4" />
        </div>
        <div className="flex items-end gap-1.5">
          <span className="font-semibold shrink-0 w-14">
            {t("treasury.receipts.fieldNote", "Note")}:
          </span>
          <span className="flex-1 border-b border-dotted border-black h-4" />
        </div>
      </div>

      {/* Footer: Signature Box + QR Code */}
      <div className="mt-3 pt-2 border-t border-black flex items-end justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="border border-black/80 p-1.5 h-12 flex flex-col justify-between">
            <span className="text-[8px] uppercase tracking-wider font-semibold text-neutral-700">
              {t("treasury.receipts.treasurerSignature", "Treasurer Signature")}
            </span>
            <span className="text-[8px] text-neutral-500">
              {new Date(receipt.issuedAt).toLocaleDateString()}
            </span>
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
            ariaLabel={`QR ${receipt.code}`}
          />
          <span className="text-[8px] font-mono mt-0.5">/r/{receipt.code}</span>
        </div>
      </div>
    </div>
  );
}
