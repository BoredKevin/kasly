import { useTranslation } from "react-i18next";
import { Id } from "../../../../../convex/_generated/dataModel";
import { Panel } from "../../../../ui/Panel";
import { StatusPill } from "../../../../ui/StatusPill";
import { DeviceSigningStatus } from "../../hooks/useDeviceSigningKey";
import { AuthorizeDeviceCard } from "../../components/AuthorizeDeviceCard";

export interface BulkDuesContextBarProps {
  organizationId: Id<"organizations">;
  currentFundName?: string;
  currency: string;
  deviceStatus: DeviceSigningStatus;
}

export function BulkDuesContextBar({
  organizationId,
  currentFundName,
  currency,
  deviceStatus,
}: BulkDuesContextBarProps) {
  const { t } = useTranslation();

  return (
    <div className="space-y-3">
      <Panel className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Destination Fund (Active Workspace Fund) */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-foreground block">
            {t("treasury.bulk.destinationFund", "Destination Fund")}
          </label>
          <div className="h-8 px-2.5 bg-muted/20 border border-border/80 rounded-[var(--fintech-radius-sm)] flex items-center justify-between text-xs text-foreground font-mono">
            <span className="font-medium truncate">{currentFundName ?? "Treasury"}</span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
              {currency}
            </span>
          </div>
        </div>

        {/* Device Signing Status */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-foreground block">
            {t("treasury.bulk.signingStatus", "Device Signing Status")}
          </label>
          <div className="h-8 px-2.5 bg-muted/20 border border-border/80 rounded-[var(--fintech-radius-sm)] flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              {deviceStatus === "ready"
                ? t("treasury.device.readyToSign", "This browser is authorized to sign")
                : deviceStatus === "loading"
                  ? t("common.loading", "Loading...")
                  : t("treasury.device.authorizationRequired", "Authorization required")}
            </span>
            {deviceStatus === "ready" && (
              <StatusPill tone="success" dot>
                {t("treasury.device.statusReady", "Ready")}
              </StatusPill>
            )}
          </div>
        </div>
      </Panel>

      {deviceStatus !== "loading" && deviceStatus !== "ready" && (
        <AuthorizeDeviceCard organizationId={organizationId} status={deviceStatus} compact />
      )}
    </div>
  );
}
