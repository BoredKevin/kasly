import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Id } from "../../../../../convex/_generated/dataModel";
import {
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@boredkevin/ui";
import { Panel, StatusPill, ConfirmDialog, EmptyState } from "../../../../ui";
import {
  Laptop,
  Check,
  X,
  Ban,
  Clock,
  KeyRound,
  ChevronDown,
  ChevronRight,
  CalendarClock,
} from "lucide-react";

export interface PendingDeviceItem {
  _id: Id<"pendingKeys">;
  keyId: string;
  userName?: string;
  userEmail?: string;
  label?: string;
  deviceName?: string;
  requestedAt: number;
}

export interface ActiveDeviceItem {
  _id: Id<"treasurerKeys">;
  keyId: string;
  userName?: string;
  userEmail?: string;
  label?: string;
  deviceName?: string;
  registeredAt: number;
  revokedAt?: number;
  expiresAt?: number;
  lastUsedAt?: number;
}

export type ExpiryPreset = 30 | 90 | 365 | null;

export interface DevicesSectionProps {
  pendingKeys: PendingDeviceItem[] | undefined;
  activeKeys: ActiveDeviceItem[] | undefined;
  processingId: string | null;
  onApproveKey: (pendingKeyId: Id<"pendingKeys">, expiryDays: ExpiryPreset) => Promise<void>;
  onRejectKey: (pendingKeyId: Id<"pendingKeys">) => Promise<void>;
  onExtendKey: (treasurerKeyId: Id<"treasurerKeys">, expiryDays: ExpiryPreset) => Promise<void>;
  onRevokeKey: (treasurerKeyId: Id<"treasurerKeys">) => Promise<void>;
}

const EXPIRY_PRESETS: Array<{ value: ExpiryPreset; labelKey: string; fallback: string }> = [
  { value: 30, labelKey: "treasury.devices.preset30d", fallback: "30d" },
  { value: 90, labelKey: "treasury.devices.preset90d", fallback: "90d" },
  { value: 365, labelKey: "treasury.devices.preset1y", fallback: "1y" },
  { value: null, labelKey: "treasury.devices.presetNever", fallback: "Never" },
];

function formatExpiryCountdown(
  expiresAt: number | undefined,
  t: (key: string, fallback: string, opts?: Record<string, unknown>) => string
): string {
  if (expiresAt === undefined) {
    return t("treasury.devices.neverExpires", "Never expires");
  }
  const diffMs = expiresAt - Date.now();
  if (diffMs <= 0) {
    return t("treasury.devices.expired", "Expired");
  }
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return t("treasury.devices.expiresInDays", "Expires in {{count}}d", { count: days });
}

function formatLastUsed(
  lastUsedAt: number | undefined,
  t: (key: string, fallback: string) => string
): string {
  if (!lastUsedAt) {
    return t("treasury.devices.neverUsed", "Never used");
  }
  return new Date(lastUsedAt).toLocaleDateString();
}

export function DevicesSection({
  pendingKeys,
  activeKeys,
  processingId,
  onApproveKey,
  onRejectKey,
  onExtendKey,
  onRevokeKey,
}: DevicesSectionProps) {
  const { t } = useTranslation();
  const [selectedPresets, setSelectedPresets] = useState<Record<string, ExpiryPreset>>({});
  const [extendingKeyId, setExtendingKeyId] = useState<Id<"treasurerKeys"> | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ActiveDeviceItem | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const now = Date.now();
  const pendingList = pendingKeys ?? [];
  const allActiveList = activeKeys ?? [];

  const currentActive = allActiveList.filter(
    (k) => !k.revokedAt && (k.expiresAt === undefined || k.expiresAt > now)
  );
  const historyList = allActiveList.filter(
    (k) => Boolean(k.revokedAt) || (k.expiresAt !== undefined && k.expiresAt <= now)
  );

  const isLoading = pendingKeys === undefined || activeKeys === undefined;

  const getPreset = (id: string): ExpiryPreset =>
    id in selectedPresets ? selectedPresets[id] : 90;

  return (
    <TooltipProvider>
      <Panel className="shadow-sm">
        <CardHeader className="pb-4 border-b border-border/80">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-[var(--fintech-radius-sm)] bg-primary/10 border border-primary/20 text-primary">
                <Laptop className="w-4 h-4" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">
                  {t("treasury.devices.title", "Authorized Signing Devices")}
                </CardTitle>
                <CardDescription className="text-xs">
                  {t(
                    "treasury.devices.description",
                    "Approve new treasurer devices and manage active signing sessions"
                  )}
                </CardDescription>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-5 pb-5 space-y-4">
          {isLoading ? (
            <div className="py-8 text-center text-xs text-muted-foreground animate-pulse">
              {t("common.loading", "Loading...")}
            </div>
          ) : pendingList.length === 0 && currentActive.length === 0 ? (
            <EmptyState
              icon={<Laptop className="w-6 h-6" />}
              title={t("treasury.devices.emptyTitle", "No active or pending devices")}
              description={t(
                "treasury.devices.emptyDescription",
                "Devices requesting signing access will appear here for approval."
              )}
            />
          ) : (
            <div className="divide-y divide-border/60 border border-border/70 rounded-[var(--fintech-radius-sm)] bg-background">
              {/* Pending Device Requests */}
              {pendingList.map((item) => {
                const preset = getPreset(item._id);
                const isBusy = processingId === item._id;
                return (
                  <div
                    key={item._id}
                    className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-amber-500/[0.04]"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-foreground truncate">
                          {item.userName || item.userEmail || t("treasury.devices.treasurerUser", "Treasurer")}
                        </span>
                        <StatusPill tone="warning">
                          {t("treasury.keys.pending", "Pending")}
                        </StatusPill>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-help"
                              aria-label={t("treasury.devices.viewKeyId", "View key ID")}
                            >
                              <KeyRound className="w-3 h-3" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <span className="font-mono text-[11px]">{item.keyId}</span>
                          </TooltipContent>
                        </Tooltip>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                        <span>{item.deviceName || item.label || t("treasury.devices.unnamedDevice", "Unnamed Device")}</span>
                        <span>•</span>
                        <span>
                          {t("treasury.devices.requestedOn", "Requested {{date}}", {
                            date: new Date(item.requestedAt).toLocaleDateString(),
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <div className="inline-flex items-center rounded-[var(--fintech-radius-sm)] border border-border bg-muted/30 p-0.5">
                        {EXPIRY_PRESETS.map((p) => (
                          <button
                            key={String(p.value)}
                            type="button"
                            onClick={() =>
                              setSelectedPresets((prev) => ({ ...prev, [item._id]: p.value }))
                            }
                            className={`px-2 py-1 text-[11px] font-medium rounded-[calc(var(--fintech-radius-sm)-2px)] transition-colors cursor-pointer ${
                              preset === p.value
                                ? "bg-primary text-primary-foreground"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {t(p.labelKey, p.fallback)}
                          </button>
                        ))}
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => onApproveKey(item._id, preset)}
                        className="h-8 text-xs gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t("treasury.devices.approve", "Approve")}</span>
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => onRejectKey(item._id)}
                        className="h-8 text-xs gap-1 text-destructive hover:text-destructive cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{t("treasury.devices.reject", "Reject")}</span>
                      </Button>
                    </div>
                  </div>
                );
              })}

              {/* Active Devices */}
              {currentActive.map((key) => {
                const isBusy = processingId === key._id;
                const isExtending = extendingKeyId === key._id;
                return (
                  <div
                    key={key._id}
                    className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-foreground truncate">
                          {key.userName || key.userEmail || t("treasury.devices.treasurerUser", "Treasurer")}
                        </span>
                        <StatusPill tone="success">
                          {t("treasury.devices.active", "Active")}
                        </StatusPill>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-help"
                              aria-label={t("treasury.devices.viewKeyId", "View key ID")}
                            >
                              <KeyRound className="w-3 h-3" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <span className="font-mono text-[11px]">{key.keyId}</span>
                          </TooltipContent>
                        </Tooltip>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                        <span>{key.deviceName || key.label || t("treasury.devices.unnamedDevice", "Unnamed Device")}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatExpiryCountdown(key.expiresAt, t)}
                        </span>
                        <span>•</span>
                        <span>
                          {t("treasury.devices.lastUsed", "Last used:")}{" "}
                          {formatLastUsed(key.lastUsedAt, t)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {isExtending ? (
                        <div className="inline-flex items-center gap-1 rounded-[var(--fintech-radius-sm)] border border-border bg-muted/30 p-0.5">
                          {EXPIRY_PRESETS.map((p) => (
                            <button
                              key={String(p.value)}
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                await onExtendKey(key._id, p.value);
                                setExtendingKeyId(null);
                              }}
                              className="px-2 py-1 text-[11px] font-medium rounded-[calc(var(--fintech-radius-sm)-2px)] text-foreground hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                            >
                              {t(p.labelKey, p.fallback)}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setExtendingKeyId(null)}
                            className="px-1.5 py-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => setExtendingKeyId(key._id)}
                          className="h-8 text-xs gap-1.5 cursor-pointer"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          <span>{t("treasury.devices.extend", "Extend")}</span>
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => setRevokeTarget(key)}
                        className="h-8 text-xs gap-1.5 text-destructive hover:text-destructive cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>{t("treasury.devices.revoke", "Revoke")}</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Collapsed History Disclosure */}
          {historyList.length > 0 && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowHistory((prev) => !prev)}
                className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                {showHistory ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                <span>
                  {t("treasury.devices.history", "History ({{count}})", {
                    count: historyList.length,
                  })}
                </span>
              </button>

              {showHistory && (
                <div className="mt-2.5 divide-y divide-border/50 border border-border/50 rounded-[var(--fintech-radius-sm)] bg-muted/10">
                  {historyList.map((key) => {
                    const isRevoked = Boolean(key.revokedAt);
                    return (
                      <div
                        key={key._id}
                        className="p-3 flex items-center justify-between gap-3 opacity-75"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-foreground truncate">
                              {key.userName || key.userEmail || t("treasury.devices.treasurerUser", "Treasurer")}
                            </span>
                            <StatusPill tone={isRevoked ? "danger" : "neutral"}>
                              {isRevoked
                                ? t("treasury.devices.revoked", "Revoked")
                                : t("treasury.devices.expired", "Expired")}
                            </StatusPill>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {key.deviceName || key.label || t("treasury.devices.unnamedDevice", "Unnamed Device")}
                            {" • "}
                            {isRevoked && key.revokedAt
                              ? new Date(key.revokedAt).toLocaleDateString()
                              : key.expiresAt
                              ? new Date(key.expiresAt).toLocaleDateString()
                              : ""}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Panel>

      <ConfirmDialog
        isOpen={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title={t("treasury.devices.revokeConfirmTitle", "Revoke Device Access")}
        description={t(
          "treasury.devices.revokeConfirmDesc",
          "This device will immediately lose permission to sign treasury transactions."
        )}
        confirmText={t("treasury.devices.revoke", "Revoke")}
        cancelText={t("common.cancel", "Cancel")}
        variant="danger"
        isLoading={Boolean(revokeTarget && processingId === revokeTarget._id)}
        onConfirm={async () => {
          if (revokeTarget) {
            await onRevokeKey(revokeTarget._id);
            setRevokeTarget(null);
          }
        }}
      />
    </TooltipProvider>
  );
}
