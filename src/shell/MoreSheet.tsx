import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useTranslation } from "react-i18next";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useActiveWorkspace } from "../contexts";
import { usePermissions } from "../hooks/usePermissions";
import { LicensesModal } from "../components/layout/LicensesModal";
import { LanguageToggle, ThemeToggle } from "../components/common";
import { SignOutButton } from "../features/auth";
import { StatusPill, ResponsiveDialog } from "../ui";
import {
  Building2,
  Users,
  Shield,
  Link as LinkIcon,
  User,
  KeyRound,
  ShieldCheck,
  FileCode,
  ChevronRight,
  Ticket,
  Check,
} from "lucide-react";
import packageJson from "../../package.json";

export interface MoreSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MoreSheet({ isOpen, onClose }: MoreSheetProps) {
  const { t } = useTranslation();
  const [location] = useLocation();
  const [isLicensesOpen, setIsLicensesOpen] = useState(false);
  const { activeOrgId, setActiveOrgId } = useActiveWorkspace();

  const orgs = useQuery(api.organizations.listMine);
  const activeOrg = orgs?.find((o) => o._id === activeOrgId) ?? orgs?.[0];
  const viewer = useQuery(api.users.viewer);

  const permissions = usePermissions(activeOrg?._id);
  const { canSign, canAdmin, canManageRoles, canViewInvites } = permissions;

  const userDisplayName =
    viewer?.name ||
    viewer?.email ||
    activeOrg?.name ||
    "Kasly Workspace";

  const avatarInitial = (
    viewer?.name ||
    viewer?.email ||
    activeOrg?.name ||
    "K"
  )
    .charAt(0)
    .toUpperCase();

