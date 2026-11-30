import { useTranslation } from "react-i18next";
import { Id } from "../../../../convex/_generated/dataModel";
import {
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
} from "@boredkevin/ui";
import { Panel, StatusPill, EmptyState } from "../../../ui";
import {
  Laptop,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Plus,
} from "lucide-react";
import { useDeviceSigningKey } from "../hooks/useDeviceSigningKey";
import { useFormat } from "../../../hooks/useFormat";

interface TrustedDevicesCardProps {
  organizationId: Id<"organizations">;
  onOpenKeyGen?: () => void;
}

export function TrustedDevicesCard({
  organizationId,
  onOpenKeyGen,
}: TrustedDevicesCardProps) {
  const { t } = useTranslation();
  const { date: formatDate } = useFormat();
  const device = useDeviceSigningKey(organizationId);

  const now = Date.now();
  const activeDevices = device.devices.filter(
    (d) => !d.revokedAt && (!d.expiresAt || d.expiresAt > now)
  );
  const expiredDevices = device.devices.filter(
    (d) => Boolean(d.revokedAt) || (d.expiresAt !== undefined && d.expiresAt <= now)
  );
  const pendingDevices = device.pendingDevices;

  const hasAnyDevices =
    activeDevices.length > 0 ||
    pendingDevices.length > 0 ||
    expiredDevices.length > 0;

  return (
    <Panel className="shadow-sm">
      <CardHeader className="pb-4 border-b border-border/70">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-primary/10 border border-primary/20 text-primary rounded-[var(--fintech-radius-sm)]">
              <Laptop className="w-4 h-4" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold">
                {t("profile.trustedDevices.title", "Trusted Devices")}
              </CardTitle>
              <CardDescription className="text-xs">
                {t(
                  "profile.trustedDevices.description",
                  "Devices authorized to sign treasury transactions on your behalf."
                )}
              </CardDescription>
            </div>
          </div>

          {device.status !== "ready" && device.status !== "loading" && (
            <Button
              type="button"
              variant="default"
              size="sm"
              chamfer="none"
              disabled={device.isAuthorizing}
              onClick={() => {
                if (onOpenKeyGen) {
                  onOpenKeyGen();
                } else {
                  void device.authorizeThisDevice();
                }
              }}
              className="text-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {device.isAuthorizing
                  ? t("profile.trustedDevices.authorizing", "Authorizing...")
                  : t("profile.trustedDevices.authorizeThisDevice", "Authorize This Device")}
              </span>
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-5 pb-5 space-y-5">
        {device.status === "loading" ? (
          <div className="py-8 text-center text-xs text-muted-foreground animate-pulse">
            {t("common.loading", "Loading...")}
          </div>
        ) : !hasAnyDevices ? (
          <EmptyState
            icon={<Laptop className="w-7 h-7" />}
            title={t("profile.trustedDevices.emptyTitle", "No Trusted Devices")}
            description={t(
              "profile.trustedDevices.emptyDescription",
              "Authorize this device to sign treasury payments and dues records."
            )}
          />
        ) : (
          <div className="space-y-4">
            {activeDevices.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {t("profile.trustedDevices.activeGroup", "Active")} ({activeDevices.length})
                </h4>
                <div className="divide-y divide-border/60 border border-border/80 rounded-[var(--fintech-radius-md)]">
                  {activeDevices.map((d) => {
                    const isCurrent = d.keyId === device.keyId;
                    return (
                      <div
                        key={d._id}
                        className="p-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground truncate">
                              {d.deviceName || t("profile.trustedDevices.unnamedDevice", "Browser Device")}
                              {isCurrent && (
                                <span className="ml-1.5 text-[11px] font-normal text-primary">
                                  ({t("profile.trustedDevices.thisDevice", "This device")})
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {d.expiresAt
                                ? `${t("profile.trustedDevices.expires", "Expires")} ${formatDate(d.expiresAt)}`
                                : `${t("profile.trustedDevices.added", "Added")} ${formatDate(d.registeredAt)}`}
                            </p>
                          </div>
                        </div>
                        <StatusPill tone="success" className="text-[10px] shrink-0">
                          {t("profile.trustedDevices.statusActive", "Active")}
                        </StatusPill>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {pendingDevices.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {t("profile.trustedDevices.pendingGroup", "Pending Approval")} ({pendingDevices.length})
                </h4>
                <div className="divide-y divide-border/60 border border-border/80 rounded-[var(--fintech-radius-md)]">
                  {pendingDevices.map((d) => (
                    <div
                      key={d._id}
                      className="p-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground truncate">
                            {d.deviceName || t("profile.trustedDevices.unnamedDevice", "Browser Device")}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {t("profile.trustedDevices.requested", "Requested")} {formatDate(d.requestedAt)}
                          </p>
                        </div>
                      </div>
                      <StatusPill tone="warning" className="text-[10px] shrink-0">
                        {t("profile.trustedDevices.statusPending", "Pending")}
                      </StatusPill>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {expiredDevices.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {t("profile.trustedDevices.expiredGroup", "Expired / Revoked")} ({expiredDevices.length})
                </h4>
                <div className="divide-y divide-border/60 border border-border/80 rounded-[var(--fintech-radius-md)] opacity-80">
                  {expiredDevices.map((d) => (
                    <div
                      key={d._id}
                      className="p-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-muted-foreground shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground truncate">
                            {d.deviceName || t("profile.trustedDevices.unnamedDevice", "Browser Device")}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {d.revokedAt
                              ? t("profile.trustedDevices.statusRevoked", "Revoked")
                              : d.expiresAt
                                ? `${t("profile.trustedDevices.expiredOn", "Expired")} ${formatDate(d.expiresAt)}`
                                : t("profile.trustedDevices.statusExpired", "Expired")}
                          </p>
                        </div>
                      </div>
                      <StatusPill tone="neutral" className="text-[10px] shrink-0">
                        {d.revokedAt
                          ? t("profile.trustedDevices.statusRevoked", "Revoked")
                          : t("profile.trustedDevices.statusExpired", "Expired")}
                      </StatusPill>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Panel>
  );
}

interface MyKeysPaneProps {
  organizationId: Id<"organizations">;
  onOpenKeyGen?: () => void;
}

export function MyKeysPane({ organizationId, onOpenKeyGen }: MyKeysPaneProps) {
  return (
    <TrustedDevicesCard
      organizationId={organizationId}
      onOpenKeyGen={onOpenKeyGen}
    />
  );
}
