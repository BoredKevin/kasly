import { useTranslation } from "react-i18next";
import { Id } from "../../../../../convex/_generated/dataModel";
import {
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
} from "@boredkevin/ui";
import { Panel, StatusPill, EmptyState } from "../../../../ui";
import { Landmark, Plus, Archive, ArchiveRestore } from "lucide-react";

export interface FundItem {
  _id: Id<"funds">;
  _creationTime: number;
  name: string;
  currency: string;
  description?: string;
  isArchived: boolean;
}

export interface FundManagementSectionProps {
  funds: FundItem[] | undefined;
  processingId: string | null;
  onOpenCreateFund: () => void;
  onArchiveFund: (fundId: Id<"funds">) => Promise<void>;
  onUnarchiveFund: (fundId: Id<"funds">) => Promise<void>;
}

export function FundManagementSection({
  funds,
  processingId,
  onOpenCreateFund,
  onArchiveFund,
  onUnarchiveFund,
}: FundManagementSectionProps) {
  const { t } = useTranslation();

  return (
    <Panel className="shadow-sm">
      <CardHeader className="pb-4 border-b border-border/80">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-[var(--fintech-radius-sm)] bg-primary/10 border border-primary/20 text-primary">
              <Landmark className="w-4 h-4" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold">
                {t("treasury.funds.managementTitle", "Fund Management")}
              </CardTitle>
              <CardDescription className="text-xs">
                {t(
                  "treasury.funds.managementDesc",
                  "Create, configure, and archive organization treasury fund accounts"
                )}
              </CardDescription>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={onOpenCreateFund}
            className="text-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t("treasury.funds.createNew", "Create New Fund")}</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="pt-5 pb-5">
        {funds === undefined ? (
          <div className="py-8 text-center text-xs text-muted-foreground animate-pulse">
            {t("common.loading", "Loading...")}
          </div>
        ) : funds.length === 0 ? (
          <EmptyState
            icon={<Landmark className="w-6 h-6" />}
            title={t("treasury.funds.emptyTitle", "No treasury funds")}
            description={t(
              "treasury.funds.emptyDesc",
              "Create your first fund to start tracking balances and dues."
            )}
          />
        ) : (
          <div className="divide-y divide-border/60 border border-border/70 rounded-[var(--fintech-radius-sm)] bg-background">
            {funds.map((fund) => {
              const isBusy = processingId === fund._id;
              return (
                <div
                  key={fund._id}
                  className={`p-3.5 flex items-center justify-between gap-3 ${
                    fund.isArchived ? "bg-muted/15 opacity-70" : ""
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-foreground truncate">
                        {fund.name}
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {fund.currency}
                      </span>
                      <StatusPill tone={fund.isArchived ? "neutral" : "success"}>
                        {fund.isArchived
                          ? t("treasury.funds.archived", "Archived")
                          : t("treasury.funds.active", "Active")}
                      </StatusPill>
                    </div>
                    {fund.description && (
                      <p className="text-xs text-muted-foreground truncate">
                        {fund.description}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0">
                    {fund.isArchived ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => onUnarchiveFund(fund._id)}
                        className="h-8 text-xs gap-1.5 cursor-pointer"
                      >
                        <ArchiveRestore className="w-3.5 h-3.5" />
                        <span>{t("treasury.funds.unarchive", "Restore")}</span>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => onArchiveFund(fund._id)}
                        className="h-8 text-xs gap-1.5 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>{t("treasury.funds.archive", "Archive")}</span>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Panel>
  );
}
