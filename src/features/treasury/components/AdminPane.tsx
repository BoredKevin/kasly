import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { useTranslation } from "react-i18next";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import {
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Badge,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@boredkevin/ui";
import { Panel, SettingRow } from "../../../ui";
import { Users, ExternalLink } from "lucide-react";
import { PreRegistrationAdminModal } from "./PreRegistrationAdminModal";
import { PaymentGatewayCard } from "./PaymentGatewayCard";
import { DevicesSection, ExpiryPreset } from "./admin/DevicesSection";
import { FundManagementSection } from "./admin/FundManagementSection";
import { DuesScheduleSection } from "./admin/DuesScheduleSection";
import { ReceiptSettingsSection } from "../receipts/ReceiptSettingsSection";

interface AdminPaneProps {
  organizationId: Id<"organizations">;
  activeFundId: Id<"funds"> | null;
  onOpenCreateFund: () => void;
}

export function AdminPane({ organizationId, activeFundId, onOpenCreateFund }: AdminPaneProps) {
  const { t } = useTranslation();
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPreRegModalOpen, setIsPreRegModalOpen] = useState(false);

  const pendingKeys = useQuery(api.treasury.keys.listPendingKeys, { organizationId });
  const activeKeys = useQuery(api.treasury.keys.listActiveKeys, { organizationId });
  const funds = useQuery(api.treasury.funds.list, { organizationId });

  const approveKey = useMutation(api.treasury.keys.approveKey);
  const extendKeyExpiry = useMutation(api.treasury.keys.extendKeyExpiry);
  const rejectKey = useMutation(api.treasury.keys.rejectKey);
  const revokeKey = useMutation(api.treasury.keys.revokeKey);
  const archiveFund = useMutation(api.treasury.funds.archive);
  const unarchiveFund = useMutation(api.treasury.funds.unarchive);

  const handleApproveKey = async (pendingKeyId: Id<"pendingKeys">, expiryDays: ExpiryPreset) => {
    setProcessingId(pendingKeyId);
    setError(null);
    try {
      await approveKey({ pendingKeyId, expiryDays });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to approve device.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleExtendKey = async (
    treasurerKeyId: Id<"treasurerKeys">,
    expiryDays: ExpiryPreset
  ) => {
    setProcessingId(treasurerKeyId);
    setError(null);
    try {
      await extendKeyExpiry({ treasurerKeyId, expiryDays });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to extend device expiry.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectKey = async (pendingKeyId: Id<"pendingKeys">) => {
    setProcessingId(pendingKeyId);
    setError(null);
    try {
      await rejectKey({ pendingKeyId });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to reject device.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleRevokeKey = async (treasurerKeyId: Id<"treasurerKeys">) => {
    setProcessingId(treasurerKeyId);
    setError(null);
    try {
      await revokeKey({ treasurerKeyId });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to revoke device.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleArchiveFund = async (fundId: Id<"funds">) => {
    setProcessingId(fundId);
    setError(null);
    try {
      await archiveFund({ fundId });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to archive fund.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleUnarchiveFund = async (fundId: Id<"funds">) => {
    setProcessingId(fundId);
    setError(null);
    try {
      await unarchiveFund({ fundId });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to unarchive fund.");
    } finally {
      setProcessingId(null);
    }
  };

  const pendingCount = pendingKeys?.length ?? 0;

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 rounded-[var(--fintech-radius-sm)] bg-destructive/15 border border-destructive/40 text-destructive-foreground text-xs">
          {error}
        </div>
      )}

      <Tabs defaultValue="funds" className="space-y-6">
        <div className="overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
          <TabsList className="w-max sm:w-auto">
            <TabsTrigger value="funds" className="cursor-pointer">
              {t("treasury.admin.tabFundsDues", "Funds & Dues")}
            </TabsTrigger>
            <TabsTrigger value="devices" className="cursor-pointer gap-2">
              <span>{t("treasury.admin.tabDevices", "Devices")}</span>
              {pendingCount > 0 && (
                <Badge
                  variant="secondary"
                  className="h-5 min-w-5 px-1.5 text-[10px] font-semibold bg-amber-500/20 text-amber-300 border-amber-500/40"
                >
                  {pendingCount}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="payments" className="cursor-pointer">
              {t("treasury.admin.tabPaymentsReceipts", "Payments & Receipts")}
            </TabsTrigger>
            <TabsTrigger value="roster" className="cursor-pointer">
              {t("treasury.admin.tabRosterMembers", "Roster & Members")}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="funds" className="space-y-6">
          <FundManagementSection
            funds={funds}
            processingId={processingId}
            onOpenCreateFund={onOpenCreateFund}
            onArchiveFund={handleArchiveFund}
            onUnarchiveFund={handleUnarchiveFund}
          />
          <DuesScheduleSection
            organizationId={organizationId}
            funds={funds}
            initialFundId={activeFundId}
          />
        </TabsContent>

        <TabsContent value="devices" className="space-y-6">
          <DevicesSection
            pendingKeys={pendingKeys}
            activeKeys={activeKeys}
            processingId={processingId}
            onApproveKey={handleApproveKey}
            onRejectKey={handleRejectKey}
            onExtendKey={handleExtendKey}
            onRevokeKey={handleRevokeKey}
          />
        </TabsContent>

        <TabsContent value="payments" className="space-y-6">
          <PaymentGatewayCard organizationId={organizationId} />
          <ReceiptSettingsSection organizationId={organizationId} />
        </TabsContent>

        <TabsContent value="roster" className="space-y-6">
          <Panel className="shadow-sm">
            <CardHeader className="pb-4 border-b border-border/80">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-[var(--fintech-radius-sm)] bg-primary/10 border border-primary/20 text-primary">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">
                      {t("treasury.preReg.title")}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {t("treasury.preReg.description")}
                    </CardDescription>
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => setIsPreRegModalOpen(true)}
                  className="text-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{t("treasury.preReg.openModalBtn")}</span>
                </Button>
              </div>
            </CardHeader>

            <CardContent className="pt-4 pb-4">
              <SettingRow
                title={t("treasury.admin.orgMembersLabel", "Organization Members")}
                description={t(
                  "treasury.admin.orgMembersDesc",
                  "Manage member roles, invitations, and permissions."
                )}
                action={
                  <Button asChild variant="outline" size="sm" className="h-8 text-xs gap-1.5">
                    <a href="/organization/members">
                      <span>{t("treasury.admin.manageMembersLink", "Open Members")}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </Button>
                }
              />
            </CardContent>
          </Panel>
        </TabsContent>
      </Tabs>

      <PreRegistrationAdminModal
        organizationId={organizationId}
        isOpen={isPreRegModalOpen}
        onClose={() => setIsPreRegModalOpen(false)}
        initialFundId={activeFundId}
      />
    </div>
  );
}
