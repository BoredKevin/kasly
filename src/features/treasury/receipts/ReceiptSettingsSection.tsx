import { useState, useEffect } from "react";
import { useQuery, useMutation } from "convex/react";
import { useTranslation } from "react-i18next";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import {
  Button,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@boredkevin/ui";
import { Globe, Lock, Check, Save, MessageCircle } from "lucide-react";
import { Panel } from "../../../ui";
import { PaperSize } from "./types";

interface ReceiptSettingsSectionProps {
  organizationId: Id<"organizations">;
}

export function ReceiptSettingsSection({
  organizationId,
}: ReceiptSettingsSectionProps) {
  const { t } = useTranslation();
  const config = useQuery(api.treasury.receipts.getReceiptConfig, {
    organizationId,
  });
  const updateConfig = useMutation(api.treasury.receipts.updateReceiptConfig);

  const [publicEnabled, setPublicEnabled] = useState(true);
  const [whatsapp, setWhatsapp] = useState("");
  const [template, setTemplate] = useState("");
  const [footerNote, setFooterNote] = useState("");
  const [paperSize, setPaperSize] = useState<PaperSize>("a4_4up");
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (config) {
      setPublicEnabled(config.publicReceiptsEnabled);
      setWhatsapp(config.adminWhatsappNumber ?? "");
      setTemplate(config.whatsappMessageTemplate ?? "");
      setFooterNote(config.receiptFooterNote ?? "");
      setPaperSize(config.defaultPaperSize ?? "a4_4up");
    }
  }, [config]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    setSaveMessage(null);

    try {
      await updateConfig({
        organizationId,
        publicReceiptsEnabled: publicEnabled,
        adminWhatsappNumber: whatsapp.trim() || undefined,
        whatsappMessageTemplate: template.trim() || undefined,
        receiptFooterNote: footerNote.trim() || undefined,
        defaultPaperSize: paperSize,
      });
      setSaveMessage(
        t("treasury.admin.receiptSettingsSaved", "Receipt settings saved.")
      );
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : t("treasury.admin.receiptSettingsError", "Failed to save receipt settings.")
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Panel className="shadow-lg">
      <CardHeader className="pb-4 border-b border-border/80">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-primary/10 border border-primary/20 text-primary">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold">
                {t("treasury.admin.enablePublicReceipts", "Receipts & Public Verification")}
              </CardTitle>
              <CardDescription className="text-xs">
                {t(
                  "treasury.admin.enablePublicReceiptsDesc",
                  "Configure public receipt verification, WhatsApp escalation, and default print layout for this organization."
                )}
              </CardDescription>
            </div>
          </div>

          <Button
            type="button"
            variant={publicEnabled ? "default" : "outline"}
            size="sm"
            chamfer="none"
            onClick={() => setPublicEnabled((prev) => !prev)}
            className="min-h-[44px] sm:min-h-8 text-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0 font-mono"
          >
            {publicEnabled ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>{t("treasury.admin.publicEnabled", "Enabled (Public)")}</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>{t("treasury.admin.publicDisabled", "Disabled (Restricted)")}</span>
              </>
            )}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {t("treasury.admin.adminWhatsapp", "Admin WhatsApp Number")}
                </span>
              </label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="081234567890"
                className="w-full min-h-[44px] sm:min-h-9 px-3 py-2 text-base sm:text-xs font-mono bg-background border border-border rounded-[var(--fintech-radius-sm)] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <p className="text-[11px] text-muted-foreground">
                {t(
                  "treasury.admin.adminWhatsappHint",
                  "Used on unrecorded physical receipts so members can escalate via WhatsApp (08xx auto-converts to 628xx)."
                )}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                {t("treasury.admin.defaultPaperSize", "Default Print Paper Size")}
              </label>
              <select
                value={paperSize}
                onChange={(e) => setPaperSize(e.target.value as PaperSize)}
                className="w-full min-h-[44px] sm:min-h-9 px-3 py-2 text-base sm:text-xs bg-background border border-border rounded-[var(--fintech-radius-sm)] text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="a4_4up">{t("treasury.receipts.paperA4_4up", "A4 (4-up)")}</option>
                <option value="a4_6up">{t("treasury.receipts.paperA4_6up", "A4 (6-up)")}</option>
                <option value="a4_single">{t("treasury.receipts.paperA4_single", "A4 Single")}</option>
                <option value="thermal_80mm">{t("treasury.receipts.paperThermal80", "Thermal 80mm")}</option>
                <option value="thermal_58mm">{t("treasury.receipts.paperThermal58", "Thermal 58mm")}</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              {t("treasury.admin.whatsappTemplate", "WhatsApp Message Template (Optional)")}
            </label>
            <textarea
              rows={2}
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              placeholder={t(
                "treasury.admin.whatsappTemplatePlaceholder",
                "Halo Admin {{organization}}, mohon cek kwitansi {{code}} ({{fund}}): {{url}}"
              )}
              className="w-full px-3 py-2 text-base sm:text-xs bg-background border border-border rounded-[var(--fintech-radius-sm)] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              {t("treasury.admin.receiptFooterNote", "Receipt Footer Note (Optional)")}
            </label>
            <input
              type="text"
              value={footerNote}
              onChange={(e) => setFooterNote(e.target.value)}
              placeholder={t(
                "treasury.admin.receiptFooterPlaceholder",
                "Keep this receipt as valid proof of payment."
              )}
              className="w-full min-h-[44px] sm:min-h-9 px-3 py-2 text-base sm:text-xs bg-background border border-border rounded-[var(--fintech-radius-sm)] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {error && (
            <div className="p-2.5 bg-destructive/15 border border-destructive/40 text-destructive-foreground text-xs rounded-[var(--fintech-radius-sm)]">
              {error}
            </div>
          )}

          {saveMessage && (
            <div className="p-2.5 bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs rounded-[var(--fintech-radius-sm)]">
              {saveMessage}
            </div>
          )}

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="default"
              size="sm"
              chamfer="none"
              disabled={isSaving}
              className="min-h-[44px] sm:min-h-9 flex items-center gap-1.5 text-xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {isSaving
                  ? t("common.saving", "Saving...")
                  : t("common.saveChanges", "Save Changes")}
              </span>
            </Button>
          </div>
        </form>
      </CardContent>
    </Panel>
  );
}
