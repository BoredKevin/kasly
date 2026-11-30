import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@boredkevin/ui";
import { Printer } from "lucide-react";
import { ResponsiveDialog } from "../../../ui";
import { PrintablePhysicalReceiptCard } from "./PrintablePhysicalReceiptCard";
import { PrintableRecordedReceiptCard } from "./PrintableRecordedReceiptCard";
import { PaperSize, PrintableReceiptItem } from "./types";

interface PrintReceiptsModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: PrintableReceiptItem[];
  defaultPaperSize?: PaperSize;
  title?: string;
}

const PAPER_SIZES: Array<{ id: PaperSize; labelKey: string; fallback: string }> = [
  { id: "a4_4up", labelKey: "treasury.receipts.paperA4_4up", fallback: "A4 (4-up)" },
  { id: "a4_6up", labelKey: "treasury.receipts.paperA4_6up", fallback: "A4 (6-up)" },
  { id: "a4_single", labelKey: "treasury.receipts.paperA4_single", fallback: "A4 Single" },
  { id: "thermal_80mm", labelKey: "treasury.receipts.paperThermal80", fallback: "Thermal 80mm" },
  { id: "thermal_58mm", labelKey: "treasury.receipts.paperThermal58", fallback: "Thermal 58mm" },
];

export function PrintReceiptsModal({
  isOpen,
  onClose,
  items,
  defaultPaperSize = "a4_4up",
  title,
}: PrintReceiptsModalProps) {
  const { t } = useTranslation();
  const [paperSize, setPaperSize] = useState<PaperSize>(defaultPaperSize);

  useEffect(() => {
    if (isOpen) {
      setPaperSize(defaultPaperSize);
    }
  }, [isOpen, defaultPaperSize]);

  const handlePrint = () => {
    window.print();
  };

  const renderCards = () =>
    items.map((item, idx) =>
      item.kind === "physical" ? (
        <PrintablePhysicalReceiptCard
          key={`phys-${item.code}-${idx}`}
          receipt={item}
          paperSize={paperSize}
        />
      ) : (
        <PrintableRecordedReceiptCard
          key={`rec-${item.entryHash}-${idx}`}
          receipt={item}
          paperSize={paperSize}
        />
      )
    );

  const previewGridClass =
    paperSize === "a4_4up" || paperSize === "a4_6up"
      ? "grid grid-cols-1 sm:grid-cols-2 gap-3"
      : paperSize === "thermal_58mm"
      ? "flex flex-col gap-3 max-w-[220px] mx-auto"
      : paperSize === "thermal_80mm"
      ? "flex flex-col gap-3 max-w-[300px] mx-auto"
      : "flex flex-col gap-4 max-w-lg mx-auto";

  return (
    <>
      <ResponsiveDialog
        isOpen={isOpen}
        onClose={onClose}
        title={title ?? t("treasury.receipts.printTitle", "Print Receipts")}
        description={t(
          "treasury.receipts.printDesc",
          "Choose a paper layout and print crisp black-on-white receipts."
        )}
        maxWidth="2xl"
      >
        <div className="space-y-4">
          {/* Paper Layout Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              {t("treasury.receipts.paperLayout", "Paper Layout")}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PAPER_SIZES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaperSize(opt.id)}
                  className={`px-3 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-medium rounded-[var(--fintech-radius-sm)] border transition-colors cursor-pointer ${
                    paperSize === opt.id
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-secondary/40 text-foreground border-border hover:bg-secondary/70"
                  }`}
                >
                  {t(opt.labelKey, opt.fallback)}
                </button>
              ))}
            </div>
          </div>

          {/* Live White-Paper Preview */}
          <div className="bg-zinc-100 p-4 rounded-[var(--fintech-radius-md)] border border-border overflow-auto max-h-[55vh]">
            <div className={previewGridClass}>{renderCards()}</div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              chamfer="none"
              onClick={onClose}
              className="min-h-[44px] sm:min-h-0"
            >
              {t("common.close", "Close")}
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              chamfer="none"
              onClick={handlePrint}
              disabled={items.length === 0}
              className="min-h-[44px] sm:min-h-0 flex items-center gap-2"
            >
              <Printer className="w-4 h-4" />
              <span>{t("treasury.receipts.printAction", "Print")}</span>
            </Button>
          </div>
        </div>
      </ResponsiveDialog>

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div id="kasly-print-root" className="kasly-print-only">
            <div className={`print-layout-${paperSize}`}>{renderCards()}</div>
          </div>,
          document.body
        )}
    </>
  );
}
