import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { useTranslation } from "react-i18next";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import {
  CardHeader,
  CardTitle,
  CardDescription,
  Button,
} from "@boredkevin/ui";
import { Panel } from "../../../ui";
import {
  Users,
} from "lucide-react";
import { PreRegistrationAdminModal } from "./PreRegistrationAdminModal";
import { PaymentGatewayCard } from "./PaymentGatewayCard";
import { PendingKeyApprovalsSection } from "./admin/PendingKeyApprovalsSection";
import { ActiveTrustedKeysSection } from "./admin/ActiveTrustedKeysSection";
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
  const [mobileSection, setMobileSection] = useState<
    "all" | "gateway" | "keys" | "funds" | "dues" | "receipts" | "roster"
  >("all");

  const pendingKeys = useQuery(api.treasury.keys.listPendingKeys, { organizationId });
  const activeKeys = useQuery(api.treasury.keys.listActiveKeys, { organizationId });
  const funds = useQuery(api.treasury.funds.list, { organizationId });

  const approveKey = useMutation(api.treasury.keys.approveKey);
  const rejectKey = useMutation(api.treasury.keys.rejectKey);
  const revokeKey = useMutation(api.treasury.keys.revokeKey);
  const archiveFund = useMutation(api.treasury.funds.archive);
  const unarchiveFund = useMutation(api.treasury.funds.unarchive);

  const handleApproveKey = async (pendingKeyId: Id<"pendingKeys">) => {
    setProcessingId(pendingKeyId);
    setError(null);
    try {
      await approveKey({ pendingKeyId });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to approve key.");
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
      setError(err instanceof Error ? err.message : "Failed to reject key.");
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
      setError(err instanceof Error ? err.message : "Failed to revoke key.");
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

  const showSection = (section: Exclude<typeof mobileSection, "all">) =>
    mobileSection === "all" || mobileSection === section;

  return (
    <div className="space-y-6">
      {/* Mobile Horizontal Section Tabs */}
      <div className="md:hidden -mx-4 px-4 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 w-max pb-1">
          {(
            [
              { id: "all", label: t("common.all", "All") },
              { id: "receipts", label: t("nav.receipts", "Receipts") },
              { id: "keys", label: t("treasury.admin.tabKeys", "Keys") },
              { id: "funds", label: t("treasury.admin.tabFunds", "Funds") },
              { id: "dues", label: t("treasury.admin.tabDues", "Dues") },
              { id: "gateway", label: t("treasury.admin.tabGateway", "Gateway") },
              { id: "roster", label: t("treasury.admin.tabRoster", "Roster") },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileSection(tab.id)}
              className={`px-3 py-2 min-h-[44px] text-xs font-medium rounded-[var(--fintech-radius-sm)] border whitespace-nowrap transition-colors cursor-pointer ${
                mobileSection === tab.id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary/30 text-muted-foreground border-border"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-destructive/15 border border-destructive/40 text-destructive-foreground text-xs font-mono">
          {error}
        </div>
      )}

      {/* Payment Gateway Configuration */}
      <div className={showSection("gateway") ? "block" : "hidden md:block"}>
        <PaymentGatewayCard organizationId={organizationId} />
      </div>

      {/* Section 1 & 2: Keys */}
      <div className={showSection("keys") ? "space-y-6" : "hidden md:block md:space-y-6"}>
        <PendingKeyApprovalsSection
          pendingKeys={pendingKeys}
          processingId={processingId}
          onApproveKey={handleApproveKey}
          onRejectKey={handleRejectKey}
        />

        <ActiveTrustedKeysSection
          activeKeys={activeKeys}
          processingId={processingId}
          onRevokeKey={handleRevokeKey}
        />
      </div>

      {/* Section 3: Fund Management */}
      <div className={showSection("funds") ? "block" : "hidden md:block"}>
        <FundManagementSection
          funds={funds}
          processingId={processingId}
          onOpenCreateFund={onOpenCreateFund}
          onArchiveFund={handleArchiveFund}
          onUnarchiveFund={handleUnarchiveFund}
        />
      </div>

      {/* Section 4: Automated Dues Schedule Configuration */}
      <div className={showSection("dues") ? "block" : "hidden md:block"}>
        <DuesScheduleSection
          organizationId={organizationId}
          funds={funds}
          initialFundId={activeFundId}
        />
      </div>

      {/* Section 5: Organization Receipts & Public Verification */}
      <div className={showSection("receipts") ? "block" : "hidden md:block"}>
        <ReceiptSettingsSection organizationId={organizationId} />
      </div>

      {/* Section 6: Pre-Registered Student Roster & Settings */}
      <div className={showSection("roster") ? "block" : "hidden md:block"}>
      <Panel className="shadow-lg">
        <CardHeader className="pb-4 border-b border-border/80">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 bg-primary/10 border border-primary/20 text-primary">
                <Users className="w-5 h-5" />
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
              variant="cyber"
              size="sm"
              chamfer="none"
              onClick={() => setIsPreRegModalOpen(true)}
              className="text-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{t("treasury.preReg.openModalBtn")}</span>
            </Button>
          </div>
        </CardHeader>
      </Panel>
      </div>

      {/* Pre-Registration Admin Modal */}
      <PreRegistrationAdminModal
        organizationId={organizationId}
        isOpen={isPreRegModalOpen}
        onClose={() => setIsPreRegModalOpen(false)}
        initialFundId={activeFundId}
      />
    </div>
  );
}
