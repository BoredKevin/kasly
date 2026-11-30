import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { useTranslation } from "react-i18next";
import { api } from "../../../../../convex/_generated/api";
import { Id } from "../../../../../convex/_generated/dataModel";
import {
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Switch,
  Input,
} from "@boredkevin/ui";
import { Panel, StatusPill, ResponsiveDialog, SettingRow } from "../../../../ui";
import { Clock, SlidersHorizontal } from "lucide-react";

export interface DuesScheduleSectionProps {
  organizationId: Id<"organizations">;
  funds?: Array<{ _id: Id<"funds">; name: string; currency: string; isArchived: boolean }>;
  initialFundId: Id<"funds"> | null;
}

export function DuesScheduleSection({
  organizationId,
  funds,
  initialFundId,
}: DuesScheduleSectionProps) {
  const { t } = useTranslation();

  const activeFunds = funds?.filter((f) => !f.isArchived) ?? [];
  const selectedFundId = initialFundId ?? activeFunds[0]?._id ?? funds?.[0]?._id ?? null;
  const currentFund = funds?.find((f) => f._id === selectedFundId);

  const duesConfig = useQuery(
    api.treasury.dues.getDuesConfig,
    organizationId && selectedFundId
      ? { organizationId, fundId: selectedFundId }
      : "skip"
  );
  const upsertDuesConfig = useMutation(api.treasury.dues.upsertDuesConfig);
  const disableDues = useMutation(api.treasury.dues.disableDues);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [intervalType, setIntervalType] = useState<"weekly" | "monthly" | "custom_days">("monthly");
  const [intervalValue, setIntervalValue] = useState<number>(1);
  const [amount, setAmount] = useState<string>("20000");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleOpenEdit = () => {
    if (duesConfig) {
      setIntervalType(duesConfig.intervalType);
      setIntervalValue(duesConfig.intervalValue);
      setAmount(duesConfig.amount.toString());
    } else {
      setIntervalType("monthly");
      setIntervalValue(1);
      setAmount("20000");
    }
    setErrorMessage(null);
    setIsDialogOpen(true);
  };

  const handleToggleEnabled = async (nextEnabled: boolean) => {
    if (!selectedFundId) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      if (!nextEnabled) {
        await disableDues({ organizationId, fundId: selectedFundId });
      } else {
        await upsertDuesConfig({
          organizationId,
          fundId: selectedFundId,
          isEnabled: true,
          intervalType: duesConfig?.intervalType ?? "monthly",
          intervalValue: duesConfig?.intervalValue ?? 1,
          amount: duesConfig?.amount ?? 20000,
        });
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to update auto-dues.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFundId) return;

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorMessage(t("treasury.dues.invalidAmount", "Please enter a valid positive amount."));
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);
    try {
      await upsertDuesConfig({
        organizationId,
        fundId: selectedFundId,
        isEnabled: duesConfig?.isEnabled ?? true,
        intervalType,
        intervalValue: Math.max(1, Math.floor(intervalValue || 1)),
        amount: numericAmount,
      });
      setIsDialogOpen(false);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to save schedule.");
    } finally {
      setIsSaving(false);
    }
  };

  const formatScheduleSummary = () => {
    if (!duesConfig) {
      return t("treasury.dues.notConfigured", "No recurring schedule configured yet.");
    }
    const freqLabel =
      duesConfig.intervalType === "weekly"
        ? t("treasury.dues.everyWeeks", "Every {{count}} week(s)", { count: duesConfig.intervalValue })
        : duesConfig.intervalType === "monthly"
        ? t("treasury.dues.everyMonths", "Every {{count}} month(s)", { count: duesConfig.intervalValue })
        : t("treasury.dues.everyDays", "Every {{count}} day(s)", { count: duesConfig.intervalValue });

    return `${freqLabel} • ${currentFund?.currency ?? "IDR"} ${duesConfig.amount.toLocaleString()}`;
  };

  return (
    <Panel className="shadow-sm">
      <CardHeader className="pb-4 border-b border-border/80">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-[var(--fintech-radius-sm)] bg-primary/10 border border-primary/20 text-primary">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-base font-semibold">
                  {t("treasury.dues.autoDuesTitle", "Auto-Dues Schedule")}
                </CardTitle>
                {duesConfig?.isEnabled ? (
                  <StatusPill tone="success">{t("common.enabled", "Enabled")}</StatusPill>
                ) : (
                  <StatusPill tone="neutral">{t("common.paused", "Paused")}</StatusPill>
                )}
              </div>
              <CardDescription className="text-xs">
                {currentFund
                  ? t("treasury.dues.scopedToFund", "Active fund: {{name}}", { name: currentFund.name })
                  : t("treasury.dues.noFundSelected", "Select or create a fund to configure auto-dues.")}
              </CardDescription>
            </div>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto">
            <Switch
              checked={Boolean(duesConfig?.isEnabled)}
              disabled={!selectedFundId || isSaving || duesConfig === undefined}
              onCheckedChange={handleToggleEnabled}
              aria-label={t("treasury.dues.toggleAutoDues", "Toggle Auto-Dues")}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!selectedFundId}
              onClick={handleOpenEdit}
              className="h-8 text-xs gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{t("treasury.dues.editSchedule", "Edit Schedule")}</span>
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4 pb-4">
        <SettingRow
          title={t("treasury.dues.currentSchedule", "Current Schedule")}
          description={formatScheduleSummary()}
        />

        {errorMessage && (
          <p className="mt-2 text-xs text-destructive">{errorMessage}</p>
        )}
      </CardContent>

      <ResponsiveDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        title={t("treasury.dues.editScheduleTitle", "Edit Auto-Dues Schedule")}
        description={
          currentFund
            ? t("treasury.dues.editScheduleDesc", "Configure recurring dues for {{name}}.", {
                name: currentFund.name,
              })
            : undefined
        }
      >
        <form onSubmit={handleSaveSchedule} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              {t("treasury.dues.frequency", "Frequency")}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "weekly", label: t("treasury.dues.weekly", "Weekly") },
                  { id: "monthly", label: t("treasury.dues.monthly", "Monthly") },
                  { id: "custom_days", label: t("treasury.dues.customDays", "Custom Days") },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setIntervalType(opt.id)}
                  className={`px-3 py-2 text-xs font-medium rounded-[var(--fintech-radius-sm)] border transition-colors cursor-pointer ${
                    intervalType === opt.id
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                {t("treasury.dues.intervalCount", "Every")}
              </label>
              <Input
                type="number"
                min={1}
                value={intervalValue}
                onChange={(e) => setIntervalValue(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                {t("treasury.dues.amountLabel", "Amount ({{currency}})", {
                  currency: currentFund?.currency ?? "IDR",
                })}
              </label>
              <Input
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          </div>

          {errorMessage && <p className="text-xs text-destructive">{errorMessage}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsDialogOpen(false)}
              className="cursor-pointer"
            >
              {t("common.cancel", "Cancel")}
            </Button>
            <Button type="submit" size="sm" disabled={isSaving} className="cursor-pointer">
              {isSaving ? t("common.saving", "Saving...") : t("common.save", "Save")}
            </Button>
          </div>
        </form>
      </ResponsiveDialog>
    </Panel>
  );
}
