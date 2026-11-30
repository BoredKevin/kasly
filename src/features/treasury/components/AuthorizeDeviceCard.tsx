import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Id } from "../../../../convex/_generated/dataModel";
import { Button, Input } from "@boredkevin/ui";
import { Panel, PanelContent, StatusPill } from "../../../ui";
import { Laptop, ShieldCheck, Clock, AlertTriangle } from "lucide-react";
import {
  useDeviceSigningKey,
  DeviceSigningStatus,
} from "../hooks/useDeviceSigningKey";
import { detectDeviceName } from "../../../lib/treasury-crypto";

interface AuthorizeDeviceCardProps {
  organizationId: Id<"organizations">;
  status?: DeviceSigningStatus;
  onAuthorized?: () => void;
  compact?: boolean;
}

export function AuthorizeDeviceCard({
  organizationId,
  status: externalStatus,
  onAuthorized,
  compact = false,
}: AuthorizeDeviceCardProps) {
  const { t } = useTranslation();
  const device = useDeviceSigningKey(organizationId);
  const effectiveStatus = externalStatus ?? device.status;

  const [customName, setCustomName] = useState(() => detectDeviceName());
  const [localError, setLocalError] = useState<string | null>(null);

  if (effectiveStatus === "loading" || effectiveStatus === "ready") {
    return null;
  }

  const handleAuthorize = async () => {
    setLocalError(null);
    try {
      await device.authorizeThisDevice(customName);
      onAuthorized?.();
    } catch (err: unknown) {
      setLocalError(
        err instanceof Error
          ? err.message
          : t("treasury.device.authorizeFailed", "Failed to authorize this device.")
      );
    }
  };

  const isPending = effectiveStatus === "pending";
  const isExpired = effectiveStatus === "expired";
  const isRevoked = effectiveStatus === "revoked";

  return (
    <Panel className="border-border/80 bg-card/90">
      <PanelContent className={compact ? "p-3.5 space-y-3" : "p-4 sm:p-5 space-y-4"}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
              {isPending ? (
                <Clock className="w-4 h-4" />
              ) : isExpired || isRevoked ? (
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              ) : (
                <Laptop className="w-4 h-4" />
              )}
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-semibold text-foreground">
                  {isPending
                    ? t("treasury.device.pendingTitle", "Waiting for Admin Approval")
                    : isExpired
                      ? t("treasury.device.expiredTitle", "Device Authorization Expired")
                      : isRevoked
                        ? t("treasury.device.revokedTitle", "Device Access Revoked")
                        : t("treasury.device.authorizeTitle", "Authorize This Device")}
                </h4>
                <StatusPill
                  tone={isPending ? "warning" : isExpired || isRevoked ? "danger" : "neutral"}
                  dot
                >
                  {isPending
                    ? t("treasury.device.statusPending", "Pending")
                    : isExpired
                      ? t("treasury.device.statusExpired", "Expired")
                      : isRevoked
                        ? t("treasury.device.statusRevoked", "Revoked")
                        : t("treasury.device.statusUnregistered", "Not Authorized")}
                </StatusPill>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {isPending
                  ? t(
                      "treasury.device.pendingDesc",
                      "Your device request has been sent. Ask a treasury admin to approve it in Treasury Admin -> Devices."
                    )
                  : isExpired
                    ? t(
                        "treasury.device.expiredDesc",
                        "This device's signing authorization has expired. Re-authorize it or ask an admin to extend its expiry."
                      )
                    : isRevoked
                      ? t(
                          "treasury.device.revokedDesc",
                          "This device was revoked by an admin. Authorize a new key to sign transactions from this browser."
                        )
                      : t(
                          "treasury.device.authorizeDesc",
                          "Authorize this browser to sign treasury entries. Admins are approved automatically; treasurers require one-time admin approval."
                        )}
              </p>
            </div>
          </div>
        </div>

        {!isPending && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <Input
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder={t("treasury.device.deviceNamePlaceholder", "Device name (e.g. Chrome on Mac)")}
              className="flex-1 h-9 text-sm"
              disabled={device.isAuthorizing}
            />
            <Button
              type="button"
              onClick={handleAuthorize}
              disabled={device.isAuthorizing}
              className="h-9 px-4 shrink-0"
            >
              <ShieldCheck className="w-4 h-4 mr-1.5" />
              {device.isAuthorizing
                ? t("treasury.device.authorizing", "Authorizing...")
                : isExpired || isRevoked
                  ? t("treasury.device.reauthorizeButton", "Re-authorize Device")
                  : t("treasury.device.authorizeButton", "Authorize This Device")}
            </Button>
          </div>
        )}

        {(localError || device.error) && (
          <p className="text-xs text-destructive font-medium">
            {localError || device.error}
          </p>
        )}
      </PanelContent>
    </Panel>
  );
}
