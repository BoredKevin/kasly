import { Link, useLocation } from "wouter";
import { useTranslation } from "react-i18next";
import { LayoutDashboard, Receipt, CalendarDays, BookOpen, MoreHorizontal } from "lucide-react";

export interface BottomTabsProps {
  onOpenMore: () => void;
  isMoreOpen?: boolean;
}

export function BottomTabs({ onOpenMore, isMoreOpen = false }: BottomTabsProps) {
  const { t } = useTranslation();
  const [location] = useLocation();

  const isOverview = location === "/treasury" || location === "/";
  const isInvoices = location.startsWith("/treasury/invoices");
  const isDues = location.startsWith("/treasury/dues");
  const isLedger = location.startsWith("/treasury/ledger") || location.startsWith("/tx/");

  const isMoreActive =
    isMoreOpen ||
    location.startsWith("/organization") ||
    location.startsWith("/profile") ||
    location.startsWith("/treasury/receipts") ||
    location.startsWith("/treasury/keys") ||
    location.startsWith("/treasury/admin") ||
    location.startsWith("/treasury/bulk-dues");

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-border/80 pb-[env(safe-area-inset-bottom,0px)]"
      style={{
        backgroundColor: "hsl(var(--background) / 0.85)",
        backdropFilter: "blur(20px) saturate(180%)",
        WebkitBackdropFilter: "blur(20px) saturate(180%)",
      }}
      aria-label="Mobile Navigation"
    >
      <div className="grid grid-cols-5 h-16 items-center">
        {/* Overview */}
        <Link
          href="/treasury"
          className={`flex flex-col items-center justify-center h-full gap-0.5 transition-colors cursor-pointer ${
            isOverview
              ? "text-primary font-semibold"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span
            className={`px-3 py-1 rounded-full transition-colors ${
              isOverview ? "bg-primary/15" : ""
            }`}
          >
            <LayoutDashboard className={`w-5 h-5 ${isOverview ? "stroke-[2.2]" : "stroke-[1.8]"}`} />
          </span>
          <span className="text-[11px] tracking-tight">{t("nav.overview") || "Ikhtisar"}</span>
        </Link>

        {/* Invoices */}
        <Link
          href="/treasury/invoices"
          className={`flex flex-col items-center justify-center h-full gap-0.5 transition-colors cursor-pointer ${
            isInvoices
              ? "text-primary font-semibold"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span
            className={`px-3 py-1 rounded-full transition-colors ${
              isInvoices ? "bg-primary/15" : ""
            }`}
          >
            <Receipt className={`w-5 h-5 ${isInvoices ? "stroke-[2.2]" : "stroke-[1.8]"}`} />
          </span>
          <span className="text-[11px] tracking-tight">{t("nav.invoices") || "Faktur"}</span>
        </Link>

        {/* Dues */}
        <Link
          href="/treasury/dues"
          className={`flex flex-col items-center justify-center h-full gap-0.5 transition-colors cursor-pointer ${
            isDues
              ? "text-primary font-semibold"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span
            className={`px-3 py-1 rounded-full transition-colors ${
              isDues ? "bg-primary/15" : ""
            }`}
          >
            <CalendarDays className={`w-5 h-5 ${isDues ? "stroke-[2.2]" : "stroke-[1.8]"}`} />
          </span>
          <span className="text-[11px] tracking-tight">{t("nav.duesAndPayments") || "Tunggakan"}</span>
        </Link>

        {/* Activity / Ledger */}
        <Link
          href="/treasury/ledger"
          className={`flex flex-col items-center justify-center h-full gap-0.5 transition-colors cursor-pointer ${
            isLedger
              ? "text-primary font-semibold"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span
            className={`px-3 py-1 rounded-full transition-colors ${
              isLedger ? "bg-primary/15" : ""
            }`}
          >
            <BookOpen className={`w-5 h-5 ${isLedger ? "stroke-[2.2]" : "stroke-[1.8]"}`} />
          </span>
          <span className="text-[11px] tracking-tight">{t("nav.ledger") || "Buku Kas"}</span>
        </Link>

        {/* More */}
        <button
          type="button"
          onClick={onOpenMore}
          className={`flex flex-col items-center justify-center h-full gap-0.5 transition-colors cursor-pointer ${
            isMoreActive
              ? "text-primary font-semibold"
              : "text-muted-foreground hover:text-foreground"
          }`}
          aria-label="More navigation and tools"
        >
          <span
            className={`px-3 py-1 rounded-full transition-colors ${
              isMoreActive ? "bg-primary/15" : ""
            }`}
          >
            <MoreHorizontal className={`w-5 h-5 ${isMoreActive ? "stroke-[2.2]" : "stroke-[1.8]"}`} />
          </span>
          <span className="text-[11px] tracking-tight">{t("nav.more", "Lainnya")}</span>
        </button>
      </div>
    </nav>
  );
}