  return (
    <>
      <ResponsiveDialog
        isOpen={isOpen}
        onClose={onClose}
        maxWidth="lg"
        title={
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[var(--fintech-radius-sm)] bg-primary/10 border border-primary/25 flex items-center justify-center text-primary font-bold text-sm shrink-0">
              {avatarInitial}
            </div>
            <span className="truncate">{userDisplayName}</span>
          </div>
        }
        description={
          <div className="flex items-center gap-1.5 mt-0.5">
            <StatusPill
              tone={canAdmin ? "info" : canSign ? "success" : "neutral"}
              className="text-[10px] py-0 px-1.5 shrink-0"
            >
              {canAdmin
                ? t("roles.admin", "Admin")
                : canSign
                ? t("roles.signer", "Signer")
                : t("roles.member", "Member")}
            </StatusPill>
            {activeOrg?.name && (
              <span className="text-xs text-muted-foreground font-medium flex items-center gap-1 truncate max-w-[200px]">
                <Building2 className="w-3 h-3 text-muted-foreground/70 shrink-0" />
                <span className="truncate">{activeOrg.name}</span>
              </span>
            )}
          </div>
        }
      >
        <div className="space-y-5">
          {/* Multi-Organization Switcher (Mobile) */}
          {orgs && orgs.length > 1 && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-mono tracking-wider uppercase text-muted-foreground/80 px-2 font-medium">
                {t("nav.switchOrganization", "Switch Organization")}
              </span>
              <div className="space-y-1 bg-muted/20 p-1.5 rounded-[var(--fintech-radius-md)] border border-border/40">
                {orgs.map((org) => {
                  const isSelected = org._id === activeOrg?._id;
                  return (
                    <button
                      key={org._id}
                      type="button"
                      onClick={() => {
                        setActiveOrgId(org._id);
                        onClose();
                      }}
                      className={`w-full flex items-center justify-between p-2.5 min-h-[44px] rounded-[var(--fintech-radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-foreground hover:bg-muted/50"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Building2 className="w-4 h-4 shrink-0" />
                        <span className="truncate">{org.name}</span>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Treasury Tools */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-mono tracking-wider uppercase text-muted-foreground/80 px-2 font-medium">
              {t("nav.treasury")}
            </span>
            <div className="space-y-1 bg-muted/20 p-1.5 rounded-[var(--fintech-radius-md)] border border-border/40">
              <Link
                href="/treasury/receipts"
                onClick={onClose}
                className={`flex items-center justify-between p-2.5 min-h-[44px] rounded-[var(--fintech-radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                  location === "/treasury/receipts"
                    ? "bg-primary/10 text-primary"
                    : "text-foreground hover:bg-muted/50"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Ticket className="w-4 h-4 text-primary" />
                  <span>{t("nav.receipts", "Receipts")}</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60" />
              </Link>

              {canSign && (
                <Link
                  href="/treasury/bulk-dues"
                  onClick={onClose}
                  className={`flex items-center justify-between p-2.5 min-h-[44px] rounded-[var(--fintech-radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                    location === "/treasury/bulk-dues"
                      ? "bg-primary/10 text-primary"
                      : "text-foreground hover:bg-muted/50"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-primary" />
                    <span>{t("treasury.bulkDues.title", "Pencatatan Massal")}</span>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60" />
                </Link>
              )}

              {canSign && (
                <Link
                  href="/treasury/keys"
                  onClick={onClose}
                  className={`flex items-center justify-between p-2.5 min-h-[44px] rounded-[var(--fintech-radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                    location === "/treasury/keys"
                      ? "bg-primary/10 text-primary"
                      : "text-foreground hover:bg-muted/50"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <KeyRound className="w-4 h-4 text-primary" />
                    <span>{t("nav.myKeys")}</span>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60" />
                </Link>
              )}

              {canAdmin && (
                <Link
                  href="/treasury/admin"
                  onClick={onClose}
                  className={`flex items-center justify-between p-2.5 min-h-[44px] rounded-[var(--fintech-radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                    location === "/treasury/admin"
                      ? "bg-primary/10 text-primary"
                      : "text-foreground hover:bg-muted/50"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-amber-400" />
                    <span>{t("nav.adminPanel")}</span>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60" />
                </Link>
              )}
            </div>
          </div>

          {/* Organization Section */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-mono tracking-wider uppercase text-muted-foreground/80 px-2 font-medium">
              {t("nav.organization")}
            </span>
            <div className="space-y-1 bg-muted/20 p-1.5 rounded-[var(--fintech-radius-md)] border border-border/40">
              <Link
                href="/organization"
                onClick={onClose}
                className={`flex items-center justify-between p-2.5 min-h-[44px] rounded-[var(--fintech-radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                  location === "/organization"
                    ? "bg-primary/10 text-primary"
                    : "text-foreground hover:bg-muted/50"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-muted-foreground" />
                  <span>{t("nav.overview")}</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60" />
              </Link>

              <Link
                href="/organization/members"
                onClick={onClose}
                className={`flex items-center justify-between p-2.5 min-h-[44px] rounded-[var(--fintech-radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                  location === "/organization/members"
                    ? "bg-primary/10 text-primary"
                    : "text-foreground hover:bg-muted/50"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-muted-foreground" />
                  <span>{t("nav.members")}</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60" />
              </Link>

              {canManageRoles && (
                <Link
                  href="/organization/roles"
                  onClick={onClose}
                  className={`flex items-center justify-between p-2.5 min-h-[44px] rounded-[var(--fintech-radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                    location === "/organization/roles"
                      ? "bg-primary/10 text-primary"
                      : "text-foreground hover:bg-muted/50"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Shield className="w-4 h-4 text-muted-foreground" />
                    <span>{t("nav.roles")}</span>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60" />
                </Link>
              )}

              {canViewInvites && (
                <Link
                  href="/organization/invites"
                  onClick={onClose}
                  className={`flex items-center justify-between p-2.5 min-h-[44px] rounded-[var(--fintech-radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                    location === "/organization/invites"
                      ? "bg-primary/10 text-primary"
                      : "text-foreground hover:bg-muted/50"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <LinkIcon className="w-4 h-4 text-muted-foreground" />
                    <span>{t("nav.invites")}</span>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60" />
                </Link>
              )}
            </div>
          </div>

          {/* Account & App Section */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-mono tracking-wider uppercase text-muted-foreground/80 px-2 font-medium">
              {t("nav.userProfile")}
            </span>
            <div className="space-y-1 bg-muted/20 p-1.5 rounded-[var(--fintech-radius-md)] border border-border/40">
              <Link
                href="/profile"
                onClick={onClose}
                className={`flex items-center justify-between p-2.5 min-h-[44px] rounded-[var(--fintech-radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                  location === "/profile"
                    ? "bg-primary/10 text-primary"
                    : "text-foreground hover:bg-muted/50"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <User className="w-4 h-4 text-muted-foreground" />
                  <span>{t("nav.userProfile")}</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60" />
              </Link>

              <div className="flex items-center justify-between p-2.5 min-h-[44px] rounded-[var(--fintech-radius-sm)] text-xs font-medium">
                <span className="text-muted-foreground">{t("nav.theme", "Theme / Tampilan")}</span>
                <ThemeToggle />
              </div>

              <div className="flex items-center justify-between p-2.5 min-h-[44px] rounded-[var(--fintech-radius-sm)] text-xs font-medium">
                <span className="text-muted-foreground">{t("nav.language", "Language / Bahasa")}</span>
                <LanguageToggle />
              </div>

              <button
                type="button"
                onClick={() => setIsLicensesOpen(true)}
                className="w-full flex items-center justify-between p-2.5 min-h-[44px] rounded-[var(--fintech-radius-sm)] text-xs font-medium text-foreground hover:bg-muted/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <FileCode className="w-4 h-4 text-muted-foreground" />
                  <span>{t("nav.licenses", "Licenses & Legal")}</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60" />
              </button>
            </div>
          </div>

          {/* Footer Action */}
          <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-muted-foreground">
              v{packageJson.version}
            </span>
            <SignOutButton />
          </div>
        </div>
      </ResponsiveDialog>

      <LicensesModal isOpen={isLicensesOpen} onClose={() => setIsLicensesOpen(false)} />
    </>
  );
}
